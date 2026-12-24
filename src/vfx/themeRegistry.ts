// 6 Animated Sci-Fi Alchemy / Quantum Arena UI Themes for ELEMENTA v4.0 / v4.5
// Strictly respects Ownership Lock: preview never persists, unowned themes cannot be saved.

import type { CardRarity } from '../services/wasmBridge';

export type ThemeId =
  | 'cyberpunk_lab'
  | 'nuclear_reactor'
  | 'quantum_cosmos'
  | 'golden_alchemy'
  | 'cryo_crystal'
  | 'oled_minimal';

export interface ThemeCssVars {
  '--bg-primary': string;
  '--bg-surface': string;
  '--accent-primary': string;
  '--accent-secondary': string;
  '--glow-color': string;
  '--border-glow': string;
}

export type ThemeBackdropKind =
  | 'grid_pulse'
  | 'cherenkov_rings'
  | 'nebula_stars'
  | 'gold_dust'
  | 'cryo_facets'
  | 'oled_pure';

export interface ThemeDefinition {
  id: ThemeId;
  /** Rust backend Shop catalog ID used for ownership verification & `/api/v4/shop/equip`. */
  shopItemId: string;
  /** Alternate IDs (canonical, legacy, or Rust catalog keys) that map to this theme. */
  aliasIds: readonly string[];
  name_vi: string;
  badge_vi: string;
  rarity: CardRarity;
  isFreeStarter: boolean;
  backdropKind: ThemeBackdropKind;
  previewGradient: string;
  backdropCss: string;
  vars: ThemeCssVars;
}

export interface ApplyThemeResult {
  applied: boolean;
  persisted: boolean;
  isPreview: boolean;
  theme: ThemeDefinition;
  reason?: 'ITEM_NOT_OWNED';
}

export const THEME_STORAGE_KEY = 'elementa_v4_equipped_theme';
const THEME_STYLE_ELEMENT_ID = 'elementa-v4-theme-runtime';

export const UI_THEMES: readonly ThemeDefinition[] = [
  {
    id: 'cyberpunk_lab',
    shopItemId: 'theme_default',
    aliasIds: ['cyberpunk_lab', 'theme_default', 'theme_cyberpunk_lab'],
    name_vi: 'Phòng Lab Cyberpunk',
    badge_vi: 'Mặc Định',
    rarity: 'Common',
    isFreeStarter: true,
    backdropKind: 'grid_pulse',
    previewGradient: 'linear-gradient(135deg, #0b1220 0%, #11243a 52%, #0e7490 100%)',
    backdropCss:
      'radial-gradient(circle at 18% 12%, rgba(56, 189, 248, 0.16), transparent 45%), radial-gradient(circle at 82% 85%, rgba(236, 72, 153, 0.12), transparent 45%)',
    vars: {
      '--bg-primary': '#0B101B',
      '--bg-surface': '#141E30',
      '--accent-primary': '#38BDF8',
      '--accent-secondary': '#EC4899',
      '--glow-color': 'rgba(56, 189, 248, 0.45)',
      '--border-glow': 'rgba(56, 189, 248, 0.35)',
    },
  },
  {
    id: 'nuclear_reactor',
    shopItemId: 'theme_cherenkov_blue',
    aliasIds: ['nuclear_reactor', 'theme_cherenkov_blue', 'theme-cherenkov', 'theme_nuclear_reactor'],
    name_vi: 'Lò Hạt Nhân',
    badge_vi: 'Cherenkov',
    rarity: 'Epic',
    isFreeStarter: false,
    backdropKind: 'cherenkov_rings',
    previewGradient: 'linear-gradient(135deg, #041524 0%, #06355a 55%, #00d2ff 100%)',
    backdropCss:
      'radial-gradient(circle at 50% 18%, rgba(0, 210, 255, 0.22), transparent 52%), radial-gradient(circle at 80% 78%, rgba(132, 204, 22, 0.14), transparent 48%)',
    vars: {
      '--bg-primary': '#050F1A',
      '--bg-surface': '#0B2034',
      '--accent-primary': '#00D2FF',
      '--accent-secondary': '#A3E635',
      '--glow-color': 'rgba(0, 210, 255, 0.52)',
      '--border-glow': 'rgba(0, 210, 255, 0.44)',
    },
  },
  {
    id: 'quantum_cosmos',
    shopItemId: 'theme_quantum_obsidian',
    aliasIds: [
      'quantum_cosmos',
      'theme_quantum_obsidian',
      'theme-quantum-obsidian',
      'theme_quantum_cosmos',
    ],
    name_vi: 'Vũ Trụ Lượng Tử',
    badge_vi: 'Orbital',
    rarity: 'Rare',
    isFreeStarter: false,
    backdropKind: 'nebula_stars',
    previewGradient: 'linear-gradient(135deg, #0c0a1f 0%, #24144b 55%, #8b5cf6 100%)',
    backdropCss:
      'radial-gradient(circle at 22% 20%, rgba(139, 92, 246, 0.22), transparent 48%), radial-gradient(circle at 76% 80%, rgba(34, 211, 238, 0.16), transparent 46%)',
    vars: {
      '--bg-primary': '#090817',
      '--bg-surface': '#161331',
      '--accent-primary': '#A78BFA',
      '--accent-secondary': '#22D3EE',
      '--glow-color': 'rgba(167, 139, 250, 0.5)',
      '--border-glow': 'rgba(167, 139, 250, 0.42)',
    },
  },
  {
    id: 'golden_alchemy',
    shopItemId: 'theme_alchemist_gold',
    aliasIds: ['golden_alchemy', 'theme_alchemist_gold', 'theme-alchemist-gold', 'theme_golden_alchemy'],
    name_vi: 'Giả Kim Hoàng Kim',
    badge_vi: 'Au-79',
    rarity: 'Legendary',
    isFreeStarter: false,
    backdropKind: 'gold_dust',
    previewGradient: 'linear-gradient(135deg, #141008 0%, #3a2709 55%, #f59e0b 100%)',
    backdropCss:
      'radial-gradient(circle at 30% 15%, rgba(245, 158, 11, 0.2), transparent 50%), radial-gradient(circle at 80% 82%, rgba(251, 191, 36, 0.14), transparent 45%)',
    vars: {
      '--bg-primary': '#110D07',
      '--bg-surface': '#21190C',
      '--accent-primary': '#FBBF24',
      '--accent-secondary': '#F97316',
      '--glow-color': 'rgba(251, 191, 36, 0.5)',
      '--border-glow': 'rgba(245, 158, 11, 0.44)',
    },
  },
  {
    id: 'cryo_crystal',
    shopItemId: 'theme_cryo_crystal',
    aliasIds: ['cryo_crystal', 'theme_cryo_crystal', 'theme-cryo'],
    name_vi: 'Tinh Thể Băng',
    badge_vi: '-196°C',
    rarity: 'Epic',
    isFreeStarter: false,
    backdropKind: 'cryo_facets',
    previewGradient: 'linear-gradient(135deg, #071622 0%, #10324a 52%, #7dd3fc 100%)',
    backdropCss:
      'radial-gradient(circle at 25% 18%, rgba(125, 211, 252, 0.22), transparent 48%), radial-gradient(circle at 78% 72%, rgba(224, 242, 254, 0.12), transparent 44%)',
    vars: {
      '--bg-primary': '#07131D',
      '--bg-surface': '#102434',
      '--accent-primary': '#7DD3FC',
      '--accent-secondary': '#E0F2FE',
      '--glow-color': 'rgba(125, 211, 252, 0.48)',
      '--border-glow': 'rgba(186, 230, 253, 0.4)',
    },
  },
  {
    id: 'oled_minimal',
    shopItemId: 'theme_oled_minimal',
    aliasIds: ['oled_minimal', 'theme_oled_minimal', 'theme-oled'],
    name_vi: 'Dark OLED',
    badge_vi: 'Tiết Kiệm Pin',
    rarity: 'Rare',
    isFreeStarter: false,
    backdropKind: 'oled_pure',
    previewGradient: 'linear-gradient(135deg, #000000 0%, #090d12 65%, #14b8a6 100%)',
    backdropCss:
      'radial-gradient(circle at 50% 0%, rgba(20, 184, 166, 0.1), transparent 40%)',
    vars: {
      '--bg-primary': '#000000',
      '--bg-surface': '#0A0D12',
      '--accent-primary': '#2DD4BF',
      '--accent-secondary': '#94A3B8',
      '--glow-color': 'rgba(45, 212, 191, 0.34)',
      '--border-glow': 'rgba(45, 212, 191, 0.28)',
    },
  },
] as const;

export const UI_THEME_MAP: Record<ThemeId, ThemeDefinition> = {
  cyberpunk_lab: UI_THEMES[0],
  nuclear_reactor: UI_THEMES[1],
  quantum_cosmos: UI_THEMES[2],
  golden_alchemy: UI_THEMES[3],
  cryo_crystal: UI_THEMES[4],
  oled_minimal: UI_THEMES[5],
};

let activeThemeId: ThemeId = 'cyberpunk_lab';
let previewActive = false;

/** Resolve any canonical ThemeId or Rust Shop item ID to a `ThemeDefinition`. */
export function resolveTheme(themeIdOrShopId?: string | null): ThemeDefinition {
  const key = (themeIdOrShopId ?? '').trim().toLowerCase();
  if (!key) return UI_THEME_MAP.cyberpunk_lab;
  for (const theme of UI_THEMES) {
    if (theme.id === key || theme.shopItemId === key || theme.aliasIds.includes(key)) {
      return theme;
    }
  }
  return UI_THEME_MAP.cyberpunk_lab;
}

/** Check whether a theme is free starter OR present in `ownedItems`. */
export function isThemeOwned(
  themeIdOrShopId: string,
  ownedItems?: readonly string[],
): boolean {
  const theme = resolveTheme(themeIdOrShopId);
  if (theme.isFreeStarter) return true;
  if (!ownedItems || ownedItems.length === 0) return false;
  return ownedItems.some(
    (owned) =>
      owned === theme.id ||
      owned === theme.shopItemId ||
      theme.aliasIds.includes(owned.toLowerCase()),
  );
}

function ensureThemeRuntimeStyles(): void {
  if (typeof document === 'undefined') return;
  if (document.getElementById(THEME_STYLE_ELEMENT_ID)) return;

  const style = document.createElement('style');
  style.id = THEME_STYLE_ELEMENT_ID;
  style.textContent = `
    :root {
      --bg-primary: #0B101B;
      --bg-surface: #141E30;
      --accent-primary: #38BDF8;
      --accent-secondary: #EC4899;
      --glow-color: rgba(56, 189, 248, 0.45);
      --border-glow: rgba(56, 189, 248, 0.35);
      --theme-backdrop: none;
    }
    @keyframes elementaThemeAuraDrift {
      0%, 100% { opacity: 0.72; transform: scale(1); }
      50% { opacity: 1; transform: scale(1.03); }
    }
    body[data-elementa-theme] {
      background-color: var(--bg-primary);
      background-image: var(--theme-backdrop);
      background-attachment: fixed;
      transition: background-color 280ms ease;
    }
  `;
  document.head.appendChild(style);
}

function writeCssVariables(theme: ThemeDefinition, isPreview: boolean): void {
  if (typeof document === 'undefined') return;
  ensureThemeRuntimeStyles();

  const root = document.documentElement;
  for (const [prop, value] of Object.entries(theme.vars)) {
    root.style.setProperty(prop, value);
  }
  root.style.setProperty('--theme-backdrop', theme.backdropCss);
  root.setAttribute('data-elementa-theme', theme.id);
  root.setAttribute('data-theme-preview', isPreview ? 'true' : 'false');
  if (document.body) {
    document.body.setAttribute('data-elementa-theme', theme.id);
  }
}

function readPersistedThemeId(): ThemeId {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
    return 'cyberpunk_lab';
  }
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    return resolveTheme(raw).id;
  } catch {
    return 'cyberpunk_lab';
  }
}

function writePersistedThemeId(themeId: ThemeId): void {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') return;
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, themeId);
  } catch {
    // Ignore storage restriction
  }
}

/**
 * Apply a UI Theme via CSS custom properties on `:root`.
 * - When `isPreview = true`: temporarily updates DOM variables without persisting.
 * - When `isPreview = false`: strictly enforces Ownership Lock if `ownedItems` is provided;
 *   never persists unowned themes.
 */
export function applyTheme(
  themeId: string,
  isPreview = false,
  ownedItems?: readonly string[],
): ApplyThemeResult {
  const theme = resolveTheme(themeId);

  if (isPreview) {
    previewActive = true;
    activeThemeId = theme.id;
    writeCssVariables(theme, true);
    return {
      applied: true,
      persisted: false,
      isPreview: true,
      theme,
    };
  }

  // Strict Ownership Lock check before persisting
  if (ownedItems !== undefined && !isThemeOwned(theme.id, ownedItems)) {
    return {
      applied: false,
      persisted: false,
      isPreview: false,
      theme,
      reason: 'ITEM_NOT_OWNED',
    };
  }

  previewActive = false;
  activeThemeId = theme.id;
  writeCssVariables(theme, false);
  writePersistedThemeId(theme.id);

  return {
    applied: true,
    persisted: true,
    isPreview: false,
    theme,
  };
}

/**
 * Exit live preview and restore the player's owned equipped theme.
 */
export function revertPreviewTheme(ownedEquippedThemeId?: string | null): ThemeDefinition {
  const target = ownedEquippedThemeId
    ? resolveTheme(ownedEquippedThemeId)
    : resolveTheme(readPersistedThemeId());
  previewActive = false;
  activeThemeId = target.id;
  writeCssVariables(target, false);
  return target;
}

/**
 * Boot-time theme restoration synced with authoritative server `user.equipped.theme`.
 */
export function restorePersistedTheme(
  serverEquippedThemeId?: string | null,
  ownedItems?: readonly string[],
): ThemeDefinition {
  const candidate = resolveTheme(serverEquippedThemeId ?? readPersistedThemeId());
  if (ownedItems !== undefined && !isThemeOwned(candidate.id, ownedItems)) {
    const fallback = UI_THEME_MAP.cyberpunk_lab;
    applyTheme(fallback.id, false, ownedItems);
    return fallback;
  }
  applyTheme(candidate.id, false, ownedItems);
  return candidate;
}

export function getActiveThemeId(): ThemeId {
  return activeThemeId;
}

export function isThemePreviewActive(): boolean {
  return previewActive;
}
