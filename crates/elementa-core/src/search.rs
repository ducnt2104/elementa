//! Fast, diacritic-insensitive fuzzy search over all 118 elements, >= 235 TCG cards,
//! and >= 170 chemical reactions using a pre-folded static search index (<1ms per query).

use crate::cards::card_catalog;
use crate::elements::periodic_table;
use crate::reactions::reactions_catalog;
use serde::{Deserialize, Serialize};
use std::sync::OnceLock;

/// Entity type returned by unified fuzzy search.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum SearchDomain {
    Element,
    Card,
    Reaction,
}

/// Ranked fuzzy search match.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct SearchHit {
    pub domain: SearchDomain,
    pub id: String,
    pub title_vi: String,
    pub subtitle: String,
    pub score: u32,
}

struct IndexedDoc {
    domain: SearchDomain,
    id: String,
    title_vi: String,
    subtitle: String,
    /// Primary short searchable fields (symbol, name_vi, name_en, formula/equation) supporting typo Levenshtein.
    primary_fields: Vec<String>,
    /// Secondary descriptive text (tags, passive, notes) checked via fast substring/token search.
    secondary_text: String,
}

static SEARCH_INDEX: OnceLock<Vec<IndexedDoc>> = OnceLock::new();

/// Fold Vietnamese diacritics and ASCII uppercase into plain lowercase ASCII for fast matching.
pub fn fold_vietnamese_ascii(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    for ch in input.chars() {
        let folded = match ch {
            'á' | 'à' | 'ả' | 'ã' | 'ạ' | 'ă' | 'ắ' | 'ằ' | 'ẳ' | 'ẵ' | 'ặ' | 'â' | 'ấ' | 'ầ'
            | 'ẩ' | 'ẫ' | 'ậ' | 'Á' | 'À' | 'Ả' | 'Ã' | 'Ạ' | 'Ă' | 'Ắ' | 'Ằ' | 'Ẳ' | 'Ẵ' | 'Ặ'
            | 'Â' | 'Ấ' | 'Ầ' | 'Ẩ' | 'Ẫ' | 'Ậ' => 'a',
            'đ' | 'Đ' => 'd',
            'é' | 'è' | 'ẻ' | 'ẽ' | 'ẹ' | 'ê' | 'ế' | 'ề' | 'ể' | 'ễ' | 'ệ' | 'É' | 'È' | 'Ẻ'
            | 'Ẽ' | 'Ẹ' | 'Ê' | 'Ế' | 'Ề' | 'Ể' | 'Ễ' | 'Ệ' => 'e',
            'í' | 'ì' | 'ỉ' | 'ĩ' | 'ị' | 'Í' | 'Ì' | 'Ỉ' | 'Ĩ' | 'Ị' => 'i',
            'ó' | 'ò' | 'ỏ' | 'õ' | 'ọ' | 'ô' | 'ố' | 'ồ' | 'ổ' | 'ỗ' | 'ộ' | 'ơ' | 'ớ' | 'ờ'
            | 'ở' | 'ỡ' | 'ợ' | 'Ó' | 'Ò' | 'Ỏ' | 'Õ' | 'Ọ' | 'Ô' | 'Ố' | 'Ồ' | 'Ổ' | 'Ỗ' | 'Ộ'
            | 'Ơ' | 'Ớ' | 'Ờ' | 'Ở' | 'Ỡ' | 'Ợ' => 'o',
            'ú' | 'ù' | 'ủ' | 'ũ' | 'ụ' | 'ư' | 'ứ' | 'ừ' | 'ử' | 'ữ' | 'ự' | 'Ú' | 'Ù' | 'Ủ'
            | 'Ũ' | 'Ụ' | 'Ư' | 'Ứ' | 'Ừ' | 'Ử' | 'Ữ' | 'Ự' => 'u',
            'ý' | 'ỳ' | 'ỷ' | 'ỹ' | 'ỵ' | 'Ý' | 'Ỳ' | 'Ỷ' | 'Ỹ' | 'Ỵ' => 'y',
            other => other.to_ascii_lowercase(),
        };
        out.push(folded);
    }
    out
}

fn search_index() -> &'static [IndexedDoc] {
    SEARCH_INDEX.get_or_init(|| {
        let mut docs = Vec::with_capacity(600);

        for elem in periodic_table() {
            let z_str = elem.atomic_number.to_string();
            let tags_joined = elem.reaction_tags.join(" ");
            docs.push(IndexedDoc {
                domain: SearchDomain::Element,
                id: format!("Z{}", elem.atomic_number),
                title_vi: format!("{} ({})", elem.name_vi, elem.symbol),
                subtitle: format!("Z={} • {}", elem.atomic_number, elem.name_en),
                primary_fields: vec![
                    fold_vietnamese_ascii(elem.symbol),
                    fold_vietnamese_ascii(elem.name_vi),
                    fold_vietnamese_ascii(elem.name_en),
                    z_str,
                ],
                secondary_text: format!(
                    "{} {}",
                    fold_vietnamese_ascii(elem.family.name_vi()),
                    fold_vietnamese_ascii(&tags_joined)
                ),
            });
        }

        for card in card_catalog() {
            docs.push(IndexedDoc {
                domain: SearchDomain::Card,
                id: card.id.clone(),
                title_vi: card.name_vi.clone(),
                subtitle: format!("{} • {} e-", card.symbol_or_formula, card.electron_cost),
                primary_fields: vec![
                    fold_vietnamese_ascii(&card.id),
                    fold_vietnamese_ascii(&card.symbol_or_formula),
                    fold_vietnamese_ascii(&card.name_vi),
                    fold_vietnamese_ascii(&card.name_en),
                    fold_vietnamese_ascii(&card.chemical_tag),
                ],
                secondary_text: fold_vietnamese_ascii(&card.passive_vi),
            });
        }

        for rx in reactions_catalog() {
            let reactants_joined = rx.reactants.join(" ");
            docs.push(IndexedDoc {
                domain: SearchDomain::Reaction,
                id: rx.id.to_string(),
                title_vi: rx.name_vi.to_string(),
                subtitle: rx.balanced_equation.to_string(),
                primary_fields: vec![
                    fold_vietnamese_ascii(rx.id),
                    fold_vietnamese_ascii(rx.name_vi),
                    fold_vietnamese_ascii(rx.name_en),
                    fold_vietnamese_ascii(rx.balanced_equation),
                    fold_vietnamese_ascii(&reactants_joined),
                ],
                secondary_text: fold_vietnamese_ascii(rx.note_vi),
            });
        }

        docs
    })
}

/// Fast fuzzy similarity score between a normalized query and pre-folded ASCII candidate text.
/// Zero heap allocations in the hot loop.
fn fuzzy_score(query: &str, tokens: &[&str], candidate: &str, allow_levenshtein: bool) -> u32 {
    if query.is_empty() || candidate.is_empty() {
        return 0;
    }
    if candidate == query {
        return 1000;
    }
    if candidate.starts_with(query) {
        return 850;
    }
    if let Some(pos) = candidate.find(query) {
        return 700u32.saturating_sub((pos as u32).min(150));
    }

    // Token-wise match for multi-word queries like "na h2o" or "nhiet nhom"
    if tokens.len() > 1 && tokens.iter().all(|t| candidate.contains(t)) {
        return 620;
    }

    if !allow_levenshtein {
        return 0;
    }

    // Ordered subsequence check (e.g., "ncl" -> "nacl", "thrmt" -> "thermite")
    let q_bytes = query.as_bytes();
    let c_bytes = candidate.as_bytes();
    if c_bytes.len() <= 40 {
        let mut qi = 0;
        for &cb in c_bytes {
            if qi < q_bytes.len() && cb == q_bytes[qi] {
                qi += 1;
            }
        }
        if qi == q_bytes.len() {
            let tightness = (q_bytes.len() * 200) / c_bytes.len().max(1);
            return 350 + (tightness as u32).min(200);
        }
    }

    // Stack-allocated typo tolerance (Levenshtein distance <= 2 on primary words)
    if q_bytes.len() >= 4 && q_bytes.len() <= 24 {
        for word in candidate.split(|c: char| !c.is_ascii_alphanumeric()) {
            let wb = word.as_bytes();
            if wb.len() >= 3 && wb.len() <= 26 && wb.len().abs_diff(q_bytes.len()) <= 2 {
                let dist = bounded_levenshtein_stack(q_bytes, wb, 2);
                if dist == 1 {
                    return 520;
                } else if dist == 2 && q_bytes.len() >= 5 {
                    return 380;
                }
            }
        }
    }

    0
}

fn bounded_levenshtein_stack(a: &[u8], b: &[u8], max_dist: usize) -> usize {
    if a.len().abs_diff(b.len()) > max_dist || b.len() > 40 {
        return max_dist + 1;
    }
    let mut prev = [0usize; 41];
    let mut curr = [0usize; 41];
    for (j, slot) in prev.iter_mut().enumerate().take(b.len() + 1) {
        *slot = j;
    }
    for (i, &ac) in a.iter().enumerate() {
        curr[0] = i + 1;
        let mut row_min = curr[0];
        for (j, &bc) in b.iter().enumerate() {
            let cost = usize::from(ac != bc);
            curr[j + 1] = (prev[j + 1] + 1).min(curr[j] + 1).min(prev[j] + cost);
            row_min = row_min.min(curr[j + 1]);
        }
        if row_min > max_dist {
            return max_dist + 1;
        }
        prev[..=b.len()].copy_from_slice(&curr[..=b.len()]);
    }
    prev[b.len()]
}

/// Pre-warm the static search index (optional; automatically warmed on first query).
pub fn warm_search_index() -> usize {
    search_index().len()
}

/// Unified fuzzy search across all 118 elements, all TCG cards, and all chemical reactions.
/// Pass `domain_filter = None` to search across all domains, or `Some(domain)` to narrow.
pub fn fuzzy_search(
    query: &str,
    domain_filter: Option<SearchDomain>,
    limit: usize,
) -> Vec<SearchHit> {
    let norm_query = fold_vietnamese_ascii(query.trim());
    if norm_query.is_empty() || limit == 0 {
        return Vec::new();
    }
    let tokens: Vec<&str> = norm_query.split_whitespace().collect();

    let mut hits = Vec::new();
    for doc in search_index() {
        if let Some(filter) = domain_filter {
            if doc.domain != filter {
                continue;
            }
        }
        let mut best = 0;
        for field in &doc.primary_fields {
            let s = fuzzy_score(&norm_query, &tokens, field, true);
            if s > best {
                best = s;
                if best == 1000 {
                    break;
                }
            }
        }
        if best < 620 {
            let sec = fuzzy_score(&norm_query, &tokens, &doc.secondary_text, false);
            if sec > best {
                best = sec;
            }
        }
        if best > 0 {
            hits.push(SearchHit {
                domain: doc.domain,
                id: doc.id.clone(),
                title_vi: doc.title_vi.clone(),
                subtitle: doc.subtitle.clone(),
                score: best,
            });
        }
    }

    hits.sort_by(|a, b| b.score.cmp(&a.score).then_with(|| a.id.cmp(&b.id)));
    hits.truncate(limit);
    hits
}
