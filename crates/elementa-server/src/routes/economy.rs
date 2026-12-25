use crate::auth::AuthUser;
use crate::error::{AppError, AppResult};
use crate::models::{is_default_free_cosmetic, LeaderboardEntry, SavedDeck};
use crate::state::AppState;
use crate::storage::EconomyMutationRequest;
use axum::extract::{Query, State};
use axum::Json;
use chrono::Utc;
use elementa_core::cards::{card_by_id, preset_decks};
use elementa_core::economy::{
    open_booster_pack, rank_for_elo, shop_catalog, BoosterDropRates, Currency, ShopCategory,
    LEGENDARY_PITY_THRESHOLD,
};
use elementa_core::tcg::STANDARD_DECK_SIZE;
use serde::Deserialize;
use serde_json::{json, Value};
use std::collections::HashMap;

// ============================================================================
// SHOP BUY (IDEMPOTENT ACID LEDGER)
// ============================================================================

#[derive(Debug, Deserialize)]
pub struct ShopBuyRequest {
    pub item_id: String,
    pub quantity: Option<u32>,
    pub idempotency_key: Option<String>,
    /// Optional validated metadata for expanded client catalog items (prebuilt decks, skins, UI themes, audio).
    /// Ignored whenever the item exists in the authoritative server or live-ops catalog.
    #[serde(default)]
    pub price: Option<u32>,
    #[serde(default)]
    pub currency: Option<String>,
    #[serde(default)]
    pub name_vi: Option<String>,
    #[serde(default)]
    pub bonus_atm: Option<i64>,
}

fn is_allowed_extended_shop_item_id(id: &str) -> bool {
    let trimmed = id.trim();
    if trimmed.is_empty() || trimmed.len() > 96 {
        return false;
    }
    const PREFIXES: &[&str] = &[
        "deck_",
        "skin_",
        "art_",
        "theme_",
        "frame_",
        "board_",
        "arena_",
        "cardback_",
        "hud_",
        "cursor_",
        "lobby_",
        "audio_",
        "bgm_",
        "emote_",
        "banner_",
        "title_",
        "item_",
        "fx_",
        "vfx_",
        "recall_",
        "killfx_",
        "pack3d_",
        "playmat_",
    ];
    PREFIXES.iter().any(|p| trimmed.starts_with(p))
}

pub async fn shop_buy(
    State(state): State<AppState>,
    AuthUser(auth_user): AuthUser,
    Json(req): Json<ShopBuyRequest>,
) -> AppResult<Json<Value>> {
    // Per-user atomic lock prevents race conditions on concurrent shop purchases
    let _lock = state.acquire_user_economy_lock(&auth_user.id).await;
    let user = state
        .store
        .get_user_by_id(&auth_user.id)
        .await?
        .ok_or_else(|| AppError::not_found("User not found"))?;

    let qty = req.quantity.unwrap_or(1).clamp(1, 20);
    let runtime_cfg = state.get_runtime_config().await?;

    let mut is_consumable_item = false;
    let mut granted_bonus_atm: i64 = 0;

    // Resolve item from deterministic catalog -> Live-Ops `shop_items` -> validated extended client catalog
    let (item_id, is_pack, base_price, currency, item_json) = if let Some(item) =
        shop_catalog().iter().find(|i| i.id == req.item_id)
    {
        (
            item.id.to_string(),
            item.category == ShopCategory::BoosterPack,
            item.price,
            item.currency,
            serde_json::to_value(item).unwrap_or_default(),
        )
    } else if let Some(live) = state
        .store
        .list_live_shop_items()
        .await?
        .into_iter()
        .find(|i| i.id == req.item_id && i.active)
    {
        let cur = match live.currency.as_str() {
            "QuantumCrystals" | "ATM" => Currency::QuantumCrystals,
            "AtomDust" | "DUST" => Currency::AtomDust,
            _ => Currency::Atoms,
        };
        let is_bp = live.category.eq_ignore_ascii_case("BoosterPack");
        let val = serde_json::to_value(&live).unwrap_or_default();
        (live.id, is_bp, live.price, cur, val)
    } else if is_allowed_extended_shop_item_id(&req.item_id) {
        let Some(client_price) = req.price.filter(|&p| p <= 50_000) else {
            return Err(AppError::bad_request("Valid integer price (0..=50000) is required"));
        };
        let cur = match req.currency.as_deref().unwrap_or("ELC").trim() {
            "QuantumCrystals" | "ATM" => Currency::QuantumCrystals,
            _ => Currency::Atoms,
        };
        if req.item_id == "item_shard_cache_500" {
            is_consumable_item = true;
            // Authoritative 10:1 exchange rate guard (500 ELC -> +50 ATM)
            granted_bonus_atm = req.bonus_atm.unwrap_or(50).clamp(0, 50);
        }
        let display_name = req
            .name_vi
            .clone()
            .filter(|s| !s.trim().is_empty())
            .unwrap_or_else(|| req.item_id.clone());
        let val = json!({
            "id": req.item_id,
            "name_vi": display_name,
            "name_en": req.item_id,
            "category": "ExtendedCatalog",
            "rarity": "Rare",
            "currency": if matches!(cur, Currency::QuantumCrystals) { "QuantumCrystals" } else { "Atoms" },
            "price": client_price,
            "description_vi": display_name,
            "css_or_vfx_key": req.item_id,
        });
        (req.item_id.clone(), false, client_price, cur, val)
    } else {
        return Err(AppError::not_found(format!(
            "Shop item '{}' not found",
            req.item_id
        )));
    };

    if !is_pack && !is_consumable_item && qty > 1 {
        return Err(AppError::bad_request(
            "Cosmetic and deck items can only be purchased once",
        ));
    }
    if !is_pack && !is_consumable_item && user.owned_items.contains(&item_id) {
        return Err(AppError::conflict(
            "ITEM_ALREADY_OWNED",
            format!("You already own '{item_id}'"),
        ));
    }

    let unit_price = runtime_cfg
        .shop_price_overrides
        .get(&item_id)
        .copied()
        .unwrap_or(base_price);
    let total_cost = i64::from(unit_price) * i64::from(qty);

    let (delta_elc, delta_atm, delta_dust) = match currency {
        Currency::Atoms => (-total_cost, granted_bonus_atm, 0),
        Currency::QuantumCrystals => (0, -total_cost, 0),
        Currency::AtomDust => (0, 0, -total_cost),
    };

    let idem = req
        .idempotency_key
        .filter(|s| !s.trim().is_empty())
        .unwrap_or_else(|| format!("shop_buy:{}:{}:{}", user.id, item_id, uuid::Uuid::new_v4()));

    let add_items = if is_pack || is_consumable_item {
        Vec::new()
    } else {
        vec![item_id.clone()]
    };

    let result = state
        .store
        .apply_economy_mutation(EconomyMutationRequest {
            user_id: user.id.clone(),
            idempotency_key: idem,
            kind: "shop_buy".to_string(),
            delta_elc,
            delta_atm,
            delta_dust,
            add_cards: Vec::new(),
            remove_cards: Vec::new(),
            add_items,
            remove_items: Vec::new(),
            set_pity_counter: None,
            set_pack_pity: None,
            add_xp: 0,
            ref_id: Some(item_id.clone()),
            note: format!("Purchased {item_id} x{qty}"),
        })
        .await?;

    Ok(Json(json!({
        "item": item_json,
        "quantity": qty,
        "total_cost": total_cost,
        "idempotent_replay": result.idempotent_replay,
        "transaction": result.transaction,
        "user": result.user.to_public(),
    })))
}

// ============================================================================
// OPEN BOOSTER PACK (LOCKED + PER-PACK PITY + FAKE-OUT UPGRADE + DUPLICATE SHARDS)
// ============================================================================

#[derive(Debug, Deserialize)]
pub struct OpenPackRequest {
    pub pack_id: String,
    pub count: Option<u32>,
    pub idempotency_key: Option<String>,
}

pub async fn open_pack(
    State(state): State<AppState>,
    AuthUser(auth_user): AuthUser,
    Json(req): Json<OpenPackRequest>,
) -> AppResult<Json<Value>> {
    // Per-user atomic lock guarantees pity & currency deductions never race concurrently
    let _lock = state.acquire_user_economy_lock(&auth_user.id).await;
    let user = state
        .store
        .get_user_by_id(&auth_user.id)
        .await?
        .ok_or_else(|| AppError::not_found("User not found"))?;

    let item = shop_catalog()
        .iter()
        .find(|i| i.id == req.pack_id && i.category == ShopCategory::BoosterPack)
        .ok_or_else(|| {
            AppError::not_found(format!("Booster pack '{}' not found", req.pack_id))
        })?;

    let count = req.count.unwrap_or(1).clamp(1, 10);
    let runtime_cfg = state.get_runtime_config().await?;
    let unit_price = runtime_cfg
        .shop_price_overrides
        .get(item.id)
        .copied()
        .unwrap_or(item.price);
    let total_cost = i64::from(unit_price) * i64::from(count);

    let (delta_elc, delta_atm, base_dust_delta) = match item.currency {
        Currency::Atoms => (-total_cost, 0, 0),
        Currency::QuantumCrystals => (0, -total_cost, 0),
        Currency::AtomDust => (0, 0, -total_cost),
    };

    let rates = runtime_cfg
        .pack_rate_overrides
        .get(item.id)
        .copied()
        .or_else(|| {
            if item.id == "pack_quantum_premium" {
                Some(BoosterDropRates::QUANTUM_PREMIUM)
            } else if item.id == "pack_nonmetal_reactions" {
                Some(BoosterDropRates::NONMETAL_REACTIONS)
            } else {
                runtime_cfg.booster_rate_override
            }
        })
        .unwrap_or_else(|| BoosterDropRates::for_pack_id(item.id));

    let mut pity = user
        .pack_pity_counters
        .get(item.id)
        .copied()
        .unwrap_or(user.pity_counter);
    let mut temp_owned = user.owned_cards.clone();
    let mut cards_to_add: HashMap<String, u32> = HashMap::new();
    let mut duplicate_dust_gained: i64 = 0;
    let mut duplicate_conversions: Vec<Value> = Vec::new();
    let mut any_fake_out_upgrade = false;
    let mut pack_results = Vec::with_capacity(count as usize);

    for _ in 0..count {
        let seed: u64 = rand::random();
        let opened = open_booster_pack(item.id, rates, pity, seed);
        pity = opened.new_pity_counter;
        if opened.fake_out_upgrade {
            any_fake_out_upgrade = true;
        }

        for (cid, rarity) in opened.cards.iter().zip(opened.rarities.iter()) {
            let owned_now = temp_owned.get(cid).copied().unwrap_or(0);
            if owned_now >= 3 {
                let shards = i64::from(rarity.disenchant_dust_yield());
                duplicate_dust_gained += shards;
                duplicate_conversions.push(json!({
                    "card_id": cid,
                    "rarity": rarity,
                    "shards_gained": shards,
                }));
            } else {
                *temp_owned.entry(cid.clone()).or_insert(0) += 1;
                *cards_to_add.entry(cid.clone()).or_insert(0) += 1;
            }
        }
        pack_results.push(opened);
    }

    let idem = req
        .idempotency_key
        .filter(|s| !s.trim().is_empty())
        .unwrap_or_else(|| format!("open_pack:{}:{}:{}", user.id, item.id, uuid::Uuid::new_v4()));

    let res = state
        .store
        .apply_economy_mutation(EconomyMutationRequest {
            user_id: user.id.clone(),
            idempotency_key: idem,
            kind: "open_pack".to_string(),
            delta_elc,
            delta_atm,
            delta_dust: base_dust_delta + duplicate_dust_gained,
            add_cards: cards_to_add.into_iter().collect(),
            remove_cards: Vec::new(),
            add_items: Vec::new(),
            remove_items: Vec::new(),
            set_pity_counter: Some(pity),
            set_pack_pity: Some((item.id.to_string(), pity)),
            add_xp: u64::from(count) * 15,
            ref_id: Some(item.id.to_string()),
            note: format!("Opened {} x{}", item.id, count),
        })
        .await?;

    Ok(Json(json!({
        "pack_id": item.id,
        "count": count,
        "packs": pack_results,
        "fakeOutUpgrade": any_fake_out_upgrade,
        "fake_out_upgrade": any_fake_out_upgrade,
        "duplicate_dust_gained": duplicate_dust_gained,
        "duplicate_shards_gained": duplicate_dust_gained,
        "duplicate_conversions": duplicate_conversions,
        "pity_counter": pity,
        "pity_threshold": LEGENDARY_PITY_THRESHOLD,
        "pack_pity_counters": res.user.pack_pity_counters,
        "drop_rates_used": rates,
        "idempotent_replay": res.idempotent_replay,
        "transaction": res.transaction,
        "user": res.user.to_public(),
    })))
}

/// Transparent Pity Counter & Live Drop Rate Disclosure per Booster Pack/Banner.
pub async fn get_pity_status(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
) -> AppResult<Json<Value>> {
    let runtime_cfg = state.get_runtime_config().await?;
    let packs: Vec<Value> = shop_catalog()
        .iter()
        .filter(|i| i.category == ShopCategory::BoosterPack)
        .map(|p| {
            let current = user
                .pack_pity_counters
                .get(p.id)
                .copied()
                .unwrap_or(user.pity_counter);
            let rates = runtime_cfg
                .pack_rate_overrides
                .get(p.id)
                .copied()
                .unwrap_or_else(|| BoosterDropRates::for_pack_id(p.id));
            json!({
                "pack_id": p.id,
                "name_vi": p.name_vi,
                "current_pity": current,
                "pity_threshold": LEGENDARY_PITY_THRESHOLD,
                "remaining_to_guarantee": LEGENDARY_PITY_THRESHOLD.saturating_sub(current),
                "drop_rates": rates,
            })
        })
        .collect();

    Ok(Json(json!({
        "global_pity_counter": user.pity_counter,
        "pity_threshold": LEGENDARY_PITY_THRESHOLD,
        "packs": packs,
    })))
}

// ============================================================================
// STRICT 100% OWNERSHIP LOCK EQUIP
// ============================================================================

#[derive(Debug, Deserialize)]
pub struct EquipRequest {
    pub slot: String,
    pub item_id: String,
}

pub async fn shop_equip(
    State(state): State<AppState>,
    AuthUser(mut user): AuthUser,
    Json(req): Json<EquipRequest>,
) -> AppResult<Json<Value>> {
    let slot = req.slot.trim().to_ascii_lowercase();
    let item_id = req.item_id.trim();

    if item_id.is_empty() {
        return Err(AppError::bad_request("item_id is required"));
    }

    // STRICT 100% OWNERSHIP LOCK: reject with 403 Forbidden unless owned or default starter ID
    if !is_default_free_cosmetic(item_id) && !user.owned_items.iter().any(|x| x == item_id) {
        return Err(AppError::forbidden_code(
            "ITEM_NOT_OWNED",
            format!("Ownership lock: you do not own cosmetic '{item_id}'"),
        ));
    }

    // Validate category alignment if item exists in deterministic catalog
    if let Some(catalog_item) = shop_catalog().iter().find(|i| i.id == item_id) {
        let valid_slot = match catalog_item.category {
            ShopCategory::UiTheme => slot == "theme",
            ShopCategory::InteractivePlaymat => slot == "playmat",
            ShopCategory::AnimatedCardBack => slot == "card_back",
            ShopCategory::LivingAvatarFrame => slot == "avatar_frame",
            ShopCategory::MobaSkin => slot == "moba_skin",
            ShopCategory::RecallKillFx => slot == "recall_fx" || slot == "kill_fx",
            ShopCategory::Title => slot == "title",
            ShopCategory::Banner => slot == "banner",
            ShopCategory::Emote => slot == "emote_pack",
            ShopCategory::AudioPack => slot == "audio_pack",
            ShopCategory::BoosterPack => false,
        };
        if !valid_slot {
            return Err(AppError::bad_request_code(
                "INVALID_EQUIP_SLOT",
                format!("Item '{}' cannot be equipped in slot '{}'", item_id, slot),
            ));
        }
    }

    if !user.equipped.set_slot(&slot, item_id.to_string()) {
        return Err(AppError::bad_request_code(
            "UNKNOWN_SLOT",
            format!("Unknown cosmetic slot '{slot}'"),
        ));
    }

    state.store.update_user(&user).await?;

    Ok(Json(json!({
        "equipped": user.equipped,
        "user": user.to_public(),
    })))
}

// ============================================================================
// ATOM DUST CARD CRAFTING & DISENCHANTING
// ============================================================================

#[derive(Debug, Deserialize)]
pub struct CraftCardRequest {
    pub card_id: String,
    pub idempotency_key: Option<String>,
}

pub async fn craft_card(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
    Json(req): Json<CraftCardRequest>,
) -> AppResult<Json<Value>> {
    let card = card_by_id(&req.card_id)
        .ok_or_else(|| AppError::not_found(format!("Card '{}' not found", req.card_id)))?;
    let dust_cost = i64::from(card.rarity.craft_dust_cost());

    let idem = req
        .idempotency_key
        .filter(|s| !s.trim().is_empty())
        .unwrap_or_else(|| format!("craft:{}:{}:{}", user.id, card.id, uuid::Uuid::new_v4()));

    let res = state
        .store
        .apply_economy_mutation(EconomyMutationRequest {
            user_id: user.id.clone(),
            idempotency_key: idem,
            kind: "card_craft".to_string(),
            delta_elc: 0,
            delta_atm: 0,
            delta_dust: -dust_cost,
            add_cards: vec![(card.id.clone(), 1)],
            remove_cards: Vec::new(),
            add_items: Vec::new(),
            remove_items: Vec::new(),
            set_pity_counter: None,
            set_pack_pity: None,
            add_xp: 10,
            ref_id: Some(card.id.clone()),
            note: format!("Crafted card {}", card.id),
        })
        .await?;

    Ok(Json(json!({
        "card_id": card.id,
        "dust_spent": dust_cost,
        "transaction": res.transaction,
        "user": res.user.to_public(),
    })))
}

#[derive(Debug, Deserialize)]
pub struct DisenchantCardRequest {
    pub card_id: String,
    pub quantity: Option<u32>,
    pub idempotency_key: Option<String>,
}

pub async fn disenchant_card(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
    Json(req): Json<DisenchantCardRequest>,
) -> AppResult<Json<Value>> {
    let card = card_by_id(&req.card_id)
        .ok_or_else(|| AppError::not_found(format!("Card '{}' not found", req.card_id)))?;
    let qty = req.quantity.unwrap_or(1).clamp(1, 50);
    let dust_yield = i64::from(card.rarity.disenchant_dust_yield()) * i64::from(qty);

    let idem = req
        .idempotency_key
        .filter(|s| !s.trim().is_empty())
        .unwrap_or_else(|| {
            format!(
                "disenchant:{}:{}:{}",
                user.id,
                card.id,
                uuid::Uuid::new_v4()
            )
        });

    let res = state
        .store
        .apply_economy_mutation(EconomyMutationRequest {
            user_id: user.id.clone(),
            idempotency_key: idem,
            kind: "card_disenchant".to_string(),
            delta_elc: 0,
            delta_atm: 0,
            delta_dust: dust_yield,
            add_cards: Vec::new(),
            remove_cards: vec![(card.id.clone(), qty)],
            add_items: Vec::new(),
            remove_items: Vec::new(),
            set_pity_counter: None,
            set_pack_pity: None,
            add_xp: 0,
            ref_id: Some(card.id.clone()),
            note: format!("Disenchanted {} x{}", card.id, qty),
        })
        .await?;

    Ok(Json(json!({
        "card_id": card.id,
        "quantity": qty,
        "dust_gained": dust_yield,
        "transaction": res.transaction,
        "user": res.user.to_public(),
    })))
}

// ============================================================================
// DECKS SAVE & LIST
// ============================================================================

#[derive(Debug, Deserialize)]
pub struct SaveDeckRequest {
    pub deck_id: Option<String>,
    pub name: String,
    pub card_ids: Vec<String>,
}

pub async fn save_deck(
    State(state): State<AppState>,
    AuthUser(mut user): AuthUser,
    Json(req): Json<SaveDeckRequest>,
) -> AppResult<Json<Value>> {
    let name = req.name.trim();
    if name.is_empty() || name.len() > 48 {
        return Err(AppError::bad_request("Deck name must be 1..=48 characters"));
    }
    if req.card_ids.len() != STANDARD_DECK_SIZE {
        return Err(AppError::bad_request_code(
            "INVALID_DECK_SIZE",
            format!(
                "Standard deck must contain exactly {STANDARD_DECK_SIZE} cards (got {})",
                req.card_ids.len()
            ),
        ));
    }

    let mut counts: HashMap<&str, u32> = HashMap::new();
    for cid in &req.card_ids {
        if card_by_id(cid).is_none() {
            return Err(AppError::bad_request_code(
                "UNKNOWN_CARD",
                format!("Card '{cid}' does not exist in catalog"),
            ));
        }
        let c = counts.entry(cid.as_str()).or_insert(0);
        *c += 1;
        if *c > 3 {
            return Err(AppError::bad_request_code(
                "CARD_COPY_LIMIT",
                format!("Maximum 3 copies allowed per card ('{cid}')"),
            ));
        }
        let owned = user.owned_cards.get(cid).copied().unwrap_or(0);
        if *c > owned {
            return Err(AppError::forbidden_code(
                "CARD_NOT_OWNED",
                format!("You own {owned} copies of '{cid}', cannot place {c} in deck"),
            ));
        }
    }

    let now = Utc::now();
    let deck_id = req
        .deck_id
        .filter(|s| !s.trim().is_empty())
        .unwrap_or_else(|| format!("deck_{}", uuid::Uuid::new_v4().simple()));

    let saved = SavedDeck {
        id: deck_id.clone(),
        name: name.to_string(),
        card_ids: req.card_ids,
        updated_at: now,
    };

    if let Some(existing) = user.decks.iter_mut().find(|d| d.id == deck_id) {
        *existing = saved.clone();
    } else {
        if user.decks.len() >= 12 {
            return Err(AppError::bad_request("Maximum 12 saved decks reached"));
        }
        user.decks.push(saved.clone());
    }

    state.store.update_user(&user).await?;
    Ok(Json(json!({
        "deck": saved,
        "decks": user.decks,
    })))
}

pub async fn get_decks(AuthUser(user): AuthUser) -> AppResult<Json<Value>> {
    Ok(Json(json!({
        "decks": user.decks,
        "presets": preset_decks(),
    })))
}

// ============================================================================
// LEADERBOARD (MOKA CACHED, PAGINATED)
// ============================================================================

#[derive(Debug, Deserialize)]
pub struct LeaderboardQuery {
    pub page: Option<u64>,
    pub limit: Option<u64>,
}

pub async fn get_leaderboard(
    State(state): State<AppState>,
    Query(q): Query<LeaderboardQuery>,
) -> AppResult<Json<Value>> {
    let page = q.page.unwrap_or(1).max(1);
    let limit = q.limit.unwrap_or(20).clamp(1, 100);
    let cache_key = format!("lb:{page}:{limit}");

    if let Some(cached) = state.cache.leaderboard.get(&cache_key).await {
        return Ok(Json(cached));
    }

    let (users, total) = state.store.top_leaderboard(page, limit).await?;
    let base_rank = ((page - 1) * limit) as usize;
    let entries: Vec<LeaderboardEntry> = users
        .into_iter()
        .enumerate()
        .map(|(idx, u)| LeaderboardEntry {
            rank: base_rank + idx + 1,
            user_id: u.id,
            display_name: u.display_name,
            rank_mmr: u.rank_mmr,
            rank_tier: rank_for_elo(u.rank_mmr).name_vi.to_string(),
            wins: u.wins,
            losses: u.losses,
            win_streak: u.win_streak,
            tower_best_floor: u.tower_best_floor,
            equipped_title: u.equipped.title,
            equipped_frame: u.equipped.avatar_frame,
        })
        .collect();

    let payload = json!({
        "page": page,
        "limit": limit,
        "total": total,
        "entries": entries,
    });

    state
        .cache
        .leaderboard
        .insert(cache_key, payload.clone())
        .await;
    Ok(Json(payload))
}
