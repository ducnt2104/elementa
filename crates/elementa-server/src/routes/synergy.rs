use crate::auth::AuthUser;
use crate::error::{AppError, AppResult};
use crate::state::AppState;
use axum::extract::{Query, State};
use axum::Json;
use elementa_core::elements::{element_by_symbol, periodic_table};
use elementa_core::moba::moba_heroes_catalog;
use elementa_core::synergy::{
    compile_card_to_moba_skill, hero_id_for_element_symbol, list_compatible_skill_cards,
    mastery_level_for_xp, mastery_rewards_table, unlocked_heroes_from_cards,
    validate_saved_loadouts, validate_skill_loadout, CompiledSkillLoadout, HeroSavedLoadouts,
    SkillForgeError, SkillSlot, MAX_SAVED_LOADOUTS_PER_HERO,
};
use serde::Deserialize;
use serde_json::{json, Value};

fn resolve_hero_identity(
    hero_id: Option<&str>,
    hero_symbol: Option<&str>,
) -> AppResult<(String, String)> {
    if let Some(hid) = hero_id.map(str::trim).filter(|s| !s.is_empty()) {
        if let Some(core_hero) = moba_heroes_catalog().iter().find(|h| h.id == hid) {
            return Ok((core_hero.id.to_string(), core_hero.symbol.to_string()));
        }
        if let Some(sym) = hid.strip_prefix("hero_elem_") {
            if let Some(elem) = element_by_symbol(sym) {
                return Ok((
                    format!("hero_elem_{}", elem.symbol.to_ascii_lowercase()),
                    elem.symbol.to_string(),
                ));
            }
        }
        return Err(AppError::bad_request_code(
            "UNKNOWN_HERO",
            format!("Unknown MOBA hero_id '{hid}'"),
        ));
    }

    if let Some(sym) = hero_symbol.map(str::trim).filter(|s| !s.is_empty()) {
        let elem = element_by_symbol(sym).ok_or_else(|| {
            AppError::bad_request_code("UNKNOWN_ELEMENT", format!("Unknown element symbol '{sym}'"))
        })?;
        let hid = hero_id_for_element_symbol(elem.symbol).ok_or_else(|| {
            AppError::bad_request_code("UNKNOWN_HERO", format!("No hero for element '{sym}'"))
        })?;
        return Ok((hid, elem.symbol.to_string()));
    }

    Err(AppError::bad_request(
        "Provide either 'hero_id' or 'hero_symbol'",
    ))
}

fn map_forge_error(err: SkillForgeError) -> AppError {
    match err {
        SkillForgeError::CardNotOwned(cid) => AppError::forbidden_code(
            "CARD_NOT_OWNED",
            format!("Ownership lock: you do not own skill card '{cid}'"),
        ),
        SkillForgeError::IncompatibleElement {
            card_id,
            hero_element,
        } => AppError::bad_request_code(
            "INCOMPATIBLE_ELEMENT",
            format!("Card '{card_id}' is chemically incompatible with element '{hero_element}'"),
        ),
        SkillForgeError::PowerBudgetExceeded {
            card_id,
            slot,
            actual,
            budget,
        } => AppError::bad_request_code(
            "POWER_BUDGET_EXCEEDED",
            format!("Skill '{card_id}' in slot {slot:?} exceeds power budget ({actual} > {budget})"),
        ),
        SkillForgeError::TooManySavedLoadouts => AppError::bad_request_code(
            "TOO_MANY_LOADOUTS",
            format!("Maximum {MAX_SAVED_LOADOUTS_PER_HERO} saved loadouts allowed per hero"),
        ),
        SkillForgeError::DuplicateCardInLoadout(cid) => AppError::bad_request_code(
            "DUPLICATE_CARD_IN_LOADOUT",
            format!("Card '{cid}' cannot be equipped in multiple slots of the same loadout"),
        ),
        other => AppError::bad_request_code("SKILL_FORGE_ERROR", other.to_string()),
    }
}

#[derive(Debug, Deserialize)]
pub struct LoadoutsQuery {
    pub hero_id: Option<String>,
    pub hero_symbol: Option<String>,
}

/// `GET /api/v4/loadouts` (and alias `/api/v4/v45/skill-loadouts`)
/// Returns all saved hero skill loadouts (up to 3 per hero) plus optional compatible card list
/// when `hero_id` or `hero_symbol` is provided.
pub async fn get_loadouts(
    AuthUser(user): AuthUser,
    Query(q): Query<LoadoutsQuery>,
) -> AppResult<Json<Value>> {
    let owned_card_ids: Vec<String> = user
        .owned_cards
        .iter()
        .filter_map(|(cid, &qty)| if qty > 0 { Some(cid.clone()) } else { None })
        .collect();

    if q.hero_id.is_some() || q.hero_symbol.is_some() {
        let (hero_id, hero_symbol) =
            resolve_hero_identity(q.hero_id.as_deref(), q.hero_symbol.as_deref())?;
        let saved = user
            .skill_loadouts
            .get(&hero_id)
            .cloned()
            .unwrap_or_else(|| HeroSavedLoadouts {
                hero_id: hero_id.clone(),
                active_index: 0,
                loadouts: Vec::new(),
            });
        let compatible_cards = list_compatible_skill_cards(&hero_symbol, &owned_card_ids);
        return Ok(Json(json!({
            "hero_id": hero_id,
            "hero_symbol": hero_symbol,
            "max_loadouts_per_hero": MAX_SAVED_LOADOUTS_PER_HERO,
            "active_index": saved.active_index,
            "loadouts": saved.loadouts,
            "compatible_cards": compatible_cards,
        })));
    }

    Ok(Json(json!({
        "max_loadouts_per_hero": MAX_SAVED_LOADOUTS_PER_HERO,
        "by_hero": user.skill_loadouts,
        "loadouts": user.skill_loadouts.values().cloned().collect::<Vec<_>>(),
    })))
}

#[derive(Debug, Deserialize)]
pub struct SlotCardBinding {
    pub slot: SkillSlot,
    pub card_id: String,
}

#[derive(Debug, Deserialize)]
pub struct SaveLoadoutRequest {
    pub hero_id: Option<String>,
    pub hero_symbol: Option<String>,
    /// Index `0..3` to overwrite an existing saved loadout slot, or omit to append (capped at 3).
    pub loadout_index: Option<usize>,
    /// Optional human label for this loadout.
    pub name: Option<String>,
    /// Set this loadout active after saving.
    pub set_active: Option<bool>,
    /// Option A: pre-compiled `CompiledSkillLoadout` validated strictly via `validate_skill_loadout`.
    pub loadout: Option<CompiledSkillLoadout>,
    /// Option B: shorthand slot -> card_id bindings compiled & balance-guarded server-side.
    pub slots: Option<Vec<SlotCardBinding>>,
    /// Option C: replace the full `HeroSavedLoadouts` (validated <= 3 via `validate_saved_loadouts`).
    pub saved_loadouts: Option<HeroSavedLoadouts>,
}

/// `POST /api/v4/loadouts` (and alias `/api/v4/v45/skill-loadouts`)
/// Compiles and validates up to 3 skill loadouts per hero using `synergy::validate_skill_loadout`
/// against `user.owned_cards`. Strictly returns `403 CARD_NOT_OWNED` for unowned cards.
pub async fn save_loadout(
    State(state): State<AppState>,
    AuthUser(mut user): AuthUser,
    Json(req): Json<SaveLoadoutRequest>,
) -> AppResult<Json<Value>> {
    let owned_card_ids: Vec<String> = user
        .owned_cards
        .iter()
        .filter_map(|(cid, &qty)| if qty > 0 { Some(cid.clone()) } else { None })
        .collect();

    // Option C: Full HeroSavedLoadouts payload
    if let Some(mut full_saved) = req.saved_loadouts {
        let (hero_id, hero_symbol) = resolve_hero_identity(
            if full_saved.hero_id.is_empty() {
                req.hero_id.as_deref()
            } else {
                Some(full_saved.hero_id.as_str())
            },
            req.hero_symbol.as_deref(),
        )?;
        full_saved.hero_id = hero_id.clone();
        validate_saved_loadouts(&full_saved, &owned_card_ids).map_err(map_forge_error)?;
        if !full_saved.loadouts.is_empty() && full_saved.active_index >= full_saved.loadouts.len() {
            full_saved.active_index = 0;
        }
        user.skill_loadouts
            .insert(hero_id.clone(), full_saved.clone());
        state.store.update_user(&user).await?;
        return Ok(Json(json!({
            "hero_id": hero_id,
            "hero_symbol": hero_symbol,
            "saved": full_saved,
            "loadouts": user.skill_loadouts.values().cloned().collect::<Vec<_>>(),
            "user": user.to_public(),
        })));
    }

    let (hero_id, hero_symbol) =
        resolve_hero_identity(req.hero_id.as_deref(), req.hero_symbol.as_deref())?;

    let compiled_loadout = if let Some(mut provided) = req.loadout {
        if provided.loadout_name.trim().is_empty() {
            provided.loadout_name = req
                .name
                .clone()
                .unwrap_or_else(|| format!("{hero_symbol} Custom Build"));
        }
        // Strictly verify ownership, chemical compatibility & Power Budget caps!
        validate_skill_loadout(&hero_id, &provided, &owned_card_ids).map_err(map_forge_error)?;
        provided
    } else if let Some(bindings) = req.slots {
        let mut built = CompiledSkillLoadout {
            loadout_name: req
                .name
                .clone()
                .filter(|s| !s.trim().is_empty())
                .unwrap_or_else(|| format!("{hero_symbol} Forge Build")),
            q: None,
            w: None,
            e: None,
            r: None,
        };
        for b in bindings {
            let compiled = compile_card_to_moba_skill(
                &hero_symbol,
                b.slot,
                b.card_id.trim(),
                &owned_card_ids,
            )
            .map_err(map_forge_error)?;
            built.set_slot_skill(b.slot, Some(compiled));
        }
        // Double-check duplicate cards & balance guard across all slots
        validate_skill_loadout(&hero_id, &built, &owned_card_ids).map_err(map_forge_error)?;
        built
    } else {
        return Err(AppError::bad_request(
            "Provide 'loadout', 'slots', or 'saved_loadouts'",
        ));
    };

    let mut hero_saved = user
        .skill_loadouts
        .get(&hero_id)
        .cloned()
        .unwrap_or_else(|| HeroSavedLoadouts {
            hero_id: hero_id.clone(),
            active_index: 0,
            loadouts: Vec::new(),
        });

    let target_idx = if let Some(idx) = req.loadout_index {
        if idx >= MAX_SAVED_LOADOUTS_PER_HERO {
            return Err(map_forge_error(SkillForgeError::TooManySavedLoadouts));
        }
        if idx < hero_saved.loadouts.len() {
            hero_saved.loadouts[idx] = compiled_loadout.clone();
            idx
        } else if idx == hero_saved.loadouts.len() {
            hero_saved.loadouts.push(compiled_loadout.clone());
            idx
        } else {
            return Err(AppError::bad_request_code(
                "INVALID_LOADOUT_INDEX",
                format!(
                    "loadout_index {idx} skips empty slots (current count: {})",
                    hero_saved.loadouts.len()
                ),
            ));
        }
    } else {
        if hero_saved.loadouts.len() >= MAX_SAVED_LOADOUTS_PER_HERO {
            return Err(map_forge_error(SkillForgeError::TooManySavedLoadouts));
        }
        hero_saved.loadouts.push(compiled_loadout.clone());
        hero_saved.loadouts.len() - 1
    };

    if req.set_active.unwrap_or(true) {
        hero_saved.active_index = target_idx;
    }

    validate_saved_loadouts(&hero_saved, &owned_card_ids).map_err(map_forge_error)?;
    user.skill_loadouts
        .insert(hero_id.clone(), hero_saved.clone());
    state.store.update_user(&user).await?;

    Ok(Json(json!({
        "hero_id": hero_id,
        "hero_symbol": hero_symbol,
        "loadout_index": target_idx,
        "compiled_loadout": compiled_loadout,
        "saved": hero_saved,
        "loadouts": user.skill_loadouts.values().cloned().collect::<Vec<_>>(),
        "user": user.to_public(),
    })))
}

/// `GET /api/v4/vault` (and alias `/api/v4/v45/element-vault`)
/// Unified Element Vault returning all 118 elements, auto-unlocked MOBA heroes derived
/// from owned Element cards, and Shared Mastery Lv.1–10 progression + cross-mode rewards.
pub async fn get_vault(AuthUser(user): AuthUser) -> AppResult<Json<Value>> {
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
            let moba_hero_unlocked =
                card_copies > 0 || unlocked_heroes.iter().any(|h| h == &hero_id);
            let unlocked = card_copies > 0 || user.unlocked_elements.contains(&elem.atomic_number);
            let mastery_xp = user
                .element_mastery_xp
                .get(elem.symbol)
                .copied()
                .unwrap_or(0);
            let mastery_level = mastery_level_for_xp(mastery_xp);
            let reward_tier = &rewards_table[(mastery_level.clamp(1, 10) - 1) as usize];

            json!({
                "atomic_number": elem.atomic_number,
                "symbol": elem.symbol,
                "name_vi": elem.name_vi,
                "family": elem.family,
                "card_id": card_id,
                "hero_id": hero_id,
                "unlocked": unlocked,
                "card_copies": card_copies,
                "moba_hero_unlocked": moba_hero_unlocked,
                "mastery_level": mastery_level,
                "mastery_xp": mastery_xp,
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

    Ok(Json(json!({
        "source": "server",
        "unlocked_count": unlocked_count,
        "unlocked_heroes": unlocked_heroes,
        "mastery_rewards_table": rewards_table,
        "entries": entries,
    })))
}
