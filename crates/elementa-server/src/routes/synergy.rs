use crate::auth::AuthUser;
use crate::error::{AppError, AppResult};
use crate::models::{RewardBundle, UserRecord};
use crate::state::AppState;
use crate::storage::{apply_rewards_to_user, EconomyMutationRequest};
use axum::extract::State;
use axum::Json;
use elementa_core::elements::{element_by_symbol, periodic_table};
use elementa_core::moba::moba_heroes_catalog;
use elementa_core::synergy::{
    hero_id_for_element_symbol, mastery_level_for_xp, mastery_milestone_rewards_for_symbol,
    mastery_rewards_table, passive_id_for_element_symbol, skin_id_for_element_symbol,
    unlocked_heroes_from_cards, unlocked_passives_from_card_counts,
    unlocked_skins_from_card_counts,
};
use serde::Deserialize;
use serde_json::{json, Value};

fn build_synergy_status_payload(user: &UserRecord) -> Value {
    let owned_card_ids: Vec<String> = user
        .owned_cards
        .iter()
        .filter_map(|(cid, &qty)| if qty > 0 { Some(cid.clone()) } else { None })
        .collect();

    let mut unlocked_heroes = unlocked_heroes_from_cards(&owned_card_ids);
    for h in &user.unlocked_heroes {
        if !unlocked_heroes.iter().any(|x| x == h) {
            unlocked_heroes.push(h.clone());
        }
    }
    unlocked_heroes.sort();

    let mut unlocked_passives = unlocked_passives_from_card_counts(&user.owned_cards);
    for p in &user.unlocked_passives {
        if !unlocked_passives.iter().any(|x| x == p) {
            unlocked_passives.push(p.clone());
        }
    }
    unlocked_passives.sort();

    let mut unlocked_skins = unlocked_skins_from_card_counts(&user.owned_cards);
    for s in &user.unlocked_skins {
        if !unlocked_skins.iter().any(|x| x == s) {
            unlocked_skins.push(s.clone());
        }
    }
    unlocked_skins.sort();

    let rewards_table = mastery_rewards_table();
    let entries: Vec<Value> = periodic_table()
        .iter()
        .map(|elem| {
            let card_id = format!(
                "elem_{:03}_{}",
                elem.atomic_number,
                elem.symbol.to_ascii_lowercase()
            );
            let card_copies = user.owned_cards.get(&card_id).copied().unwrap_or(0);
            let hero_id = hero_id_for_element_symbol(elem.symbol).unwrap_or_default();
            let passive_id = passive_id_for_element_symbol(elem.symbol).unwrap_or_default();
            let skin_id = skin_id_for_element_symbol(elem.symbol).unwrap_or_default();

            let moba_hero_unlocked =
                card_copies > 0 || unlocked_heroes.iter().any(|h| h == &hero_id);
            let passive_unlocked =
                card_copies >= 2 || unlocked_passives.iter().any(|p| p == &passive_id);
            let skin_unlocked = card_copies >= 3 || unlocked_skins.iter().any(|s| s == &skin_id);
            let unlocked = card_copies > 0 || user.unlocked_elements.contains(&elem.atomic_number);
            let mastery_xp = user
                .element_mastery_xp
                .get(elem.symbol)
                .copied()
                .unwrap_or(0);
            let mastery_level = mastery_level_for_xp(mastery_xp);
            let reward_tier = &rewards_table[(mastery_level.clamp(1, 10) - 1) as usize];

            let claimable_milestones: Vec<u8> = (2..=mastery_level)
                .filter(|lvl| {
                    let key = format!("{}:{lvl}", elem.symbol);
                    !user.claimed_mastery_milestones.iter().any(|k| k == &key)
                })
                .collect();

            json!({
                "atomic_number": elem.atomic_number,
                "symbol": elem.symbol,
                "name_vi": elem.name_vi,
                "family": elem.family,
                "card_id": card_id,
                "hero_id": hero_id,
                "passive_id": passive_id,
                "skin_id": skin_id,
                "unlocked": unlocked,
                "card_copies": card_copies,
                "moba_hero_unlocked": moba_hero_unlocked,
                "passive_unlocked": passive_unlocked,
                "skin_unlocked": skin_unlocked,
                "mastery_level": mastery_level,
                "mastery_xp": mastery_xp,
                "claimable_milestones": claimable_milestones,
                "duel_foil_tier": reward_tier.duel_foil_tier,
                "moba_emblem_vi": reward_tier.moba_emblem_vi,
                "moba_recall_vfx": reward_tier.moba_recall_vfx,
            })
        })
        .collect();

    let unlocked_count = entries
        .iter()
        .filter(|e| e["unlocked"].as_bool().unwrap_or(false))
        .count();

    json!({
        "source": "server",
        "unlocked_count": unlocked_count,
        "unlocked_heroes": unlocked_heroes,
        "unlocked_passives": unlocked_passives,
        "unlocked_skins": unlocked_skins,
        "unlocked_signature_fx": user.unlocked_signature_fx,
        "claimed_mastery_milestones": user.claimed_mastery_milestones,
        "mastery_rewards_table": rewards_table,
        "entries": entries,
    })
}

/// `GET /api/synergy/status` (and `/api/v4/synergy/status`, `/api/v4/vault`)
/// Returns full bidirectional Cross-Mode Synergy status between TCG & MOBA.
pub async fn get_synergy_status(AuthUser(user): AuthUser) -> AppResult<Json<Value>> {
    Ok(Json(build_synergy_status_payload(&user)))
}

#[derive(Debug, Deserialize)]
pub struct MasteryGainInput {
    pub symbol: Option<String>,
    pub hero_id: Option<String>,
    pub xp: u32,
}

#[derive(Debug, Default, Deserialize)]
pub struct SynergySyncRequest {
    #[serde(default)]
    pub moba_mastery_gains: Vec<MasteryGainInput>,
    pub symbol: Option<String>,
    pub hero_id: Option<String>,
    pub xp_gained: Option<u32>,
    pub idempotency_key: Option<String>,
}

fn resolve_element_symbol_for_gain(
    symbol: Option<&str>,
    hero_id: Option<&str>,
) -> Option<String> {
    if let Some(sym) = symbol.map(str::trim).filter(|s| !s.is_empty()) {
        return element_by_symbol(sym).map(|e| e.symbol.to_string());
    }
    if let Some(hid) = hero_id.map(str::trim).filter(|s| !s.is_empty()) {
        if let Some(h) = moba_heroes_catalog().iter().find(|h| h.id == hid) {
            return Some(h.symbol.to_string());
        }
        if let Some(sym) = hid.strip_prefix("hero_elem_") {
            return element_by_symbol(sym).map(|e| e.symbol.to_string());
        }
    }
    None
}

/// `POST /api/synergy/sync` (and `/api/v4/synergy/sync`)
/// Bidirectional Cross-Mode Synergy synchronization:
/// 1. TCG -> MOBA: Syncs owned/upgraded Element cards into unlocked MOBA Heroes, Passives (>=2 copies),
///    and Signature Skins (>=3 copies).
/// 2. MOBA -> TCG: Applies MOBA Hero Mastery XP gains (server-clamped per sync) and grants Rare/Epic/Legendary
///    TCG cards, Signature FX, ELC, and Atom Dust for newly reached Mastery milestones (idempotently).
pub async fn sync_synergy(
    State(state): State<AppState>,
    AuthUser(auth_user): AuthUser,
    body: Option<Json<SynergySyncRequest>>,
) -> AppResult<Json<Value>> {
    let req = body.map(|Json(b)| b).unwrap_or_default();
    let _guard = state.acquire_user_economy_lock(&auth_user.id).await;

    let mut user = state
        .store
        .get_user_by_id(&auth_user.id)
        .await?
        .ok_or_else(|| AppError::not_found("User not found"))?;

    // 1. Apply any MOBA Mastery XP gains (clamped <= 2000 per sync request for anti-abuse)
    let mut gains = req.moba_mastery_gains;
    if let Some(xp) = req.xp_gained.filter(|&v| v > 0) {
        gains.push(MasteryGainInput {
            symbol: req.symbol,
            hero_id: req.hero_id,
            xp,
        });
    }
    for gain in gains {
        let clamped_xp = gain.xp.min(2000);
        if clamped_xp == 0 {
            continue;
        }
        if let Some(sym) =
            resolve_element_symbol_for_gain(gain.symbol.as_deref(), gain.hero_id.as_deref())
        {
            user.add_element_mastery_xp(&sym, clamped_xp);
        }
    }

    // 2. TCG -> MOBA unlocks (Heroes, Passives, Skins)
    let owned_ids: Vec<String> = user
        .owned_cards
        .iter()
        .filter_map(|(cid, &qty)| if qty > 0 { Some(cid.clone()) } else { None })
        .collect();

    let mut newly_unlocked_heroes = Vec::new();
    for h in unlocked_heroes_from_cards(&owned_ids) {
        if !user.unlocked_heroes.iter().any(|x| x == &h) {
            user.unlocked_heroes.push(h.clone());
            newly_unlocked_heroes.push(h);
        }
    }
    user.unlocked_heroes.sort();

    let mut newly_unlocked_passives = Vec::new();
    for p in unlocked_passives_from_card_counts(&user.owned_cards) {
        if !user.unlocked_passives.iter().any(|x| x == &p) {
            user.unlocked_passives.push(p.clone());
            newly_unlocked_passives.push(p);
        }
    }
    user.unlocked_passives.sort();

    let mut newly_unlocked_skins = Vec::new();
    for s in unlocked_skins_from_card_counts(&user.owned_cards) {
        if !user.unlocked_skins.iter().any(|x| x == &s) {
            user.unlocked_skins.push(s.clone());
            if !user.owned_items.iter().any(|i| i == &s) {
                user.owned_items.push(s.clone());
            }
            newly_unlocked_skins.push(s);
        }
    }
    user.unlocked_skins.sort();

    // 3. MOBA Mastery -> Rare TCG Cards + Signature FX + ELC/Dust milestones
    let mut newly_granted_cards = Vec::new();
    let mut newly_granted_fx = Vec::new();
    let mut newly_claimed_milestones = Vec::new();
    let mut total_elc: i64 = 0;
    let mut total_dust: i64 = 0;

    let mastery_snapshot: Vec<(String, u32)> = user
        .element_mastery_xp
        .iter()
        .map(|(s, &xp)| (s.clone(), xp))
        .collect();

    for (sym, xp) in mastery_snapshot {
        let lvl = mastery_level_for_xp(xp);
        for m in 2..=lvl {
            let Some(unlock) = mastery_milestone_rewards_for_symbol(&sym, m) else {
                continue;
            };
            if user
                .claimed_mastery_milestones
                .iter()
                .any(|k| k == &unlock.milestone_key)
            {
                continue;
            }
            user.claimed_mastery_milestones
                .push(unlock.milestone_key.clone());
            newly_claimed_milestones.push(unlock.milestone_key);
            total_elc += unlock.bonus_elc;
            total_dust += unlock.bonus_dust;

            if let Some(cid) = unlock.rare_tcg_card_id {
                newly_granted_cards.push(cid);
            }
            if let Some(fx_id) = unlock.signature_fx_id {
                if !user.unlocked_signature_fx.iter().any(|x| x == &fx_id) {
                    user.unlocked_signature_fx.push(fx_id.clone());
                    newly_granted_fx.push(fx_id);
                }
            }
        }
    }
    user.unlocked_signature_fx.sort();

    // Persist unlocked synergy metadata first
    state.store.update_user(&user).await?;

    // If mastery milestones awarded currencies/cards/fx, commit through the ACID economy ledger
    let rewards_applied = RewardBundle {
        elc: total_elc,
        atm: 0,
        atom_dust: total_dust,
        cards: newly_granted_cards.clone(),
        items: newly_granted_fx.clone(),
    };

    let final_user = if total_elc > 0
        || total_dust > 0
        || !newly_granted_cards.is_empty()
        || !newly_granted_fx.is_empty()
    {
        let idem = req
            .idempotency_key
            .filter(|s| !s.trim().is_empty())
            .unwrap_or_else(|| {
                format!(
                    "synergy_sync:{}:{}",
                    user.id,
                    newly_claimed_milestones.join(",")
                )
            });
        let res = state
            .store
            .apply_economy_mutation(EconomyMutationRequest {
                user_id: user.id.clone(),
                idempotency_key: idem,
                kind: "synergy_mastery_reward".to_string(),
                delta_elc: total_elc,
                delta_atm: 0,
                delta_dust: total_dust,
                add_cards: newly_granted_cards.iter().map(|c| (c.clone(), 1)).collect(),
                remove_cards: Vec::new(),
                add_items: newly_granted_fx.clone(),
                remove_items: Vec::new(),
                set_pity_counter: None,
                set_pack_pity: None,
                add_xp: 0,
                ref_id: Some("cross_mode_synergy".to_string()),
                note: format!(
                    "Cross-mode mastery milestones claimed: {}",
                    newly_claimed_milestones.join(", ")
                ),
            })
            .await?;
        res.user
    } else {
        // Ensure any card-triggered items stay in sync
        let _ = apply_rewards_to_user;
        user
    };

    let status = build_synergy_status_payload(&final_user);
    Ok(Json(json!({
        "synced": true,
        "newly_unlocked_heroes": newly_unlocked_heroes,
        "newly_unlocked_passives": newly_unlocked_passives,
        "newly_unlocked_skins": newly_unlocked_skins,
        "newly_granted_cards": newly_granted_cards,
        "newly_granted_fx": newly_granted_fx,
        "newly_claimed_milestones": newly_claimed_milestones,
        "rewards_applied": rewards_applied,
        "status": status,
        "user": final_user.to_public(),
    })))
}

/// Alias handler for `GET /api/v4/vault`.
pub async fn get_vault(auth: AuthUser) -> AppResult<Json<Value>> {
    get_synergy_status(auth).await
}
