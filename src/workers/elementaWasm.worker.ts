// Dedicated Web Worker running ELEMENTA Rust WebAssembly (`elementa-wasm`)
// off the main UI thread with typed request-id RPC dispatch for 60-120 FPS MOBA/VFX,
// TCG Chain Resolver & Chemical Reaction Validator, 4-level TCG AI Bot, MOBA Collision/
// Skill-Range/Pathfinding/Reaction Calculators, Cross-Mode Synergy Vault, and fuzzy search.

import initWasmModule, {
  wasm_catalog_summary,
  wasm_duel_ai_choose,
  wasm_duel_apply_action,
  wasm_duel_card_profile,
  wasm_duel_legal_actions,
  wasm_duel_new_match,
  wasm_duel_special_cards,
  wasm_duel_starter_decks,
  wasm_fuzzy_search,
  wasm_get_all_cards,
  wasm_get_all_elements,
  wasm_get_all_reactions,
  wasm_get_flash_lab_quizzes,
  wasm_get_moba_branching_items,
  wasm_get_moba_heroes,
  wasm_get_moba_items,
  wasm_get_preset_decks,
  wasm_get_shop_catalog,
  wasm_get_tower_floors,
  wasm_moba_buy_item,
  wasm_moba_calculate_reaction,
  wasm_moba_cast_summoner,
  wasm_moba_check_collisions,
  wasm_moba_evaluate_skill_range,
  wasm_moba_find_path,
  wasm_moba_new_match,
  wasm_moba_quick_buy,
  wasm_moba_step,
  wasm_resolve_reaction,
  wasm_synergy_mastery_table,
  wasm_synergy_status,
  wasm_synergy_unlocked_heroes,
  wasm_tcg_ai_choose_move,
  wasm_tcg_apply_action,
  wasm_tcg_new_match,
  wasm_tcg_resolve_chain,
  wasm_tcg_tower_floor,
  wasm_validate_chemical_reaction,
  wasm_vfx_dragon_spine,
  wasm_vfx_electron_orbits,
} from '../wasm/pkg/elementa_wasm.js';

export type WasmWorkerMethod =
  | 'init'
  | 'catalog_summary'
  | 'get_all_elements'
  | 'get_all_cards'
  | 'get_all_reactions'
  | 'get_shop_catalog'
  | 'get_preset_decks'
  | 'get_flash_lab_quizzes'
  | 'get_moba_heroes'
  | 'get_moba_items'
  | 'get_moba_branching_items'
  | 'get_tower_floors'
  | 'get_core_catalog'
  | 'fuzzy_search'
  | 'resolve_reaction'
  | 'validate_chemical_reaction'
  | 'tcg_new_match'
  | 'tcg_apply_action'
  | 'tcg_ai_choose_move'
  | 'tcg_resolve_chain'
  | 'tcg_tower_floor'
  | 'moba_new_match'
  | 'moba_step'
  | 'moba_find_path'
  | 'moba_check_collisions'
  | 'moba_evaluate_skill_range'
  | 'moba_calculate_reaction'
  | 'moba_quick_buy'
  | 'moba_buy_item'
  | 'moba_cast_summoner'
  | 'vfx_dragon_spine'
  | 'vfx_electron_orbits'
  | 'duel_starter_decks'
  | 'duel_special_cards'
  | 'duel_card_profile'
  | 'duel_new_match'
  | 'duel_apply_action'
  | 'duel_legal_actions'
  | 'duel_ai_choose'
  | 'synergy_mastery_table'
  | 'synergy_unlocked_heroes'
  | 'synergy_status';

export interface WasmWorkerRequest {
  id: number;
  method: WasmWorkerMethod;
  args: unknown[];
}

export interface WasmWorkerResponse {
  id: number;
  ok: boolean;
  rawJson?: string;
  error?: {
    code: string;
    message: string;
  };
}

interface WorkerGlobalLike {
  postMessage: (message: WasmWorkerResponse) => void;
  addEventListener: (
    type: 'message',
    listener: (event: MessageEvent<WasmWorkerRequest>) => void,
  ) => void;
}

const workerScope = self as unknown as WorkerGlobalLike;

let wasmInitPromise: Promise<void> | null = null;

function ensureWasmReady(): Promise<void> {
  if (!wasmInitPromise) {
    wasmInitPromise = initWasmModule()
      .then(() => undefined)
      .catch((err) => {
        wasmInitPromise = null;
        throw err;
      });
  }
  return wasmInitPromise;
}

function asString(value: unknown, fallback = ''): string {
  if (typeof value === 'string') return value;
  if (value === null || value === undefined) return fallback;
  return String(value);
}

function asNumber(value: unknown, fallback = 0): number {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function asUsize(value: unknown, fallback = 0): number {
  const n = asNumber(value, fallback);
  return Math.max(0, Math.trunc(n));
}

function asU8(value: unknown, fallback = 0): number {
  const n = Math.trunc(asNumber(value, fallback));
  return Math.max(0, Math.min(255, n));
}

function asI32(value: unknown, fallback = 0): number {
  return Math.trunc(asNumber(value, fallback)) | 0;
}

function asU64BigInt(value: unknown, fallback = 1n): bigint {
  if (typeof value === 'bigint') {
    return BigInt.asUintN(64, value < 0n ? 0n : value);
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return BigInt.asUintN(64, BigInt(Math.max(0, Math.trunc(value))));
  }
  if (typeof value === 'string' && value.trim().length > 0) {
    try {
      const parsed = BigInt(value.trim());
      return BigInt.asUintN(64, parsed < 0n ? 0n : parsed);
    } catch {
      return fallback;
    }
  }
  return fallback;
}

function unwrapDataField(rawEnvelopeJson: string): unknown {
  const parsed = JSON.parse(rawEnvelopeJson) as { ok?: boolean; data?: unknown };
  return parsed.ok ? parsed.data : null;
}

function buildCoreCatalogEnvelopeJson(): string {
  const catalog = {
    summary: unwrapDataField(wasm_catalog_summary()),
    elements: unwrapDataField(wasm_get_all_elements()) ?? [],
    cards: unwrapDataField(wasm_get_all_cards()) ?? [],
    reactions: unwrapDataField(wasm_get_all_reactions()) ?? [],
    shop: unwrapDataField(wasm_get_shop_catalog()) ?? [],
    presetDecks: unwrapDataField(wasm_get_preset_decks()) ?? [],
    flashLabQuizzes: unwrapDataField(wasm_get_flash_lab_quizzes()) ?? [],
    mobaHeroes: unwrapDataField(wasm_get_moba_heroes()) ?? [],
    mobaItems: unwrapDataField(wasm_get_moba_items()) ?? [],
    mobaBranchingItems: unwrapDataField(wasm_get_moba_branching_items()) ?? [],
    towerFloors: unwrapDataField(wasm_get_tower_floors()) ?? [],
  };
  return JSON.stringify({ ok: true, data: catalog });
}

function dispatchMethod(method: WasmWorkerMethod, args: unknown[]): string {
  switch (method) {
    case 'init':
    case 'catalog_summary':
      return wasm_catalog_summary();
    case 'get_all_elements':
      return wasm_get_all_elements();
    case 'get_all_cards':
      return wasm_get_all_cards();
    case 'get_all_reactions':
      return wasm_get_all_reactions();
    case 'get_shop_catalog':
      return wasm_get_shop_catalog();
    case 'get_preset_decks':
      return wasm_get_preset_decks();
    case 'get_flash_lab_quizzes':
      return wasm_get_flash_lab_quizzes();
    case 'get_moba_heroes':
      return wasm_get_moba_heroes();
    case 'get_moba_items':
      return wasm_get_moba_items();
    case 'get_moba_branching_items':
      return wasm_get_moba_branching_items();
    case 'get_tower_floors':
      return wasm_get_tower_floors();
    case 'get_core_catalog':
      return buildCoreCatalogEnvelopeJson();
    case 'fuzzy_search':
      return wasm_fuzzy_search(asString(args[0]), asUsize(args[1], 20));
    case 'resolve_reaction':
      return wasm_resolve_reaction(asString(args[0]), asString(args[1]));
    case 'validate_chemical_reaction':
      return wasm_validate_chemical_reaction(asString(args[0], '[]'), asString(args[1], ''));
    case 'tcg_new_match':
      return wasm_tcg_new_match(asString(args[0], '{}'));
    case 'tcg_apply_action':
      return wasm_tcg_apply_action(asString(args[0]), asString(args[1]));
    case 'tcg_ai_choose_move':
      return wasm_tcg_ai_choose_move(asString(args[0]), asString(args[1], 'Medium'));
    case 'tcg_resolve_chain':
      return wasm_tcg_resolve_chain(asString(args[0], '[]'));
    case 'tcg_tower_floor':
      return wasm_tcg_tower_floor(asU8(args[0], 1), asU64BigInt(args[1], 1n));
    case 'moba_new_match':
      return wasm_moba_new_match(
        asString(args[0], '5v5'),
        asString(args[1], 'hero_na_brawler'),
        asU64BigInt(args[2], 1n),
      );
    case 'moba_step':
      return wasm_moba_step(
        asString(args[0]),
        asString(args[1], '{}'),
        asNumber(args[2], 1 / 60),
      );
    case 'moba_find_path':
      return wasm_moba_find_path(
        asString(args[0]),
        asI32(args[1], 0),
        asI32(args[2], 0),
        asI32(args[3], 0),
        asI32(args[4], 0),
      );
    case 'moba_check_collisions':
      return wasm_moba_check_collisions(asString(args[0], '{"sources":[],"targets":[]}'));
    case 'moba_evaluate_skill_range':
      return wasm_moba_evaluate_skill_range(asString(args[0], '{}'));
    case 'moba_calculate_reaction':
      return wasm_moba_calculate_reaction(asString(args[0], '{}'));
    case 'moba_quick_buy':
      return wasm_moba_quick_buy(asString(args[0]), asString(args[1]));
    case 'moba_buy_item':
      return wasm_moba_buy_item(asString(args[0]), asString(args[1]), asString(args[2]));
    case 'moba_cast_summoner':
      return wasm_moba_cast_summoner(
        asString(args[0]),
        asString(args[1]),
        asString(args[2], 'Flash'),
        asNumber(args[3], 0),
        asNumber(args[4], 0),
      );
    case 'vfx_dragon_spine':
      return wasm_vfx_dragon_spine(
        asNumber(args[0], 0),
        asNumber(args[1], 0),
        asNumber(args[2], 0),
        asNumber(args[3], 48),
        asUsize(args[4], 24),
      );
    case 'vfx_electron_orbits':
      return wasm_vfx_electron_orbits(
        asNumber(args[0], 0),
        asNumber(args[1], 0),
        asNumber(args[2], 0),
        asNumber(args[3], 48),
        asU8(args[4], 3),
      );
    case 'duel_starter_decks':
      return wasm_duel_starter_decks();
    case 'duel_special_cards':
      return wasm_duel_special_cards();
    case 'duel_card_profile':
      return wasm_duel_card_profile(asString(args[0]));
    case 'duel_new_match':
      return wasm_duel_new_match(asString(args[0], '{}'));
    case 'duel_apply_action':
      return wasm_duel_apply_action(asString(args[0]), asString(args[1]));
    case 'duel_legal_actions':
      return wasm_duel_legal_actions(asString(args[0]), asUsize(args[1], 0));
    case 'duel_ai_choose':
      return wasm_duel_ai_choose(asString(args[0]), asString(args[1], 'Medium'));
    case 'synergy_mastery_table':
      return wasm_synergy_mastery_table();
    case 'synergy_unlocked_heroes':
      return wasm_synergy_unlocked_heroes(asString(args[0], '[]'));
    case 'synergy_status':
      return wasm_synergy_status(asString(args[0], '{}'), asString(args[1], '{}'));
  }
}

workerScope.addEventListener('message', async (event: MessageEvent<WasmWorkerRequest>) => {
  const req = event.data;
  if (!req || typeof req.id !== 'number') {
    return;
  }

  try {
    await ensureWasmReady();
    const rawJson = dispatchMethod(req.method, Array.isArray(req.args) ? req.args : []);
    workerScope.postMessage({
      id: req.id,
      ok: true,
      rawJson,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    workerScope.postMessage({
      id: req.id,
      ok: false,
      error: {
        code: 'WASM_WORKER_ERROR',
        message,
      },
    });
  }
});
