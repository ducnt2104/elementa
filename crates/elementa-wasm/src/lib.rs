//! `elementa-wasm` — Zero-panic `wasm-bindgen` WebAssembly bindings exposing
//! `elementa-core` (periodic table, chemistry reactions, TCG rules & AI, MOBA 2.5D
//! simulation & A* pathfinding, Hero Forge validation, fuzzy search) plus
//! 60–120 FPS procedural VFX kinematics (Living Dragon Spine & Electron Orbits).
//!
//! Every exported function returns a structured JSON envelope (`WasmResponse<T>`)
//! and guarantees zero panics on malformed JSON, invalid coordinates, or non-finite floats.

use elementa_core::ai::{
    choose_tcg_ai_action, evaluate_state, find_path_astar, AiDifficulty, GridPos, NavGrid,
};
use elementa_core::cards::{card_catalog, preset_decks};
use elementa_core::catalog_summary;
use elementa_core::duel::{
    choose_duel_ai_action, duel_card_profile, duel_starter_decks, special_duel_card_profiles,
    DuelAction, DuelActionOutcome, DuelMode, DuelState, LegalActionHint,
};
use elementa_core::economy::{flash_lab_quiz_bank, shop_catalog};
use elementa_core::elements::periodic_table;
use elementa_core::moba::{
    branching_items_catalog, moba_heroes_catalog, moba_items_catalog,
    validate_hero_forge_blueprint, ForgedSkillCastResult, GoldPopupEvent, HeroForgeBlueprint,
    HeroForgeError, MobaMatchState, MobaMode, MobaReactionEvent, ProjectileSpec, SummonerCastResult,
    SummonerSpell, TowerShotEvent, Vec2,
};
use elementa_core::reactions::{reactions_catalog, resolve_reaction_trigger, ChemicalReaction};
use elementa_core::rng::DeterministicRng;
use elementa_core::search::fuzzy_search;
use elementa_core::synergy::{
    compile_card_to_moba_skill, hero_unique_kits, list_compatible_skill_cards,
    mastery_rewards_table, skill_blueprints_catalog, unlocked_heroes_from_cards,
    validate_skill_loadout, CompiledSkillLoadout, SkillForgeError, SkillSlot,
};
use elementa_core::tcg::{
    tower_floor_boss, tower_floors, ActionOutcome, LabTowerRun, TcgAction, TcgMatchState, TcgMode,
    TowerDraftOption, TowerFloorBoss,
};
use serde::{Deserialize, Serialize};
use std::f32::consts::{PI, TAU};
use wasm_bindgen::prelude::*;

// ============================================================================
// STRUCTURED JSON RESPONSE ENVELOPE (ZERO PANICS)
// ============================================================================

/// Error payload inside `WasmResponse`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct WasmErrorInfo {
    pub code: String,
    pub message: String,
}

/// Canonical structured envelope returned by every `#[wasm_bindgen]` export.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WasmResponse<T: Serialize> {
    pub ok: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub data: Option<T>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<WasmErrorInfo>,
}

fn ok_json<T: Serialize>(data: T) -> String {
    let payload = WasmResponse {
        ok: true,
        data: Some(data),
        error: None,
    };
    serde_json::to_string(&payload).unwrap_or_else(|err| {
        err_json(
            "SERIALIZATION_ERROR",
            format!("Failed to serialize response: {err}"),
        )
    })
}

fn err_json(code: &str, message: impl Into<String>) -> String {
    let payload: WasmResponse<()> = WasmResponse {
        ok: false,
        data: None,
        error: Some(WasmErrorInfo {
            code: code.to_string(),
            message: message.into(),
        }),
    };
    serde_json::to_string(&payload).unwrap_or_else(|_| {
        r#"{"ok":false,"error":{"code":"SERIALIZATION_ERROR","message":"Failed to serialize error"}}"#
            .to_string()
    })
}

// ============================================================================
// CATALOG & SEARCH EXPORTS
// ============================================================================

/// Return high-level inventory counts and version metadata for `elementa-core`.
#[wasm_bindgen]
pub fn wasm_catalog_summary() -> String {
    ok_json(catalog_summary())
}

/// Return all 118 IUPAC Periodic Table elements (`Z = 1..=118`).
#[wasm_bindgen]
pub fn wasm_get_all_elements() -> String {
    ok_json(periodic_table())
}

/// Return all normalized TCG cards (`>= 235` cards across Units, Spells, Fields, Traps, Fusions).
#[wasm_bindgen]
pub fn wasm_get_all_cards() -> String {
    ok_json(card_catalog())
}

/// Return all stoichiometrically balanced chemical reactions (`>= 178` reactions).
#[wasm_bindgen]
pub fn wasm_get_all_reactions() -> String {
    ok_json(reactions_catalog())
}

/// Return the deterministic Shop Catalog (Booster Packs + 10 Cosmetic categories).
#[wasm_bindgen]
pub fn wasm_get_shop_catalog() -> String {
    ok_json(shop_catalog())
}

/// Return the 4 curated 30-card preset starter decks.
#[wasm_bindgen]
pub fn wasm_get_preset_decks() -> String {
    ok_json(preset_decks())
}

/// Return the Flash Lab 30s Chemistry Quiz bank (`>= 44` questions).
#[wasm_bindgen]
pub fn wasm_get_flash_lab_quizzes() -> String {
    ok_json(flash_lab_quiz_bank())
}

/// Return the 12 core MOBA Elemental Champions catalog.
#[wasm_bindgen]
pub fn wasm_get_moba_heroes() -> String {
    ok_json(moba_heroes_catalog())
}

/// Return the 11 MOBA Chemical Items catalog.
#[wasm_bindgen]
pub fn wasm_get_moba_items() -> String {
    ok_json(moba_items_catalog())
}

/// Return the 18 v4.5 Tier 1->2->3 Branching MOBA Chemical Items catalog.
#[wasm_bindgen]
pub fn wasm_get_moba_branching_items() -> String {
    ok_json(branching_items_catalog())
}

/// Return all 15 Roguelike Lab Tower boss floor definitions.
#[wasm_bindgen]
pub fn wasm_get_tower_floors() -> String {
    ok_json(tower_floors())
}

/// Ultra-fast (<5ms) Vietnamese-diacritic-insensitive fuzzy search across
/// all 118 elements, 235 cards, and 178 chemical reactions.
#[wasm_bindgen]
pub fn wasm_fuzzy_search(query: &str, limit: usize) -> String {
    let capped_limit = limit.min(200);
    let hits = fuzzy_search(query, None, capped_limit);
    ok_json(hits)
}

/// Structured reaction resolution payload.
#[derive(Debug, Clone, Serialize)]
pub struct ReactionLookupResult {
    pub triggered: bool,
    pub actor: String,
    pub target: String,
    pub reaction: Option<&'static ChemicalReaction>,
}

/// Resolve the highest-priority chemical reaction triggered when `actor_symbol`
/// interacts with a target carrying `target_status`.
#[wasm_bindgen]
pub fn wasm_resolve_reaction(actor_symbol: &str, target_status: &str) -> String {
    let actor = actor_symbol.trim();
    let target = target_status.trim();
    if actor.is_empty() || target.is_empty() {
        return ok_json(ReactionLookupResult {
            triggered: false,
            actor: actor.to_string(),
            target: target.to_string(),
            reaction: None,
        });
    }
    let rx = resolve_reaction_trigger(actor, target, None);
    ok_json(ReactionLookupResult {
        triggered: rx.is_some(),
        actor: actor.to_string(),
        target: target.to_string(),
        reaction: rx,
    })
}

// ============================================================================
// TCG ENGINE & AI EXPORTS
// ============================================================================

/// Configuration JSON accepted by `wasm_tcg_new_match`.
#[derive(Debug, Clone, Deserialize)]
#[serde(default)]
pub struct TcgNewMatchConfig {
    pub match_id: u64,
    pub mode: String,
    pub floor: Option<u8>,
    pub seed: u64,
    pub player0_name: String,
    pub player1_name: String,
    pub player0_deck_id: Option<String>,
    pub player1_deck_id: Option<String>,
    pub player0_deck: Option<Vec<String>>,
    pub player1_deck: Option<Vec<String>>,
}

impl Default for TcgNewMatchConfig {
    fn default() -> Self {
        Self {
            match_id: 1,
            mode: "Standard".to_string(),
            floor: None,
            seed: 42,
            player0_name: "Nhà Giả Kim".to_string(),
            player1_name: "AI Phòng Thí Nghiệm".to_string(),
            player0_deck_id: None,
            player1_deck_id: None,
            player0_deck: None,
            player1_deck: None,
        }
    }
}

fn parse_tcg_mode(raw: &str, floor: Option<u8>) -> Result<TcgMode, String> {
    let norm = raw.trim().to_ascii_lowercase().replace(['-', ' '], "_");
    match norm.as_str() {
        "" | "standard" => Ok(TcgMode::Standard),
        "ranked" => Ok(TcgMode::Ranked),
        "custom" => Ok(TcgMode::Custom),
        "blitz" => Ok(TcgMode::Blitz),
        "lab_tower" | "labtower" | "tower" => {
            let f = floor.unwrap_or(1);
            tower_floor_boss(f).map_err(|e| e.to_string())?;
            Ok(TcgMode::LabTower { floor: f })
        }
        other => Err(format!(
            "Unsupported TCG mode '{other}'. Expected Standard, Ranked, Custom, Blitz, or LabTower."
        )),
    }
}

fn resolve_preset_deck(deck_id: Option<&str>, fallback_idx: usize) -> Result<Vec<String>, String> {
    let presets = preset_decks();
    if let Some(id) = deck_id {
        let needle = id.trim();
        if !needle.is_empty() {
            return presets
                .iter()
                .find(|d| d.id.eq_ignore_ascii_case(needle))
                .map(|d| d.card_ids.clone())
                .ok_or_else(|| format!("Unknown preset deck id '{needle}'"));
        }
    }
    presets
        .get(fallback_idx % presets.len().max(1))
        .map(|d| d.card_ids.clone())
        .ok_or_else(|| "No preset decks available".to_string())
}

/// Create a new deterministic TCG match from JSON configuration.
#[wasm_bindgen]
pub fn wasm_tcg_new_match(config_json: &str) -> String {
    let cfg: TcgNewMatchConfig = if config_json.trim().is_empty() {
        TcgNewMatchConfig::default()
    } else {
        match serde_json::from_str(config_json) {
            Ok(c) => c,
            Err(err) => {
                return err_json("INVALID_CONFIG_JSON", format!("Invalid TCG config JSON: {err}"));
            }
        }
    };

    let mode = match parse_tcg_mode(&cfg.mode, cfg.floor) {
        Ok(m) => m,
        Err(msg) => return err_json("INVALID_TCG_MODE", msg),
    };

    let p0_deck = match cfg.player0_deck {
        Some(deck) => deck,
        None => match resolve_preset_deck(cfg.player0_deck_id.as_deref(), 0) {
            Ok(d) => d,
            Err(msg) => return err_json("INVALID_DECK", msg),
        },
    };

    let p1_deck = match cfg.player1_deck {
        Some(deck) => deck,
        None => {
            let boss_preset = match mode {
                TcgMode::LabTower { floor } => tower_floor_boss(floor)
                    .ok()
                    .map(|b| b.deck_preset_id),
                _ => None,
            };
            let requested = cfg.player1_deck_id.as_deref().or(boss_preset);
            match resolve_preset_deck(requested, 2) {
                Ok(d) => d,
                Err(msg) => return err_json("INVALID_DECK", msg),
            }
        }
    };

    match TcgMatchState::new(
        cfg.match_id,
        mode,
        cfg.seed,
        cfg.player0_name,
        p0_deck,
        cfg.player1_name,
        p1_deck,
    ) {
        Ok(state) => ok_json(state),
        Err(err) => err_json("TCG_NEW_MATCH_ERROR", err.to_string()),
    }
}

/// Optional wrapper permitting explicit `player` index alongside `action`.
#[derive(Debug, Clone, Deserialize)]
struct TcgActionEnvelope {
    pub player: Option<usize>,
    pub action: TcgAction,
}

/// Result payload returned by `wasm_tcg_apply_action`.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TcgApplyActionResult {
    pub state: TcgMatchState,
    pub outcome: ActionOutcome,
}

/// Apply a validated player action to a serialized `TcgMatchState`.
/// Accepts either `{ "player": 0, "action": <TcgAction> }` or a bare `<TcgAction>` JSON
/// (defaulting `player` to `state.active_player`).
#[wasm_bindgen]
pub fn wasm_tcg_apply_action(state_json: &str, action_json: &str) -> String {
    let mut state: TcgMatchState = match serde_json::from_str(state_json) {
        Ok(s) => s,
        Err(err) => {
            return err_json("INVALID_STATE_JSON", format!("Invalid TCG state JSON: {err}"));
        }
    };

    let (player, action) = match serde_json::from_str::<TcgActionEnvelope>(action_json) {
        Ok(env) => (env.player.unwrap_or(state.active_player), env.action),
        Err(_) => match serde_json::from_str::<TcgAction>(action_json) {
            Ok(act) => (state.active_player, act),
            Err(err) => {
                return err_json(
                    "INVALID_ACTION_JSON",
                    format!("Invalid TCG action JSON: {err}"),
                );
            }
        },
    };

    match state.apply_action(player, action) {
        Ok(outcome) => ok_json(TcgApplyActionResult { state, outcome }),
        Err(err) => err_json("TCG_ACTION_REJECTED", err.to_string()),
    }
}

/// Result payload returned by `wasm_tcg_ai_choose_move`.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TcgAiMoveResult {
    pub player: usize,
    pub difficulty: AiDifficulty,
    pub action: TcgAction,
    pub evaluation: i32,
}

fn parse_ai_difficulty(raw: &str) -> Result<AiDifficulty, String> {
    match raw.trim().to_ascii_lowercase().as_str() {
        "novice" | "easy" | "beginner" => Ok(AiDifficulty::Novice),
        "chemist" | "medium" | "normal" => Ok(AiDifficulty::Chemist),
        "professor" | "hard" | "expert" => Ok(AiDifficulty::Professor),
        other => Err(format!(
            "Unknown AI difficulty '{other}'. Expected Novice, Chemist, or Professor."
        )),
    }
}

/// Choose the next deterministic TCG AI move (`Novice` / `Chemist` / `Professor`).
#[wasm_bindgen]
pub fn wasm_tcg_ai_choose_move(state_json: &str, difficulty: &str) -> String {
    let state: TcgMatchState = match serde_json::from_str(state_json) {
        Ok(s) => s,
        Err(err) => {
            return err_json("INVALID_STATE_JSON", format!("Invalid TCG state JSON: {err}"));
        }
    };

    let diff = match parse_ai_difficulty(difficulty) {
        Ok(d) => d,
        Err(msg) => return err_json("INVALID_DIFFICULTY", msg),
    };

    let player = state.active_player;
    let seed = state
        .match_id
        .wrapping_mul(0x9E37_79B9_7F4A_7C15)
        ^ u64::from(state.turn).wrapping_mul(0xBF58_476D_1CE4_E5B9)
        ^ (player as u64);

    let action = choose_tcg_ai_action(&state, player, diff, seed);
    let evaluation = evaluate_state(&state, player);

    ok_json(TcgAiMoveResult {
        player,
        difficulty: diff,
        action,
        evaluation,
    })
}

/// Payload returned by `wasm_tcg_tower_floor`.
#[derive(Debug, Clone, Serialize)]
pub struct TowerFloorPayload {
    pub floor: u8,
    pub boss: TowerFloorBoss,
    pub match_state: TcgMatchState,
    pub draft_preview: Option<[TowerDraftOption; 3]>,
}

/// Generate a deterministic Roguelike Lab Tower floor (`1..=15`) with boss metadata,
/// initialized TCG match state, and deterministic post-victory 1-of-3 relic/card draft preview.
#[wasm_bindgen]
pub fn wasm_tcg_tower_floor(floor: u8, seed: u64) -> String {
    let boss = match tower_floor_boss(floor) {
        Ok(b) => b.clone(),
        Err(err) => return err_json("INVALID_TOWER_FLOOR", err.to_string()),
    };

    let starter_deck = match resolve_preset_deck(None, 0) {
        Ok(d) => d,
        Err(msg) => return err_json("INVALID_DECK", msg),
    };

    let mut run = match LabTowerRun::start(seed, starter_deck) {
        Ok(r) => r,
        Err(err) => return err_json("TOWER_INIT_ERROR", err.to_string()),
    };
    run.current_floor = floor;

    let match_state = match run.start_floor_match("Nhà Giả Kim") {
        Ok(m) => m,
        Err(err) => return err_json("TOWER_MATCH_ERROR", err.to_string()),
    };

    let draft_preview = run.record_floor_victory().ok().flatten();

    ok_json(TowerFloorPayload {
        floor,
        boss,
        match_state,
        draft_preview,
    })
}

// ============================================================================
// MOBA 2.5D SIMULATION, A* PATHFINDING & HERO FORGE VALIDATION EXPORTS
// ============================================================================

fn parse_moba_mode(raw: &str) -> Result<MobaMode, String> {
    let norm = raw.trim().to_ascii_lowercase().replace(['-', ' '], "_");
    match norm.as_str() {
        "3v3" | "threevsthree" | "three_vs_three" => Ok(MobaMode::ThreeVsThree),
        "5v5" | "fivevsfive" | "five_vs_five" => Ok(MobaMode::FiveVsFive),
        other => Err(format!(
            "Unsupported MOBA mode '{other}'. Expected '3v3' or '5v5'."
        )),
    }
}

/// Initialize a deterministic 3v3 or 5v5 Periodic Rift MOBA match with the player's
/// chosen champion (`hero_id` or element symbol, e.g. `"hero_na_brawler"` or `"Na"`).
#[wasm_bindgen]
pub fn wasm_moba_new_match(mode: &str, hero_id: &str, seed: u64) -> String {
    let moba_mode = match parse_moba_mode(mode) {
        Ok(m) => m,
        Err(msg) => return err_json("INVALID_MOBA_MODE", msg),
    };

    let catalog = moba_heroes_catalog();
    if catalog.is_empty() {
        return err_json("EMPTY_CATALOG", "MOBA hero catalog is empty");
    }

    let trimmed = hero_id.trim();
    let chosen_hero = if trimmed.is_empty() {
        &catalog[0]
    } else {
        match catalog
            .iter()
            .find(|h| h.id.eq_ignore_ascii_case(trimmed) || h.symbol.eq_ignore_ascii_case(trimmed))
        {
            Some(h) => h,
            None => {
                return err_json(
                    "UNKNOWN_HERO",
                    format!("Unknown MOBA hero '{trimmed}'. Provide a valid hero id or element symbol."),
                );
            }
        }
    };

    let team_size = match moba_mode {
        MobaMode::ThreeVsThree => 3,
        MobaMode::FiveVsFive => 5,
    };

    let mut remaining: Vec<&'static str> = catalog
        .iter()
        .filter(|h| h.id != chosen_hero.id)
        .map(|h| h.id)
        .collect();
    let mut rng = DeterministicRng::from_seed(seed);
    rng.shuffle(&mut remaining);

    let mut blue_ids = Vec::with_capacity(team_size);
    blue_ids.push(chosen_hero.id);
    for id in remaining.iter().take(team_size.saturating_sub(1)) {
        blue_ids.push(*id);
    }

    let mut red_ids = Vec::with_capacity(team_size);
    for id in remaining
        .iter()
        .skip(team_size.saturating_sub(1))
        .take(team_size)
    {
        red_ids.push(*id);
    }
    while red_ids.len() < team_size {
        red_ids.push(catalog[red_ids.len() % catalog.len()].id);
    }

    let state = MobaMatchState::new(moba_mode, &blue_ids, &red_ids);
    ok_json(state)
}

/// Per-hero movement vector input for a single MOBA tick.
#[derive(Debug, Clone, Deserialize)]
pub struct MobaHeroMoveInput {
    pub hero_id: String,
    pub dx: f32,
    pub dy: f32,
}

/// Item purchase command inside `MobaStepInput`.
#[derive(Debug, Clone, Deserialize)]
pub struct MobaBuyItemInput {
    pub hero_id: String,
    pub item_id: String,
}

/// Frame input commands accepted by `wasm_moba_step`.
#[derive(Debug, Clone, Default, Deserialize)]
#[serde(default)]
pub struct MobaStepInput {
    pub hero_moves: Vec<MobaHeroMoveInput>,
    pub hero_id: Option<String>,
    pub move_x: Option<f32>,
    pub move_y: Option<f32>,
    pub projectiles: Vec<ProjectileSpec>,
    pub buy_items: Vec<MobaBuyItemInput>,
    pub spawn_wave: bool,
}

/// Output payload returned by `wasm_moba_step`.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MobaStepResult {
    pub state: MobaMatchState,
    pub reactions: Vec<MobaReactionEvent>,
    pub tower_shots: Vec<TowerShotEvent>,
    pub gold_popups: Vec<GoldPopupEvent>,
    pub wave_spawned: bool,
    pub warnings: Vec<String>,
}

fn apply_hero_move(state: &mut MobaMatchState, hero_id: &str, dx: f32, dy: f32, dt: f32) {
    if !dx.is_finite() || !dy.is_finite() {
        return;
    }
    let Some(hero) = state.heroes.iter_mut().find(|h| h.id == hero_id) else {
        return;
    };
    if !hero.alive || hero.stun_timer > 0.0 || hero.cc.is_immobilized() {
        return;
    }
    let len = (dx * dx + dy * dy).sqrt();
    if len <= 1e-5 {
        return;
    }
    // Preserve analog magnitude in [0..=1] while clamping oversized vectors to unit circle
    let scale = if len > 1.0 { 1.0 / len } else { 1.0 };
    let eff_speed = hero.effective_move_speed();
    let vx = dx * scale * eff_speed;
    let vy = dy * scale * eff_speed;
    let min_coord = hero.radius.max(0.0);
    let max_coord = (state.map_size - min_coord).max(min_coord);
    hero.pos = Vec2::new(
        (hero.pos.x + vx * dt).clamp(min_coord, max_coord),
        (hero.pos.y + vy * dt).clamp(min_coord, max_coord),
    );
}

/// Step the MOBA 2.5D physics, projectiles, collisions, and inter-hero chemical reactions
/// forward by `dt` seconds (designed for 60–120 FPS execution inside a Web Worker).
#[wasm_bindgen]
pub fn wasm_moba_step(state_json: &str, input_json: &str, dt: f32) -> String {
    if !dt.is_finite() || dt < 0.0 {
        return err_json(
            "INVALID_DT",
            format!("dt must be a finite non-negative number, got {dt}"),
        );
    }

    let mut state: MobaMatchState = match serde_json::from_str(state_json) {
        Ok(s) => s,
        Err(err) => {
            return err_json("INVALID_STATE_JSON", format!("Invalid MOBA state JSON: {err}"));
        }
    };

    let input: MobaStepInput = if input_json.trim().is_empty() {
        MobaStepInput::default()
    } else {
        match serde_json::from_str(input_json) {
            Ok(i) => i,
            Err(err) => {
                return err_json("INVALID_INPUT_JSON", format!("Invalid MOBA input JSON: {err}"));
            }
        }
    };

    let clamped_dt = dt.clamp(0.0, 0.5);
    let mut warnings = Vec::new();

    // Optional shorthand single-hero movement (defaults to hero 0 when hero_id omitted)
    if let (Some(mx), Some(my)) = (input.move_x, input.move_y) {
        let target_id = input
            .hero_id
            .clone()
            .or_else(|| state.heroes.first().map(|h| h.id.clone()));
        if let Some(hid) = target_id {
            apply_hero_move(&mut state, &hid, mx, my, clamped_dt);
        }
    }

    for mv in &input.hero_moves {
        apply_hero_move(&mut state, &mv.hero_id, mv.dx, mv.dy, clamped_dt);
    }

    for buy in &input.buy_items {
        let is_branching = branching_items_catalog()
            .iter()
            .any(|item| item.id == buy.item_id);
        let buy_res = if is_branching {
            state.buy_branching_item(&buy.hero_id, &buy.item_id).map(|_| ())
        } else {
            state.buy_item(&buy.hero_id, &buy.item_id)
        };
        if let Err(msg) = buy_res {
            warnings.push(msg);
        }
    }

    for spec in input.projectiles {
        if !spec.target_pos.x.is_finite()
            || !spec.target_pos.y.is_finite()
            || !spec.speed.is_finite()
            || !spec.range.is_finite()
            || !spec.radius.is_finite()
            || !spec.damage.is_finite()
        {
            warnings.push("Ignored projectile with non-finite numeric fields".to_string());
            continue;
        }
        if let Err(msg) = state.fire_projectile(spec) {
            warnings.push(msg);
        }
    }

    if input.spawn_wave {
        state.spawn_minion_wave();
    }

    let step_events = state.step_moba_match(clamped_dt);

    ok_json(MobaStepResult {
        state,
        reactions: step_events.reactions,
        tower_shots: step_events.tower_shots,
        gold_popups: step_events.gold_popups,
        wave_spawned: step_events.wave_spawned,
        warnings,
    })
}

/// Output payload returned by `wasm_moba_find_path`.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PathfindingResult {
    pub found: bool,
    pub path: Vec<GridPos>,
    pub length: usize,
}

/// Deterministic 8-directional corner-safe A* pathfinding on a serialized `NavGrid`.
/// Strictly validates grid dimensions vs `blocked.len()` before indexing so malformed
/// grids can never panic.
#[wasm_bindgen]
pub fn wasm_moba_find_path(grid_json: &str, sx: i32, sy: i32, gx: i32, gy: i32) -> String {
    let grid: NavGrid = match serde_json::from_str(grid_json) {
        Ok(g) => g,
        Err(err) => {
            return err_json("INVALID_GRID_JSON", format!("Invalid NavGrid JSON: {err}"));
        }
    };

    if grid.width <= 0 || grid.height <= 0 || grid.width > 1024 || grid.height > 1024 {
        return err_json(
            "INVALID_GRID_DIMENSIONS",
            format!(
                "NavGrid dimensions ({}x{}) must be within 1..=1024",
                grid.width, grid.height
            ),
        );
    }

    let expected_len = (grid.width as usize).saturating_mul(grid.height as usize);
    if grid.blocked.len() != expected_len {
        return err_json(
            "INVALID_GRID_DATA",
            format!(
                "NavGrid blocked array length {} does not match {}x{} ({})",
                grid.blocked.len(),
                grid.width,
                grid.height,
                expected_len
            ),
        );
    }

    let path = find_path_astar(&grid, GridPos::new(sx, sy), GridPos::new(gx, gy));
    let found = path.is_some();
    let points = path.unwrap_or_default();
    let length = points.len();

    ok_json(PathfindingResult {
        found,
        path: points,
        length,
    })
}

/// Validation result payload returned by `wasm_validate_hero_forge`.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HeroForgeValidationResult {
    pub valid: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error_code: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error_message: Option<String>,
}

fn hero_forge_error_code(err: &HeroForgeError) -> &'static str {
    match err {
        HeroForgeError::InvalidName => "INVALID_NAME",
        HeroForgeError::UnsafeContent => "UNSAFE_CONTENT",
        HeroForgeError::UnknownElement(_) => "UNKNOWN_ELEMENT",
        HeroForgeError::StatOutOfBounds { .. } => "STAT_OUT_OF_BOUNDS",
        HeroForgeError::PowerBudgetExceeded { .. } => "POWER_BUDGET_EXCEEDED",
    }
}

/// Validate a custom/AI-generated Hero Forge blueprint JSON against strict stat bounds,
/// real periodic element check, power budget cap, and XSS/script safety rules.
#[wasm_bindgen]
pub fn wasm_validate_hero_forge(blueprint_json: &str) -> String {
    let bp: HeroForgeBlueprint = match serde_json::from_str(blueprint_json) {
        Ok(b) => b,
        Err(err) => {
            return err_json(
                "INVALID_BLUEPRINT_JSON",
                format!("Invalid HeroForgeBlueprint JSON: {err}"),
            );
        }
    };

    match validate_hero_forge_blueprint(&bp) {
        Ok(()) => ok_json(HeroForgeValidationResult {
            valid: true,
            error_code: None,
            error_message: None,
        }),
        Err(err) => ok_json(HeroForgeValidationResult {
            valid: false,
            error_code: Some(hero_forge_error_code(&err).to_string()),
            error_message: Some(err.to_string()),
        }),
    }
}

// ============================================================================
// PROCEDURAL 60–120 FPS VFX KINEMATICS (LIVING AVATAR FRAMES)
// ============================================================================

/// Single articulated vertebra of the Living Dragon Avatar Frame spine.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct DragonSpineSegment {
    pub index: usize,
    pub t: f32,
    pub x: f32,
    pub y: f32,
    pub angle: f32,
    pub width: f32,
    pub glow: f32,
    pub left_x: f32,
    pub left_y: f32,
    pub right_x: f32,
    pub right_y: f32,
}

/// Complete computed frame for the Living Dragon Spine procedural animation.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct DragonSpineFrame {
    pub time_sec: f32,
    pub cx: f32,
    pub cy: f32,
    pub radius: f32,
    pub head_angle: f32,
    pub segments: Vec<DragonSpineSegment>,
}

/// Compute multi-segment serpentine spine kinematics (centerline, heading angle,
/// tapered ribcage widths, left/right rib endpoints, and plasma glow pulse) for
/// the Living Dragon Avatar Frame at 60–120 FPS.
#[wasm_bindgen]
pub fn wasm_vfx_dragon_spine(
    time_sec: f32,
    cx: f32,
    cy: f32,
    radius: f32,
    segments: usize,
) -> String {
    if !time_sec.is_finite() || !cx.is_finite() || !cy.is_finite() || !radius.is_finite() {
        return err_json(
            "INVALID_VFX_PARAMS",
            "VFX parameters (time_sec, cx, cy, radius) must be finite numbers",
        );
    }
    if radius <= 0.0 {
        return err_json("INVALID_VFX_PARAMS", "radius must be strictly positive");
    }

    let r_base = radius.clamp(4.0, 4096.0);
    let count = segments.min(128);
    let head_angle = time_sec * 1.15;

    if count == 0 {
        return ok_json(DragonSpineFrame {
            time_sec,
            cx,
            cy,
            radius: r_base,
            head_angle,
            segments: Vec::new(),
        });
    }

    let arc_span = 1.45 * PI;
    let denom = (count.saturating_sub(1)).max(1) as f32;

    // Pass 1: Compute articulated centerline coordinates along the undulating coil
    let mut positions: Vec<(f32, f32, f32)> = Vec::with_capacity(count);
    for i in 0..count {
        let t = (i as f32) / denom;
        let theta = head_angle - t * arc_span;
        let wave = (time_sec * 5.2 - t * 9.5).sin();
        let envelope = 0.045 + 0.085 * t * (1.0 - 0.35 * t);
        let shimmer = (time_sec * 8.5 - t * 14.0).cos() * 0.012;
        let r_i = r_base * (1.0 + wave * envelope + shimmer);
        let x = cx + r_i * theta.cos();
        let y = cy + r_i * theta.sin();
        positions.push((x, y, t));
    }

    // Pass 2: Derive tangent heading, tapered dragon silhouette width, and rib endpoints
    let mut out = Vec::with_capacity(count);
    for i in 0..count {
        let (x, y, t) = positions[i];
        let angle = if count == 1 {
            head_angle + PI * 0.5
        } else if i == 0 {
            let (nx, ny, _) = positions[1];
            (y - ny).atan2(x - nx)
        } else {
            let (px, py, _) = positions[i - 1];
            (py - y).atan2(px - x)
        };

        let width_factor = if i == 0 {
            0.145
        } else if t < 0.12 {
            0.095 + 0.03 * (t / 0.12)
        } else {
            let tail_t = ((t - 0.12) / 0.88).clamp(0.0, 1.0);
            0.125 * (1.0 - tail_t * tail_t * 0.82)
        };
        let width = r_base * width_factor;
        let half_w = width * 0.5;

        let perp = angle + PI * 0.5;
        let pc = perp.cos();
        let ps = perp.sin();
        let glow = 0.55 + 0.45 * (time_sec * 3.8 - t * 6.0).sin().abs();

        out.push(DragonSpineSegment {
            index: i,
            t,
            x,
            y,
            angle,
            width,
            glow,
            left_x: x + pc * half_w,
            left_y: y + ps * half_w,
            right_x: x - pc * half_w,
            right_y: y - ps * half_w,
        });
    }

    ok_json(DragonSpineFrame {
        time_sec,
        cx,
        cy,
        radius: r_base,
        head_angle,
        segments: out,
    })
}

/// Orbital shell ellipse metadata for Canvas/SVG path rendering.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct ElectronOrbitShell {
    pub shell_index: u8,
    pub rx: f32,
    pub ry: f32,
    pub rotation: f32,
    pub electron_count: u8,
}

/// Single 3D-projected electron particle orbiting an avatar frame or atomic core.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct ElectronParticle {
    pub shell_index: u8,
    pub electron_index: u8,
    pub x: f32,
    pub y: f32,
    /// Normalized depth in `[-1.0, 1.0]` (`> 0` is in front of the avatar, `< 0` behind).
    pub z: f32,
    pub depth_scale: f32,
    pub alpha: f32,
    pub speed_rad_sec: f32,
}

/// Complete computed frame for the Living Electron Orbit Avatar Frame animation.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct ElectronOrbitsFrame {
    pub time_sec: f32,
    pub cx: f32,
    pub cy: f32,
    pub radius: f32,
    pub shells: Vec<ElectronOrbitShell>,
    pub electrons: Vec<ElectronParticle>,
}

/// Compute 3D-projected Bohr/Quantum electron orbit paths and particle coordinates
/// across `1..=7` shells at 60–120 FPS.
#[wasm_bindgen]
pub fn wasm_vfx_electron_orbits(
    time_sec: f32,
    cx: f32,
    cy: f32,
    radius: f32,
    shells: u8,
) -> String {
    if !time_sec.is_finite() || !cx.is_finite() || !cy.is_finite() || !radius.is_finite() {
        return err_json(
            "INVALID_VFX_PARAMS",
            "VFX parameters (time_sec, cx, cy, radius) must be finite numbers",
        );
    }
    if radius <= 0.0 {
        return err_json("INVALID_VFX_PARAMS", "radius must be strictly positive");
    }

    let r_base = radius.clamp(4.0, 4096.0);
    let shell_count = shells.min(7);
    const ELECTRONS_PER_SHELL: [u8; 7] = [2, 4, 6, 8, 8, 10, 12];

    let mut shell_defs = Vec::with_capacity(usize::from(shell_count));
    let mut particles = Vec::new();

    for s in 0..shell_count {
        let sf = f32::from(s);
        let shell_radius = r_base * (0.94 + sf * 0.14);
        let tilt_x = 0.48 + (sf * 0.27) % 0.55; // inclination controlling ellipse foreshortening
        let precession = time_sec * (0.24 / (1.0 + sf * 0.45));
        let rotation = (sf * PI / f32::from(shell_count.max(1))) + precession;
        let rx = shell_radius;
        let ry = shell_radius * tilt_x.cos().abs().max(0.28);
        let e_count = ELECTRONS_PER_SHELL[usize::from(s)];

        shell_defs.push(ElectronOrbitShell {
            shell_index: s + 1,
            rx,
            ry,
            rotation,
            electron_count: e_count,
        });

        let dir = if s % 2 == 0 { 1.0 } else { -1.0 };
        let omega = dir * (2.6 / (1.0 + sf * 0.32));
        let rot_c = rotation.cos();
        let rot_s = rotation.sin();
        let sin_tilt = tilt_x.sin();

        for e in 0..e_count {
            let phase = time_sec * omega + (f32::from(e) * TAU / f32::from(e_count));
            let local_x = rx * phase.cos();
            let local_y = ry * phase.sin();
            let x = cx + local_x * rot_c - local_y * rot_s;
            let y = cy + local_x * rot_s + local_y * rot_c;
            let z = (phase.sin() * sin_tilt).clamp(-1.0, 1.0);
            let depth_norm = (z + 1.0) * 0.5;
            let depth_scale = 0.72 + 0.36 * depth_norm;
            let alpha = 0.40 + 0.60 * depth_norm;

            particles.push(ElectronParticle {
                shell_index: s + 1,
                electron_index: e,
                x,
                y,
                z,
                depth_scale,
                alpha,
                speed_rad_sec: omega,
            });
        }
    }

    ok_json(ElectronOrbitsFrame {
        time_sec,
        cx,
        cy,
        radius: r_base,
        shells: shell_defs,
        electrons: particles,
    })
}

// ============================================================================
// v4.5 YU-GI-OH! OFFICIAL-LOGIC DUEL ENGINE EXPORTS (`duel::*`)
// ============================================================================

/// Configuration JSON accepted by `wasm_duel_new_match`.
#[derive(Debug, Clone, Deserialize)]
#[serde(default)]
pub struct DuelNewMatchConfig {
    pub duel_id: u64,
    pub mode: String,
    pub seed: u64,
    pub auto_skip_empty_phases: bool,
    pub player0_name: String,
    pub player1_name: String,
    pub player0_deck_id: Option<String>,
    pub player1_deck_id: Option<String>,
    pub player0_main_deck: Option<Vec<String>>,
    pub player0_extra_deck: Option<Vec<String>>,
    pub player1_main_deck: Option<Vec<String>>,
    pub player1_extra_deck: Option<Vec<String>>,
}

impl Default for DuelNewMatchConfig {
    fn default() -> Self {
        Self {
            duel_id: 1,
            mode: "Standard".to_string(),
            seed: 42,
            auto_skip_empty_phases: true,
            player0_name: "Nhà Giả Kim".to_string(),
            player1_name: "AI Đấu Bài".to_string(),
            player0_deck_id: None,
            player1_deck_id: None,
            player0_main_deck: None,
            player0_extra_deck: None,
            player1_main_deck: None,
            player1_extra_deck: None,
        }
    }
}

fn parse_duel_mode(raw: &str) -> Result<DuelMode, String> {
    let norm = raw.trim().to_ascii_lowercase().replace(['-', ' '], "_");
    match norm.as_str() {
        "" | "standard" | "master" | "8000" => Ok(DuelMode::Standard),
        "speed" | "speedduel" | "speed_duel" | "blitz" | "4000" => Ok(DuelMode::SpeedDuel),
        other => Err(format!(
            "Unsupported Duel mode '{other}'. Expected Standard or SpeedDuel."
        )),
    }
}

fn resolve_duel_starter_deck(
    deck_id: Option<&str>,
    mode: DuelMode,
    fallback_idx: usize,
) -> Result<(Vec<String>, Vec<String>), String> {
    let decks = duel_starter_decks();
    if let Some(id) = deck_id {
        let needle = id.trim();
        if !needle.is_empty() {
            return decks
                .iter()
                .find(|d| d.id.eq_ignore_ascii_case(needle))
                .map(|d| (d.main_deck.clone(), d.extra_deck.clone()))
                .ok_or_else(|| format!("Unknown duel starter deck id '{needle}'"));
        }
    }
    let matching: Vec<_> = decks.iter().filter(|d| d.mode == mode).collect();
    if !matching.is_empty() {
        let chosen = matching[fallback_idx % matching.len()];
        return Ok((chosen.main_deck.clone(), chosen.extra_deck.clone()));
    }
    decks
        .first()
        .map(|d| (d.main_deck.clone(), d.extra_deck.clone()))
        .ok_or_else(|| "No duel starter decks available".to_string())
}

/// Return ready-to-play Yu-Gi-Oh! starter decks (Standard 40+10 and SpeedDuel 20+6).
#[wasm_bindgen]
pub fn wasm_duel_starter_decks() -> String {
    ok_json(duel_starter_decks())
}

/// Return special Yu-Gi-Oh! Synchro, Xyz, Synthesis Spell, and Counter Trap profiles.
#[wasm_bindgen]
pub fn wasm_duel_special_cards() -> String {
    ok_json(special_duel_card_profiles())
}

/// Look up the derived Yu-Gi-Oh! card combat & rules profile for any card ID.
#[wasm_bindgen]
pub fn wasm_duel_card_profile(card_id: &str) -> String {
    match duel_card_profile(card_id.trim()) {
        Some(profile) => ok_json(profile),
        None => err_json("UNKNOWN_CARD", format!("Unknown duel card '{}'", card_id.trim())),
    }
}

/// Create a new deterministic Yu-Gi-Oh! Official-Logic Duel (`Standard` 8000 LP 5+5+1 or `SpeedDuel` 4000 LP 3+3+1).
#[wasm_bindgen]
pub fn wasm_duel_new_match(config_json: &str) -> String {
    let cfg: DuelNewMatchConfig = if config_json.trim().is_empty() {
        DuelNewMatchConfig::default()
    } else {
        match serde_json::from_str(config_json) {
            Ok(c) => c,
            Err(err) => {
                return err_json(
                    "INVALID_CONFIG_JSON",
                    format!("Invalid Duel config JSON: {err}"),
                );
            }
        }
    };

    let mode = match parse_duel_mode(&cfg.mode) {
        Ok(m) => m,
        Err(msg) => return err_json("INVALID_DUEL_MODE", msg),
    };

    let (p0_main, p0_extra) = match cfg.player0_main_deck {
        Some(main) => (main, cfg.player0_extra_deck.unwrap_or_default()),
        None => match resolve_duel_starter_deck(cfg.player0_deck_id.as_deref(), mode, 0) {
            Ok((m, e)) => (m, cfg.player0_extra_deck.unwrap_or(e)),
            Err(msg) => return err_json("INVALID_DECK", msg),
        },
    };

    let (p1_main, p1_extra) = match cfg.player1_main_deck {
        Some(main) => (main, cfg.player1_extra_deck.unwrap_or_default()),
        None => match resolve_duel_starter_deck(cfg.player1_deck_id.as_deref(), mode, 1) {
            Ok((m, e)) => (m, cfg.player1_extra_deck.unwrap_or(e)),
            Err(msg) => return err_json("INVALID_DECK", msg),
        },
    };

    match DuelState::new(
        cfg.duel_id,
        mode,
        cfg.seed,
        cfg.auto_skip_empty_phases,
        cfg.player0_name,
        p0_main,
        p0_extra,
        cfg.player1_name,
        p1_main,
        p1_extra,
    ) {
        Ok(state) => ok_json(state),
        Err(err) => err_json("DUEL_NEW_MATCH_ERROR", err.to_string()),
    }
}

/// Optional wrapper permitting explicit `player` index alongside a `DuelAction`.
#[derive(Debug, Clone, Deserialize)]
struct DuelActionEnvelope {
    pub player: Option<usize>,
    pub action: DuelAction,
}

/// Output payload returned by `wasm_duel_apply_action`.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DuelApplyActionResult {
    pub state: DuelState,
    pub outcome: DuelActionOutcome,
}

/// Apply a validated Yu-Gi-Oh! `DuelAction` to a serialized `DuelState`.
/// Accepts either `{ "player": 0, "action": <DuelAction> }` or a bare `<DuelAction>` JSON
/// (defaulting `player` to `chain_priority_player.unwrap_or(active_player)`).
#[wasm_bindgen]
pub fn wasm_duel_apply_action(state_json: &str, action_json: &str) -> String {
    let mut state: DuelState = match serde_json::from_str(state_json) {
        Ok(s) => s,
        Err(err) => {
            return err_json(
                "INVALID_STATE_JSON",
                format!("Invalid Duel state JSON: {err}"),
            );
        }
    };

    let default_actor = state.chain_priority_player.unwrap_or(state.active_player);
    let (player, action) = match serde_json::from_str::<DuelActionEnvelope>(action_json) {
        Ok(env) => (env.player.unwrap_or(default_actor), env.action),
        Err(_) => match serde_json::from_str::<DuelAction>(action_json) {
            Ok(act) => (default_actor, act),
            Err(err) => {
                return err_json(
                    "INVALID_ACTION_JSON",
                    format!("Invalid Duel action JSON: {err}"),
                );
            }
        },
    };

    match state.apply_action(player, action) {
        Ok(outcome) => ok_json(DuelApplyActionResult { state, outcome }),
        Err(err) => err_json("DUEL_ACTION_REJECTED", err.to_string()),
    }
}

/// Legal actions & Smart Chain response payload returned by `wasm_duel_legal_actions`.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DuelLegalActionsResult {
    pub player: usize,
    pub in_chain: bool,
    pub has_chain_responses: bool,
    pub actions: Vec<LegalActionHint>,
    pub chain_responses: Vec<LegalActionHint>,
}

/// Compute categorized legal action highlights (`SummonBlue`, `ActivateGold`, `AttackRed`, `PhaseNeutral`)
/// plus Smart Chain responses for `player` (`0` or `1`).
#[wasm_bindgen]
pub fn wasm_duel_legal_actions(state_json: &str, player: usize) -> String {
    if player > 1 {
        return err_json(
            "INVALID_PLAYER",
            format!("Invalid duel player index {player} (expected 0 or 1)"),
        );
    }
    let state: DuelState = match serde_json::from_str(state_json) {
        Ok(s) => s,
        Err(err) => {
            return err_json(
                "INVALID_STATE_JSON",
                format!("Invalid Duel state JSON: {err}"),
            );
        }
    };

    let actions = state.compute_legal_actions(player);
    let chain_responses = state.compute_legal_chain_responses(player);
    let in_chain = !state.chain_stack.is_empty();
    let has_chain_responses = !chain_responses.is_empty();

    ok_json(DuelLegalActionsResult {
        player,
        in_chain,
        has_chain_responses,
        actions,
        chain_responses,
    })
}

/// AI move payload returned by `wasm_duel_ai_choose`.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DuelAiChooseResult {
    pub player: usize,
    pub difficulty: AiDifficulty,
    pub action: DuelAction,
}

/// Choose the next deterministic legal Yu-Gi-Oh! AI move (`Novice` / `Chemist` / `Professor`).
#[wasm_bindgen]
pub fn wasm_duel_ai_choose(state_json: &str, difficulty: &str) -> String {
    let state: DuelState = match serde_json::from_str(state_json) {
        Ok(s) => s,
        Err(err) => {
            return err_json(
                "INVALID_STATE_JSON",
                format!("Invalid Duel state JSON: {err}"),
            );
        }
    };

    let diff = match parse_ai_difficulty(difficulty) {
        Ok(d) => d,
        Err(msg) => return err_json("INVALID_DIFFICULTY", msg),
    };

    let player = state.chain_priority_player.unwrap_or(state.active_player);
    let seed = state
        .duel_id
        .wrapping_mul(0x9E37_79B9_7F4A_7C15)
        ^ u64::from(state.turn).wrapping_mul(0xBF58_476D_1CE4_E5B9)
        ^ (player as u64)
        ^ (state.chain_stack.len() as u64);

    let action = choose_duel_ai_action(&state, player, diff, seed);

    ok_json(DuelAiChooseResult {
        player,
        difficulty: diff,
        action,
    })
}

// ============================================================================
// v4.5 CROSS-MODE UNIFIED VAULT & CARD-TO-MOBA SKILL FORGE (`synergy::*`)
// ============================================================================

fn parse_skill_slot(raw: &str) -> Result<SkillSlot, String> {
    match raw.trim().to_ascii_uppercase().as_str() {
        "Q" | "0" => Ok(SkillSlot::Q),
        "W" | "1" => Ok(SkillSlot::W),
        "E" | "2" => Ok(SkillSlot::E),
        "R" | "3" => Ok(SkillSlot::R),
        other => Err(format!(
            "Invalid skill slot '{other}'. Expected Q, W, E, or R."
        )),
    }
}

fn parse_owned_cards_json(owned_cards_json: &str) -> Result<Vec<String>, String> {
    let trimmed = owned_cards_json.trim();
    if trimmed.is_empty() {
        return Ok(Vec::new());
    }
    serde_json::from_str::<Vec<String>>(trimmed)
        .map_err(|err| format!("Invalid owned_cards JSON array: {err}"))
}

fn skill_forge_error_code(err: &SkillForgeError) -> &'static str {
    match err {
        SkillForgeError::UnknownCard(_) => "UNKNOWN_CARD",
        SkillForgeError::CardNotForgeable(_) => "CARD_NOT_FORGEABLE",
        SkillForgeError::CardNotOwned(_) => "CARD_NOT_OWNED",
        SkillForgeError::UnknownHeroOrElement(_) => "UNKNOWN_HERO_OR_ELEMENT",
        SkillForgeError::IncompatibleElement { .. } => "INCOMPATIBLE_ELEMENT",
        SkillForgeError::DuplicateCardInLoadout(_) => "DUPLICATE_CARD_IN_LOADOUT",
        SkillForgeError::PowerBudgetExceeded { .. } => "POWER_BUDGET_EXCEEDED",
        SkillForgeError::TooManySavedLoadouts => "TOO_MANY_SAVED_LOADOUTS",
    }
}

/// Return all 12 strictly unique default MOBA Champion Kits (1 Passive + Q/W/E/R each).
#[wasm_bindgen]
pub fn wasm_synergy_hero_kits() -> String {
    ok_json(hero_unique_kits())
}

/// Return all 117 unique Card-to-MOBA Skill Blueprints across Spells, Traps, Fields, and Fusions.
#[wasm_bindgen]
pub fn wasm_synergy_skill_blueprints() -> String {
    ok_json(skill_blueprints_catalog())
}

/// Return the Shared Element Mastery Lv.1–10 cross-mode unlock table.
#[wasm_bindgen]
pub fn wasm_synergy_mastery_table() -> String {
    ok_json(mastery_rewards_table())
}

/// Compute all MOBA Hero IDs automatically unlocked from a player's owned Element cards JSON array.
#[wasm_bindgen]
pub fn wasm_synergy_unlocked_heroes(owned_cards_json: &str) -> String {
    let owned_cards = match parse_owned_cards_json(owned_cards_json) {
        Ok(c) => c,
        Err(msg) => return err_json("INVALID_OWNED_CARDS_JSON", msg),
    };
    ok_json(unlocked_heroes_from_cards(&owned_cards))
}

/// List all chemically compatible, player-owned cards forgeable into MOBA skills for `hero_element`.
#[wasm_bindgen]
pub fn wasm_synergy_compatible_cards(hero_element: &str, owned_cards_json: &str) -> String {
    let owned_cards = match parse_owned_cards_json(owned_cards_json) {
        Ok(c) => c,
        Err(msg) => return err_json("INVALID_OWNED_CARDS_JSON", msg),
    };
    ok_json(list_compatible_skill_cards(hero_element.trim(), &owned_cards))
}

/// Compile a player-owned TCG card into a Balance-Guarded MOBA skill for `slot` (`Q`/`W`/`E`/`R`).
#[wasm_bindgen]
pub fn wasm_synergy_compile_skill(
    hero_element: &str,
    slot: &str,
    card_id: &str,
    owned_cards_json: &str,
) -> String {
    let parsed_slot = match parse_skill_slot(slot) {
        Ok(s) => s,
        Err(msg) => return err_json("INVALID_SKILL_SLOT", msg),
    };
    let owned_cards = match parse_owned_cards_json(owned_cards_json) {
        Ok(c) => c,
        Err(msg) => return err_json("INVALID_OWNED_CARDS_JSON", msg),
    };
    match compile_card_to_moba_skill(hero_element.trim(), parsed_slot, card_id.trim(), &owned_cards)
    {
        Ok(compiled) => ok_json(compiled),
        Err(err) => err_json(skill_forge_error_code(&err), err.to_string()),
    }
}

/// Validation result payload returned by `wasm_synergy_validate_loadout`.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SkillLoadoutValidationResult {
    pub valid: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error_code: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error_message: Option<String>,
}

/// Strictly validate a custom Hero `CompiledSkillLoadout` JSON against ownership,
/// chemical compatibility, duplicate-card rules, and Balance Guard slot Power Budgets.
#[wasm_bindgen]
pub fn wasm_synergy_validate_loadout(
    hero_id: &str,
    loadout_json: &str,
    owned_cards_json: &str,
) -> String {
    let loadout: CompiledSkillLoadout = match serde_json::from_str(loadout_json) {
        Ok(l) => l,
        Err(err) => {
            return err_json(
                "INVALID_LOADOUT_JSON",
                format!("Invalid CompiledSkillLoadout JSON: {err}"),
            );
        }
    };
    let owned_cards = match parse_owned_cards_json(owned_cards_json) {
        Ok(c) => c,
        Err(msg) => return err_json("INVALID_OWNED_CARDS_JSON", msg),
    };

    match validate_skill_loadout(hero_id.trim(), &loadout, &owned_cards) {
        Ok(()) => ok_json(SkillLoadoutValidationResult {
            valid: true,
            error_code: None,
            error_message: None,
        }),
        Err(err) => ok_json(SkillLoadoutValidationResult {
            valid: false,
            error_code: Some(skill_forge_error_code(&err).to_string()),
            error_message: Some(err.to_string()),
        }),
    }
}

// ============================================================================
// v4.5 PRO MOBA 2.5D LOADOUT, SKILL CAST, QUICK-BUY & SUMMONER SPELL EXPORTS
// ============================================================================

/// Optional wrapper permitting explicit `owned_cards` alongside a `CompiledSkillLoadout`.
#[derive(Debug, Clone, Deserialize)]
struct MobaEquipLoadoutEnvelope {
    pub loadout: CompiledSkillLoadout,
    #[serde(default)]
    pub owned_cards: Option<Vec<String>>,
}

/// Mount a Card-Forged `CompiledSkillLoadout` onto `hero_id` inside a serialized `MobaMatchState`.
/// Accepts either `{ "loadout": <CompiledSkillLoadout>, "owned_cards": [...] }` or a bare
/// `<CompiledSkillLoadout>` (for offline sandbox testing where loadout cards are assumed owned).
#[wasm_bindgen]
pub fn wasm_moba_equip_loadout(state_json: &str, hero_id: &str, loadout_json: &str) -> String {
    let mut state: MobaMatchState = match serde_json::from_str(state_json) {
        Ok(s) => s,
        Err(err) => {
            return err_json("INVALID_STATE_JSON", format!("Invalid MOBA state JSON: {err}"));
        }
    };

    let (loadout, owned_cards) =
        match serde_json::from_str::<MobaEquipLoadoutEnvelope>(loadout_json) {
            Ok(env) => {
                let cards = env.owned_cards.unwrap_or_else(|| {
                    [SkillSlot::Q, SkillSlot::W, SkillSlot::E, SkillSlot::R]
                        .iter()
                        .filter_map(|&slot| env.loadout.slot_skill(slot).map(|s| s.card_id.clone()))
                        .collect()
                });
                (env.loadout, cards)
            }
            Err(_) => match serde_json::from_str::<CompiledSkillLoadout>(loadout_json) {
                Ok(l) => {
                    let cards: Vec<String> = [SkillSlot::Q, SkillSlot::W, SkillSlot::E, SkillSlot::R]
                        .iter()
                        .filter_map(|&slot| l.slot_skill(slot).map(|s| s.card_id.clone()))
                        .collect();
                    (l, cards)
                }
                Err(err) => {
                    return err_json(
                        "INVALID_LOADOUT_JSON",
                        format!("Invalid CompiledSkillLoadout JSON: {err}"),
                    );
                }
            },
        };

    match state.equip_hero_skill_loadout(hero_id.trim(), loadout, &owned_cards) {
        Ok(()) => ok_json(state),
        Err(msg) => err_json("MOBA_EQUIP_LOADOUT_ERROR", msg),
    }
}

/// Output payload returned by `wasm_moba_cast_forged_skill`.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MobaCastForgedSkillPayload {
    pub state: MobaMatchState,
    pub result: ForgedSkillCastResult,
}

/// Cast a mounted Card-Forged Q/W/E/R skill toward `(tx, ty)` inside MOBA 2.5D.
#[wasm_bindgen]
pub fn wasm_moba_cast_forged_skill(
    state_json: &str,
    hero_id: &str,
    slot: &str,
    tx: f32,
    ty: f32,
) -> String {
    if !tx.is_finite() || !ty.is_finite() {
        return err_json(
            "INVALID_COORDINATES",
            "Target coordinates (tx, ty) must be finite numbers",
        );
    }
    let parsed_slot = match parse_skill_slot(slot) {
        Ok(s) => s,
        Err(msg) => return err_json("INVALID_SKILL_SLOT", msg),
    };
    let mut state: MobaMatchState = match serde_json::from_str(state_json) {
        Ok(s) => s,
        Err(err) => {
            return err_json("INVALID_STATE_JSON", format!("Invalid MOBA state JSON: {err}"));
        }
    };

    match state.cast_forged_skill(hero_id.trim(), parsed_slot, Vec2::new(tx, ty)) {
        Ok(result) => ok_json(MobaCastForgedSkillPayload { state, result }),
        Err(msg) => err_json("MOBA_CAST_SKILL_ERROR", msg),
    }
}

/// Compute top-4 1-Tap Quick-Buy branching item recommendations for `hero_id`.
#[wasm_bindgen]
pub fn wasm_moba_quick_buy(state_json: &str, hero_id: &str) -> String {
    let state: MobaMatchState = match serde_json::from_str(state_json) {
        Ok(s) => s,
        Err(err) => {
            return err_json("INVALID_STATE_JSON", format!("Invalid MOBA state JSON: {err}"));
        }
    };
    let options = state.quick_buy_recommendations(hero_id.trim());
    ok_json(options)
}

/// Output payload returned by `wasm_moba_buy_item`.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MobaBuyItemPayload {
    pub state: MobaMatchState,
    pub item_id: String,
    pub gold_spent: u32,
}

/// Purchase a Chemical Item (supports both Tier 1->2->3 Branching Items with component
/// upgrade discounts AND legacy 11 core MOBA items) for `hero_id`.
#[wasm_bindgen]
pub fn wasm_moba_buy_item(state_json: &str, hero_id: &str, item_id: &str) -> String {
    let mut state: MobaMatchState = match serde_json::from_str(state_json) {
        Ok(s) => s,
        Err(err) => {
            return err_json("INVALID_STATE_JSON", format!("Invalid MOBA state JSON: {err}"));
        }
    };

    let hid = hero_id.trim();
    let iid = item_id.trim();
    let is_branching = branching_items_catalog().iter().any(|i| i.id == iid);

    if is_branching {
        match state.buy_branching_item(hid, iid) {
            Ok(gold_spent) => ok_json(MobaBuyItemPayload {
                state,
                item_id: iid.to_string(),
                gold_spent,
            }),
            Err(msg) => err_json("MOBA_BUY_ITEM_ERROR", msg),
        }
    } else {
        let legacy_cost = moba_items_catalog()
            .iter()
            .find(|i| i.id == iid)
            .map_or(0, |i| i.cost);
        match state.buy_item(hid, iid) {
            Ok(()) => ok_json(MobaBuyItemPayload {
                state,
                item_id: iid.to_string(),
                gold_spent: legacy_cost,
            }),
            Err(msg) => err_json("MOBA_BUY_ITEM_ERROR", msg),
        }
    }
}

fn parse_summoner_spell(raw: &str) -> Result<SummonerSpell, String> {
    match raw.trim().to_ascii_lowercase().as_str() {
        "flash" | "toc_bien" => Ok(SummonerSpell::Flash),
        "heal" | "hoi_mau" => Ok(SummonerSpell::Heal),
        "cleanse" | "thanh_tay" => Ok(SummonerSpell::Cleanse),
        "smite" | "trung_tri" | "trung_phat" => Ok(SummonerSpell::Smite),
        "ignite" | "thieu_dot" => Ok(SummonerSpell::Ignite),
        other => Err(format!(
            "Unknown Summoner Spell '{other}'. Expected Flash, Heal, Cleanse, Smite, or Ignite."
        )),
    }
}

fn resolve_nearest_summoner_target(
    state: &MobaMatchState,
    hero_id: &str,
    spell: SummonerSpell,
    target_pos: Vec2,
) -> Option<String> {
    let caster_team = state
        .heroes
        .iter()
        .find(|h| h.id == hero_id)
        .map(|h| h.team)?;
    match spell {
        SummonerSpell::Smite => {
            let best_camp = state
                .jungle_camps
                .iter()
                .filter(|c| c.alive)
                .min_by(|a, b| {
                    a.pos
                        .distance_sq(target_pos)
                        .total_cmp(&b.pos.distance_sq(target_pos))
                })
                .map(|c| (c.id.clone(), c.pos.distance_sq(target_pos)));
            let best_minion = state
                .minions
                .iter()
                .filter(|m| m.team != caster_team && m.hp > 0.0)
                .min_by(|a, b| {
                    a.pos
                        .distance_sq(target_pos)
                        .total_cmp(&b.pos.distance_sq(target_pos))
                })
                .map(|m| (m.id.to_string(), m.pos.distance_sq(target_pos)));
            match (best_camp, best_minion) {
                (Some((cid, cd)), Some((mid, md))) => Some(if cd <= md { cid } else { mid }),
                (Some((cid, _)), None) => Some(cid),
                (None, Some((mid, _))) => Some(mid),
                (None, None) => None,
            }
        }
        SummonerSpell::Ignite => state
            .heroes
            .iter()
            .filter(|h| h.alive && h.team != caster_team)
            .min_by(|a, b| {
                a.pos
                    .distance_sq(target_pos)
                    .total_cmp(&b.pos.distance_sq(target_pos))
            })
            .map(|h| h.id.clone()),
        _ => None,
    }
}

/// Output payload returned by `wasm_moba_cast_summoner`.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MobaCastSummonerPayload {
    pub state: MobaMatchState,
    pub result: SummonerCastResult,
}

/// Cast a MOBA Summoner Spell (`Flash`, `Heal`, `Cleanse`, `Smite`, `Ignite`) toward `(tx, ty)`.
/// For targeted spells (`Smite`, `Ignite`), automatically selects the closest valid target to `(tx, ty)`.
#[wasm_bindgen]
pub fn wasm_moba_cast_summoner(
    state_json: &str,
    hero_id: &str,
    spell: &str,
    tx: f32,
    ty: f32,
) -> String {
    if !tx.is_finite() || !ty.is_finite() {
        return err_json(
            "INVALID_COORDINATES",
            "Target coordinates (tx, ty) must be finite numbers",
        );
    }
    let parsed_spell = match parse_summoner_spell(spell) {
        Ok(s) => s,
        Err(msg) => return err_json("INVALID_SUMMONER_SPELL", msg),
    };
    let mut state: MobaMatchState = match serde_json::from_str(state_json) {
        Ok(s) => s,
        Err(err) => {
            return err_json("INVALID_STATE_JSON", format!("Invalid MOBA state JSON: {err}"));
        }
    };

    let hid = hero_id.trim();
    let target_pos = Vec2::new(tx, ty);
    let target_id = resolve_nearest_summoner_target(&state, hid, parsed_spell, target_pos);

    match state.cast_summoner_spell(hid, parsed_spell, target_pos, target_id.as_deref()) {
        Ok(result) => ok_json(MobaCastSummonerPayload { state, result }),
        Err(msg) => err_json("MOBA_CAST_SUMMONER_ERROR", msg),
    }
}

// ============================================================================
// UNIT TESTS — VALID & MALFORMED INPUT COVERAGE (ZERO PANICS)
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::Value;

    fn parse(raw: &str) -> Value {
        serde_json::from_str(raw).expect("WASM export must always return valid JSON")
    }

    #[test]
    fn catalog_exports_return_complete_inventories() {
        let summary = parse(&wasm_catalog_summary());
        assert_eq!(summary["ok"], true);
        assert_eq!(summary["data"]["elements_count"], 118);
        assert!(summary["data"]["cards_count"].as_u64().unwrap() >= 235);
        assert!(summary["data"]["reactions_count"].as_u64().unwrap() >= 178);

        let elems = parse(&wasm_get_all_elements());
        assert_eq!(elems["ok"], true);
        assert_eq!(elems["data"].as_array().unwrap().len(), 118);

        let cards = parse(&wasm_get_all_cards());
        assert_eq!(cards["ok"], true);
        assert!(cards["data"].as_array().unwrap().len() >= 235);

        let rx = parse(&wasm_get_all_reactions());
        assert_eq!(rx["ok"], true);
        assert!(rx["data"].as_array().unwrap().len() >= 178);

        let shop = parse(&wasm_get_shop_catalog());
        assert_eq!(shop["ok"], true);
        assert!(shop["data"].as_array().unwrap().len() >= 20);

        let decks = parse(&wasm_get_preset_decks());
        assert_eq!(decks["ok"], true);
        assert_eq!(decks["data"].as_array().unwrap().len(), 4);

        let quizzes = parse(&wasm_get_flash_lab_quizzes());
        assert_eq!(quizzes["ok"], true);
        assert!(quizzes["data"].as_array().unwrap().len() >= 40);

        let heroes = parse(&wasm_get_moba_heroes());
        assert_eq!(heroes["ok"], true);
        assert_eq!(heroes["data"].as_array().unwrap().len(), 12);

        let items = parse(&wasm_get_moba_items());
        assert_eq!(items["ok"], true);
        assert_eq!(items["data"].as_array().unwrap().len(), 11);

        let floors = parse(&wasm_get_tower_floors());
        assert_eq!(floors["ok"], true);
        assert_eq!(floors["data"].as_array().unwrap().len(), 15);
    }

    #[test]
    fn fuzzy_search_and_reaction_resolution_handle_valid_and_edge_inputs() {
        let hit = parse(&wasm_fuzzy_search("Natri", 10));
        assert_eq!(hit["ok"], true);
        assert!(!hit["data"].as_array().unwrap().is_empty());

        let empty = parse(&wasm_fuzzy_search("", 10));
        assert_eq!(empty["ok"], true);
        assert!(empty["data"].as_array().unwrap().is_empty());

        let huge_limit = parse(&wasm_fuzzy_search("Na", usize::MAX));
        assert_eq!(huge_limit["ok"], true);
        assert!(huge_limit["data"].as_array().unwrap().len() <= 200);

        let boom = parse(&wasm_resolve_reaction("Na", "H2O"));
        assert_eq!(boom["ok"], true);
        assert_eq!(boom["data"]["triggered"], true);
        assert!(boom["data"]["reaction"]["balanced_equation"]
            .as_str()
            .unwrap()
            .contains("NaOH"));

        let no_rx = parse(&wasm_resolve_reaction("", "???"));
        assert_eq!(no_rx["ok"], true);
        assert_eq!(no_rx["data"]["triggered"], false);
    }

    #[test]
    fn tcg_match_apply_action_ai_and_tower_floor_work_and_reject_malformed_json() {
        // Default empty config creates Standard match
        let created = parse(&wasm_tcg_new_match("{}"));
        assert_eq!(created["ok"], true);
        let state_json = serde_json::to_string(&created["data"]).unwrap();

        // Blitz mode
        let blitz = parse(&wasm_tcg_new_match(r#"{"mode":"Blitz","seed":99}"#));
        assert_eq!(blitz["ok"], true);
        assert_eq!(blitz["data"]["players"][0]["electrons"], 5);

        // Malformed config & invalid mode
        assert_eq!(parse(&wasm_tcg_new_match("{broken"))["ok"], false);
        assert_eq!(
            parse(&wasm_tcg_new_match(r#"{"mode":"UnknownMode"}"#))["ok"],
            false
        );

        // AI chooses move for all 3 difficulties
        for diff in ["Novice", "Chemist", "Professor"] {
            let ai_res = parse(&wasm_tcg_ai_choose_move(&state_json, diff));
            assert_eq!(ai_res["ok"], true, "AI failed for {diff}");
            let action_json = serde_json::to_string(&ai_res["data"]["action"]).unwrap();
            let applied = parse(&wasm_tcg_apply_action(&state_json, &action_json));
            assert_eq!(applied["ok"], true, "Applying AI move failed for {diff}");
        }

        // Anti-cheat wrong player rejection via envelope
        let wrong_turn = parse(&wasm_tcg_apply_action(
            &state_json,
            r#"{"player":1,"action":"EndTurn"}"#,
        ));
        assert_eq!(wrong_turn["ok"], false);
        assert_eq!(wrong_turn["error"]["code"], "TCG_ACTION_REJECTED");

        // Malformed inputs never panic
        assert_eq!(parse(&wasm_tcg_apply_action("not json", "EndTurn"))["ok"], false);
        assert_eq!(parse(&wasm_tcg_apply_action(&state_json, "{bad"))["ok"], false);
        assert_eq!(
            parse(&wasm_tcg_ai_choose_move("not json", "Professor"))["ok"],
            false
        );
        assert_eq!(
            parse(&wasm_tcg_ai_choose_move(&state_json, "ImpossibleDiff"))["ok"],
            false
        );

        // Tower floors 1..=15 valid, 0 and 16 rejected cleanly
        let f1 = parse(&wasm_tcg_tower_floor(1, 12345));
        assert_eq!(f1["ok"], true);
        assert_eq!(f1["data"]["floor"], 1);
        assert!(f1["data"]["draft_preview"].is_array());

        let f15 = parse(&wasm_tcg_tower_floor(15, 12345));
        assert_eq!(f15["ok"], true);
        assert!(f15["data"]["draft_preview"].is_null());

        assert_eq!(parse(&wasm_tcg_tower_floor(0, 1))["ok"], false);
        assert_eq!(parse(&wasm_tcg_tower_floor(16, 1))["ok"], false);
    }

    #[test]
    fn moba_match_step_pathfinding_and_hero_forge_work_and_guard_malformed_inputs() {
        let moba = parse(&wasm_moba_new_match("5v5", "Na", 777));
        assert_eq!(moba["ok"], true);
        assert_eq!(moba["data"]["heroes"].as_array().unwrap().len(), 10);
        let moba_state_json = serde_json::to_string(&moba["data"]).unwrap();

        let moba3 = parse(&wasm_moba_new_match("3v3", "hero_fe_warden", 42));
        assert_eq!(moba3["ok"], true);
        assert_eq!(moba3["data"]["heroes"].as_array().unwrap().len(), 6);

        // Invalid mode & hero
        assert_eq!(parse(&wasm_moba_new_match("9v9", "Na", 1))["ok"], false);
        assert_eq!(
            parse(&wasm_moba_new_match("5v5", "not_a_hero", 1))["ok"],
            false
        );

        // Step with movement + projectile + spawn wave
        let hero0_id = moba["data"]["heroes"][0]["id"].as_str().unwrap().to_string();
        let step_input = serde_json::json!({
            "hero_id": hero0_id,
            "move_x": 1.0,
            "move_y": -1.0,
            "spawn_wave": true
        })
        .to_string();
        let stepped = parse(&wasm_moba_step(&moba_state_json, &step_input, 1.0 / 60.0));
        assert_eq!(stepped["ok"], true);
        assert!(!stepped["data"]["state"]["minions"].as_array().unwrap().is_empty());

        // Guard NaN/negative dt and malformed JSON
        assert_eq!(parse(&wasm_moba_step(&moba_state_json, "{}", f32::NAN))["ok"], false);
        assert_eq!(parse(&wasm_moba_step(&moba_state_json, "{}", -0.1))["ok"], false);
        assert_eq!(parse(&wasm_moba_step("{bad", "{}", 0.016))["ok"], false);
        assert_eq!(parse(&wasm_moba_step(&moba_state_json, "{bad", 0.016))["ok"], false);

        // A* pathfinding valid + malformed grid safety
        let grid = NavGrid::new(8, 8);
        let grid_json = serde_json::to_string(&grid).unwrap();
        let path_ok = parse(&wasm_moba_find_path(&grid_json, 0, 0, 7, 7));
        assert_eq!(path_ok["ok"], true);
        assert_eq!(path_ok["data"]["found"], true);
        assert!(path_ok["data"]["length"].as_u64().unwrap() >= 8);

        // Mismatched blocked array must NOT panic
        let bad_grid = r#"{"width":50,"height":50,"blocked":[]}"#;
        let bad_path = parse(&wasm_moba_find_path(bad_grid, 0, 0, 10, 10));
        assert_eq!(bad_path["ok"], false);
        assert_eq!(bad_path["error"]["code"], "INVALID_GRID_DATA");
        assert_eq!(parse(&wasm_moba_find_path("{broken", 0, 0, 1, 1))["ok"], false);

        // Hero Forge validator valid + unsafe XSS + malformed JSON
        let valid_bp = serde_json::json!({
            "name": "Cobalt Alchemist",
            "element_symbol": "Co",
            "role": "Fighter",
            "max_hp": 720.0,
            "max_mana": 340.0,
            "attack_damage": 58.0,
            "ability_power": 22.0,
            "armor": 34.0,
            "magic_resist": 30.0,
            "move_speed": 340.0,
            "attack_range": 150.0,
            "skill_q_damage": 80.0,
            "skill_q_cooldown": 7.0,
            "skill_r_damage": 200.0,
            "skill_r_cooldown": 70.0,
            "lore": "Forged in blue cobalt magnetic flame."
        })
        .to_string();
        let vf_ok = parse(&wasm_validate_hero_forge(&valid_bp));
        assert_eq!(vf_ok["ok"], true);
        assert_eq!(vf_ok["data"]["valid"], true);

        let xss_bp = valid_bp.replace("Cobalt Alchemist", "<script>alert(1)</script>");
        let vf_bad = parse(&wasm_validate_hero_forge(&xss_bp));
        assert_eq!(vf_bad["ok"], true);
        assert_eq!(vf_bad["data"]["valid"], false);
        assert_eq!(vf_bad["data"]["error_code"], "UNSAFE_CONTENT");

        assert_eq!(parse(&wasm_validate_hero_forge("{bad"))["ok"], false);
    }

    #[test]
    fn vfx_dragon_spine_and_electron_orbits_compute_smoothly_and_guard_non_finite() {
        let dragon = parse(&wasm_vfx_dragon_spine(1.25, 100.0, 100.0, 48.0, 24));
        assert_eq!(dragon["ok"], true);
        let segs = dragon["data"]["segments"].as_array().unwrap();
        assert_eq!(segs.len(), 24);
        assert!(segs[0]["width"].as_f64().unwrap() > segs[23]["width"].as_f64().unwrap());

        // Zero segments and huge segment clamp
        assert_eq!(
            parse(&wasm_vfx_dragon_spine(0.0, 0.0, 0.0, 50.0, 0))["data"]["segments"]
                .as_array()
                .unwrap()
                .len(),
            0
        );
        assert_eq!(
            parse(&wasm_vfx_dragon_spine(0.0, 0.0, 0.0, 50.0, 9999))["data"]["segments"]
                .as_array()
                .unwrap()
                .len(),
            128
        );

        // Non-finite & non-positive guards
        assert_eq!(
            parse(&wasm_vfx_dragon_spine(f32::NAN, 0.0, 0.0, 50.0, 12))["ok"],
            false
        );
        assert_eq!(
            parse(&wasm_vfx_dragon_spine(1.0, 0.0, 0.0, -5.0, 12))["ok"],
            false
        );

        let orbits = parse(&wasm_vfx_electron_orbits(2.5, 64.0, 64.0, 36.0, 3));
        assert_eq!(orbits["ok"], true);
        assert_eq!(orbits["data"]["shells"].as_array().unwrap().len(), 3);
        // 2 + 4 + 6 = 12 electrons
        assert_eq!(orbits["data"]["electrons"].as_array().unwrap().len(), 12);

        // Shell clamp (max 7) & zero shells
        assert_eq!(
            parse(&wasm_vfx_electron_orbits(0.5, 0.0, 0.0, 40.0, 99))["data"]["shells"]
                .as_array()
                .unwrap()
                .len(),
            7
        );
        assert_eq!(
            parse(&wasm_vfx_electron_orbits(0.5, 0.0, 0.0, 40.0, 0))["data"]["shells"]
                .as_array()
                .unwrap()
                .len(),
            0
        );
        assert_eq!(
            parse(&wasm_vfx_electron_orbits(f32::INFINITY, 0.0, 0.0, 40.0, 3))["ok"],
            false
        );
        assert_eq!(
            parse(&wasm_vfx_electron_orbits(0.5, 0.0, 0.0, 0.0, 3))["ok"],
            false
        );
    }

    #[test]
    fn v45_duel_engine_exports_work_and_guard_malformed_inputs() {
        let decks = parse(&wasm_duel_starter_decks());
        assert_eq!(decks["ok"], true);
        assert!(decks["data"].as_array().unwrap().len() >= 3);

        let specials = parse(&wasm_duel_special_cards());
        assert_eq!(specials["ok"], true);
        assert!(!specials["data"].as_array().unwrap().is_empty());

        let prof = parse(&wasm_duel_card_profile("elem_011_na"));
        assert_eq!(prof["ok"], true);
        assert_eq!(prof["data"]["symbol_or_formula"], "Na");
        assert_eq!(parse(&wasm_duel_card_profile("unknown_xyz"))["ok"], false);

        // Standard (8000 LP, 5 zones) and SpeedDuel (4000 LP, 3 zones)
        let std_match = parse(&wasm_duel_new_match(r#"{"mode":"Standard","seed":101}"#));
        assert_eq!(std_match["ok"], true);
        assert_eq!(std_match["data"]["players"][0]["lp"], 8000);
        assert_eq!(
            std_match["data"]["players"][0]["monster_zones"]
                .as_array()
                .unwrap()
                .len(),
            5
        );

        let speed_match = parse(&wasm_duel_new_match(r#"{"mode":"SpeedDuel","seed":202}"#));
        assert_eq!(speed_match["ok"], true);
        assert_eq!(speed_match["data"]["players"][0]["lp"], 4000);
        assert_eq!(
            speed_match["data"]["players"][0]["monster_zones"]
                .as_array()
                .unwrap()
                .len(),
            3
        );

        let state_json = serde_json::to_string(&std_match["data"]).unwrap();

        // Legal action highlights
        let legal = parse(&wasm_duel_legal_actions(&state_json, 0));
        assert_eq!(legal["ok"], true);
        assert!(!legal["data"]["actions"].as_array().unwrap().is_empty());
        assert_eq!(legal["data"]["in_chain"], false);

        // AI choose & apply across all 3 difficulties
        for diff in ["Novice", "Chemist", "Professor"] {
            let ai = parse(&wasm_duel_ai_choose(&state_json, diff));
            assert_eq!(ai["ok"], true, "Duel AI failed for {diff}");
            let act_json = serde_json::to_string(&ai["data"]["action"]).unwrap();
            let applied = parse(&wasm_duel_apply_action(&state_json, &act_json));
            assert_eq!(applied["ok"], true, "Duel apply failed for {diff}");
        }

        // Anti-cheat wrong player & malformed inputs never panic
        assert_eq!(
            parse(&wasm_duel_apply_action(
                &state_json,
                r#"{"player":1,"action":"AdvancePhase"}"#
            ))["ok"],
            false
        );
        assert_eq!(parse(&wasm_duel_new_match("{broken"))["ok"], false);
        assert_eq!(
            parse(&wasm_duel_new_match(r#"{"mode":"BogusMode"}"#))["ok"],
            false
        );
        assert_eq!(parse(&wasm_duel_apply_action("{bad", "AdvancePhase"))["ok"], false);
        assert_eq!(parse(&wasm_duel_apply_action(&state_json, "{bad"))["ok"], false);
        assert_eq!(parse(&wasm_duel_legal_actions(&state_json, 5))["ok"], false);
        assert_eq!(parse(&wasm_duel_legal_actions("{bad", 0))["ok"], false);
        assert_eq!(parse(&wasm_duel_ai_choose("{bad", "Professor"))["ok"], false);
        assert_eq!(parse(&wasm_duel_ai_choose(&state_json, "Invalid"))["ok"], false);
    }

    #[test]
    fn v45_synergy_vault_and_skill_forge_exports_work_and_guard_inputs() {
        let kits = parse(&wasm_synergy_hero_kits());
        assert_eq!(kits["ok"], true);
        assert_eq!(kits["data"].as_array().unwrap().len(), 12);

        let blueprints = parse(&wasm_synergy_skill_blueprints());
        assert_eq!(blueprints["ok"], true);
        assert!(blueprints["data"].as_array().unwrap().len() >= 115);

        let mastery = parse(&wasm_synergy_mastery_table());
        assert_eq!(mastery["ok"], true);
        assert_eq!(mastery["data"].as_array().unwrap().len(), 10);

        let owned = r#"["elem_011_na","elem_026_fe","spell_h2o","spell_pt_catalyst","trap_alkali_mine"]"#;
        let unlocked = parse(&wasm_synergy_unlocked_heroes(owned));
        assert_eq!(unlocked["ok"], true);
        let heroes_arr = unlocked["data"].as_array().unwrap();
        assert!(heroes_arr.iter().any(|v| v == "hero_na_brawler"));
        assert!(heroes_arr.iter().any(|v| v == "hero_fe_warden"));

        let compat = parse(&wasm_synergy_compatible_cards("Na", owned));
        assert_eq!(compat["ok"], true);
        assert!(!compat["data"].as_array().unwrap().is_empty());

        let compiled_q = parse(&wasm_synergy_compile_skill("Na", "Q", "spell_h2o", owned));
        assert_eq!(compiled_q["ok"], true);
        assert!(
            compiled_q["data"]["computed_power_budget"].as_u64().unwrap()
                <= compiled_q["data"]["max_slot_budget"].as_u64().unwrap()
        );

        let loadout_json = serde_json::json!({
            "loadout_name": "Na Hydro Burst",
            "q": compiled_q["data"],
            "w": null,
            "e": null,
            "r": null
        })
        .to_string();
        let val_ok = parse(&wasm_synergy_validate_loadout(
            "hero_na_brawler",
            &loadout_json,
            owned,
        ));
        assert_eq!(val_ok["ok"], true);
        assert_eq!(val_ok["data"]["valid"], true);

        // Unowned card rejected
        let unowned = parse(&wasm_synergy_compile_skill("Na", "Q", "spell_h2o", "[]"));
        assert_eq!(unowned["ok"], false);
        assert_eq!(unowned["error"]["code"], "CARD_NOT_OWNED");

        // Malformed inputs never panic
        assert_eq!(parse(&wasm_synergy_unlocked_heroes("{bad"))["ok"], false);
        assert_eq!(parse(&wasm_synergy_compatible_cards("Na", "{bad"))["ok"], false);
        assert_eq!(
            parse(&wasm_synergy_compile_skill("Na", "Z", "spell_h2o", owned))["ok"],
            false
        );
        assert_eq!(
            parse(&wasm_synergy_validate_loadout("hero_na_brawler", "{bad", owned))["ok"],
            false
        );
    }

    #[test]
    fn v45_pro_moba_loadout_cast_quick_buy_and_summoner_exports_work() {
        let branching = parse(&wasm_get_moba_branching_items());
        assert_eq!(branching["ok"], true);
        assert_eq!(branching["data"].as_array().unwrap().len(), 18);

        let moba = parse(&wasm_moba_new_match("5v5", "Na", 55));
        assert_eq!(moba["ok"], true);
        let state_json = serde_json::to_string(&moba["data"]).unwrap();
        let hero0_id = moba["data"]["heroes"][0]["id"].as_str().unwrap().to_string();

        // Compile & equip card-forged Q skill onto Na hero, then cast it
        let owned = r#"["spell_h2o"]"#;
        let compiled_q = parse(&wasm_synergy_compile_skill("Na", "Q", "spell_h2o", owned));
        assert_eq!(compiled_q["ok"], true);
        let equip_payload = serde_json::json!({
            "loadout": {
                "loadout_name": "Hydro Q",
                "q": compiled_q["data"],
                "w": null,
                "e": null,
                "r": null
            },
            "owned_cards": ["spell_h2o"]
        })
        .to_string();

        let equipped = parse(&wasm_moba_equip_loadout(&state_json, &hero0_id, &equip_payload));
        assert_eq!(equipped["ok"], true);
        let eq_state_json = serde_json::to_string(&equipped["data"]).unwrap();

        let cast = parse(&wasm_moba_cast_forged_skill(
            &eq_state_json,
            &hero0_id,
            "Q",
            500.0,
            1900.0,
        ));
        assert_eq!(cast["ok"], true);
        assert_eq!(cast["data"]["result"]["card_id"], "spell_h2o");
        let after_cast_json = serde_json::to_string(&cast["data"]["state"]).unwrap();

        // Quick-Buy & Buy branching Tier 1 item (500 starting gold >= 350 cost)
        let qb = parse(&wasm_moba_quick_buy(&after_cast_json, &hero0_id));
        assert_eq!(qb["ok"], true);
        let first_item_id = qb["data"][0]["item_id"].as_str().unwrap().to_string();
        assert_eq!(qb["data"][0]["affordable"], true);

        let bought = parse(&wasm_moba_buy_item(&after_cast_json, &hero0_id, &first_item_id));
        assert_eq!(bought["ok"], true);
        assert!(bought["data"]["gold_spent"].as_u64().unwrap() > 0);
        let after_buy_json = serde_json::to_string(&bought["data"]["state"]).unwrap();

        // Cast Flash, Smite (nearest jungle camp), and Ignite (nearest enemy hero)
        let flashed = parse(&wasm_moba_cast_summoner(
            &after_buy_json,
            &hero0_id,
            "Flash",
            600.0,
            1800.0,
        ));
        assert_eq!(flashed["ok"], true);
        let after_flash_json = serde_json::to_string(&flashed["data"]["state"]).unwrap();

        let smote = parse(&wasm_moba_cast_summoner(
            &after_flash_json,
            &hero0_id,
            "Smite",
            1520.0,
            1520.0,
        ));
        assert_eq!(smote["ok"], true);
        assert!(smote["data"]["result"]["damage_dealt"].as_f64().unwrap() >= 450.0);

        let ignited = parse(&wasm_moba_cast_summoner(
            &after_flash_json,
            &hero0_id,
            "Ignite",
            2180.0,
            220.0,
        ));
        assert_eq!(ignited["ok"], true);

        // Guard invalid inputs / NaN coordinates
        assert_eq!(
            parse(&wasm_moba_cast_forged_skill(&eq_state_json, &hero0_id, "Q", f32::NAN, 0.0))["ok"],
            false
        );
        assert_eq!(
            parse(&wasm_moba_cast_summoner(&after_buy_json, &hero0_id, "UnknownSpell", 0.0, 0.0))["ok"],
            false
        );
        assert_eq!(parse(&wasm_moba_quick_buy("{bad", &hero0_id))["ok"], false);
        assert_eq!(
            parse(&wasm_moba_buy_item(&after_cast_json, &hero0_id, "nope_item"))["ok"],
            false
        );
        assert_eq!(
            parse(&wasm_moba_equip_loadout(&state_json, &hero0_id, "{bad"))["ok"],
            false
        );
    }
}
