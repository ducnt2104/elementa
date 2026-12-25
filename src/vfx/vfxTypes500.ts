// src/vfx/vfxTypes500.ts
// Unified Type Definitions for the 530+ Unique VFX Registry (10 Mandatory System-Wide Groups)

export type VfxGroupId =
  | 'cursor_click'
  | 'ui_transition'
  | 'chemistry_reaction'
  | 'summon_cutin'
  | 'moba_projectile'
  | 'hero_aura_recall'
  | 'gacha_surprise'
  | 'card_foil_border'
  | 'kill_victory_banner'
  | 'world_shader_ambient';

export type VfxRarityTier =
  | 'Common'
  | 'Rare'
  | 'Epic'
  | 'Legendary'
  | 'Mythic'
  | 'Cosmic';

export type VfxInspirationTag =
  | 'Genshin'
  | 'Liên Quân'
  | 'Bang Bang'
  | 'Minecraft'
  | 'Elementa';

export type VfxGeometryKind =
  | 'meteor_streak'
  | 'plasma_bolt'
  | 'voxel_cube'
  | 'thaumcraft_rune'
  | 'create_gear'
  | 'draconic_core'
  | 'portal_vortex'
  | 'crystal_shard'
  | 'enchant_glint'
  | 'shockwave_ring'
  | 'dragon_ribbon'
  | 'slash_arc'
  | 'aurora_wave'
  | 'fission_mushroom'
  | 'petal_spark'
  | 'hex_shield'
  | 'orbit_electron'
  | 'god_ray';

export type VfxTrajectoryKind =
  | 'radial'
  | 'spiral'
  | 'siphon'
  | 'rain'
  | 'fountain'
  | 'orbital'
  | 'vortex'
  | 'arc_slash'
  | 'beam_strike'
  | 'pillar_rise'
  | 'implode_explode'
  | 'cube_shatter';

export interface UniqueVfxSpec {
  id: string;
  nameVi: string;
  group: VfxGroupId;
  rarity: VfxRarityTier;
  inspiration: VfxInspirationTag;
  geometry: VfxGeometryKind;
  trajectory: VfxTrajectoryKind;
  primaryHex: string;
  secondaryHex: string;
  accentHex: string;
  particleCount: number;
  durationMs: number;
  speed: number;
  scale: number;
  glowIntensity: number;
  shakePx?: number;
  equationBadge?: string;
  descVi: string;
}

export interface VfxGroupMeta {
  id: VfxGroupId;
  index: number;
  labelVi: string;
  shortVi: string;
  descVi: string;
  accentHex: string;
}

export const VFX_GROUPS_10: readonly VfxGroupMeta[] = [
  {
    id: 'cursor_click',
    index: 1,
    labelVi: 'Con Trỏ & Click/Touch',
    shortVi: 'Con Trỏ',
    descVi: 'Sao băng Genshin, sét plasma, vòng pháp trận Thaumcraft, vỡ khối voxel Minecraft & vệt quỹ đạo electron',
    accentHex: '#38BDF8',
  },
  {
    id: 'ui_transition',
    index: 2,
    labelVi: 'Giao Diện, Nút & Chuyển Cảnh',
    shortVi: 'UI & Chuyển Cảnh',
    descVi: 'Hover từ tính, cổng Nether/End, Enchantment Glint, bánh răng Create & sóng liquid ripple',
    accentHex: '#22D3EE',
  },
  {
    id: 'chemistry_reaction',
    index: 3,
    labelVi: 'Nổ & Phản Ứng Hóa Học',
    shortVi: 'Nổ Hóa Học',
    descVi: 'Nổ Kiềm-Nước, Nhiệt Nhôm 2500°C, Nấm Hạt Nhân, Nước Cường Toan, Mưa Axit & Chuỗi Siêu Tân Tinh',
    accentHex: '#F97316',
  },
  {
    id: 'summon_cutin',
    index: 4,
    labelVi: 'Triệu Hồi & Cắt Cảnh Tối Thượng',
    shortVi: 'Triệu Hồi 3D',
    descVi: 'Cắt cảnh Genshin Burst, trận pháp 3 tầng, thiên thạch nguyên tố, mở lõi Draconic & laser quỹ đạo',
    accentHex: '#FBBF24',
  },
  {
    id: 'moba_projectile',
    index: 5,
    labelVi: 'Đạn Đạo & Kỹ Năng MOBA',
    shortVi: 'Kỹ Năng MOBA',
    descVi: 'Pháo plasma Bang Bang, chém sóng Liên Quân, cột băng, chuỗi sét, cầu trọng lực & vỡ khiên lục giác',
    accentHex: '#EC4899',
  },
  {
    id: 'hero_aura_recall',
    index: 6,
    labelVi: 'Hào Quang, Biến Về & Dấu Chân',
    shortVi: 'Hào Quang & Biến Về',
    descVi: 'Hào quang SSS, cánh nguyên tử, biến về trụ sáng kết giới Liên Quân & vệt chân lửa/băng/voxel',
    accentHex: '#A855F7',
  },
  {
    id: 'gacha_surprise',
    index: 7,
    labelVi: 'Bất Ngờ, Fake-Out & Mở Rương',
    shortVi: 'Gacha & Fake-Out',
    descVi: 'Đột phá nâng hạng 3 tầng Xanh→Tím→Vàng, rương quá tải 3 đợt, hố đen hút 50 lá & búa tinh luyện',
    accentHex: '#F59E0B',
  },
  {
    id: 'card_foil_border',
    index: 8,
    labelVi: 'Bề Mặt Thẻ Bài 2D/3D & Foil',
    shortVi: 'Viền & Foil Thẻ',
    descVi: 'Viền rồng năng lượng, Hologram Prismatic 3D, Enchantment Minecraft, vết nứt dung nham & 3D Pop-Out',
    accentHex: '#10B981',
  },
  {
    id: 'kill_victory_banner',
    index: 9,
    labelVi: 'Hạ Gục, Chiến Thắng & Thành Tựu',
    shortVi: 'Hạ Gục & Victory',
    descVi: 'Biểu ngữ Chiến Công Đầu kim loại đập xuống, cúp Victory 3D vỡ sáng & pháo hoa thăng cấp',
    accentHex: '#F43F5E',
  },
  {
    id: 'world_shader_ambient',
    index: 10,
    labelVi: 'Môi Trường, Thời Tiết & Shader 3D',
    shortVi: 'Shader & Thời Tiết',
    descVi: 'God Rays BSL/SEUS, phản chiếu sông dung môi, sương thể tích, cực quang & lưới Audio-Reactive',
    accentHex: '#818CF8',
  },
] as const;

export const VFX_RARITY_META: Record<
  VfxRarityTier,
  { labelVi: string; badgeClass: string; borderClass: string }
> = {
  Common: {
    labelVi: 'Thường',
    badgeClass: 'bg-slate-700/90 text-slate-200',
    borderClass: 'border-slate-700',
  },
  Rare: {
    labelVi: 'Hiếm',
    badgeClass: 'bg-sky-500/20 text-sky-200 border border-sky-400/45',
    borderClass: 'border-sky-500/45',
  },
  Epic: {
    labelVi: 'Sử Thi (S+)',
    badgeClass: 'bg-fuchsia-500/20 text-fuchsia-200 border border-fuchsia-400/45',
    borderClass: 'border-fuchsia-500/45',
  },
  Legendary: {
    labelVi: 'Huyền Thoại (SS)',
    badgeClass: 'bg-amber-500/20 text-amber-200 border border-amber-400/50',
    borderClass: 'border-amber-400/50',
  },
  Mythic: {
    labelVi: 'Thần Thoại (SSS)',
    badgeClass: 'bg-rose-500/25 text-rose-200 border border-rose-400/55',
    borderClass: 'border-rose-400/55',
  },
  Cosmic: {
    labelVi: 'Hữu Hạn Cosmic',
    badgeClass:
      'bg-gradient-to-r from-amber-300 via-fuchsia-300 to-cyan-300 text-slate-950 font-black',
    borderClass: 'border-amber-300/80',
  },
};
