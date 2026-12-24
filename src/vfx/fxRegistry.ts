// ELEMENTA Data-Driven Parametric FX Registry (>= 3,200 Unique Deterministic Named FX)
// Divided across all 8 required VFX/Audio groups:
//   1. ui_interaction   2. attack_skill   3. defense_heal   4. arena_weather
//   5. skin_signature   6. lighting_camera 7. summon_chain  8. audio_sfx

export type FxCategory =
  | 'ui_interaction'
  | 'attack_skill'
  | 'defense_heal'
  | 'arena_weather'
  | 'skin_signature'
  | 'lighting_camera'
  | 'summon_chain'
  | 'audio_sfx';

export type FxShape =
  | 'spark'
  | 'ring'
  | 'beam'
  | 'shard'
  | 'bubble'
  | 'hex'
  | 'orb'
  | 'ribbon'
  | 'flash'
  | 'rune';

export type FxBlendMode = 'additive' | 'normal';

export interface FxCameraParams {
  shakePx?: number;
  shakeMs?: number;
  hitStopMs?: number;
  chromaticPx?: number;
  bloomFlash?: number;
  rimPulse?: boolean;
}

export interface FxAudioBinding {
  sfxKey: string;
  pitchHz?: number;
  durationMs?: number;
  waveform?: OscillatorType;
  delayMs?: number;
}

export interface FxDefinition {
  id: string;
  name_vi: string;
  category: FxCategory;
  subcategory: string;
  elementTag: string;
  rarity: 'Common' | 'Rare' | 'Epic' | 'Legendary' | 'MythicIsotope';
  primaryColor: string;
  secondaryColor: string;
  particleCount: number;
  durationMs: number;
  speed: number;
  spread: number;
  gravity: number;
  sizePx: number;
  shape: FxShape;
  blend: FxBlendMode;
  equationText?: string;
  skinId?: string;
  skinSlot?: string;
  camera?: FxCameraParams;
  audio?: FxAudioBinding;
}

export interface FxCategoryMeta {
  id: FxCategory;
  label_vi: string;
  desc_vi: string;
  accentColor: string;
}

export const FX_CATEGORIES: readonly FxCategoryMeta[] = [
  {
    id: 'ui_interaction',
    label_vi: 'Tương Tác Giao Diện',
    desc_vi: 'Ánh kim hover, sóng xung kích click, hào quang thẻ bài & con trỏ nguyên tố',
    accentColor: '#38BDF8',
  },
  {
    id: 'attack_skill',
    label_vi: 'Tấn Công & Kỹ Năng',
    desc_vi: 'Lửa plasma, hồ quang điện, sóng axit ăn mòn, băng tinh thể, nổ kiềm & tia hạt nhân',
    accentColor: '#F97316',
  },
  {
    id: 'defense_heal',
    label_vi: 'Phòng Thủ & Hồi Phục',
    desc_vi: 'Khiên tinh thể lục giác, vòng phản xạ khí hiếm, giáp thụ động & hạt ánh sáng hồi phục',
    accentColor: '#34D399',
  },
  {
    id: 'arena_weather',
    label_vi: 'Thời Tiết & Môi Trường',
    desc_vi: 'Bụi lượng tử, cực quang, mưa thiên thạch, tàn tro dung nham & phòng lab hologram',
    accentColor: '#A78BFA',
  },
  {
    id: 'skin_signature',
    label_vi: 'Hiệu Ứng Skin Độc Quyền',
    desc_vi: 'Ghi đè bảng màu hạt, vệt tấn công, chiêu cuối & hiệu ứng hạ gục theo từng Skin',
    accentColor: '#F43F5E',
  },
  {
    id: 'lighting_camera',
    label_vi: 'Ánh Sáng & Camera',
    desc_vi: 'Xung Bloom, viền Rim Light, dừng khung Hit-stop, rung màn hình & quang sai Chiêu cuối',
    accentColor: '#FBBF24',
  },
  {
    id: 'summon_chain',
    label_vi: 'Triệu Hồi & Chuỗi Phản Ứng',
    desc_vi: 'Vòng triệu hồi 3D, chùm dung hợp nguyên tố & lóe phương trình hóa học cân bằng',
    accentColor: '#22D3EE',
  },
  {
    id: 'audio_sfx',
    label_vi: 'Đồng Bộ Âm Thanh SFX',
    desc_vi: 'Liên kết âm thanh đồng bộ theo từng khung hình cho kỹ năng, giao diện & mở gói bài',
    accentColor: '#E879F9',
  },
] as const;

// ============================================================================
// DETERMINISTIC PARAMETRIC FX COMPILER (>= 3,200 UNIQUE NAMED DEFINITIONS)
// ============================================================================

interface ElementalPalette {
  key: string;
  label_vi: string;
  primary: string;
  secondary: string;
  shape: FxShape;
  sfx: string;
}

const ELEMENTAL_PALETTES: readonly ElementalPalette[] = [
  { key: 'alkali', label_vi: 'Kim Loại Kiềm', primary: '#F97316', secondary: '#FDE047', shape: 'spark', sfx: 'reaction_explosion' },
  { key: 'alkaline_earth', label_vi: 'Kiềm Thổ', primary: '#FACC15', secondary: '#FEF08A', shape: 'hex', sfx: 'reaction_explosion' },
  { key: 'halogen', label_vi: 'Halogen', primary: '#22C55E', secondary: '#86EFAC', shape: 'bubble', sfx: 'reaction_acid' },
  { key: 'noble_gas', label_vi: 'Khí Hiếm', primary: '#A855F7', secondary: '#38BDF8', shape: 'ring', sfx: 'chain_link' },
  { key: 'transition', label_vi: 'Chuyển Tiếp', primary: '#38BDF8', secondary: '#94A3B8', shape: 'shard', sfx: 'moba_skill' },
  { key: 'plasma_fire', label_vi: 'Lửa Plasma', primary: '#EF4444', secondary: '#FB923C', shape: 'spark', sfx: 'reaction_explosion' },
  { key: 'arc_lightning', label_vi: 'Hồ Quang Điện', primary: '#06B6D4', secondary: '#E0F2FE', shape: 'beam', sfx: 'reaction_lightning' },
  { key: 'acid_corrosive', label_vi: 'Axit Ăn Mòn', primary: '#84CC16', secondary: '#4ADE80', shape: 'bubble', sfx: 'reaction_acid' },
  { key: 'cryo_crystal', label_vi: 'Tinh Thể Băng', primary: '#7DD3FC', secondary: '#E0F2FE', shape: 'shard', sfx: 'reaction_freeze' },
  { key: 'nuclear_fission', label_vi: 'Phân Hạch Hạt Nhân', primary: '#A3E635', secondary: '#F43F5E', shape: 'beam', sfx: 'reaction_explosion' },
  { key: 'magnetic_pulse', label_vi: 'Xung Từ Trường', primary: '#6366F1', secondary: '#22D3EE', shape: 'ring', sfx: 'reaction_lightning' },
  { key: 'organic_chain', label_vi: 'Mạch Hữu Cơ', primary: '#C084FC', secondary: '#F472B6', shape: 'ribbon', sfx: 'chain_link' },
  { key: 'catalyst_gold', label_vi: 'Xúc Tác Hoàng Kim', primary: '#FBBF24', secondary: '#FFFBEB', shape: 'rune', sfx: 'pack_reveal_legendary' },
  { key: 'quantum_void', label_vi: 'Chân Không Lượng Tử', primary: '#818CF8', secondary: '#F43F5E', shape: 'orb', sfx: 'moba_kill' },
  { key: 'lanthanide', label_vi: 'Đất Hiếm Lantan', primary: '#EC4899', secondary: '#38BDF8', shape: 'shard', sfx: 'moba_skill' },
];

const RARITY_TIERS: ReadonlyArray<{
  key: string;
  label_vi: string;
  rarity: FxDefinition['rarity'];
  mult: number;
}> = [
  { key: 't1', label_vi: 'Cấp I', rarity: 'Common', mult: 0.75 },
  { key: 't2', label_vi: 'Cấp II', rarity: 'Rare', mult: 1.0 },
  { key: 't3', label_vi: 'Cấp III', rarity: 'Epic', mult: 1.35 },
  { key: 't4', label_vi: 'Cực Đại', rarity: 'Legendary', mult: 1.75 },
];

function buildFxRegistry(): readonly FxDefinition[] {
  const list: FxDefinition[] = [];
  const seen = new Set<string>();

  const push = (fx: FxDefinition) => {
    if (seen.has(fx.id)) return;
    seen.add(fx.id);
    list.push(fx);
  };

  // --------------------------------------------------------------------------
  // 1. UI_INTERACTION (~360 FX)
  // --------------------------------------------------------------------------
  const uiActions: ReadonlyArray<{
    key: string;
    label_vi: string;
    shape: FxShape;
    count: number;
    durationMs: number;
    speed: number;
    sfx: string;
  }> = [
    { key: 'hover_metallic', label_vi: 'Ánh Kim Hover', shape: 'spark', count: 14, durationMs: 320, speed: 90, sfx: 'ui_click' },
    { key: 'click_shockwave', label_vi: 'Sóng Xung Kích Nhấn', shape: 'ring', count: 22, durationMs: 380, speed: 140, sfx: 'ui_click' },
    { key: 'page_transition', label_vi: 'Chuyển Trang Lượng Tử', shape: 'ribbon', count: 32, durationMs: 520, speed: 210, sfx: 'card_draw' },
    { key: 'card_aura', label_vi: 'Hào Quang Thẻ Bài', shape: 'orb', count: 26, durationMs: 780, speed: 65, sfx: 'card_place' },
    { key: 'cursor_trail', label_vi: 'Vệt Con Trỏ Nguyên Tố', shape: 'spark', count: 12, durationMs: 280, speed: 55, sfx: 'ui_click' },
    { key: 'equip_flash', label_vi: 'Lóe Trang Bị', shape: 'flash', count: 28, durationMs: 460, speed: 170, sfx: 'coin_drop' },
    { key: 'tab_resonance', label_vi: 'Cộng Hưởng Thẻ Mục', shape: 'hex', count: 16, durationMs: 340, speed: 85, sfx: 'ui_click' },
    { key: 'pity_surge', label_vi: 'Xung Thanh Bảo Hiểm', shape: 'spark', count: 36, durationMs: 640, speed: 190, sfx: 'rank_up' },
  ];

  for (const el of ELEMENTAL_PALETTES) {
    for (const act of uiActions) {
      for (let tierIdx = 0; tierIdx < 3; tierIdx++) {
        const tier = RARITY_TIERS[tierIdx];
        push({
          id: `ui_${act.key}_${el.key}_${tier.key}`,
          name_vi: `${act.label_vi} ${el.label_vi} (${tier.label_vi})`,
          category: 'ui_interaction',
          subcategory: act.key,
          elementTag: el.key,
          rarity: tier.rarity,
          primaryColor: el.primary,
          secondaryColor: el.secondary,
          particleCount: Math.round(act.count * tier.mult),
          durationMs: Math.round(act.durationMs * (0.9 + tierIdx * 0.15)),
          speed: Math.round(act.speed * tier.mult),
          spread: Math.PI * 2,
          gravity: -15,
          sizePx: 4 + tierIdx * 2,
          shape: act.shape,
          blend: 'additive',
          audio: { sfxKey: act.sfx, pitchHz: 520 + tierIdx * 120, durationMs: 90, waveform: 'triangle' },
        });
      }
    }
  }

  // --------------------------------------------------------------------------
  // 2. ATTACK_SKILL (~780 FX)
  // --------------------------------------------------------------------------
  const attackShapes: ReadonlyArray<{
    key: string;
    label_vi: string;
    shape: FxShape;
    count: number;
    durationMs: number;
    speed: number;
    shakePx: number;
    hitStopMs: number;
  }> = [
    { key: 'bolt', label_vi: 'Tia Bắn', shape: 'spark', count: 32, durationMs: 440, speed: 290, shakePx: 4, hitStopMs: 25 },
    { key: 'wave', label_vi: 'Sóng Xung Kích', shape: 'ring', count: 44, durationMs: 580, speed: 240, shakePx: 6, hitStopMs: 30 },
    { key: 'beam', label_vi: 'Chùm Tia Cao Áp', shape: 'beam', count: 52, durationMs: 650, speed: 360, shakePx: 8, hitStopMs: 40 },
    { key: 'nova', label_vi: 'Vụ Nổ Tỏa Nhiệt', shape: 'spark', count: 70, durationMs: 760, speed: 320, shakePx: 11, hitStopMs: 50 },
    { key: 'lance', label_vi: 'Mũi Giáo Tinh Thể', shape: 'shard', count: 38, durationMs: 480, speed: 340, shakePx: 5, hitStopMs: 30 },
    { key: 'vortex', label_vi: 'Xoáy Phản Ứng', shape: 'ribbon', count: 58, durationMs: 820, speed: 210, shakePx: 7, hitStopMs: 35 },
    { key: 'slash', label_vi: 'Nhát Chém Ion', shape: 'beam', count: 34, durationMs: 380, speed: 310, shakePx: 5, hitStopMs: 28 },
    { key: 'meteor', label_vi: 'Giáng Kích Thiên Thạch', shape: 'orb', count: 68, durationMs: 840, speed: 280, shakePx: 13, hitStopMs: 55 },
    { key: 'chain_arc', label_vi: 'Chuỗi Hồ Quang', shape: 'beam', count: 48, durationMs: 520, speed: 380, shakePx: 6, hitStopMs: 32 },
    { key: 'corrode_mist', label_vi: 'Sương Ăn Mòn', shape: 'bubble', count: 46, durationMs: 740, speed: 140, shakePx: 3, hitStopMs: 20 },
    { key: 'pulse_burst', label_vi: 'Xung Phá Giáp', shape: 'hex', count: 42, durationMs: 540, speed: 260, shakePx: 7, hitStopMs: 35 },
    { key: 'fission_ray', label_vi: 'Tia Phân Hạch', shape: 'beam', count: 64, durationMs: 720, speed: 410, shakePx: 10, hitStopMs: 45 },
    { key: 'alkali_blast', label_vi: 'Nổ Kiềm – Nước', shape: 'spark', count: 74, durationMs: 800, speed: 350, shakePx: 14, hitStopMs: 60 },
  ];

  for (const el of ELEMENTAL_PALETTES) {
    for (const atk of attackShapes) {
      for (const tier of RARITY_TIERS) {
        push({
          id: `atk_${el.key}_${atk.key}_${tier.key}`,
          name_vi: `${atk.label_vi} ${el.label_vi} (${tier.label_vi})`,
          category: 'attack_skill',
          subcategory: atk.key,
          elementTag: el.key,
          rarity: tier.rarity,
          primaryColor: el.primary,
          secondaryColor: el.secondary,
          particleCount: Math.round(atk.count * tier.mult),
          durationMs: Math.round(atk.durationMs * (0.85 + tier.mult * 0.2)),
          speed: Math.round(atk.speed * tier.mult),
          spread: atk.key === 'beam' || atk.key === 'lance' ? 0.55 : Math.PI * 2,
          gravity: atk.key === 'corrode_mist' ? -30 : 110,
          sizePx: Math.round(5 + tier.mult * 3.5),
          shape: atk.shape,
          blend: 'additive',
          camera: {
            shakePx: Math.round(atk.shakePx * tier.mult),
            shakeMs: 220 + Math.round(tier.mult * 60),
            hitStopMs: Math.round(atk.hitStopMs * Math.min(1.4, tier.mult)),
            chromaticPx: tier.rarity === 'Legendary' ? 4 : 0,
            bloomFlash: tier.rarity === 'Legendary' ? 0.55 : 0.25,
          },
          audio: {
            sfxKey: el.sfx,
            pitchHz: 240 + Math.round(tier.mult * 140),
            durationMs: Math.round(atk.durationMs * 0.6),
            waveform: 'sawtooth',
          },
        });
      }
    }
  }

  // --------------------------------------------------------------------------
  // 3. DEFENSE_HEAL (~360 FX)
  // --------------------------------------------------------------------------
  const defenseModes: ReadonlyArray<{
    key: string;
    label_vi: string;
    shape: FxShape;
    count: number;
    durationMs: number;
    gravity: number;
  }> = [
    { key: 'hex_barrier', label_vi: 'Khiên Tinh Thể Lục Giác', shape: 'hex', count: 32, durationMs: 760, gravity: -10 },
    { key: 'noble_reflect', label_vi: 'Vòng Phản Xạ Khí Hiếm', shape: 'ring', count: 28, durationMs: 680, gravity: 0 },
    { key: 'regen_light', label_vi: 'Hạt Ánh Sáng Hồi Phục', shape: 'orb', count: 36, durationMs: 880, gravity: -85 },
    { key: 'buffer_cleanse', label_vi: 'Sóng Đệm Giải Độc pH', shape: 'bubble', count: 34, durationMs: 720, gravity: -50 },
    { key: 'passivation_armor', label_vi: 'Giáp Thụ Động Hóa', shape: 'shard', count: 30, durationMs: 780, gravity: -15 },
    { key: 'cryo_stasis', label_vi: 'Lồng Đóng Băng Bảo Hộ', shape: 'shard', count: 38, durationMs: 920, gravity: 20 },
    { key: 'valence_dome', label_vi: 'Mái Vòm Hóa Trị Bão Hòa', shape: 'ring', count: 40, durationMs: 840, gravity: -5 },
    { key: 'magnetic_deflect', label_vi: 'Trường Lệch Hướng Từ Tính', shape: 'ribbon', count: 30, durationMs: 640, gravity: 0 },
  ];

  for (const el of ELEMENTAL_PALETTES) {
    for (const def of defenseModes) {
      for (let tierIdx = 0; tierIdx < 3; tierIdx++) {
        const tier = RARITY_TIERS[tierIdx + 1];
        push({
          id: `def_${def.key}_${el.key}_${tier.key}`,
          name_vi: `${def.label_vi} ${el.label_vi} (${tier.label_vi})`,
          category: 'defense_heal',
          subcategory: def.key,
          elementTag: el.key,
          rarity: tier.rarity,
          primaryColor: def.key === 'regen_light' ? '#34D399' : el.primary,
          secondaryColor: def.key === 'regen_light' ? '#A7F3D0' : el.secondary,
          particleCount: Math.round(def.count * tier.mult),
          durationMs: Math.round(def.durationMs * (0.9 + tierIdx * 0.15)),
          speed: Math.round(115 * tier.mult),
          spread: Math.PI * 2,
          gravity: def.gravity,
          sizePx: 6 + tierIdx * 2,
          shape: def.shape,
          blend: 'additive',
          camera: { bloomFlash: 0.2 + tierIdx * 0.12, rimPulse: true },
          audio: { sfxKey: 'chain_link', pitchHz: 440 + tierIdx * 110, durationMs: 260, waveform: 'sine' },
        });
      }
    }
  }

  // --------------------------------------------------------------------------
  // 4. ARENA_WEATHER (~320 FX)
  // --------------------------------------------------------------------------
  const weatherTypes: ReadonlyArray<{
    key: string;
    label_vi: string;
    primary: string;
    secondary: string;
    shape: FxShape;
    gravity: number;
  }> = [
    { key: 'quantum_dust', label_vi: 'Bụi Lượng Tử', primary: '#A78BFA', secondary: '#38BDF8', shape: 'orb', gravity: -18 },
    { key: 'aurora_veil', label_vi: 'Cực Quang Ion', primary: '#2DD4BF', secondary: '#818CF8', shape: 'ribbon', gravity: -12 },
    { key: 'meteor_shower', label_vi: 'Mưa Thiên Thạch', primary: '#F97316', secondary: '#FDE047', shape: 'spark', gravity: 240 },
    { key: 'lava_embers', label_vi: 'Tàn Tro Dung Nham', primary: '#EF4444', secondary: '#FB923C', shape: 'spark', gravity: -95 },
    { key: 'hologram_lab', label_vi: 'Phòng Lab Hologram', primary: '#38BDF8', secondary: '#E0F2FE', shape: 'hex', gravity: -8 },
    { key: 'acid_rain', label_vi: 'Mưa Axit Biển Sâu', primary: '#84CC16', secondary: '#4ADE80', shape: 'bubble', gravity: 210 },
    { key: 'cryo_blizzard', label_vi: 'Bão Băng Cực', primary: '#BAE6FD', secondary: '#38BDF8', shape: 'shard', gravity: 65 },
    { key: 'cherenkov_pool', label_vi: 'Bể Bức Xạ Cherenkov', primary: '#00D2FF', secondary: '#A3E635', shape: 'ring', gravity: -28 },
    { key: 'solar_flare', label_vi: 'Bão Bức Xạ Mặt Trời', primary: '#FBBF24', secondary: '#F43F5E', shape: 'flash', gravity: -35 },
    { key: 'electro_storm', label_vi: 'Giông Bão Điện Hóa', primary: '#22D3EE', secondary: '#A855F7', shape: 'beam', gravity: 120 },
  ];

  const arenaBiomes = [
    { key: 'lab', label_vi: 'Phòng Thí Nghiệm' },
    { key: 'reactor', label_vi: 'Lò Phản Ứng' },
    { key: 'acid_sea', label_vi: 'Biển Axit' },
    { key: 'cryo_pole', label_vi: 'Băng Cực' },
    { key: 'volcano', label_vi: 'Lò Dung Nham' },
    { key: 'cosmos', label_vi: 'Không Gian Orbital' },
    { key: 'tcg_stage', label_vi: 'Sàn Đấu TCG' },
    { key: 'moba_rift', label_vi: 'Hẻm Núi MOBA' },
  ];

  for (const w of weatherTypes) {
    for (const biome of arenaBiomes) {
      for (const tier of RARITY_TIERS) {
        push({
          id: `weather_${w.key}_${biome.key}_${tier.key}`,
          name_vi: `${w.label_vi} · ${biome.label_vi} (${tier.label_vi})`,
          category: 'arena_weather',
          subcategory: w.key,
          elementTag: biome.key,
          rarity: tier.rarity,
          primaryColor: w.primary,
          secondaryColor: w.secondary,
          particleCount: Math.round(45 * tier.mult),
          durationMs: 2600,
          speed: Math.round(75 * tier.mult),
          spread: Math.PI * 2,
          gravity: w.gravity,
          sizePx: Math.round(4 + tier.mult * 2.5),
          shape: w.shape,
          blend: 'additive',
          camera: { rimPulse: tier.mult >= 1.35 },
        });
      }
    }
  }

  // --------------------------------------------------------------------------
  // 5. SKIN_SIGNATURE (~480 FX: 24 Skins × 20 Dedicated FX Slots)
  // --------------------------------------------------------------------------
  const signatureSkins: ReadonlyArray<{
    id: string;
    label_vi: string;
    primary: string;
    secondary: string;
    rarity: FxDefinition['rarity'];
  }> = [
    { id: 'skin_na_supernova', label_vi: 'Natri Siêu Tân Tinh', primary: '#F97316', secondary: '#FEF08A', rarity: 'Legendary' },
    { id: 'skin_au_emperor', label_vi: 'Hoàng Đế Hoàng Kim Au-79', primary: '#FBBF24', secondary: '#FDE68A', rarity: 'MythicIsotope' },
    { id: 'skin_u235_cherenkov', label_vi: 'Uranium-235 Cherenkov', primary: '#00D2FF', secondary: '#A3E635', rarity: 'MythicIsotope' },
    { id: 'skin_cl_phantom', label_vi: 'Bóng Ma Khí Clo', primary: '#22C55E', secondary: '#BBF7D0', rarity: 'Epic' },
    { id: 'skin_fe_valkyrie', label_vi: 'Thiết Giáp Valkyrie Fe-26', primary: '#38BDF8', secondary: '#CBD5E1', rarity: 'Epic' },
    { id: 'skin_cu_tesla', label_vi: 'Đồng Hồ Quang Tesla', primary: '#FB923C', secondary: '#22D3EE', rarity: 'Epic' },
    { id: 'skin_he_celestial', label_vi: 'Heli Thiên Hà Bất Diệt', primary: '#A855F7', secondary: '#E0F2FE', rarity: 'Legendary' },
    { id: 'skin_c_diamond', label_vi: 'Kim Cương Lượng Tử C-6', primary: '#E0F2FE', secondary: '#818CF8', rarity: 'MythicIsotope' },
    { id: 'skin_f_frostbite', label_vi: 'Flo Cực Hàn -219°C', primary: '#7DD3FC', secondary: '#22C55E', rarity: 'Legendary' },
    { id: 'skin_k_plasma', label_vi: 'Kali Huyết Plasma', primary: '#F43F5E', secondary: '#FB923C', rarity: 'Legendary' },
    { id: 'skin_o_aurora', label_vi: 'Oxi Cực Quang Xanh', primary: '#06B6D4', secondary: '#34D399', rarity: 'Rare' },
    { id: 'skin_s_inferno', label_vi: 'Lưu Huỳnh Địa Ngục', primary: '#FACC15', secondary: '#EA580C', rarity: 'Epic' },
    { id: 'skin_pt_cyber', label_vi: 'Bạch Kim Xúc Tác Cyber', primary: '#E2E8F0', secondary: '#38BDF8', rarity: 'Legendary' },
    { id: 'skin_hg_quicksilver', label_vi: 'Thủy Ngân Bạc Lỏng', primary: '#CBD5E1', secondary: '#6366F1', rarity: 'Epic' },
    { id: 'skin_ne_synthwave', label_vi: 'Neon Phố Đêm Synthwave', primary: '#EC4899', secondary: '#22D3EE', rarity: 'Epic' },
    { id: 'skin_ag_lunar', label_vi: 'Bạc Nguyệt Thực Ag-47', primary: '#F1F5F9', secondary: '#60A5FA', rarity: 'Rare' },
    { id: 'skin_ra_eclipse', label_vi: 'Radium Nhật Thực Xanh', primary: '#84CC16', secondary: '#14B8A6', rarity: 'MythicIsotope' },
    { id: 'skin_ti_mecha', label_vi: 'Titan Cơ Khí Không Gian', primary: '#60A5FA', secondary: '#F8FAFC', rarity: 'Legendary' },
    { id: 'skin_br_crimson', label_vi: 'Brom Huyết Dung Dịch', primary: '#DC2626', secondary: '#F97316', rarity: 'Rare' },
    { id: 'skin_xe_nebula', label_vi: 'Xenon Tinh Vân Tím', primary: '#8B5CF6', secondary: '#38BDF8', rarity: 'Legendary' },
    { id: 'skin_al_thermite', label_vi: 'Nhôm Nhiệt Nhôm Siêu Cấp', primary: '#F59E0B', secondary: '#EF4444', rarity: 'Epic' },
    { id: 'skin_n_cryo_knight', label_vi: 'Nitơ Lỏng Hiệp Sĩ', primary: '#38BDF8', secondary: '#A5F3FC', rarity: 'Epic' },
    { id: 'skin_cs_chronos', label_vi: 'Cesi Đồng Hồ Nguyên Tử', primary: '#FBBF24', secondary: '#818CF8', rarity: 'MythicIsotope' },
    { id: 'skin_og_singularity', label_vi: 'Oganesson Điểm Kỳ Dị', primary: '#F43F5E', secondary: '#8B5CF6', rarity: 'MythicIsotope' },
  ];

  const skinSlots: ReadonlyArray<{ key: string; label_vi: string; shape: FxShape; count: number; durationMs: number }> = [
    { key: 'idle_aura', label_vi: 'Hào Quang Tĩnh', shape: 'orb', count: 24, durationMs: 1200 },
    { key: 'move_trail', label_vi: 'Vệt Di Chuyển', shape: 'ribbon', count: 20, durationMs: 420 },
    { key: 'basic_cast', label_vi: 'Đòn Thường Khởi Phát', shape: 'spark', count: 26, durationMs: 360 },
    { key: 'basic_projectile', label_vi: 'Đạn Đòn Thường', shape: 'orb', count: 28, durationMs: 440 },
    { key: 'basic_hit', label_vi: 'Chạm Nổ Đòn Thường', shape: 'spark', count: 34, durationMs: 380 },
    { key: 'skill1_cast', label_vi: 'Kỹ Năng 1 Thi Triển', shape: 'ring', count: 36, durationMs: 500 },
    { key: 'skill1_impact', label_vi: 'Kỹ Năng 1 Trúng Đích', shape: 'shard', count: 44, durationMs: 560 },
    { key: 'skill2_cast', label_vi: 'Kỹ Năng 2 Thi Triển', shape: 'hex', count: 38, durationMs: 540 },
    { key: 'skill2_impact', label_vi: 'Kỹ Năng 2 Trúng Đích', shape: 'beam', count: 48, durationMs: 600 },
    { key: 'skill3_cast', label_vi: 'Kỹ Năng 3 Thi Triển', shape: 'rune', count: 46, durationMs: 680 },
    { key: 'skill3_impact', label_vi: 'Kỹ Năng 3 Trúng Đích', shape: 'ring', count: 56, durationMs: 740 },
    { key: 'ultimate_charge', label_vi: 'Tụ Lực Chiêu Cuối', shape: 'ring', count: 64, durationMs: 900 },
    { key: 'ultimate_burst', label_vi: 'Bùng Nổ Chiêu Cuối', shape: 'flash', count: 96, durationMs: 1050 },
    { key: 'takedown_fx', label_vi: 'Hiệu Ứng Hạ Gục', shape: 'spark', count: 84, durationMs: 960 },
    { key: 'recall_circle', label_vi: 'Vòng Biến Về', shape: 'rune', count: 52, durationMs: 1400 },
    { key: 'card_summon', label_vi: 'Triệu Hồi Lá Bài', shape: 'ring', count: 60, durationMs: 820 },
    { key: 'card_border_glow', label_vi: 'Viền Lá Bài Sống', shape: 'orb', count: 22, durationMs: 1100 },
    { key: 'reaction_override', label_vi: 'Phản Ứng Độc Quyền', shape: 'beam', count: 72, durationMs: 880 },
    { key: 'shield_override', label_vi: 'Khiên Độc Quyền', shape: 'hex', count: 38, durationMs: 760 },
    { key: 'victory_pose', label_vi: 'Hào Quang Chiến Thắng', shape: 'spark', count: 88, durationMs: 1300 },
  ];

  for (const skin of signatureSkins) {
    for (const slot of skinSlots) {
      const isUltimate = slot.key.includes('ultimate') || slot.key === 'takedown_fx';
      push({
        id: `${skin.id}_${slot.key}`,
        name_vi: `${skin.label_vi} — ${slot.label_vi}`,
        category: 'skin_signature',
        subcategory: slot.key,
        elementTag: skin.id,
        rarity: skin.rarity,
        primaryColor: skin.primary,
        secondaryColor: skin.secondary,
        particleCount: slot.count,
        durationMs: slot.durationMs,
        speed: isUltimate ? 340 : 195,
        spread: Math.PI * 2,
        gravity: slot.key === 'recall_circle' ? -90 : 45,
        sizePx: isUltimate ? 10 : 6,
        shape: slot.shape,
        blend: 'additive',
        skinId: skin.id,
        skinSlot: slot.key,
        camera: isUltimate
          ? { shakePx: 14, shakeMs: 360, hitStopMs: 65, chromaticPx: 6, bloomFlash: 0.72, rimPulse: true }
          : { bloomFlash: 0.2 },
        audio: {
          sfxKey: isUltimate ? 'moba_kill' : 'moba_skill',
          pitchHz: isUltimate ? 660 : 420,
          durationMs: 320,
          waveform: 'sawtooth',
        },
      });
    }
  }

  // --------------------------------------------------------------------------
  // 6. LIGHTING_CAMERA (~280 FX)
  // --------------------------------------------------------------------------
  const cameraPresets: ReadonlyArray<{
    key: string;
    label_vi: string;
    shape: FxShape;
    shakePx: number;
    hitStopMs: number;
    chromaticPx: number;
    bloomFlash: number;
  }> = [
    { key: 'bloom_pulse', label_vi: 'Xung Ánh Sáng Bloom', shape: 'flash', shakePx: 0, hitStopMs: 0, chromaticPx: 0, bloomFlash: 0.65 },
    { key: 'rim_light_surge', label_vi: 'Viền Sáng Rim Light', shape: 'ring', shakePx: 0, hitStopMs: 0, chromaticPx: 0, bloomFlash: 0.35 },
    { key: 'hit_stop_micro', label_vi: 'Dừng Khung Hit-Stop Nhanh', shape: 'flash', shakePx: 5, hitStopMs: 35, chromaticPx: 1, bloomFlash: 0.25 },
    { key: 'hit_stop_heavy', label_vi: 'Dừng Khung Hit-Stop Nặng', shape: 'flash', shakePx: 12, hitStopMs: 75, chromaticPx: 4, bloomFlash: 0.6 },
    { key: 'screen_shake_light', label_vi: 'Rung Màn Hình Nhẹ', shape: 'ring', shakePx: 4, hitStopMs: 0, chromaticPx: 0, bloomFlash: 0.1 },
    { key: 'screen_shake_crit', label_vi: 'Rung Màn Hình Chí Mạng', shape: 'spark', shakePx: 11, hitStopMs: 45, chromaticPx: 3, bloomFlash: 0.45 },
    { key: 'screen_shake_quake', label_vi: 'Rung Chấn Hạt Nhân', shape: 'ring', shakePx: 18, hitStopMs: 85, chromaticPx: 7, bloomFlash: 0.8 },
    { key: 'chromatic_ultimate', label_vi: 'Quang Sai Chiêu Cuối', shape: 'flash', shakePx: 10, hitStopMs: 60, chromaticPx: 9, bloomFlash: 0.7 },
    { key: 'boss_entrance_flash', label_vi: 'Lóe Sáng Triệu Hồi Boss', shape: 'rune', shakePx: 13, hitStopMs: 70, chromaticPx: 5, bloomFlash: 0.85 },
    { key: 'fakeout_shatter', label_vi: 'Vỡ Pha Lê Nâng Hạng', shape: 'shard', shakePx: 15, hitStopMs: 80, chromaticPx: 8, bloomFlash: 0.92 },
  ];

  const lightingTones = [
    { key: 'cyan', label_vi: 'Xanh Ion', primary: '#38BDF8', secondary: '#E0F2FE' },
    { key: 'gold', label_vi: 'Vàng Hoàng Kim', primary: '#FBBF24', secondary: '#FEF9C3' },
    { key: 'crimson', label_vi: 'Đỏ Huyết Plasma', primary: '#F43F5E', secondary: '#FB923C' },
    { key: 'violet', label_vi: 'Tím Lượng Tử', primary: '#A855F7', secondary: '#E879F9' },
    { key: 'emerald', label_vi: 'Lục Bức Xạ', primary: '#34D399', secondary: '#A3E635' },
    { key: 'amber', label_vi: 'Hổ Phách Tỏa Nhiệt', primary: '#F97316', secondary: '#FDE047' },
    { key: 'rainbow', label_vi: 'Quang Phổ Thần Thoại', primary: '#F43F5E', secondary: '#22D3EE' },
  ];

  for (const cam of cameraPresets) {
    for (const tone of lightingTones) {
      for (const tier of RARITY_TIERS) {
        push({
          id: `cam_${cam.key}_${tone.key}_${tier.key}`,
          name_vi: `${cam.label_vi} ${tone.label_vi} (${tier.label_vi})`,
          category: 'lighting_camera',
          subcategory: cam.key,
          elementTag: tone.key,
          rarity: tier.rarity,
          primaryColor: tone.primary,
          secondaryColor: tone.secondary,
          particleCount: Math.round(22 * tier.mult),
          durationMs: Math.round(360 * tier.mult),
          speed: 220,
          spread: Math.PI * 2,
          gravity: 0,
          sizePx: 8,
          shape: cam.shape,
          blend: 'additive',
          camera: {
            shakePx: Math.round(cam.shakePx * tier.mult),
            shakeMs: Math.round(240 * tier.mult),
            hitStopMs: Math.round(cam.hitStopMs * Math.min(1.3, tier.mult)),
            chromaticPx: Math.round(cam.chromaticPx * tier.mult),
            bloomFlash: Math.min(1, cam.bloomFlash * tier.mult),
            rimPulse: true,
          },
        });
      }
    }
  }

  // --------------------------------------------------------------------------
  // 7. SUMMON_CHAIN (~360 FX: Summon Circles + Dual-Element Chemical Fusion Beams)
  // --------------------------------------------------------------------------
  const reactionEquations: ReadonlyArray<{
    key: string;
    name_vi: string;
    equation: string;
    primary: string;
    secondary: string;
    sfx: string;
  }> = [
    { key: 'na_h2o', name_vi: 'Nổ Natri – Nước', equation: '2Na + 2H₂O → 2NaOH + H₂↑', primary: '#F97316', secondary: '#FDE047', sfx: 'reaction_explosion' },
    { key: 'k_h2o', name_vi: 'Bùng Cháy Kali – Nước', equation: '2K + 2H₂O → 2KOH + H₂↑', primary: '#EC4899', secondary: '#F97316', sfx: 'reaction_explosion' },
    { key: 'hcl_naoh', name_vi: 'Trung Hòa Axit – Bazơ', equation: 'HCl + NaOH → NaCl + H₂O', primary: '#84CC16', secondary: '#38BDF8', sfx: 'reaction_acid' },
    { key: 'h2_o2', name_vi: 'Tổng Hợp Nước Bùng Nổ', equation: '2H₂ + O₂ → 2H₂O', primary: '#38BDF8', secondary: '#FBBF24', sfx: 'reaction_explosion' },
    { key: 'fe2o3_al', name_vi: 'Phản Ứng Nhiệt Nhôm', equation: 'Fe₂O₃ + 2Al → 2Fe + Al₂O₃', primary: '#EF4444', secondary: '#FDE047', sfx: 'reaction_explosion' },
    { key: 'na_cl2', name_vi: 'Kết Tinh Muối Ăn', equation: '2Na + Cl₂ → 2NaCl', primary: '#22C55E', secondary: '#FBBF24', sfx: 'reaction_lightning' },
    { key: 'n2_h2', name_vi: 'Tổng Hợp Amoniac Haber', equation: 'N₂ + 3H₂ ⇌ 2NH₃', primary: '#06B6D4', secondary: '#818CF8', sfx: 'chain_link' },
    { key: 'agno3_nacl', name_vi: 'Kết Tủa Bạc Clorua', equation: 'AgNO₃ + NaCl → AgCl↓ + NaNO₃', primary: '#E2E8F0', secondary: '#7DD3FC', sfx: 'reaction_freeze' },
    { key: 'cu_hno3', name_vi: 'Oxi Hóa Đồng Đặc Nóng', equation: 'Cu + 4HNO₃ → Cu(NO₃)₂ + 2NO₂↑ + 2H₂O', primary: '#EA580C', secondary: '#38BDF8', sfx: 'reaction_acid' },
    { key: 'fe_s', name_vi: 'Dung Hợp Sắt Sunfua', equation: 'Fe + S → FeS', primary: '#FACC15', secondary: '#64748B', sfx: 'reaction_explosion' },
    { key: 'ch4_o2', name_vi: 'Đốt Cháy Metan', equation: 'CH₄ + 2O₂ → CO₂ + 2H₂O', primary: '#38BDF8', secondary: '#F97316', sfx: 'reaction_explosion' },
    { key: 'caco3_hcl', name_vi: 'Giải Phóng CO₂ Đá Vôi', equation: 'CaCO₃ + 2HCl → CaCl₂ + H₂O + CO₂↑', primary: '#A3E635', secondary: '#E2E8F0', sfx: 'reaction_acid' },
    { key: 'u235_n', name_vi: 'Phân Hạch Uranium-235', equation: '²³⁵U + n → ¹⁴¹Ba + ⁹²Kr + 3n', primary: '#A3E635', secondary: '#00D2FF', sfx: 'reaction_explosion' },
    { key: 'h2_f2', name_vi: 'Bùng Nổ Flo – Hiđro', equation: 'H₂ + F₂ → 2HF', primary: '#4ADE80', secondary: '#F43F5E', sfx: 'reaction_explosion' },
    { key: 'mg_o2', name_vi: 'Chói Lòa Đốt Magie', equation: '2Mg + O₂ → 2MgO', primary: '#FFFFFF', secondary: '#38BDF8', sfx: 'reaction_lightning' },
  ];

  const summonVariants: ReadonlyArray<{ key: string; label_vi: string; shape: FxShape; count: number; durationMs: number }> = [
    { key: 'summon_circle_3d', label_vi: 'Vòng Triệu Hồi 3D', shape: 'rune', count: 54, durationMs: 880 },
    { key: 'fusion_beam', label_vi: 'Chùm Dung Hợp Nguyên Tố', shape: 'beam', count: 68, durationMs: 920 },
    { key: 'synchro_ring', label_vi: 'Vòng Đồng Bộ Xúc Tác', shape: 'ring', count: 58, durationMs: 840 },
    { key: 'xyz_overlay', label_vi: 'Chồng Lớp Phối Trí Xyz', shape: 'orb', count: 62, durationMs: 900 },
    { key: 'link_circuit', label_vi: 'Mạch Liên Kết Hóa Trị', shape: 'hex', count: 52, durationMs: 820 },
    { key: 'chain_resonance', label_vi: 'Cộng Hưởng Chuỗi Phản Ứng', shape: 'spark', count: 64, durationMs: 780 },
  ];

  for (const eq of reactionEquations) {
    for (const variant of summonVariants) {
      for (const tier of RARITY_TIERS) {
        push({
          id: `summon_${variant.key}_${eq.key}_${tier.key}`,
          name_vi: `${variant.label_vi}: ${eq.name_vi} (${tier.label_vi})`,
          category: 'summon_chain',
          subcategory: variant.key,
          elementTag: eq.key,
          rarity: tier.rarity,
          primaryColor: eq.primary,
          secondaryColor: eq.secondary,
          particleCount: Math.round(variant.count * tier.mult),
          durationMs: Math.round(variant.durationMs * (0.9 + tier.mult * 0.15)),
          speed: Math.round(230 * tier.mult),
          spread: Math.PI * 2,
          gravity: -20,
          sizePx: Math.round(6 + tier.mult * 3),
          shape: variant.shape,
          blend: 'additive',
          equationText: eq.equation,
          camera: {
            shakePx: Math.round(6 * tier.mult),
            shakeMs: 280,
            hitStopMs: Math.round(35 * Math.min(1.4, tier.mult)),
            chromaticPx: tier.rarity === 'Legendary' ? 5 : 2,
            bloomFlash: 0.48,
            rimPulse: true,
          },
          audio: {
            sfxKey: eq.sfx,
            pitchHz: 360 + Math.round(tier.mult * 150),
            durationMs: 420,
            waveform: 'triangle',
          },
        });
      }
    }
  }

  // --------------------------------------------------------------------------
  // 8. AUDIO_SFX (~320 FX: Frame-Synced Procedural/Sample SFX Bindings)
  // --------------------------------------------------------------------------
  const sfxCueGroups: ReadonlyArray<{
    key: string;
    label_vi: string;
    sfxKey: string;
    baseHz: number;
    waveform: OscillatorType;
    color: string;
  }> = [
    { key: 'ui_metallic', label_vi: 'Âm Kim Loại UI', sfxKey: 'ui_click', baseHz: 780, waveform: 'triangle', color: '#38BDF8' },
    { key: 'card_draw_whoosh', label_vi: 'Rút Lá Bài', sfxKey: 'card_draw', baseHz: 460, waveform: 'sine', color: '#7DD3FC' },
    { key: 'card_slam_impact', label_vi: 'Đặt Lá Bài Xuống Sàn', sfxKey: 'card_place', baseHz: 210, waveform: 'triangle', color: '#60A5FA' },
    { key: 'pack_laser_tear', label_vi: 'Tia Năng Lượng Xé Gói', sfxKey: 'pack_rip', baseHz: 340, waveform: 'sawtooth', color: '#FBBF24' },
    { key: 'pack_heartbeat', label_vi: 'Nhịp Tim Hồi Hộp Mở Gói', sfxKey: 'card_place', baseHz: 95, waveform: 'sine', color: '#F43F5E' },
    { key: 'fakeout_crack', label_vi: 'Vỡ Cột Sáng Nâng Hạng', sfxKey: 'pack_reveal_legendary', baseHz: 523, waveform: 'sawtooth', color: '#F59E0B' },
    { key: 'chain_link_ping', label_vi: 'Chuỗi Liên Kết Chain', sfxKey: 'chain_link', baseHz: 880, waveform: 'triangle', color: '#22D3EE' },
    { key: 'explosion_boom', label_vi: 'Tiếng Nổ Phản Ứng', sfxKey: 'reaction_explosion', baseHz: 140, waveform: 'sawtooth', color: '#F97316' },
    { key: 'acid_sizzle', label_vi: 'Tiếng Xèo Axit Ăn Mòn', sfxKey: 'reaction_acid', baseHz: 420, waveform: 'sine', color: '#84CC16' },
    { key: 'cryo_shatter', label_vi: 'Tiếng Vỡ Tinh Thể Băng', sfxKey: 'reaction_freeze', baseHz: 1180, waveform: 'sine', color: '#BAE6FD' },
    { key: 'arc_zap', label_vi: 'Tiếng Phóng Điện Cao Áp', sfxKey: 'reaction_lightning', baseHz: 1440, waveform: 'sawtooth', color: '#06B6D4' },
    { key: 'moba_cast', label_vi: 'Thi Triển Kỹ Năng MOBA', sfxKey: 'moba_skill', baseHz: 380, waveform: 'sawtooth', color: '#A855F7' },
    { key: 'moba_takedown', label_vi: 'Âm Báo Hạ Gục Tướng', sfxKey: 'moba_kill', baseHz: 440, waveform: 'sawtooth', color: '#F43F5E' },
    { key: 'currency_chime', label_vi: 'Âm Xu ELC / ATM', sfxKey: 'coin_drop', baseHz: 1318, waveform: 'sine', color: '#FBBF24' },
    { key: 'rank_fanfare', label_vi: 'Kèn Thăng Hạng', sfxKey: 'rank_up', baseHz: 523, waveform: 'triangle', color: '#34D399' },
    { key: 'mythic_choir', label_vi: 'Hợp Xướng Thần Thoại', sfxKey: 'pack_reveal_legendary', baseHz: 659, waveform: 'triangle', color: '#F43F5E' },
  ];

  const syncPhases = [
    { key: 'cast', label_vi: 'Khởi Phát', delayMs: 0, pitchMul: 0.92 },
    { key: 'travel', label_vi: 'Di Chuyển', delayMs: 60, pitchMul: 1.0 },
    { key: 'impact', label_vi: 'Va Chạm', delayMs: 120, pitchMul: 1.12 },
    { key: 'echo', label_vi: 'Dư Âm', delayMs: 220, pitchMul: 1.24 },
    { key: 'climax', label_vi: 'Cao Trào', delayMs: 40, pitchMul: 1.38 },
  ];

  for (const cue of sfxCueGroups) {
    for (const phase of syncPhases) {
      for (const tier of RARITY_TIERS) {
        push({
          id: `sfx_${cue.key}_${phase.key}_${tier.key}`,
          name_vi: `${cue.label_vi} · ${phase.label_vi} (${tier.label_vi})`,
          category: 'audio_sfx',
          subcategory: cue.key,
          elementTag: phase.key,
          rarity: tier.rarity,
          primaryColor: cue.color,
          secondaryColor: '#FFFFFF',
          particleCount: 8,
          durationMs: 260,
          speed: 90,
          spread: Math.PI * 2,
          gravity: 0,
          sizePx: 4,
          shape: 'ring',
          blend: 'additive',
          audio: {
            sfxKey: cue.sfxKey,
            pitchHz: Math.round(cue.baseHz * phase.pitchMul),
            durationMs: Math.round(140 * tier.mult),
            waveform: cue.waveform,
            delayMs: phase.delayMs,
          },
        });
      }
    }
  }

  // Canonical convenient shortcut aliases for common gameplay / UI triggers
  const shortcuts: FxDefinition[] = [
    {
      id: 'fx_alkali_water_explosion',
      name_vi: 'Vụ Nổ Kim Loại Kiềm – Nước',
      category: 'attack_skill',
      subcategory: 'alkali_blast',
      elementTag: 'alkali',
      rarity: 'Legendary',
      primaryColor: '#F97316',
      secondaryColor: '#FDE047',
      particleCount: 110,
      durationMs: 850,
      speed: 360,
      spread: Math.PI * 2,
      gravity: 120,
      sizePx: 9,
      shape: 'spark',
      blend: 'additive',
      equationText: '2Na + 2H₂O → 2NaOH + H₂↑',
      camera: { shakePx: 14, shakeMs: 320, hitStopMs: 55, chromaticPx: 5, bloomFlash: 0.7 },
      audio: { sfxKey: 'reaction_explosion', pitchHz: 150, durationMs: 420, waveform: 'sawtooth' },
    },
    {
      id: 'fx_summon_boss_3d',
      name_vi: 'Triệu Hồi Quái Thú Nguyên Tố Cấp Cao',
      category: 'summon_chain',
      subcategory: 'summon_circle_3d',
      elementTag: 'quantum_void',
      rarity: 'MythicIsotope',
      primaryColor: '#FBBF24',
      secondaryColor: '#38BDF8',
      particleCount: 120,
      durationMs: 1100,
      speed: 280,
      spread: Math.PI * 2,
      gravity: -40,
      sizePx: 10,
      shape: 'rune',
      blend: 'additive',
      camera: { shakePx: 12, shakeMs: 340, hitStopMs: 65, chromaticPx: 6, bloomFlash: 0.8, rimPulse: true },
      audio: { sfxKey: 'pack_reveal_legendary', pitchHz: 523, durationMs: 520, waveform: 'triangle' },
    },
    {
      id: 'fx_pack_fakeout_upgrade',
      name_vi: 'Vỡ Pha Lê Nâng Hạng Thần Thoại',
      category: 'lighting_camera',
      subcategory: 'fakeout_shatter',
      elementTag: 'rainbow',
      rarity: 'MythicIsotope',
      primaryColor: '#F43F5E',
      secondaryColor: '#FBBF24',
      particleCount: 135,
      durationMs: 1150,
      speed: 390,
      spread: Math.PI * 2,
      gravity: 95,
      sizePx: 11,
      shape: 'shard',
      blend: 'additive',
      camera: { shakePx: 16, shakeMs: 420, hitStopMs: 75, chromaticPx: 9, bloomFlash: 0.95, rimPulse: true },
      audio: { sfxKey: 'pack_reveal_legendary', pitchHz: 660, durationMs: 560, waveform: 'sawtooth' },
    },
    {
      id: 'fx_ui_click_quantum',
      name_vi: 'Xung Nhấn Lượng Tử',
      category: 'ui_interaction',
      subcategory: 'click_shockwave',
      elementTag: 'transition',
      rarity: 'Common',
      primaryColor: '#38BDF8',
      secondaryColor: '#E0F2FE',
      particleCount: 18,
      durationMs: 320,
      speed: 140,
      spread: Math.PI * 2,
      gravity: 0,
      sizePx: 5,
      shape: 'ring',
      blend: 'additive',
      audio: { sfxKey: 'ui_click', pitchHz: 760, durationMs: 60, waveform: 'triangle' },
    },
  ];

  for (const sc of shortcuts) push(sc);

  return list;
}

export const FX_REGISTRY: readonly FxDefinition[] = buildFxRegistry();

export const FX_MAP: ReadonlyMap<string, FxDefinition> = new Map(
  FX_REGISTRY.map((fx) => [fx.id, fx]),
);

/** Total unique parametric FX definitions exported (guaranteed >= 3,000). */
export const FX_COUNT: number = FX_REGISTRY.length;

const CATEGORY_INDEX: Record<FxCategory, FxDefinition[]> = {
  ui_interaction: [],
  attack_skill: [],
  defense_heal: [],
  arena_weather: [],
  skin_signature: [],
  lighting_camera: [],
  summon_chain: [],
  audio_sfx: [],
};

for (const fx of FX_REGISTRY) {
  CATEGORY_INDEX[fx.category].push(fx);
}

export function getFxById(id: string): FxDefinition | undefined {
  return FX_MAP.get(id);
}

export function getFxByCategory(category: FxCategory): FxDefinition[] {
  return CATEGORY_INDEX[category] ?? [];
}

export function searchFx(
  query: string,
  category?: FxCategory,
  limit = 60,
): FxDefinition[] {
  const pool = category ? getFxByCategory(category) : FX_REGISTRY;
  const q = query.trim().toLowerCase();
  if (!q) return pool.slice(0, limit);

  const results: FxDefinition[] = [];
  for (const fx of pool) {
    if (
      fx.id.toLowerCase().includes(q) ||
      fx.name_vi.toLowerCase().includes(q) ||
      fx.elementTag.toLowerCase().includes(q) ||
      fx.subcategory.toLowerCase().includes(q) ||
      (fx.equationText && fx.equationText.toLowerCase().includes(q))
    ) {
      results.push(fx);
      if (results.length >= limit) break;
    }
  }
  return results;
}

export function getFxStats(): Record<FxCategory, number> & { total: number } {
  return {
    ui_interaction: CATEGORY_INDEX.ui_interaction.length,
    attack_skill: CATEGORY_INDEX.attack_skill.length,
    defense_heal: CATEGORY_INDEX.defense_heal.length,
    arena_weather: CATEGORY_INDEX.arena_weather.length,
    skin_signature: CATEGORY_INDEX.skin_signature.length,
    lighting_camera: CATEGORY_INDEX.lighting_camera.length,
    summon_chain: CATEGORY_INDEX.summon_chain.length,
    audio_sfx: CATEGORY_INDEX.audio_sfx.length,
    total: FX_COUNT,
  };
}

export function getSkinFxOverride(skinId: string, slot: string): FxDefinition | undefined {
  return FX_MAP.get(`${skinId}_${slot}`);
}
