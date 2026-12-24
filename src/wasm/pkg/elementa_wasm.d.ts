/* tslint:disable */
/* eslint-disable */

/**
 * Return high-level inventory counts and version metadata for `elementa-core`.
 */
export function wasm_catalog_summary(): string;

/**
 * Choose the next deterministic legal Yu-Gi-Oh! AI move (`Novice` / `Chemist` / `Professor`).
 */
export function wasm_duel_ai_choose(state_json: string, difficulty: string): string;

/**
 * Apply a validated Yu-Gi-Oh! `DuelAction` to a serialized `DuelState`.
 * Accepts either `{ "player": 0, "action": <DuelAction> }` or a bare `<DuelAction>` JSON
 * (defaulting `player` to `chain_priority_player.unwrap_or(active_player)`).
 */
export function wasm_duel_apply_action(state_json: string, action_json: string): string;

/**
 * Look up the derived Yu-Gi-Oh! card combat & rules profile for any card ID.
 */
export function wasm_duel_card_profile(card_id: string): string;

/**
 * Compute categorized legal action highlights (`SummonBlue`, `ActivateGold`, `AttackRed`, `PhaseNeutral`)
 * plus Smart Chain responses for `player` (`0` or `1`).
 */
export function wasm_duel_legal_actions(state_json: string, player: number): string;

/**
 * Create a new deterministic Yu-Gi-Oh! Official-Logic Duel (`Standard` 8000 LP 5+5+1 or `SpeedDuel` 4000 LP 3+3+1).
 */
export function wasm_duel_new_match(config_json: string): string;

/**
 * Return special Yu-Gi-Oh! Synchro, Xyz, Synthesis Spell, and Counter Trap profiles.
 */
export function wasm_duel_special_cards(): string;

/**
 * Return ready-to-play Yu-Gi-Oh! starter decks (Standard 40+10 and SpeedDuel 20+6).
 */
export function wasm_duel_starter_decks(): string;

/**
 * Ultra-fast (<5ms) Vietnamese-diacritic-insensitive fuzzy search across
 * all 118 elements, 235 cards, and 178 chemical reactions.
 */
export function wasm_fuzzy_search(query: string, limit: number): string;

/**
 * Return all normalized TCG cards (`>= 235` cards across Units, Spells, Fields, Traps, Fusions).
 */
export function wasm_get_all_cards(): string;

/**
 * Return all 118 IUPAC Periodic Table elements (`Z = 1..=118`).
 */
export function wasm_get_all_elements(): string;

/**
 * Return all stoichiometrically balanced chemical reactions (`>= 178` reactions).
 */
export function wasm_get_all_reactions(): string;

/**
 * Return the Flash Lab 30s Chemistry Quiz bank (`>= 44` questions).
 */
export function wasm_get_flash_lab_quizzes(): string;

/**
 * Return the 18 v4.5 Tier 1->2->3 Branching MOBA Chemical Items catalog.
 */
export function wasm_get_moba_branching_items(): string;

/**
 * Return the 12 core MOBA Elemental Champions catalog.
 */
export function wasm_get_moba_heroes(): string;

/**
 * Return the 11 MOBA Chemical Items catalog.
 */
export function wasm_get_moba_items(): string;

/**
 * Return the 4 curated 30-card preset starter decks.
 */
export function wasm_get_preset_decks(): string;

/**
 * Return the deterministic Shop Catalog (Booster Packs + 10 Cosmetic categories).
 */
export function wasm_get_shop_catalog(): string;

/**
 * Return all 15 Roguelike Lab Tower boss floor definitions.
 */
export function wasm_get_tower_floors(): string;

/**
 * Purchase a Chemical Item (supports both Tier 1->2->3 Branching Items with component
 * upgrade discounts AND legacy 11 core MOBA items) for `hero_id`.
 */
export function wasm_moba_buy_item(state_json: string, hero_id: string, item_id: string): string;

/**
 * Calculate MOBA inter-hero/skill elemental reaction damage, CC, equation, and VFX tag.
 */
export function wasm_moba_calculate_reaction(input_json: string): string;

/**
 * Cast a MOBA Summoner Spell (`Flash`, `Heal`, `Cleanse`, `Smite`, `Ignite`) toward `(tx, ty)`.
 * For targeted spells (`Smite`, `Ignite`), automatically selects the closest valid target to `(tx, ty)`.
 */
export function wasm_moba_cast_summoner(state_json: string, hero_id: string, spell: string, tx: number, ty: number): string;

/**
 * Batch MOBA circle & swept-segment collision detector running off-thread in WASM.
 */
export function wasm_moba_check_collisions(input_json: string): string;

/**
 * Evaluate MOBA skill range, Circle/Line/Cone telegraph inclusion, and predicted damage.
 */
export function wasm_moba_evaluate_skill_range(input_json: string): string;

/**
 * Deterministic 8-directional corner-safe A* pathfinding on a serialized `NavGrid`.
 * Strictly validates grid dimensions vs `blocked.len()` before indexing so malformed
 * grids can never panic.
 */
export function wasm_moba_find_path(grid_json: string, sx: number, sy: number, gx: number, gy: number): string;

/**
 * Initialize a deterministic 3v3 or 5v5 Periodic Rift MOBA match with the player's
 * chosen champion (`hero_id` or element symbol, e.g. `"hero_na_brawler"` or `"Na"`).
 */
export function wasm_moba_new_match(mode: string, hero_id: string, seed: bigint): string;

/**
 * Compute top-4 1-Tap Quick-Buy branching item recommendations for `hero_id`.
 */
export function wasm_moba_quick_buy(state_json: string, hero_id: string): string;

/**
 * Step the MOBA 2.5D physics, projectiles, collisions, and inter-hero chemical reactions
 * forward by `dt` seconds (designed for 60–120 FPS execution inside a Web Worker).
 */
export function wasm_moba_step(state_json: string, input_json: string, dt: number): string;

/**
 * Resolve the highest-priority chemical reaction triggered when `actor_symbol`
 * interacts with a target carrying `target_status`.
 */
export function wasm_resolve_reaction(actor_symbol: string, target_status: string): string;

/**
 * Return the Shared Element Mastery Lv.1–10 cross-mode unlock table.
 */
export function wasm_synergy_mastery_table(): string;

/**
 * Compute full bidirectional Cross-Mode Synergy unlocks (MOBA Heroes, Passives, Skins + Mastery rewards)
 * from owned card count map (`{"elem_011_na": 3}`) and mastery XP map (`{"Na": 1600}`).
 */
export function wasm_synergy_status(owned_counts_json: string, mastery_xp_json: string): string;

/**
 * Compute all MOBA Hero IDs automatically unlocked from a player's owned Element cards JSON array.
 */
export function wasm_synergy_unlocked_heroes(owned_cards_json: string): string;

/**
 * Choose the next deterministic TCG AI move (`Easy`/`Novice`, `Medium`/`Chemist`, `Hard`/`Professor`, `Master`).
 */
export function wasm_tcg_ai_choose_move(state_json: string, difficulty: string): string;

/**
 * Apply a validated player action to a serialized `TcgMatchState`.
 * Accepts either `{ "player": 0, "action": <TcgAction> }` or a bare `<TcgAction>` JSON
 * (defaulting `player` to `state.active_player`).
 */
export function wasm_tcg_apply_action(state_json: string, action_json: string): string;

/**
 * Create a new deterministic TCG match from JSON configuration.
 */
export function wasm_tcg_new_match(config_json: string): string;

/**
 * Validate Spell Speed progression (`SS1 -> SS2 -> SS3`) and resolve a TCG chain in strict LIFO order,
 * automatically checking chemical reactions between adjacent active links.
 */
export function wasm_tcg_resolve_chain(chain_json: string): string;

/**
 * Generate a deterministic Roguelike Lab Tower floor (`1..=15`) with boss metadata,
 * initialized TCG match state, and deterministic post-victory 1-of-3 relic/card draft preview.
 */
export function wasm_tcg_tower_floor(floor: number, seed: bigint): string;

/**
 * Validate whether a JSON array of reactant symbols/formulas triggers a real stoichiometrically
 * balanced reaction from `elementa-core`'s chemistry engine.
 */
export function wasm_validate_chemical_reaction(reactants_json: string, field_condition: string): string;

/**
 * Compute multi-segment serpentine spine kinematics (centerline, heading angle,
 * tapered ribcage widths, left/right rib endpoints, and plasma glow pulse) for
 * the Living Dragon Avatar Frame at 60–120 FPS.
 */
export function wasm_vfx_dragon_spine(time_sec: number, cx: number, cy: number, radius: number, segments: number): string;

/**
 * Compute 3D-projected Bohr/Quantum electron orbit paths and particle coordinates
 * across `1..=7` shells at 60–120 FPS.
 */
export function wasm_vfx_electron_orbits(time_sec: number, cx: number, cy: number, radius: number, shells: number): string;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly wasm_catalog_summary: (a: number) => void;
    readonly wasm_duel_ai_choose: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly wasm_duel_apply_action: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly wasm_duel_card_profile: (a: number, b: number, c: number) => void;
    readonly wasm_duel_legal_actions: (a: number, b: number, c: number, d: number) => void;
    readonly wasm_duel_new_match: (a: number, b: number, c: number) => void;
    readonly wasm_duel_special_cards: (a: number) => void;
    readonly wasm_duel_starter_decks: (a: number) => void;
    readonly wasm_fuzzy_search: (a: number, b: number, c: number, d: number) => void;
    readonly wasm_get_all_cards: (a: number) => void;
    readonly wasm_get_all_elements: (a: number) => void;
    readonly wasm_get_all_reactions: (a: number) => void;
    readonly wasm_get_flash_lab_quizzes: (a: number) => void;
    readonly wasm_get_moba_branching_items: (a: number) => void;
    readonly wasm_get_moba_heroes: (a: number) => void;
    readonly wasm_get_moba_items: (a: number) => void;
    readonly wasm_get_preset_decks: (a: number) => void;
    readonly wasm_get_shop_catalog: (a: number) => void;
    readonly wasm_get_tower_floors: (a: number) => void;
    readonly wasm_moba_buy_item: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => void;
    readonly wasm_moba_calculate_reaction: (a: number, b: number, c: number) => void;
    readonly wasm_moba_cast_summoner: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => void;
    readonly wasm_moba_check_collisions: (a: number, b: number, c: number) => void;
    readonly wasm_moba_evaluate_skill_range: (a: number, b: number, c: number) => void;
    readonly wasm_moba_find_path: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => void;
    readonly wasm_moba_new_match: (a: number, b: number, c: number, d: number, e: number, f: bigint) => void;
    readonly wasm_moba_quick_buy: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly wasm_moba_step: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
    readonly wasm_resolve_reaction: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly wasm_synergy_mastery_table: (a: number) => void;
    readonly wasm_synergy_status: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly wasm_synergy_unlocked_heroes: (a: number, b: number, c: number) => void;
    readonly wasm_tcg_ai_choose_move: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly wasm_tcg_apply_action: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly wasm_tcg_new_match: (a: number, b: number, c: number) => void;
    readonly wasm_tcg_resolve_chain: (a: number, b: number, c: number) => void;
    readonly wasm_tcg_tower_floor: (a: number, b: number, c: bigint) => void;
    readonly wasm_validate_chemical_reaction: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly wasm_vfx_dragon_spine: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
    readonly wasm_vfx_electron_orbits: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __wbindgen_add_to_stack_pointer: (a: number) => number;
    readonly __wbindgen_export: (a: number, b: number, c: number) => void;
    readonly __wbindgen_export2: (a: number, b: number) => number;
    readonly __wbindgen_export3: (a: number, b: number, c: number, d: number) => number;
    readonly __wbindgen_start: () => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
 * If `module_or_path` is {RequestInfo} or {URL}, makes a request and
 * for everything else, calls `WebAssembly.instantiate` directly.
 *
 * @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
 *
 * @returns {Promise<InitOutput>}
 */
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
