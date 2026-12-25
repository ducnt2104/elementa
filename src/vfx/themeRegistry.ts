// ELEMENTA Comprehensive UI Customization & Theme Registry (105 Unique Items across 7 Categories)
// Categories: 'theme' | 'avatar_frame' | 'tcg_board' | 'card_back' | 'battle_hud' | 'cursor_fx' | 'lobby_bg'
// Preserves full backward compatibility with UI_THEMES, applyTheme, revertPreviewTheme, restorePersistedTheme.

import type { CardRarity } from '../services/wasmBridge';

export type ThemeId =
  | 'cyberpunk_lab'
  | 'nuclear_reactor'
  | 'quantum_cosmos'
  | 'golden_alchemy'
  | 'cryo_crystal'
  | 'oled_minimal';

export type CustomizationCategory =
  | 'theme'
  | 'avatar_frame'
  | 'tcg_board'
  | 'card_back'
  | 'battle_hud'
  | 'cursor_fx'
  | 'lobby_bg';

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
  shopItemId: string;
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

export interface CustomizationCategoryMeta {
  id: CustomizationCategory;
  label_vi: string;
  short_vi: string;
  desc_vi: string;
  accentColor: string;
}

export interface UiCustomizationItem {
  id: string;
  shopItemId: string;
  category: CustomizationCategory;
  name_vi: string;
  badge_vi: string;
  description_vi: string;
  rarity: CardRarity;
  currency: 'ELC' | 'ATM';
  price: number;
  isFreeStarter: boolean;
  previewGradient: string;
  accentColor: string;
  secondaryColor: string;
  cssVars: Record<string, string>;
  visualStyle: {
    pattern: string;
    borderStyle: string;
    glowColor: string;
    fxId?: string;
    frameKind?: string;
    boardThemeId?: string;
  };
}

export interface ApplyThemeResult {
  applied: boolean;
  persisted: boolean;
  isPreview: boolean;
  theme: ThemeDefinition;
  reason?: 'ITEM_NOT_OWNED';
}

export interface ApplyCustomizationResult {
  applied: boolean;
  persisted: boolean;
  isPreview: boolean;
  item: UiCustomizationItem;
  reason?: 'ITEM_NOT_OWNED';
}

export const THEME_STORAGE_KEY = 'elementa_v4_equipped_theme';
export const CUSTOMIZATIONS_STORAGE_KEY = 'elementa_equipped_customizations';
const THEME_STYLE_ELEMENT_ID = 'elementa-theme-runtime';

export const CUSTOMIZATION_CATEGORIES: readonly CustomizationCategoryMeta[] = [
  {
    id: 'theme',
    label_vi: 'Giao Diện Hệ Thống',
    short_vi: 'Giao Diện',
    desc_vi: 'Bảng màu chủ đạo, ánh sáng nền & biến CSS toàn ứng dụng',
    accentColor: '#38BDF8',
  },
  {
    id: 'avatar_frame',
    label_vi: 'Khung Avatar Sống',
    short_vi: 'Khung Avatar',
    desc_vi: 'Khung viền chuyển động, quỹ đạo electron & hào quang nguyên tố',
    accentColor: '#F59E0B',
  },
  {
    id: 'tcg_board',
    label_vi: 'Bàn Đấu TCG 3D',
    short_vi: 'Bàn Đấu TCG',
    desc_vi: 'Mặt sân đấu hologram, lưới ô bài & vòng triệu hồi nguyên tố',
    accentColor: '#A855F7',
  },
  {
    id: 'card_back',
    label_vi: 'Lưng Bài Hologram',
    short_vi: 'Lưng Bài',
    desc_vi: 'Hoa văn kim loại mặt sau bộ bài với hiệu ứng nghiêng 3D',
    accentColor: '#EC4899',
  },
  {
    id: 'battle_hud',
    label_vi: 'HUD Chiến Đấu',
    short_vi: 'Battle HUD',
    desc_vi: 'Thanh LP/HP, khung phase & bảng chỉ số giao tranh TCG/MOBA',
    accentColor: '#10B981',
  },
  {
    id: 'cursor_fx',
    label_vi: 'Hiệu Ứng Con Trỏ',
    short_vi: 'Con Trỏ FX',
    desc_vi: 'Vệt hạt nguyên tố & xung kích ánh sáng mỗi lần nhấn chuột',
    accentColor: '#22D3EE',
  },
  {
    id: 'lobby_bg',
    label_vi: 'Phông Nền Sảnh Chính',
    short_vi: 'Nền Sảnh',
    desc_vi: 'Không gian phòng thí nghiệm, tinh vân & lò phản ứng động tại sảnh',
    accentColor: '#F97316',
  },
] as const;

// ============================================================================
// 6 CORE CANONICAL THEMES (100% BACKWARD COMPATIBLE)
// ============================================================================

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

// ============================================================================
// 105 UNIQUE LIVE-PREVIEWABLE UI CUSTOMIZATIONS ACROSS ALL 7 CATEGORIES
// ============================================================================

interface SeedStyle {
  slug: string;
  name_vi: string;
  badge_vi: string;
  desc_vi: string;
  rarity: CardRarity;
  currency: 'ELC' | 'ATM';
  price: number;
  bgPrimary: string;
  bgSurface: string;
  accent: string;
  secondary: string;
  pattern: string;
  isFree?: boolean;
  shopItemId?: string;
  frameKind?: string;
  fxId?: string;
}

const EXTRA_THEMES: readonly SeedStyle[] = [
  { slug: 'alkali_supernova', name_vi: 'Siêu Tân Tinh Kiềm', badge_vi: 'Nhóm IA', desc_vi: 'Ánh cam rực cháy từ phản ứng tỏa nhiệt kim loại kiềm', rarity: 'Epic', currency: 'ELC', price: 1100, bgPrimary: '#160906', bgSurface: '#26110A', accent: '#F97316', secondary: '#FDE047', pattern: 'radial-gradient(circle at 20% 20%, rgba(249,115,22,0.24), transparent 52%)' },
  { slug: 'halogen_toxic', name_vi: 'Buồng Khí Halogen', badge_vi: 'Nhóm VIIA', desc_vi: 'Sắc lục huỳnh quang sắc lạnh của Flo và Clo nguyên chất', rarity: 'Rare', currency: 'ELC', price: 780, bgPrimary: '#06140D', bgSurface: '#0D2418', accent: '#22C55E', secondary: '#A3E635', pattern: 'radial-gradient(circle at 75% 18%, rgba(34,197,94,0.22), transparent 50%)' },
  { slug: 'noble_aurora', name_vi: 'Cực Quang Khí Hiếm', badge_vi: 'Nhóm VIIIA', desc_vi: 'Sắc tím phóng điện Neon – Argon – Xenon êm dịu mắt', rarity: 'Epic', currency: 'ELC', price: 1250, bgPrimary: '#0C081A', bgSurface: '#181030', accent: '#C084FC', secondary: '#38BDF8', pattern: 'radial-gradient(circle at 30% 10%, rgba(192,132,252,0.24), transparent 55%)' },
  { slug: 'thermite_forge', name_vi: 'Lò Nhiệt Nhôm', badge_vi: '2500°C', desc_vi: 'Tông thép nóng chảy rực đỏ từ phản ứng Fe₂O₃ + Al', rarity: 'Legendary', currency: 'ATM', price: 320, bgPrimary: '#140808', bgSurface: '#261012', accent: '#EF4444', secondary: '#FB923C', pattern: 'radial-gradient(circle at 50% 85%, rgba(239,68,68,0.24), transparent 55%)' },
  { slug: 'emerald_catalyst', name_vi: 'Xúc Tác Ngọc Lục Bảo', badge_vi: 'V₂O₅', desc_vi: 'Cân bằng màu xanh ngọc bích tươi sáng, độ tương phản chuẩn WCAG', rarity: 'Rare', currency: 'ELC', price: 720, bgPrimary: '#051513', bgSurface: '#0B2724', accent: '#10B981', secondary: '#2DD4BF', pattern: 'radial-gradient(circle at 22% 75%, rgba(16,185,129,0.2), transparent 48%)' },
  { slug: 'plasma_cobalt', name_vi: 'Hồ Quang Coban', badge_vi: 'Co-27', desc_vi: 'Sắc xanh lam sâu từ ống gia tốc hạt ion hóa', rarity: 'Rare', currency: 'ELC', price: 820, bgPrimary: '#060E1F', bgSurface: '#0E1C3A', accent: '#60A5FA', secondary: '#818CF8', pattern: 'radial-gradient(circle at 80% 22%, rgba(96,165,250,0.22), transparent 48%)' },
  { slug: 'crimson_bromine', name_vi: 'Huyết Dung Dịch Brom', badge_vi: 'Br-35', desc_vi: 'Màu đỏ rượu trầm sang trọng kết hợp viền vàng đồng', rarity: 'Epic', currency: 'ELC', price: 1180, bgPrimary: '#17070C', bgSurface: '#2A0E17', accent: '#F43F5E', secondary: '#FBBF24', pattern: 'radial-gradient(circle at 70% 80%, rgba(244,63,94,0.22), transparent 52%)' },
  { slug: 'platinum_laboratory', name_vi: 'Phòng Sạch Bạch Kim', badge_vi: 'Pt-78', desc_vi: 'Thẩm mỹ tối giản bạc titan cao cấp chuẩn phòng thí nghiệm', rarity: 'Epic', currency: 'ELC', price: 1300, bgPrimary: '#0D1117', bgSurface: '#18202B', accent: '#E2E8F0', secondary: '#38BDF8', pattern: 'radial-gradient(circle at 50% 0%, rgba(226,232,240,0.16), transparent 46%)' },
  { slug: 'lanthanide_prism', name_vi: 'Lăng Kính Đất Hiếm', badge_vi: '4f-Block', desc_vi: 'Hòa sắc hồng phấn – xanh ngọc lấy cảm hứng quang phổ Lantan', rarity: 'Legendary', currency: 'ATM', price: 360, bgPrimary: '#13091B', bgSurface: '#221130', accent: '#EC4899', secondary: '#22D3EE', pattern: 'radial-gradient(circle at 25% 25%, rgba(236,72,153,0.22), transparent 48%)' },
  { slug: 'uranium_eclipse', name_vi: 'Nhật Thực Uranium', badge_vi: 'U-235', desc_vi: 'Lõi bức xạ xanh chanh phát sáng trên nền đen sâu thẳm', rarity: 'MythicIsotope', currency: 'ATM', price: 520, bgPrimary: '#060B06', bgSurface: '#0F1C10', accent: '#A3E635', secondary: '#00D2FF', pattern: 'radial-gradient(circle at 50% 50%, rgba(163,230,53,0.2), transparent 54%)' },
  { slug: 'diamond_lattice', name_vi: 'Mạng Tinh Thể Kim Cương', badge_vi: 'C-sp³', desc_vi: 'Ánh khúc xạ tinh khiết trắng lam lấy cảm hứng thù hình Carbon', rarity: 'Legendary', currency: 'ATM', price: 420, bgPrimary: '#08101C', bgSurface: '#111E32', accent: '#BAE6FD', secondary: '#818CF8', pattern: 'radial-gradient(circle at 60% 15%, rgba(186,230,253,0.22), transparent 50%)' },
  { slug: 'oganesson_singularity', name_vi: 'Điểm Kỳ Dị Oganesson', badge_vi: 'Og-118', desc_vi: 'Chủ đề Thần Thoại nguyên tố 118 với vầng hào quang đa sắc', rarity: 'MythicIsotope', currency: 'ATM', price: 680, bgPrimary: '#090614', bgSurface: '#170E2E', accent: '#F43F5E', secondary: '#A855F7', pattern: 'radial-gradient(circle at 20% 20%, rgba(244,63,94,0.24), transparent 45%), radial-gradient(circle at 80% 80%, rgba(168,85,247,0.22), transparent 48%)' },
];

const AVATAR_FRAME_SEEDS: readonly SeedStyle[] = [
  { slug: 'default', shopItemId: 'frame_default', isFree: true, name_vi: 'Vòng Ion Chuẩn', badge_vi: 'Mặc Định', desc_vi: 'Vòng năng lượng xanh dương ổn định cho mọi nhà giả kim', rarity: 'Common', currency: 'ELC', price: 0, bgPrimary: '#0B101B', bgSurface: '#141E30', accent: '#38BDF8', secondary: '#BAE6FD', pattern: 'conic-gradient(from 0deg, #38bdf8, #0284c7, #38bdf8)', frameKind: 'frame_default' },
  { slug: 'dragon_spine', shopItemId: 'frame_dragon_spine', name_vi: 'Xương Rồng Plasma', badge_vi: 'Khung Động', desc_vi: 'Rồng năng lượng chuyển động 60FPS quanh chân dung', rarity: 'Legendary', currency: 'ATM', price: 380, bgPrimary: '#160B06', bgSurface: '#26140A', accent: '#F97316', secondary: '#FDE047', pattern: 'conic-gradient(from 45deg, #f97316, #fde047, #38bdf8, #f97316)', frameKind: 'frame_dragon_spine' },
  { slug: 'electron_orbit', shopItemId: 'frame_electron_orbit', name_vi: 'Quỹ Đạo Electron 3D', badge_vi: 'Khung Động', desc_vi: '3 vòng orbital electron quay tốc độ cao quanh hạt nhân', rarity: 'Epic', currency: 'ELC', price: 950, bgPrimary: '#071422', bgSurface: '#10243A', accent: '#22D3EE', secondary: '#818CF8', pattern: 'conic-gradient(from 90deg, #22d3ee, #818cf8, #22d3ee)', frameKind: 'frame_electron_orbit' },
  { slug: 'black_hole', shopItemId: 'frame_black_hole', name_vi: 'Chân Trời Sự Kiện', badge_vi: 'Thần Thoại', desc_vi: 'Đĩa bồi tụ hố đen bẻ cong ánh sáng lượng tử', rarity: 'MythicIsotope', currency: 'ATM', price: 540, bgPrimary: '#090612', bgSurface: '#150E26', accent: '#A855F7', secondary: '#F43F5E', pattern: 'conic-gradient(from 0deg, #a855f7, #f43f5e, #06b6d4, #a855f7)', frameKind: 'frame_black_hole' },
  { slug: 'fusion_phoenix', shopItemId: 'frame_fusion_phoenix', name_vi: 'Phượng Hoàng Nhiệt Hạch', badge_vi: 'Thần Thoại', desc_vi: 'Đôi cánh plasma nhiệt hạch rực sáng khi thăng hạng', rarity: 'MythicIsotope', currency: 'ATM', price: 560, bgPrimary: '#18080A', bgSurface: '#2C1014', accent: '#F43F5E', secondary: '#FBBF24', pattern: 'conic-gradient(from 30deg, #f43f5e, #fbbf24, #fb923c, #f43f5e)', frameKind: 'frame_fusion_phoenix' },
  { slug: 'alkali_spark', name_vi: 'Tia Lửa Kim Loại Kiềm', badge_vi: 'Na-11', desc_vi: 'Viền tia lửa cam nổ lách tách chuẩn phản ứng Na + H₂O', rarity: 'Rare', currency: 'ELC', price: 520, bgPrimary: '#150B05', bgSurface: '#261409', accent: '#FB923C', secondary: '#FACC15', pattern: 'conic-gradient(from 0deg, #fb923c, #facc15, #ea580c)' },
  { slug: 'halogen_hex', name_vi: 'Lục Giác Halogen', badge_vi: 'Cl-17', desc_vi: 'Khung lục giác xanh lục với sóng khí clo phát sáng', rarity: 'Rare', currency: 'ELC', price: 560, bgPrimary: '#07150D', bgSurface: '#0F2719', accent: '#22C55E', secondary: '#86EFAC', pattern: 'conic-gradient(from 60deg, #22c55e, #86efac, #15803d)' },
  { slug: 'cryo_diamond', name_vi: 'Băng Tinh Thể Cực Hàn', badge_vi: 'Cryo', desc_vi: 'Các góc cạnh băng tinh thể phát ánh sáng xanh lam', rarity: 'Epic', currency: 'ELC', price: 880, bgPrimary: '#071622', bgSurface: '#10293D', accent: '#7DD3FC', secondary: '#E0F2FE', pattern: 'conic-gradient(from 120deg, #7dd3fc, #e0f2fe, #0284c7)' },
  { slug: 'gold_crown', name_vi: 'Vương Miện Hoàng Kim Au-79', badge_vi: 'Au-79', desc_vi: 'Khung vàng nguyên khối khảm quang phổ lấp lánh', rarity: 'Legendary', currency: 'ATM', price: 340, bgPrimary: '#151006', bgSurface: '#271E0B', accent: '#FBBF24', secondary: '#FEF08A', pattern: 'conic-gradient(from 0deg, #fbbf24, #fef08a, #d97706, #fbbf24)' },
  { slug: 'cherenkov_ring', name_vi: 'Vòng Bức Xạ Cherenkov', badge_vi: 'U-235', desc_vi: 'Hào quang xanh điện từ đặc trưng của lò hạt nhân', rarity: 'Epic', currency: 'ELC', price: 1020, bgPrimary: '#05121E', bgSurface: '#0A2236', accent: '#00D2FF', secondary: '#A3E635', pattern: 'conic-gradient(from 90deg, #00d2ff, #a3e635, #0284c7)' },
  { slug: 'benzene_ring', name_vi: 'Vòng Thơm Benzen C₆H₆', badge_vi: 'Hữu Cơ', desc_vi: 'Vòng lục giác liên kết cộng hưởng hữu cơ mượt mà', rarity: 'Rare', currency: 'ELC', price: 620, bgPrimary: '#110A1E', bgSurface: '#1F1236', accent: '#C084FC', secondary: '#F472B6', pattern: 'conic-gradient(from 30deg, #c084fc, #f472b6, #7c3aed)' },
  { slug: 'tesla_coil', name_vi: 'Cuộn Hồ Quang Tesla', badge_vi: 'Cao Áp', desc_vi: 'Tia chớp điện hóa chạy quanh khung viền sắc nét', rarity: 'Epic', currency: 'ELC', price: 960, bgPrimary: '#071220', bgSurface: '#10233B', accent: '#06B6D4', secondary: '#E0F2FE', pattern: 'conic-gradient(from 180deg, #06b6d4, #e0f2fe, #2563eb)' },
  { slug: 'titanium_crest', name_vi: 'Huy Hiệu Titan Cơ Khí', badge_vi: 'Ti-22', desc_vi: 'Khung kim loại phay xước chịu lực cho cao thủ MOBA', rarity: 'Rare', currency: 'ELC', price: 640, bgPrimary: '#0F172A', bgSurface: '#1E293B', accent: '#94A3B8', secondary: '#38BDF8', pattern: 'conic-gradient(from 0deg, #94a3b8, #f8fafc, #38bdf8, #475569)' },
  { slug: 'noble_halo', name_vi: 'Thánh Quang Khí Hiếm', badge_vi: 'He-Ne', desc_vi: 'Vòng quang phổ đa tần số phát sáng dịu nhẹ', rarity: 'Legendary', currency: 'ATM', price: 310, bgPrimary: '#10091E', bgSurface: '#1E1138', accent: '#A855F7', secondary: '#2DD4BF', pattern: 'conic-gradient(from 45deg, #a855f7, #2dd4bf, #38bdf8, #a855f7)' },
  { slug: 'catalyst_prism', name_vi: 'Lăng Kính Xúc Tác', badge_vi: 'Pt-Pd', desc_vi: 'Khung lăng kính tán sắc cầu vồng mỗi khi chiến thắng', rarity: 'Legendary', currency: 'ATM', price: 390, bgPrimary: '#0D0B18', bgSurface: '#1A162F', accent: '#F472B6', secondary: '#FBBF24', pattern: 'conic-gradient(from 0deg, #f472b6, #fbbf24, #34d399, #38bdf8, #f472b6)' },
];

const TCG_BOARD_SEEDS: readonly SeedStyle[] = [
  { slug: 'default', shopItemId: 'playmat_default', isFree: true, name_vi: 'Sàn Đấu Phòng Lab Chuẩn', badge_vi: 'Mặc Định', desc_vi: 'Lưới chiến thuật 5+5 chuẩn phòng thí nghiệm nguyên tố', rarity: 'Common', currency: 'ELC', price: 0, bgPrimary: '#09111F', bgSurface: '#122238', accent: '#38BDF8', secondary: '#6366F1', pattern: 'repeating-linear-gradient(90deg, rgba(56,189,248,0.12) 0 1px, transparent 1px 28px)' },
  { slug: 'quantum_grid', shopItemId: 'playmat_quantum_grid', name_vi: 'Lưới Lượng Tử Orbital', badge_vi: '3D Holo', desc_vi: 'Vòng triệu hồi orbital xanh tím với hạt năng lượng bay lên', rarity: 'Rare', currency: 'ELC', price: 750, bgPrimary: '#0B091D', bgSurface: '#18143A', accent: '#A78BFA', secondary: '#22D3EE', pattern: 'radial-gradient(circle at 50% 50%, rgba(167,139,250,0.28), transparent 60%)' },
  { slug: 'volcanic_forge', shopItemId: 'playmat_volcanic_forge', name_vi: 'Lò Phản Ứng Dung Nham', badge_vi: 'Nhiệt Nhôm', desc_vi: 'Sàn thép nung đỏ với tàn tro tỏa nhiệt mỗi lần tấn công', rarity: 'Epic', currency: 'ELC', price: 1150, bgPrimary: '#1A0906', bgSurface: '#2F120C', accent: '#F97316', secondary: '#EF4444', pattern: 'radial-gradient(circle at 50% 60%, rgba(249,115,22,0.3), transparent 64%)' },
  { slug: 'cryo_glacier', shopItemId: 'playmat_cryo_glacier', name_vi: 'Đấu Trường Băng Cực', badge_vi: '-196°C', desc_vi: 'Mặt băng tinh thể phản chiếu ánh sáng khi triệu hồi', rarity: 'Epic', currency: 'ELC', price: 1100, bgPrimary: '#061522', bgSurface: '#0F2A40', accent: '#7DD3FC', secondary: '#E0F2FE', pattern: 'radial-gradient(circle at 50% 45%, rgba(125,211,252,0.28), transparent 60%)' },
  { slug: 'acid_ocean', name_vi: 'Biển Axit H₂SO₄', badge_vi: 'pH 0.5', desc_vi: 'Mặt sàn dung dịch axit phát sáng lục ăn mòn chiến thuật', rarity: 'Rare', currency: 'ELC', price: 820, bgPrimary: '#07160B', bgSurface: '#102C16', accent: '#84CC16', secondary: '#22C55E', pattern: 'radial-gradient(circle at 50% 50%, rgba(132,204,22,0.26), transparent 62%)' },
  { slug: 'golden_sanctum', name_vi: 'Thánh Điện Giả Kim Au-79', badge_vi: 'Hoàng Kim', desc_vi: 'Vòng trận pháp giả kim khắc vàng sáng lấp lánh', rarity: 'Legendary', currency: 'ATM', price: 360, bgPrimary: '#161106', bgSurface: '#2A200C', accent: '#FBBF24', secondary: '#F59E0B', pattern: 'radial-gradient(circle at 50% 50%, rgba(251,191,36,0.3), transparent 62%)' },
  { slug: 'cherenkov_core', name_vi: 'Lõi Lò Phản Ứng Cherenkov', badge_vi: 'Hạt Nhân', desc_vi: 'Bể nước nặng phát bức xạ xanh cực mạnh ở trung tâm bàn', rarity: 'Legendary', currency: 'ATM', price: 400, bgPrimary: '#04121E', bgSurface: '#09243A', accent: '#00D2FF', secondary: '#A3E635', pattern: 'radial-gradient(circle at 50% 50%, rgba(0,210,255,0.32), transparent 60%)' },
  { slug: 'electro_arena', name_vi: 'Sàn Điện Phân Cao Áp', badge_vi: 'Anode-Cathode', desc_vi: 'Hai cực điện trường phát tia hồ quang giữa hai bên sân', rarity: 'Epic', currency: 'ELC', price: 1050, bgPrimary: '#061224', bgSurface: '#0F2442', accent: '#22D3EE', secondary: '#60A5FA', pattern: 'linear-gradient(90deg, rgba(34,211,238,0.22), transparent 50%, rgba(96,165,250,0.22))' },
  { slug: 'organic_matrix', name_vi: 'Mạng Lưới Phân Tử Carbon', badge_vi: 'Graphene', desc_vi: 'Cấu trúc tổ ong graphene siêu bền phủ kín mặt sân', rarity: 'Rare', currency: 'ELC', price: 790, bgPrimary: '#100A1B', bgSurface: '#1D1230', accent: '#C084FC', secondary: '#EC4899', pattern: 'radial-gradient(circle at 50% 50%, rgba(192,132,252,0.24), transparent 62%)' },
  { slug: 'noble_sanctuary', name_vi: 'Thánh Địa Khí Hiếm', badge_vi: 'Bất Diệt', desc_vi: 'Bàn đấu khí hiếm bảo hộ với màn chắn quang học tím lam', rarity: 'Epic', currency: 'ELC', price: 1200, bgPrimary: '#0C091F', bgSurface: '#18123B', accent: '#8B5CF6', secondary: '#38BDF8', pattern: 'radial-gradient(circle at 50% 50%, rgba(139,92,246,0.28), transparent 62%)' },
  { slug: 'alloy_citadel', name_vi: 'Thành Trì Hợp Kim Titan', badge_vi: 'D-Block', desc_vi: 'Sàn kim loại công nghiệp khắc vạch tọa độ chiến thuật', rarity: 'Rare', currency: 'ELC', price: 760, bgPrimary: '#0E1520', bgSurface: '#1B273A', accent: '#60A5FA', secondary: '#CBD5E1', pattern: 'linear-gradient(135deg, rgba(96,165,250,0.2), transparent 60%)' },
  { slug: 'solar_fusion', name_vi: 'Bề Mặt Nhiệt Hạch Mặt Trời', badge_vi: 'H → He', desc_vi: 'Vầng hào quang nhiệt hạch rực rỡ cho những trận quyết đấu', rarity: 'MythicIsotope', currency: 'ATM', price: 540, bgPrimary: '#190B05', bgSurface: '#2F1508', accent: '#FBBF24', secondary: '#F43F5E', pattern: 'radial-gradient(circle at 50% 50%, rgba(251,191,36,0.34), rgba(244,63,94,0.16) 45%, transparent 72%)' },
  { slug: 'aurora_observatory', name_vi: 'Đài Quan Sát Cực Quang', badge_vi: 'Ionosphere', desc_vi: 'Dải cực quang xanh ngọc uốn lượn phía chân trời sân đấu', rarity: 'Epic', currency: 'ELC', price: 1180, bgPrimary: '#06161B', bgSurface: '#0D2B33', accent: '#2DD4BF', secondary: '#818CF8', pattern: 'linear-gradient(125deg, rgba(45,212,191,0.26), rgba(129,140,248,0.22), transparent)' },
  { slug: 'periodic_monolith', name_vi: 'Đài Tưởng Niệm 118 Nguyên Tố', badge_vi: 'IUPAC', desc_vi: 'Khắc chìm toàn bộ lưới bảng tuần hoàn phát sáng tinh tế', rarity: 'Legendary', currency: 'ATM', price: 390, bgPrimary: '#0A101D', bgSurface: '#15223B', accent: '#38BDF8', secondary: '#FBBF24', pattern: 'radial-gradient(circle at 50% 50%, rgba(56,189,248,0.28), rgba(251,191,36,0.14) 55%, transparent 72%)' },
  { slug: 'singularity_horizon', name_vi: 'Sàn Đấu Điểm Kỳ Dị', badge_vi: 'Og-118', desc_vi: 'Vòng xoáy không thời gian lượng tử phản ứng theo LP', rarity: 'MythicIsotope', currency: 'ATM', price: 620, bgPrimary: '#0A0614', bgSurface: '#190F30', accent: '#F43F5E', secondary: '#22D3EE', pattern: 'radial-gradient(circle at 50% 50%, rgba(244,63,94,0.3), rgba(34,211,238,0.18) 50%, transparent 74%)' },
];

const CARD_BACK_SEEDS: readonly SeedStyle[] = [
  { slug: 'default', shopItemId: 'cardback_default', isFree: true, name_vi: 'Lưng Bài Nguyên Tử Chuẩn', badge_vi: 'Mặc Định', desc_vi: 'Biểu trưng quỹ đạo ELEMENTA xanh dương kim loại', rarity: 'Common', currency: 'ELC', price: 0, bgPrimary: '#0B1325', bgSurface: '#152544', accent: '#38BDF8', secondary: '#0284C7', pattern: 'radial-gradient(circle at 50% 50%, rgba(56,189,248,0.32), transparent 65%)' },
  { slug: 'atomic_crest', shopItemId: 'cardback_atomic_crest', name_vi: 'Huy Hiệu Lượng Tử Holo', badge_vi: 'Hologram', desc_vi: 'Hoa văn orbital 3 lớp đổi màu theo góc nghiêng 3D', rarity: 'Rare', currency: 'ELC', price: 540, bgPrimary: '#0E0A24', bgSurface: '#1D1545', accent: '#A78BFA', secondary: '#22D3EE', pattern: 'linear-gradient(135deg, rgba(167,139,250,0.35), rgba(34,211,238,0.28))' },
  { slug: 'golden_seal', shopItemId: 'cardback_golden_seal', name_vi: 'Ấn Ký Hoàng Kim Au-79', badge_vi: 'Vàng Ròng', desc_vi: 'Lá bài bọc vàng 24K khắc ký hiệu giả kim cổ điển', rarity: 'Legendary', currency: 'ATM', price: 290, bgPrimary: '#1A1205', bgSurface: '#33240B', accent: '#FBBF24', secondary: '#FEF08A', pattern: 'linear-gradient(135deg, rgba(251,191,36,0.42), rgba(245,158,11,0.18))' },
  { slug: 'alkali_flame', name_vi: 'Ngọn Lửa Natri Bùng Nổ', badge_vi: 'Tỏa Nhiệt', desc_vi: 'Lưng bài rực cháy với đường nứt plasma vàng cam', rarity: 'Rare', currency: 'ELC', price: 580, bgPrimary: '#1A0B05', bgSurface: '#321409', accent: '#F97316', secondary: '#FDE047', pattern: 'radial-gradient(circle at 50% 50%, rgba(249,115,22,0.4), transparent 65%)' },
  { slug: 'halogen_sigil', name_vi: 'Ấn Chương Halogen', badge_vi: 'Oxi Hóa', desc_vi: 'Biểu tượng nhóm VIIA phát sáng lục lam sắc bén', rarity: 'Rare', currency: 'ELC', price: 560, bgPrimary: '#07170E', bgSurface: '#10301D', accent: '#22C55E', secondary: '#86EFAC', pattern: 'radial-gradient(circle at 50% 50%, rgba(34,197,94,0.35), transparent 65%)' },
  { slug: 'cryo_flake', name_vi: 'Bông Tuyết Nitơ Lỏng', badge_vi: 'N₂ -196°C', desc_vi: 'Hình học tinh thể băng 6 cánh lấp lánh ánh bạc', rarity: 'Epic', currency: 'ELC', price: 890, bgPrimary: '#061624', bgSurface: '#0F2E47', accent: '#7DD3FC', secondary: '#E0F2FE', pattern: 'radial-gradient(circle at 50% 50%, rgba(125,211,252,0.38), transparent 62%)' },
  { slug: 'cherenkov_prism', name_vi: 'Lăng Kính Cherenkov', badge_vi: 'Bức Xạ', desc_vi: 'Lõi bức xạ xanh sáng chói bao quanh bởi vòng hạt nhân', rarity: 'Epic', currency: 'ELC', price: 980, bgPrimary: '#041422', bgSurface: '#0A2942', accent: '#00D2FF', secondary: '#A3E635', pattern: 'linear-gradient(145deg, rgba(0,210,255,0.4), rgba(163,230,53,0.22))' },
  { slug: 'graphene_weave', name_vi: 'Sợi Graphene Đen Tuyền', badge_vi: 'Carbon', desc_vi: 'Vân lục giác carbon đen mờ viền ánh tím công nghệ', rarity: 'Rare', currency: 'ELC', price: 620, bgPrimary: '#0B0D14', bgSurface: '#161B29', accent: '#94A3B8', secondary: '#A855F7', pattern: 'repeating-linear-gradient(60deg, rgba(168,85,247,0.2) 0 2px, transparent 2px 14px)' },
  { slug: 'acid_flask', name_vi: 'Bình Cầu Axit Chuẩn Độ', badge_vi: 'HCl-H₂SO₄', desc_vi: 'Hình ảnh bình thí nghiệm phát quang cùng vạch chia pH', rarity: 'Rare', currency: 'ELC', price: 590, bgPrimary: '#0A1708', bgSurface: '#152F11', accent: '#84CC16', secondary: '#34D399', pattern: 'radial-gradient(circle at 50% 60%, rgba(132,204,22,0.36), transparent 62%)' },
  { slug: 'tesla_arc', name_vi: 'Tia Chớp Điện Hóa', badge_vi: 'Cao Áp', desc_vi: 'Mạng tia hồ quang đan xen dọc mặt sau thẻ bài', rarity: 'Epic', currency: 'ELC', price: 920, bgPrimary: '#061326', bgSurface: '#0E274A', accent: '#06B6D4', secondary: '#E0F2FE', pattern: 'linear-gradient(120deg, rgba(6,182,212,0.38), rgba(59,130,246,0.22))' },
  { slug: 'noble_nebula', name_vi: 'Tinh Vân Khí Hiếm', badge_vi: 'Neon-Argon', desc_vi: 'Hiệu ứng dải ngân hà tím hồng mịn như pha lê', rarity: 'Epic', currency: 'ELC', price: 990, bgPrimary: '#120822', bgSurface: '#241142', accent: '#C084FC', secondary: '#EC4899', pattern: 'radial-gradient(circle at 35% 35%, rgba(236,72,153,0.36), rgba(192,132,252,0.22) 60%)' },
  { slug: 'crimson_thermite', name_vi: 'Lõi Nhiệt Nhôm Đỏ Thẫm', badge_vi: 'Fe-Al', desc_vi: 'Mặt sau giáp đỏ rực với đường vân kim loại nung chảy', rarity: 'Epic', currency: 'ELC', price: 940, bgPrimary: '#1A080A', bgSurface: '#321015', accent: '#EF4444', secondary: '#FB923C', pattern: 'linear-gradient(135deg, rgba(239,68,68,0.4), rgba(251,146,60,0.22))' },
  { slug: 'platinum_mirror', name_vi: 'Gương Bạch Kim Pt-78', badge_vi: 'Kim Loại Quý', desc_vi: 'Phản chiếu ánh sáng gương bạc sang trọng tuyệt đối', rarity: 'Legendary', currency: 'ATM', price: 320, bgPrimary: '#11161F', bgSurface: '#222C3D', accent: '#F8FAFC', secondary: '#38BDF8', pattern: 'linear-gradient(135deg, rgba(248,250,252,0.36), rgba(56,189,248,0.24))' },
  { slug: 'fusion_dragon', name_vi: 'Long Ấn Dung Hợp', badge_vi: 'Huyền Thoại', desc_vi: 'Biểu tượng rồng nguyên tố quấn quanh lõi hợp chất', rarity: 'Legendary', currency: 'ATM', price: 380, bgPrimary: '#160A18', bgSurface: '#2C1430', accent: '#F43F5E', secondary: '#FBBF24', pattern: 'linear-gradient(135deg, rgba(244,63,94,0.42), rgba(251,191,36,0.3))' },
  { slug: 'mythic_isotope', name_vi: 'Đồng Vị Thần Thoại 118', badge_vi: 'Thần Thoại', desc_vi: 'Hào quang cầu vồng lăng kính độc quyền bậc cao nhất', rarity: 'MythicIsotope', currency: 'ATM', price: 520, bgPrimary: '#0E071B', bgSurface: '#1D0F38', accent: '#F43F5E', secondary: '#22D3EE', pattern: 'linear-gradient(125deg, rgba(244,63,94,0.42), rgba(251,191,36,0.35), rgba(34,211,238,0.4))' },
];

const BATTLE_HUD_SEEDS: readonly SeedStyle[] = [
  { slug: 'default', isFree: true, name_vi: 'HUD Chiến Thuật Chuẩn', badge_vi: 'Mặc Định', desc_vi: 'Thanh LP/HP rõ nét, chỉ thị phase trực quan tốc độ cao', rarity: 'Common', currency: 'ELC', price: 0, bgPrimary: '#0B101B', bgSurface: '#141E30', accent: '#38BDF8', secondary: '#34D399', pattern: 'linear-gradient(90deg, #38bdf8, #34d399)' },
  { slug: 'cyber_visor', name_vi: 'Kính Ngắm Cyber HUD', badge_vi: 'Sci-Fi', desc_vi: 'Khung đo năng lượng sắc cạnh với vạch chia điện tử', rarity: 'Rare', currency: 'ELC', price: 620, bgPrimary: '#081220', bgSurface: '#11253E', accent: '#22D3EE', secondary: '#EC4899', pattern: 'linear-gradient(90deg, #22d3ee, #ec4899)' },
  { slug: 'alkali_overdrive', name_vi: 'HUD Quá Tải Kiềm', badge_vi: 'Tỏa Nhiệt', desc_vi: 'Thanh năng lượng bốc lửa cam vàng khi LP thấp', rarity: 'Rare', currency: 'ELC', price: 680, bgPrimary: '#170B05', bgSurface: '#2C150A', accent: '#F97316', secondary: '#FDE047', pattern: 'linear-gradient(90deg, #f97316, #fde047)' },
  { slug: 'cherenkov_telemetry', name_vi: 'Bảng Đo Lò Hạt Nhân', badge_vi: 'Cherenkov', desc_vi: 'Giao diện đo bức xạ xanh lam kèm đèn cảnh báo cao trào', rarity: 'Epic', currency: 'ELC', price: 980, bgPrimary: '#05121D', bgSurface: '#0B2438', accent: '#00D2FF', secondary: '#A3E635', pattern: 'linear-gradient(90deg, #00d2ff, #a3e635)' },
  { slug: 'golden_royal', name_vi: 'HUD Hoàng Kim Vương Giả', badge_vi: 'Au-79', desc_vi: 'Khung thanh máu mạ vàng kim sang trọng dễ quan sát', rarity: 'Legendary', currency: 'ATM', price: 320, bgPrimary: '#161106', bgSurface: '#29200C', accent: '#FBBF24', secondary: '#F97316', pattern: 'linear-gradient(90deg, #fbbf24, #f97316)' },
  { slug: 'cryo_crystal', name_vi: 'HUD Tinh Thể Băng', badge_vi: 'Cryo', desc_vi: 'Thanh chỉ số trong suốt mát mắt tựa tinh thể băng', rarity: 'Rare', currency: 'ELC', price: 690, bgPrimary: '#071521', bgSurface: '#10293F', accent: '#7DD3FC', secondary: '#E0F2FE', pattern: 'linear-gradient(90deg, #7dd3fc, #e0f2fe)' },
  { slug: 'acid_gauge', name_vi: 'Thước Đo pH Axit', badge_vi: 'pH 0–14', desc_vi: 'Thanh máu đổi sắc theo dải màu chỉ thị quỳ tím', rarity: 'Epic', currency: 'ELC', price: 920, bgPrimary: '#08160C', bgSurface: '#112B18', accent: '#84CC16', secondary: '#10B981', pattern: 'linear-gradient(90deg, #ef4444, #fbbf24, #84cc16, #38bdf8)' },
  { slug: 'quantum_minimal', name_vi: 'HUD Tối Giản Lượng Tử', badge_vi: 'Pro Esports', desc_vi: 'Gọn nhẹ tối đa diện tích nhìn chiến trường cho đấu rank', rarity: 'Rare', currency: 'ELC', price: 650, bgPrimary: '#070910', bgSurface: '#111626', accent: '#A78BFA', secondary: '#38BDF8', pattern: 'linear-gradient(90deg, #a78bfa, #38bdf8)' },
  { slug: 'plasma_crimson', name_vi: 'HUD Huyết Plasma', badge_vi: 'Chiến Binh', desc_vi: 'Tông đỏ đen kịch tính dành cho lối chơi tấn công tổng lực', rarity: 'Epic', currency: 'ELC', price: 960, bgPrimary: '#17070B', bgSurface: '#2B0E16', accent: '#F43F5E', secondary: '#FB923C', pattern: 'linear-gradient(90deg, #f43f5e, #fb923c)' },
  { slug: 'oled_stealth', name_vi: 'HUD Tàng Hình OLED', badge_vi: 'Siêu Mượt', desc_vi: 'Nền đen tuyệt đối tương phản xanh ngọc bảo vệ mắt', rarity: 'Rare', currency: 'ELC', price: 580, bgPrimary: '#000000', bgSurface: '#0B1014', accent: '#2DD4BF', secondary: '#94A3B8', pattern: 'linear-gradient(90deg, #2dd4bf, #94a3b8)' },
  { slug: 'noble_neon', name_vi: 'HUD Đèn Khí Hiếm Neon', badge_vi: 'Synthwave', desc_vi: 'Đường viền ống neon tím hồng rực rỡ sắc nét', rarity: 'Epic', currency: 'ELC', price: 1020, bgPrimary: '#11081F', bgSurface: '#21103A', accent: '#EC4899', secondary: '#22D3EE', pattern: 'linear-gradient(90deg, #ec4899, #22d3ee)' },
  { slug: 'titanium_tactical', name_vi: 'HUD Chiến Thuật Titan', badge_vi: 'Hợp Kim', desc_vi: 'Vỏ thép phay xước phong cách trung tâm chỉ huy', rarity: 'Rare', currency: 'ELC', price: 700, bgPrimary: '#0F172A', bgSurface: '#1E293B', accent: '#60A5FA', secondary: '#E2E8F0', pattern: 'linear-gradient(90deg, #60a5fa, #e2e8f0)' },
  { slug: 'aurora_wave', name_vi: 'HUD Sóng Cực Quang', badge_vi: 'Ion', desc_vi: 'Thanh HP chuyển sắc cực quang mượt mà từng khung hình', rarity: 'Epic', currency: 'ELC', price: 1080, bgPrimary: '#06151B', bgSurface: '#0E2B35', accent: '#2DD4BF', secondary: '#818CF8', pattern: 'linear-gradient(90deg, #2dd4bf, #818cf8)' },
  { slug: 'catalyst_legend', name_vi: 'HUD Xúc Tác Huyền Thoại', badge_vi: 'Cao Thủ', desc_vi: 'Khung đo động phát sáng vàng kim mỗi khi tạo chuỗi phản ứng', rarity: 'Legendary', currency: 'ATM', price: 370, bgPrimary: '#140E08', bgSurface: '#261B10', accent: '#FBBF24', secondary: '#38BDF8', pattern: 'linear-gradient(90deg, #fbbf24, #38bdf8)' },
  { slug: 'singularity_prism', name_vi: 'HUD Điểm Kỳ Dị 118', badge_vi: 'Thần Thoại', desc_vi: 'Thiết kế cầu vồng quang phổ tinh khiết cho bậc Thần Thoại', rarity: 'MythicIsotope', currency: 'ATM', price: 510, bgPrimary: '#0B0616', bgSurface: '#180E2E', accent: '#F43F5E', secondary: '#22D3EE', pattern: 'linear-gradient(90deg, #f43f5e, #fbbf24, #22d3ee, #a855f7)' },
];

const CURSOR_FX_SEEDS: readonly SeedStyle[] = [
  { slug: 'default', isFree: true, name_vi: 'Xung Ion Chuẩn', badge_vi: 'Mặc Định', desc_vi: 'Sóng xung kích xanh nhẹ mỗi lần nhấn chọn thẻ bài', rarity: 'Common', currency: 'ELC', price: 0, bgPrimary: '#0B101B', bgSurface: '#141E30', accent: '#38BDF8', secondary: '#E0F2FE', pattern: 'radial-gradient(circle, #38bdf8, transparent 70%)', fxId: 'fx_ui_click_quantum' },
  { slug: 'alkali_sparks', name_vi: 'Tia Lửa Natri', badge_vi: 'Nhóm IA', desc_vi: 'Bắn tia lửa cam rực mỗi khi nhấn nút và kéo thẻ', rarity: 'Rare', currency: 'ELC', price: 480, bgPrimary: '#180B05', bgSurface: '#2C1509', accent: '#F97316', secondary: '#FDE047', pattern: 'radial-gradient(circle, #f97316, transparent 70%)', fxId: 'ui_click_shockwave_alkali_t2' },
  { slug: 'arc_lightning', name_vi: 'Hồ Quang Cao Áp', badge_vi: 'Điện Hóa', desc_vi: 'Phóng tia điện xanh chói theo quỹ đạo con trỏ', rarity: 'Epic', currency: 'ELC', price: 840, bgPrimary: '#061422', bgSurface: '#0D2640', accent: '#06B6D4', secondary: '#E0F2FE', pattern: 'radial-gradient(circle, #06b6d4, transparent 70%)', fxId: 'ui_click_shockwave_arc_lightning_t3' },
  { slug: 'cryo_shards', name_vi: 'Mảnh Tinh Thể Băng', badge_vi: 'Cryo', desc_vi: 'Rải mảnh tinh thể băng trong suốt khi di chuyển chuột', rarity: 'Rare', currency: 'ELC', price: 540, bgPrimary: '#061624', bgSurface: '#0E2A42', accent: '#7DD3FC', secondary: '#E0F2FE', pattern: 'radial-gradient(circle, #7dd3fc, transparent 70%)', fxId: 'ui_cursor_trail_cryo_crystal_t2' },
  { slug: 'acid_bubbles', name_vi: 'Bọt Sủi Axit', badge_vi: 'pH 1.0', desc_vi: 'Hạt bọt xanh lục sủi tăm vui mắt theo đầu con trỏ', rarity: 'Rare', currency: 'ELC', price: 510, bgPrimary: '#08170B', bgSurface: '#112E17', accent: '#84CC16', secondary: '#4ADE80', pattern: 'radial-gradient(circle, #84cc16, transparent 70%)', fxId: 'ui_cursor_trail_acid_corrosive_t2' },
  { slug: 'gold_alchemy', name_vi: 'Bụi Vàng Giả Kim', badge_vi: 'Au-79', desc_vi: 'Vệt bụi vàng lấp lánh quý phái trên mọi thao tác', rarity: 'Legendary', currency: 'ATM', price: 260, bgPrimary: '#171106', bgSurface: '#2C210C', accent: '#FBBF24', secondary: '#FEF08A', pattern: 'radial-gradient(circle, #fbbf24, transparent 70%)', fxId: 'ui_equip_flash_catalyst_gold_t3' },
  { slug: 'noble_rings', name_vi: 'Vòng Sóng Khí Hiếm', badge_vi: 'Neon', desc_vi: 'Vòng tròn đồng tâm màu tím phát sáng mượt mà', rarity: 'Rare', currency: 'ELC', price: 560, bgPrimary: '#100820', bgSurface: '#1E103B', accent: '#A855F7', secondary: '#38BDF8', pattern: 'radial-gradient(circle, #a855f7, transparent 70%)', fxId: 'ui_click_shockwave_noble_gas_t2' },
  { slug: 'plasma_comet', name_vi: 'Sao Chổi Plasma', badge_vi: 'Nhiệt Hạch', desc_vi: 'Đuôi sao chổi đỏ cam rực cháy tốc độ cao', rarity: 'Epic', currency: 'ELC', price: 890, bgPrimary: '#1A0808', bgSurface: '#311010', accent: '#EF4444', secondary: '#FB923C', pattern: 'radial-gradient(circle, #ef4444, transparent 70%)', fxId: 'ui_cursor_trail_plasma_fire_t3' },
  { slug: 'nuclear_pulse', name_vi: 'Xung Cherenkov Xanh', badge_vi: 'U-235', desc_vi: 'Hạt bức xạ phát sáng xanh chanh mỗi lần chạm', rarity: 'Epic', currency: 'ELC', price: 940, bgPrimary: '#07140A', bgSurface: '#0F2815', accent: '#A3E635', secondary: '#00D2FF', pattern: 'radial-gradient(circle, #a3e635, transparent 70%)', fxId: 'ui_click_shockwave_nuclear_fission_t3' },
  { slug: 'magnetic_orbit', name_vi: 'Quỹ Đạo Từ Trường', badge_vi: 'Fe-Co-Ni', desc_vi: 'Đường sức từ xoay tròn theo vị trí con trỏ', rarity: 'Rare', currency: 'ELC', price: 590, bgPrimary: '#0A0F24', bgSurface: '#141E44', accent: '#6366F1', secondary: '#22D3EE', pattern: 'radial-gradient(circle, #6366f1, transparent 70%)', fxId: 'ui_tab_resonance_magnetic_pulse_t2' },
  { slug: 'organic_petals', name_vi: 'Chuỗi Hạt Hữu Cơ', badge_vi: 'C-H-O', desc_vi: 'Dải ruy-băng phân tử hồng tím uốn lượn mềm mại', rarity: 'Rare', currency: 'ELC', price: 550, bgPrimary: '#15091E', bgSurface: '#281139', accent: '#C084FC', secondary: '#F472B6', pattern: 'radial-gradient(circle, #c084fc, transparent 70%)', fxId: 'ui_page_transition_organic_chain_t2' },
  { slug: 'halogen_vapor', name_vi: 'Làn Khói Halogen', badge_vi: 'F-Cl', desc_vi: 'Làn sương xanh lục lan tỏa nhẹ khi rê qua lá bài', rarity: 'Rare', currency: 'ELC', price: 530, bgPrimary: '#06150E', bgSurface: '#0D291C', accent: '#22C55E', secondary: '#86EFAC', pattern: 'radial-gradient(circle, #22c55e, transparent 70%)', fxId: 'ui_hover_metallic_halogen_t2' },
  { slug: 'lanthanide_glint', name_vi: 'Ánh Kim Lantan', badge_vi: '4f-Prism', desc_vi: 'Lóe sáng hồng ngọc cao cấp khi kích hoạt kỹ năng', rarity: 'Epic', currency: 'ELC', price: 910, bgPrimary: '#18081A', bgSurface: '#2E1032', accent: '#EC4899', secondary: '#38BDF8', pattern: 'radial-gradient(circle, #ec4899, transparent 70%)', fxId: 'ui_hover_metallic_lanthanide_t3' },
  { slug: 'quantum_void', name_vi: 'Chân Không Lượng Tử', badge_vi: 'Huyền Thoại', desc_vi: 'Vệt hạt không gian xoáy nhẹ kèm sóng xung kích tím đỏ', rarity: 'Legendary', currency: 'ATM', price: 290, bgPrimary: '#0B081B', bgSurface: '#171036', accent: '#818CF8', secondary: '#F43F5E', pattern: 'radial-gradient(circle, #818cf8, #f43f5e, transparent 72%)', fxId: 'ui_click_shockwave_quantum_void_t3' },
  { slug: 'rainbow_prism', name_vi: 'Quang Phổ Thần Thoại', badge_vi: 'Thần Thoại', desc_vi: 'Phát tán đủ 7 sắc quang phổ nguyên tử sau mỗi thao tác', rarity: 'MythicIsotope', currency: 'ATM', price: 420, bgPrimary: '#11081A', bgSurface: '#211033', accent: '#F43F5E', secondary: '#22D3EE', pattern: 'conic-gradient(#f43f5e, #fbbf24, #22c55e, #38bdf8, #a855f7, #f43f5e)', fxId: 'ui_pity_surge_catalyst_gold_t3' },
];

const LOBBY_BG_SEEDS: readonly SeedStyle[] = [
  { slug: 'default', isFree: true, name_vi: 'Sảnh Phòng Lab Chính', badge_vi: 'Mặc Định', desc_vi: 'Không gian trung tâm nghiên cứu tối sắc nét ánh lam', rarity: 'Common', currency: 'ELC', price: 0, bgPrimary: '#0B0F19', bgSurface: '#131C2E', accent: '#38BDF8', secondary: '#6366F1', pattern: 'radial-gradient(ellipse at 50% 0%, rgba(56,189,248,0.22), transparent 60%)' },
  { slug: 'orbital_station', name_vi: 'Trạm Quỹ Đạo Nguyên Tử', badge_vi: 'Không Gian', desc_vi: 'Khung cảnh nhìn từ trạm lượng tử xuống tinh vân xanh', rarity: 'Rare', currency: 'ELC', price: 780, bgPrimary: '#080B1A', bgSurface: '#111834', accent: '#818CF8', secondary: '#22D3EE', pattern: 'radial-gradient(ellipse at 70% 15%, rgba(129,140,248,0.28), transparent 62%)' },
  { slug: 'cherenkov_hall', name_vi: 'Sảnh Lò Hạt Nhân', badge_vi: 'Cherenkov', desc_vi: 'Ánh sáng xanh điện từ phản chiếu từ bể lõi phản ứng', rarity: 'Epic', currency: 'ELC', price: 1180, bgPrimary: '#04121E', bgSurface: '#09243A', accent: '#00D2FF', secondary: '#A3E635', pattern: 'radial-gradient(ellipse at 50% 20%, rgba(0,210,255,0.26), transparent 64%)' },
  { slug: 'alchemist_vault', name_vi: 'Kho Tàng Giả Kim Au-79', badge_vi: 'Hoàng Kim', desc_vi: 'Cột ánh sáng vàng ấm cùng bụi kim loại lơ lửng', rarity: 'Legendary', currency: 'ATM', price: 360, bgPrimary: '#140F06', bgSurface: '#271D0C', accent: '#FBBF24', secondary: '#F97316', pattern: 'radial-gradient(ellipse at 30% 15%, rgba(251,191,36,0.28), transparent 60%)' },
  { slug: 'cryo_cathedral', name_vi: 'Thánh Đường Tinh Thể Băng', badge_vi: 'Cực Hàn', desc_vi: 'Khối băng trong suốt phát sáng trong bầu trời Bắc Cực', rarity: 'Epic', currency: 'ELC', price: 1120, bgPrimary: '#061522', bgSurface: '#0E2940', accent: '#7DD3FC', secondary: '#E0F2FE', pattern: 'radial-gradient(ellipse at 50% 10%, rgba(125,211,252,0.28), transparent 62%)' },
  { slug: 'volcanic_chamber', name_vi: 'Hầm Lò Nhiệt Nhôm', badge_vi: '2500°C', desc_vi: 'Ánh dung nham ấm rực dưới nền thép chịu nhiệt', rarity: 'Epic', currency: 'ELC', price: 1150, bgPrimary: '#170806', bgSurface: '#2D110C', accent: '#F97316', secondary: '#EF4444', pattern: 'radial-gradient(ellipse at 50% 90%, rgba(249,115,22,0.28), transparent 60%)' },
  { slug: 'aurora_sky', name_vi: 'Bầu Trời Cực Quang Ion', badge_vi: 'Ionosphere', desc_vi: 'Màn cực quang xanh ngọc tím trải dài êm dịu', rarity: 'Rare', currency: 'ELC', price: 840, bgPrimary: '#06161C', bgSurface: '#0D2B36', accent: '#2DD4BF', secondary: '#A78BFA', pattern: 'linear-gradient(125deg, rgba(45,212,191,0.26), rgba(167,139,250,0.2), transparent 72%)' },
  { slug: 'halogen_dome', name_vi: 'Mái Vòm Khí Halogen', badge_vi: 'Bio-Chem', desc_vi: 'Phòng kính sinh hóa chiếu sáng xanh lục hiện đại', rarity: 'Rare', currency: 'ELC', price: 790, bgPrimary: '#06150D', bgSurface: '#0E2A1B', accent: '#22C55E', secondary: '#84CC16', pattern: 'radial-gradient(ellipse at 65% 20%, rgba(34,197,94,0.24), transparent 60%)' },
  { slug: 'neon_metropolis', name_vi: 'Đô Thị Đêm Khí Neon', badge_vi: 'Synthwave', desc_vi: 'Đường chân trời ánh đèn ống phóng điện Neon – Argon', rarity: 'Epic', currency: 'ELC', price: 1220, bgPrimary: '#11071F', bgSurface: '#210E3B', accent: '#EC4899', secondary: '#22D3EE', pattern: 'linear-gradient(135deg, rgba(236,72,153,0.26), rgba(34,211,238,0.22), transparent)' },
  { slug: 'periodic_archive', name_vi: 'Thư Viện 118 Nguyên Tố', badge_vi: 'Học Viện', desc_vi: 'Sảnh triển lãm bảng tuần hoàn hologram rộng lớn', rarity: 'Rare', currency: 'ELC', price: 860, bgPrimary: '#091121', bgSurface: '#132240', accent: '#60A5FA', secondary: '#FBBF24', pattern: 'radial-gradient(ellipse at 40% 25%, rgba(96,165,250,0.26), transparent 60%)' },
  { slug: 'supernova_rift', name_vi: 'Khe Nứt Siêu Tân Tinh', badge_vi: 'Huyền Thoại', desc_vi: 'Vụ nổ sao tạo ra các nguyên tố nặng ngoài không gian', rarity: 'Legendary', currency: 'ATM', price: 410, bgPrimary: '#160814', bgSurface: '#2B0F27', accent: '#F43F5E', secondary: '#FBBF24', pattern: 'radial-gradient(ellipse at 50% 45%, rgba(244,63,94,0.3), rgba(251,191,36,0.16) 55%, transparent 75%)' },
  { slug: 'singularity_nexus', name_vi: 'Lõi Điểm Kỳ Dị 118', badge_vi: 'Thần Thoại', desc_vi: 'Không gian đa chiều hội tụ toàn bộ năng lượng 118 nguyên tố', rarity: 'MythicIsotope', currency: 'ATM', price: 580, bgPrimary: '#080514', bgSurface: '#150B2E', accent: '#A855F7', secondary: '#22D3EE', pattern: 'radial-gradient(ellipse at 50% 50%, rgba(168,85,247,0.32), rgba(34,211,238,0.2) 52%, transparent 76%)' },
];

function buildCustomizations(): readonly UiCustomizationItem[] {
  const items: UiCustomizationItem[] = [];

  // 1. Themes (6 canonical + 12 expanded = 18 items)
  const corePriceMap: Record<ThemeId, { currency: 'ELC' | 'ATM'; price: number }> = {
    cyberpunk_lab: { currency: 'ELC', price: 0 },
    nuclear_reactor: { currency: 'ELC', price: 1200 },
    quantum_cosmos: { currency: 'ELC', price: 600 },
    golden_alchemy: { currency: 'ATM', price: 450 },
    cryo_crystal: { currency: 'ELC', price: 950 },
    oled_minimal: { currency: 'ELC', price: 500 },
  };

  for (const t of UI_THEMES) {
    const p = corePriceMap[t.id];
    items.push({
      id: `theme_${t.id}`,
      shopItemId: t.shopItemId,
      category: 'theme',
      name_vi: t.name_vi,
      badge_vi: t.badge_vi,
      description_vi: `Giao diện chuẩn ELEMENTA với hiệu ứng nền ${t.badge_vi}`,
      rarity: t.rarity,
      currency: p.currency,
      price: p.price,
      isFreeStarter: t.isFreeStarter,
      previewGradient: t.previewGradient,
      accentColor: t.vars['--accent-primary'],
      secondaryColor: t.vars['--accent-secondary'],
      cssVars: {
        ...t.vars,
        '--theme-backdrop': t.backdropCss,
      },
      visualStyle: {
        pattern: t.backdropCss,
        borderStyle: `1px solid ${t.vars['--border-glow']}`,
        glowColor: t.vars['--glow-color'],
      },
    });
  }

  for (const s of EXTRA_THEMES) {
    items.push({
      id: `theme_${s.slug}`,
      shopItemId: s.shopItemId ?? `theme_${s.slug}`,
      category: 'theme',
      name_vi: s.name_vi,
      badge_vi: s.badge_vi,
      description_vi: s.desc_vi,
      rarity: s.rarity,
      currency: s.currency,
      price: s.price,
      isFreeStarter: Boolean(s.isFree),
      previewGradient: `linear-gradient(135deg, ${s.bgPrimary} 0%, ${s.bgSurface} 52%, ${s.accent} 100%)`,
      accentColor: s.accent,
      secondaryColor: s.secondary,
      cssVars: {
        '--bg-primary': s.bgPrimary,
        '--bg-surface': s.bgSurface,
        '--accent-primary': s.accent,
        '--accent-secondary': s.secondary,
        '--glow-color': `${s.accent}77`,
        '--border-glow': `${s.accent}55`,
        '--theme-backdrop': s.pattern,
      },
      visualStyle: {
        pattern: s.pattern,
        borderStyle: `1px solid ${s.accent}66`,
        glowColor: `${s.accent}66`,
      },
    });
  }

  // Helper for remaining 6 categories
  const addCategory = (
    category: Exclude<CustomizationCategory, 'theme'>,
    prefix: string,
    seeds: readonly SeedStyle[],
  ) => {
    for (const s of seeds) {
      const id = `${prefix}_${s.slug}`;
      const cssVars: Record<string, string> = {};
      if (category === 'avatar_frame') {
        cssVars['--avatar-frame-accent'] = s.accent;
        cssVars['--avatar-frame-secondary'] = s.secondary;
        cssVars['--avatar-frame-gradient'] = s.pattern;
      } else if (category === 'tcg_board') {
        cssVars['--tcg-board-bg'] = s.bgPrimary;
        cssVars['--tcg-board-accent'] = s.accent;
        cssVars['--tcg-board-pattern'] = s.pattern;
      } else if (category === 'card_back') {
        cssVars['--card-back-bg'] = s.bgPrimary;
        cssVars['--card-back-accent'] = s.accent;
        cssVars['--card-back-pattern'] = s.pattern;
      } else if (category === 'battle_hud') {
        cssVars['--hud-bg'] = s.bgSurface;
        cssVars['--hud-accent'] = s.accent;
        cssVars['--hud-hp-fill'] = s.pattern;
        cssVars['--hud-border'] = `${s.accent}66`;
      } else if (category === 'cursor_fx') {
        cssVars['--cursor-fx-accent'] = s.accent;
        cssVars['--cursor-fx-secondary'] = s.secondary;
      } else if (category === 'lobby_bg') {
        cssVars['--lobby-bg-primary'] = s.bgPrimary;
        cssVars['--lobby-bg-pattern'] = s.pattern;
        cssVars['--lobby-bg-accent'] = s.accent;
      }

      items.push({
        id,
        shopItemId: s.shopItemId ?? id,
        category,
        name_vi: s.name_vi,
        badge_vi: s.badge_vi,
        description_vi: s.desc_vi,
        rarity: s.rarity,
        currency: s.currency,
        price: s.price,
        isFreeStarter: Boolean(s.isFree),
        previewGradient: `linear-gradient(135deg, ${s.bgPrimary} 0%, ${s.bgSurface} 54%, ${s.accent} 100%)`,
        accentColor: s.accent,
        secondaryColor: s.secondary,
        cssVars,
        visualStyle: {
          pattern: s.pattern,
          borderStyle: `1px solid ${s.accent}66`,
          glowColor: `${s.accent}66`,
          fxId: s.fxId,
          frameKind: s.frameKind,
          boardThemeId: category === 'tcg_board' ? s.slug : undefined,
        },
      });
    }
  };

  addCategory('avatar_frame', 'frame', AVATAR_FRAME_SEEDS);
  addCategory('tcg_board', 'board', TCG_BOARD_SEEDS);
  addCategory('card_back', 'cardback', CARD_BACK_SEEDS);
  addCategory('battle_hud', 'hud', BATTLE_HUD_SEEDS);
  addCategory('cursor_fx', 'cursor', CURSOR_FX_SEEDS);
  addCategory('lobby_bg', 'lobby', LOBBY_BG_SEEDS);

  return items;
}

export const UI_CUSTOMIZATIONS: readonly UiCustomizationItem[] = buildCustomizations();
export const UI_CUSTOMIZATION_COUNT: number = UI_CUSTOMIZATIONS.length;

const CUSTOMIZATION_BY_ID = new Map<string, UiCustomizationItem>();
for (const item of UI_CUSTOMIZATIONS) {
  CUSTOMIZATION_BY_ID.set(item.id, item);
  CUSTOMIZATION_BY_ID.set(item.shopItemId, item);
}

export function getCustomizationById(idOrShopId?: string | null): UiCustomizationItem | undefined {
  if (!idOrShopId) return undefined;
  return CUSTOMIZATION_BY_ID.get(idOrShopId.trim());
}

export function getCustomizationsByCategory(
  category: CustomizationCategory,
): UiCustomizationItem[] {
  return UI_CUSTOMIZATIONS.filter((item) => item.category === category);
}

// ============================================================================
// RUNTIME STATE, APPLICATION & PERSISTENCE
// ============================================================================

const DEFAULT_ACTIVE_CUSTOMIZATIONS: Record<CustomizationCategory, string> = {
  theme: 'theme_cyberpunk_lab',
  avatar_frame: 'frame_default',
  tcg_board: 'board_default',
  card_back: 'cardback_default',
  battle_hud: 'hud_default',
  cursor_fx: 'cursor_default',
  lobby_bg: 'lobby_default',
};

let activeThemeId: ThemeId = 'cyberpunk_lab';
let previewActive = false;
let activeCustomizations: Record<CustomizationCategory, string> = loadPersistedCustomizations();

function loadPersistedCustomizations(): Record<CustomizationCategory, string> {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
    return { ...DEFAULT_ACTIVE_CUSTOMIZATIONS };
  }
  try {
    const raw = window.localStorage.getItem(CUSTOMIZATIONS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_ACTIVE_CUSTOMIZATIONS };
    const parsed = JSON.parse(raw) as Partial<Record<CustomizationCategory, string>>;
    return { ...DEFAULT_ACTIVE_CUSTOMIZATIONS, ...parsed };
  } catch {
    return { ...DEFAULT_ACTIVE_CUSTOMIZATIONS };
  }
}

function savePersistedCustomizations(map: Record<CustomizationCategory, string>): void {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') return;
  try {
    window.localStorage.setItem(CUSTOMIZATIONS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage restriction
  }
}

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

export function isThemeOwned(
  themeIdOrShopId: string,
  ownedItems?: readonly string[],
): boolean {
  const cust = getCustomizationById(themeIdOrShopId);
  if (cust?.isFreeStarter) return true;
  const theme = resolveTheme(themeIdOrShopId);
  if (theme.isFreeStarter && (theme.id === themeIdOrShopId || theme.shopItemId === themeIdOrShopId || theme.aliasIds.includes(themeIdOrShopId.toLowerCase()))) {
    return true;
  }
  if (!ownedItems || ownedItems.length === 0) return false;
  const low = themeIdOrShopId.toLowerCase();
  return ownedItems.some((owned) => {
    const o = owned.toLowerCase();
    return (
      o === low ||
      (cust && (o === cust.id.toLowerCase() || o === cust.shopItemId.toLowerCase())) ||
      o === theme.id ||
      o === theme.shopItemId ||
      theme.aliasIds.includes(o)
    );
  });
}

function ensureThemeRuntimeStyles(): void {
  if (typeof document === 'undefined') return;
  if (document.getElementById(THEME_STYLE_ELEMENT_ID)) return;

  const style = document.createElement('style');
  style.id = THEME_STYLE_ELEMENT_ID;
  style.textContent = `
    :root {
      --bg-primary: #0B0F19;
      --bg-surface: #141E30;
      --accent-primary: #38BDF8;
      --accent-secondary: #EC4899;
      --glow-color: rgba(56, 189, 248, 0.45);
      --border-glow: rgba(56, 189, 248, 0.35);
      --theme-backdrop: none;
      --hud-bg: #141E30;
      --hud-accent: #38BDF8;
      --hud-hp-fill: linear-gradient(90deg, #38bdf8, #34d399);
      --hud-border: rgba(56, 189, 248, 0.4);
      --tcg-board-bg: #09111F;
      --tcg-board-accent: #38BDF8;
      --card-back-bg: #0B1325;
      --card-back-accent: #38BDF8;
      --cursor-fx-accent: #38BDF8;
      --lobby-bg-primary: #0B0F19;
      --lobby-bg-accent: #38BDF8;
    }
    body[data-elementa-theme] {
      background-color: var(--bg-primary);
      background-image: var(--theme-backdrop);
      background-attachment: fixed;
      transition: background-color 280ms ease;
    }
  `;
  (document.head || document.documentElement)?.appendChild(style);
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

function writeCustomizationVars(item: UiCustomizationItem, isPreview: boolean): void {
  if (typeof document === 'undefined') return;
  ensureThemeRuntimeStyles();
  const root = document.documentElement;
  for (const [prop, value] of Object.entries(item.cssVars)) {
    root.style.setProperty(prop, value);
  }
  root.setAttribute(`data-elementa-${item.category}`, item.id);
  if (item.category === 'theme') {
    root.setAttribute('data-elementa-theme', item.id);
    root.setAttribute('data-theme-preview', isPreview ? 'true' : 'false');
    if (document.body) {
      document.body.setAttribute('data-elementa-theme', item.id);
    }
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

function writePersistedThemeId(themeId: string): void {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') return;
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, themeId);
  } catch {
    // Ignore storage restriction
  }
}

/**
 * Apply any of the 105 UI customizations (theme, avatar_frame, tcg_board, card_back,
 * battle_hud, cursor_fx, lobby_bg) immediately via CSS custom properties.
 */
export function applyCustomization(
  itemOrId: string | UiCustomizationItem,
  options: { preview?: boolean; ownedItems?: readonly string[] } = {},
): ApplyCustomizationResult {
  const item =
    typeof itemOrId === 'string'
      ? getCustomizationById(itemOrId) ?? UI_CUSTOMIZATIONS[0]
      : itemOrId;
  const isPreview = Boolean(options.preview);

  if (!isPreview && options.ownedItems !== undefined && !item.isFreeStarter) {
    const owned = options.ownedItems.some(
      (o) =>
        o === item.id ||
        o === item.shopItemId ||
        o.toLowerCase() === item.id.toLowerCase() ||
        o.toLowerCase() === item.shopItemId.toLowerCase(),
    );
    if (!owned) {
      return {
        applied: false,
        persisted: false,
        isPreview: false,
        item,
        reason: 'ITEM_NOT_OWNED',
      };
    }
  }

  writeCustomizationVars(item, isPreview);

  if (isPreview) {
    previewActive = true;
    return { applied: true, persisted: false, isPreview: true, item };
  }

  previewActive = false;
  activeCustomizations = { ...activeCustomizations, [item.category]: item.id };
  savePersistedCustomizations(activeCustomizations);
  if (item.category === 'theme') {
    activeThemeId = resolveTheme(item.shopItemId).id;
    writePersistedThemeId(item.id);
  }
  if (typeof window !== 'undefined') {
    try {
      window.dispatchEvent(
        new CustomEvent('elementa:customization-changed', {
          detail: { category: item.category, item, active: getActiveCustomizations() },
        }),
      );
    } catch {
      // ignore
    }
  }
  return { applied: true, persisted: true, isPreview: false, item };
}

export function revertCustomizationPreview(category?: CustomizationCategory): void {
  previewActive = false;
  const persisted = loadPersistedCustomizations();
  activeCustomizations = persisted;
  const targets: CustomizationCategory[] = category
    ? [category]
    : ['theme', 'avatar_frame', 'tcg_board', 'card_back', 'battle_hud', 'cursor_fx', 'lobby_bg'];
  for (const cat of targets) {
    const item = getCustomizationById(persisted[cat]);
    if (item) writeCustomizationVars(item, false);
  }
}

export function getActiveCustomizations(): Record<CustomizationCategory, string> {
  return { ...activeCustomizations };
}

/** Backward-compatible theme applier. */
export function applyTheme(
  themeId: string,
  isPreview = false,
  ownedItems?: readonly string[],
): ApplyThemeResult {
  const customItem = getCustomizationById(themeId);
  if (customItem && customItem.category === 'theme') {
    const res = applyCustomization(customItem, { preview: isPreview, ownedItems });
    const resolved = resolveTheme(customItem.shopItemId);
    return {
      applied: res.applied,
      persisted: res.persisted,
      isPreview: res.isPreview,
      theme: resolved,
      reason: res.reason,
    };
  }

  const theme = resolveTheme(themeId);
  if (isPreview) {
    previewActive = true;
    activeThemeId = theme.id;
    writeCssVariables(theme, true);
    return { applied: true, persisted: false, isPreview: true, theme };
  }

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
  activeCustomizations = { ...activeCustomizations, theme: `theme_${theme.id}` };
  savePersistedCustomizations(activeCustomizations);

  return { applied: true, persisted: true, isPreview: false, theme };
}

export function revertPreviewTheme(ownedEquippedThemeId?: string | null): ThemeDefinition {
  const target = ownedEquippedThemeId
    ? resolveTheme(ownedEquippedThemeId)
    : resolveTheme(readPersistedThemeId());
  previewActive = false;
  activeThemeId = target.id;
  const custom = ownedEquippedThemeId ? getCustomizationById(ownedEquippedThemeId) : undefined;
  if (custom && custom.category === 'theme') {
    writeCustomizationVars(custom, false);
  } else {
    writeCssVariables(target, false);
  }
  return target;
}

export function restorePersistedTheme(
  serverEquippedThemeId?: string | null,
  ownedItems?: readonly string[],
): ThemeDefinition {
  const persisted = loadPersistedCustomizations();
  activeCustomizations = persisted;
  for (const cat of ['avatar_frame', 'tcg_board', 'card_back', 'battle_hud', 'cursor_fx', 'lobby_bg'] as const) {
    const item = getCustomizationById(persisted[cat]);
    if (item) writeCustomizationVars(item, false);
  }

  const rawCandidate = serverEquippedThemeId ?? persisted.theme ?? readPersistedThemeId();
  const customTheme = getCustomizationById(rawCandidate);
  if (customTheme && customTheme.category === 'theme') {
    if (ownedItems !== undefined && !customTheme.isFreeStarter && !isThemeOwned(customTheme.id, ownedItems)) {
      const fallback = UI_THEME_MAP.cyberpunk_lab;
      applyTheme(fallback.id, false, ownedItems);
      return fallback;
    }
    applyCustomization(customTheme, { preview: false, ownedItems });
    return resolveTheme(customTheme.shopItemId);
  }

  const candidate = resolveTheme(rawCandidate);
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
