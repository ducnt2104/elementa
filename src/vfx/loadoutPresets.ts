// src/vfx/loadoutPresets.ts
// Combo Loadout System (Phase 2 — Part 4.4)
// Equips & saves complete visual/audio/VFX combinations across all 12 cosmetic slots
// and supports 1-click preset switching.

export interface ComboLoadout {
  id: string;
  nameVi: string;
  accentHex: string;
  themeId: string;
  cursorFxId: string;
  clickFxId: string;
  backdropFxId: string;
  arenaId: string;
  cardBackId: string;
  heroSkinId: string;
  explosionFxId: string;
  recallFxId: string;
  killBannerFxId: string;
  bgmId: string;
  avatarFrameId: string;
  titleId: string;
}

const ACTIVE_LOADOUT_KEY = 'elementa_active_combo_loadout_v2';
const SAVED_PRESETS_KEY = 'elementa_saved_combo_presets_v2';

export const BUILTIN_COMBO_PRESETS: readonly ComboLoadout[] = [
  {
    id: 'preset_quantum_lab',
    nameVi: 'Phòng Lab Lượng Tử',
    accentHex: '#38BDF8',
    themeId: 'theme_cyber_lab_obsidian',
    cursorFxId: 'vfx_cur_electron_orbit',
    clickFxId: 'vfx_cur_cherenkov_pulse',
    backdropFxId: 'vfx_env_audio_quantum_grid',
    arenaId: 'arena_quantum_collider',
    cardBackId: 'cardback_bohr_prism',
    heroSkinId: 'skin_na_plasma_vanguard',
    explosionFxId: 'vfx_rx_alkali_hydro_burst',
    recallFxId: 'vfx_aur_quantum_pillar_recall',
    killBannerFxId: 'vfx_kil_first_blood_gold',
    bgmId: 'bgm_quantum_symphony',
    avatarFrameId: 'frame_quantum_orbital',
    titleId: 'title_alchemist_architect',
  },
  {
    id: 'preset_alkali_inferno',
    nameVi: 'Hỏa Ngục Kiềm 2500°C',
    accentHex: '#F97316',
    themeId: 'theme_thermite_magma_forge',
    cursorFxId: 'vfx_cur_molten_alkali_trail',
    clickFxId: 'vfx_cur_magma_spark_burst',
    backdropFxId: 'vfx_env_volcanic_ash_storm',
    arenaId: 'arena_nether_lava_crucible',
    cardBackId: 'cardback_thermite_ember',
    heroSkinId: 'skin_na_supernova_sss',
    explosionFxId: 'vfx_rx_thermite_2500_rain',
    recallFxId: 'vfx_aur_solar_flare_recall',
    killBannerFxId: 'vfx_kil_supernova_chain',
    bgmId: 'bgm_thermite_overdrive',
    avatarFrameId: 'frame_thermite_furnace',
    titleId: 'title_periodic_destroyer',
  },
  {
    id: 'preset_draconic_reactor',
    nameVi: 'Lò Phản Ứng Draconic',
    accentHex: '#A855F7',
    themeId: 'theme_draconic_plasma_core',
    cursorFxId: 'vfx_cur_thaumcraft_rune_click',
    clickFxId: 'vfx_cur_voxel_shatter_click',
    backdropFxId: 'vfx_env_draconic_reactor_sky',
    arenaId: 'arena_draconic_floating_core',
    cardBackId: 'cardback_draconic_singularity',
    heroSkinId: 'skin_u235_draconic_overlord',
    explosionFxId: 'vfx_rx_nuclear_fission_mushroom',
    recallFxId: 'vfx_aur_draconic_portal_recall',
    killBannerFxId: 'vfx_kil_nuclear_annihilation',
    bgmId: 'bgm_draconic_core_meltdown',
    avatarFrameId: 'frame_draconic_containment',
    titleId: 'title_nuclear_architect',
  },
  {
    id: 'preset_teyvat_celestial',
    nameVi: 'Thiên Hà Teyvat Archon',
    accentHex: '#FBBF24',
    themeId: 'theme_teyvat_celestial_gold',
    cursorFxId: 'vfx_cur_genshin_star_ribbon',
    clickFxId: 'vfx_cur_celestial_wish_chime',
    backdropFxId: 'vfx_env_celestial_meteor_shower',
    arenaId: 'arena_teyvat_elemental_sanctum',
    cardBackId: 'cardback_celestial_astrolabe',
    heroSkinId: 'skin_au_celestial_archon',
    explosionFxId: 'vfx_rx_aqua_regia_gold_nova',
    recallFxId: 'vfx_aur_celestial_wings_recall',
    killBannerFxId: 'vfx_kil_celestial_eclipse',
    bgmId: 'bgm_teyvat_starlight_overture',
    avatarFrameId: 'frame_celestial_archon_halo',
    titleId: 'title_alchemy_grandmaster',
  },
  {
    id: 'preset_create_clockwork',
    nameVi: 'Xưởng Cơ Khí Create',
    accentHex: '#D97706',
    themeId: 'theme_create_brass_clockwork',
    cursorFxId: 'vfx_cur_create_brass_cog',
    clickFxId: 'vfx_cur_steam_valve_burst',
    backdropFxId: 'vfx_env_shader_bsl_godrays',
    arenaId: 'arena_create_gear_foundry',
    cardBackId: 'cardback_create_brass_gearbox',
    heroSkinId: 'skin_fe_create_clockwork_knight',
    explosionFxId: 'vfx_rx_electrolysis_arc_storm',
    recallFxId: 'vfx_aur_clockwork_elevator_recall',
    killBannerFxId: 'vfx_kil_kinetic_overdrive',
    bgmId: 'bgm_create_brass_automaton',
    avatarFrameId: 'frame_create_brass_cogwheel',
    titleId: 'title_kinetic_engineer',
  },
];

type LoadoutListener = (active: ComboLoadout) => void;
const listeners = new Set<LoadoutListener>();

let cachedActiveLoadout: ComboLoadout = loadStoredActiveLoadout();

function loadStoredActiveLoadout(): ComboLoadout {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
    return { ...BUILTIN_COMBO_PRESETS[0] };
  }
  try {
    const raw = window.localStorage.getItem(ACTIVE_LOADOUT_KEY);
    if (!raw) return { ...BUILTIN_COMBO_PRESETS[0] };
    const parsed = JSON.parse(raw) as Partial<ComboLoadout>;
    return { ...BUILTIN_COMBO_PRESETS[0], ...parsed };
  } catch {
    return { ...BUILTIN_COMBO_PRESETS[0] };
  }
}

function persistActiveLoadout(next: ComboLoadout): void {
  cachedActiveLoadout = next;
  if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
    try {
      window.localStorage.setItem(ACTIVE_LOADOUT_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }
  for (const cb of listeners) {
    try {
      cb(next);
    } catch {
      // ignore
    }
  }
}

export function getActiveComboLoadout(): ComboLoadout {
  return cachedActiveLoadout;
}

export function updateActiveLoadoutSlot<K extends keyof ComboLoadout>(
  slot: K,
  value: ComboLoadout[K],
): ComboLoadout {
  const next: ComboLoadout = { ...cachedActiveLoadout, [slot]: value };
  persistActiveLoadout(next);
  return next;
}

export function applyComboPreset(preset: ComboLoadout): ComboLoadout {
  const next = { ...preset };
  persistActiveLoadout(next);
  return next;
}

export function loadSavedCustomPresets(): ComboLoadout[] {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SAVED_PRESETS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCustomComboPreset(nameVi: string): ComboLoadout[] {
  const existing = loadSavedCustomPresets();
  const custom: ComboLoadout = {
    ...cachedActiveLoadout,
    id: `custom_preset_${Date.now()}`,
    nameVi: nameVi.trim() || `Bộ Trang Bị ${existing.length + 1}`,
  };
  const next = [custom, ...existing].slice(0, 12);
  if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
    try {
      window.localStorage.setItem(SAVED_PRESETS_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }
  return next;
}

export function subscribeComboLoadout(cb: LoadoutListener): () => void {
  listeners.add(cb);
  cb(cachedActiveLoadout);
  return () => listeners.delete(cb);
}
