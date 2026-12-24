use crate::error::AppResult;
use crate::state::AppState;
use axum::extract::{Query, State};
use axum::Json;
use elementa_core::cards::{atom_dust_table, card_catalog, preset_decks};
use elementa_core::catalog_summary;
use elementa_core::economy::{
    periodic_dex_milestones, rank_tiers, shop_catalog, BoosterDropRates, LEGENDARY_PITY_THRESHOLD,
};
use elementa_core::elements::periodic_table;
use elementa_core::moba::moba_heroes_catalog;
use elementa_core::reactions::reactions_catalog;
use elementa_core::search::{fuzzy_search, SearchDomain};
use serde::Deserialize;
use serde_json::{json, Value};

pub async fn get_summary(State(state): State<AppState>) -> AppResult<Json<Value>> {
    let val = state
        .cache
        .catalog
        .get_with("summary".to_string(), async {
            let summary = catalog_summary();
            json!({
                "summary": summary,
                "atom_dust_table": atom_dust_table(),
                "rank_tiers": rank_tiers(),
                "dex_milestones": periodic_dex_milestones(),
            })
        })
        .await;
    Ok(Json(val))
}

pub async fn get_elements(State(state): State<AppState>) -> AppResult<Json<Value>> {
    let val = state
        .cache
        .catalog
        .get_with("elements".to_string(), async {
            let elements = periodic_table();
            json!({
                "count": elements.len(),
                "elements": elements,
            })
        })
        .await;
    Ok(Json(val))
}

/// Serves core TCG cards merged with Live-Ops `cards` CRUD records and live stat balance overrides.
pub async fn get_cards(State(state): State<AppState>) -> AppResult<Json<Value>> {
    if let Some(cached) = state.cache.catalog.get("cards").await {
        return Ok(Json(cached));
    }

    let runtime_cfg = state.get_runtime_config().await?;
    let live_cards = state.store.list_live_cards().await?;
    let mut cards: Vec<Value> = card_catalog()
        .iter()
        .map(|c| {
            let mut val = serde_json::to_value(c).unwrap_or_default();
            if let Some(ov) = runtime_cfg.card_balance_overrides.get(&c.id) {
                if let Some(atk) = ov.atk {
                    val["atk"] = json!(atk);
                }
                if let Some(hp) = ov.hp {
                    val["hp"] = json!(hp);
                }
                if let Some(cost) = ov.electron_cost {
                    val["electron_cost"] = json!(cost);
                }
                val["live_balanced"] = json!(true);
            }
            val
        })
        .collect();

    for lc in live_cards.into_iter().filter(|c| c.active) {
        let mut lc_val = serde_json::to_value(&lc).unwrap_or_default();
        if let Some(ov) = runtime_cfg.card_balance_overrides.get(&lc.id) {
            if let Some(atk) = ov.atk {
                lc_val["atk"] = json!(atk);
            }
            if let Some(hp) = ov.hp {
                lc_val["hp"] = json!(hp);
            }
            if let Some(cost) = ov.electron_cost {
                lc_val["electron_cost"] = json!(cost);
            }
        }
        if let Some(pos) = cards
            .iter()
            .position(|c| c["id"].as_str() == Some(lc.id.as_str()))
        {
            cards[pos] = lc_val;
        } else {
            cards.push(lc_val);
        }
    }

    let payload = json!({
        "count": cards.len(),
        "cards": cards,
    });
    state
        .cache
        .catalog
        .insert("cards".to_string(), payload.clone())
        .await;
    Ok(Json(payload))
}

/// Serves core MOBA heroes merged with Live-Ops `moba_heroes` CRUD records & live balance overrides.
pub async fn get_heroes(State(state): State<AppState>) -> AppResult<Json<Value>> {
    if let Some(cached) = state.cache.catalog.get("heroes").await {
        return Ok(Json(cached));
    }

    let runtime_cfg = state.get_runtime_config().await?;
    let live_heroes = state.store.list_live_heroes().await?;

    let mut heroes: Vec<Value> = moba_heroes_catalog()
        .iter()
        .map(|h| {
            let mut val = serde_json::to_value(h).unwrap_or_default();
            if let Some(ov) = runtime_cfg.hero_balance_overrides.get(h.id) {
                if let Some(hp) = ov.max_hp {
                    val["max_hp"] = json!(hp);
                }
                if let Some(ad) = ov.attack_damage {
                    val["attack_damage"] = json!(ad);
                }
                if let Some(ap) = ov.ability_power {
                    val["ability_power"] = json!(ap);
                }
                if let Some(ar) = ov.armor {
                    val["armor"] = json!(ar);
                }
                if let Some(mr) = ov.magic_resist {
                    val["magic_resist"] = json!(mr);
                }
                if let Some(ms) = ov.move_speed {
                    val["move_speed"] = json!(ms);
                }
                if let Some(cd_mult) = ov.skill_cooldown_mult {
                    val["skill_cooldown_mult"] = json!(cd_mult);
                }
                val["live_balanced"] = json!(true);
            }
            val
        })
        .collect();

    for lh in live_heroes.into_iter().filter(|h| h.active) {
        let lh_val = serde_json::to_value(&lh).unwrap_or_default();
        if let Some(pos) = heroes
            .iter()
            .position(|h| h["id"].as_str() == Some(lh.id.as_str()))
        {
            heroes[pos] = lh_val;
        } else {
            heroes.push(lh_val);
        }
    }

    let payload = json!({
        "count": heroes.len(),
        "heroes": heroes,
    });
    state
        .cache
        .catalog
        .insert("heroes".to_string(), payload.clone())
        .await;
    Ok(Json(payload))
}

pub async fn get_reactions(State(state): State<AppState>) -> AppResult<Json<Value>> {
    let val = state
        .cache
        .catalog
        .get_with("reactions".to_string(), async {
            let reactions = reactions_catalog();
            json!({
                "count": reactions.len(),
                "reactions": reactions,
            })
        })
        .await;
    Ok(Json(val))
}

pub async fn get_shop(State(state): State<AppState>) -> AppResult<Json<Value>> {
    if let Some(cached) = state.cache.catalog.get("shop").await {
        return Ok(Json(cached));
    }

    let runtime_cfg = state.get_runtime_config().await?;
    let live_items = state.store.list_live_shop_items().await?;

    let mut items: Vec<Value> = shop_catalog()
        .iter()
        .map(|item| {
            let effective_price = runtime_cfg
                .shop_price_overrides
                .get(item.id)
                .copied()
                .unwrap_or(item.price);
            json!({
                "id": item.id,
                "name_vi": item.name_vi,
                "name_en": item.name_en,
                "category": item.category,
                "rarity": item.rarity,
                "currency": item.currency,
                "base_price": item.price,
                "price": effective_price,
                "description_vi": item.description_vi,
                "css_or_vfx_key": item.css_or_vfx_key,
            })
        })
        .collect();

    for li in live_items.into_iter().filter(|i| i.active) {
        let effective_price = runtime_cfg
            .shop_price_overrides
            .get(&li.id)
            .copied()
            .unwrap_or(li.price);
        let li_val = json!({
            "id": li.id,
            "name_vi": li.name_vi,
            "name_en": li.name_en,
            "category": li.category,
            "rarity": li.rarity,
            "currency": li.currency,
            "base_price": li.price,
            "price": effective_price,
            "description_vi": li.description_vi,
            "css_or_vfx_key": li.css_or_vfx_key,
            "live_ops": true,
        });
        if let Some(pos) = items
            .iter()
            .position(|x| x["id"].as_str() == Some(li.id.as_str()))
        {
            items[pos] = li_val;
        } else {
            items.push(li_val);
        }
    }

    let drop_rates = runtime_cfg
        .pack_rate_overrides
        .get("pack_periodic_standard")
        .copied()
        .or(runtime_cfg.booster_rate_override)
        .unwrap_or(BoosterDropRates::STANDARD);

    let nonmetal_rates = runtime_cfg
        .pack_rate_overrides
        .get("pack_nonmetal_reactions")
        .copied()
        .unwrap_or(BoosterDropRates::NONMETAL_REACTIONS);

    let quantum_rates = runtime_cfg
        .pack_rate_overrides
        .get("pack_quantum_premium")
        .copied()
        .unwrap_or(BoosterDropRates::QUANTUM_PREMIUM);

    let payload = json!({
        "count": items.len(),
        "items": items,
        "pity_threshold": LEGENDARY_PITY_THRESHOLD,
        "standard_drop_rates": drop_rates,
        "nonmetal_reactions_drop_rates": nonmetal_rates,
        "quantum_drop_rates": quantum_rates,
        "pack_rate_overrides": runtime_cfg.pack_rate_overrides,
        "x2_reward_event": runtime_cfg.x2_reward_event,
        "x2_event_label": runtime_cfg.x2_event_label,
    });

    state
        .cache
        .catalog
        .insert("shop".to_string(), payload.clone())
        .await;
    Ok(Json(payload))
}

pub async fn get_preset_decks(State(state): State<AppState>) -> AppResult<Json<Value>> {
    if let Some(cached) = state.cache.catalog.get("decks_presets").await {
        return Ok(Json(cached));
    }
    let live_decks = state.store.list_live_decks().await?;
    let mut presets: Vec<Value> = preset_decks()
        .into_iter()
        .map(|d| serde_json::to_value(d).unwrap_or_default())
        .collect();
    for ld in live_decks.into_iter().filter(|d| d.active) {
        let ld_val = serde_json::to_value(&ld).unwrap_or_default();
        if let Some(pos) = presets
            .iter()
            .position(|x| x["id"].as_str() == Some(ld.id.as_str()))
        {
            presets[pos] = ld_val;
        } else {
            presets.push(ld_val);
        }
    }
    let payload = json!({
        "count": presets.len(),
        "presets": presets,
    });
    state
        .cache
        .catalog
        .insert("decks_presets".to_string(), payload.clone())
        .await;
    Ok(Json(payload))
}

#[derive(Debug, Deserialize)]
pub struct SearchQuery {
    pub q: Option<String>,
    pub domain: Option<String>,
    pub limit: Option<usize>,
}

pub async fn search_catalog(
    State(state): State<AppState>,
    Query(params): Query<SearchQuery>,
) -> AppResult<Json<Value>> {
    let q = params.q.unwrap_or_default();
    let trimmed = q.trim().to_string();
    let limit = params.limit.unwrap_or(25).clamp(1, 100);
    let domain_str = params
        .domain
        .as_deref()
        .map(|s| s.trim().to_ascii_lowercase())
        .unwrap_or_default();

    let domain_filter = match domain_str.as_str() {
        "element" | "elements" => Some(SearchDomain::Element),
        "card" | "cards" => Some(SearchDomain::Card),
        "reaction" | "reactions" => Some(SearchDomain::Reaction),
        _ => None,
    };

    let cache_key = format!("search:{trimmed}:{domain_str}:{limit}");
    let val = state
        .cache
        .catalog
        .get_with(cache_key, async move {
            let hits = fuzzy_search(&trimmed, domain_filter, limit);
            json!({
                "query": trimmed,
                "count": hits.len(),
                "hits": hits,
            })
        })
        .await;
    Ok(Json(val))
}
