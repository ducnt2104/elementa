use crate::error::AppResult;
use crate::state::AppState;
use axum::extract::{Query, State};
use axum::Json;
use elementa_core::cards::{atom_dust_table, card_catalog, preset_decks};
use elementa_core::catalog_summary;
use elementa_core::economy::{
    periodic_dex_milestones, rank_tiers, shop_catalog, BoosterDropRates,
};
use elementa_core::elements::periodic_table;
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

pub async fn get_cards(State(state): State<AppState>) -> AppResult<Json<Value>> {
    let val = state
        .cache
        .catalog
        .get_with("cards".to_string(), async {
            let cards = card_catalog();
            json!({
                "count": cards.len(),
                "cards": cards,
            })
        })
        .await;
    Ok(Json(val))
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
    let items: Vec<Value> = shop_catalog()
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

    let drop_rates = runtime_cfg
        .booster_rate_override
        .unwrap_or(BoosterDropRates::STANDARD);

    let payload = json!({
        "count": items.len(),
        "items": items,
        "standard_drop_rates": drop_rates,
        "nonmetal_reactions_drop_rates": BoosterDropRates::NONMETAL_REACTIONS,
        "quantum_drop_rates": BoosterDropRates::QUANTUM_PREMIUM,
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
    let val = state
        .cache
        .catalog
        .get_with("decks_presets".to_string(), async {
            let presets = preset_decks();
            json!({
                "count": presets.len(),
                "presets": presets,
            })
        })
        .await;
    Ok(Json(val))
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
