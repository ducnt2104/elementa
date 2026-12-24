// src/domain/crossModeSynergy.ts
// Unified Cross-Mode Synergy Engine (TCG <-> MOBA) for ELEMENTA
// 1. Owning & upgrading Elemental cards in TCG automatically unlocks matching MOBA Heroes, Skins & Elemental Passives.
// 2. Reaching MOBA Hero Mastery milestones automatically awards Rare/Ultra-Rare TCG cards & Signature FX.

import { PlayerProfile } from './types';
import { PlayableCardDef } from './cardGameTypes';
import { HEROES_CATALOG } from '../game/data/heroesData';
import { ALL_ELEMENTS } from '../data/elementsData';

export interface HeroSynergyLinkDef {
  heroId: string;
  elementZ: number;
  elementSymbol: string;
  elementNameVi: string;
  tcgCardId: string;
  passiveTitleVi: string;
  passiveDescVi: string;
  skinId: string;
  skinNameVi: string;
  masteryRewards: {
    level: number;
    rewardCardId: string;
    rewardCardNameVi: string;
    signatureFxId: string;
    signatureFxNameVi: string;
    elcBonus: number;
  }[];
}

export interface HeroMasteryProgress {
  heroId: string;
  xp: number;
  level: number;
  matchesPlayed: number;
  wins: number;
  claimedMilestones: number[];
}

export interface HeroSynergyStatus {
  link: HeroSynergyLinkDef;
  tcgCopiesOwned: number;
  heroUnlockedByTcg: boolean;
  passiveUnlocked: boolean; // >= 2 copies in TCG
  skinUnlocked: boolean; // >= 3 copies in TCG
  mastery: HeroMasteryProgress;
  nextMasteryXp: number;
  claimableMilestones: number[];
}

export interface CrossModeSynergySummary {
  totalLinkedHeroes: number;
  heroesUnlockedBySynergy: number;
  passivesUnlockedCount: number;
  skinsUnlockedCount: number;
  totalMasteryLevels: number;
  claimableRewardsCount: number;
  heroStatuses: HeroSynergyStatus[];
}

const MASTERY_STORAGE_KEY = 'elementa_moba_hero_mastery_v1';

export const MASTERY_XP_PER_LEVEL = [0, 100, 260, 480, 760, 1100, 1500, 2000];

export const HERO_SYNERGY_LINKS: HeroSynergyLinkDef[] = [
  {
    heroId: 'hero_na_brawler',
    elementZ: 11,
    elementSymbol: 'Na',
    elementNameVi: 'Natri',
    tcgCardId: 'card_elem_11_na',
    passiveTitleVi: 'Cộng Hưởng Kiềm Nhiệt +8%',
    passiveDescVi: 'Tăng +8% sát thương phản ứng 2Na + 2H₂O trong MOBA & +100 ATK thưởng đầu trận TCG.',
    skinId: 'skin_na_molten_core',
    skinNameVi: 'Natri Lõi Nóng Chảy',
    masteryRewards: [
      { level: 2, rewardCardId: 'card_spell_alkali_water_detonation', rewardCardNameVi: 'Phản Ứng Kiềm – Nước Bùng Nổ', signatureFxId: 'fx_skin_na_molten_burst', signatureFxNameVi: 'Hào Quang Kiềm Nổ', elcBonus: 250 },
      { level: 4, rewardCardId: 'card_elem_19_k', rewardCardNameVi: 'Kali — Hoàng Đế Ngọn Lửa Tím', signatureFxId: 'fx_attack_alkali_supernova', signatureFxNameVi: 'Vụ Nổ Enthalpy Cực Đại', elcBonus: 500 },
    ],
  },
  {
    heroId: 'hero_fe_warden',
    elementZ: 26,
    elementSymbol: 'Fe',
    elementNameVi: 'Sắt',
    tcgCardId: 'card_elem_26_fe',
    passiveTitleVi: 'Từ Trường Đa Hóa Trị +10 Giáp',
    passiveDescVi: 'Tăng +10 Giáp cơ bản khi hóa trị Fe²⁺/Fe³⁺ kích hoạt & tăng cường khiên đồng minh.',
    skinId: 'skin_fe_stainless_aegis',
    skinNameVi: 'Sắt Thép Không Gỉ Inox',
    masteryRewards: [
      { level: 2, rewardCardId: 'card_comp_fe2o3', rewardCardNameVi: 'Hợp Chất Fe₂O₃ — Gỉ Sắt', signatureFxId: 'fx_defense_magnetic_aegis', signatureFxNameVi: 'Khiên Từ Trường Fe₃O₄', elcBonus: 250 },
      { level: 4, rewardCardId: 'card_comp_stainless_steel', rewardCardNameVi: 'Hợp Kim Thép Không Gỉ Inox 304', signatureFxId: 'fx_skin_fe_inox_aura', signatureFxNameVi: 'Hào Quang Hợp Kim Inox', elcBonus: 550 },
    ],
  },
  {
    heroId: 'hero_h_scout',
    elementZ: 1,
    elementSymbol: 'H',
    elementNameVi: 'Hiđro',
    tcgCardId: 'card_elem_1_h',
    passiveTitleVi: 'Động Lực Khí Nhẹ +6% Tốc Chạy',
    passiveDescVi: 'Tăng +6% tốc độ di chuyển trên sông & tăng tốc độ sạc phản ứng nhiệt hạch.',
    skinId: 'skin_h_solar_plasma',
    skinNameVi: 'Hiđro Plasma Mặt Trời',
    masteryRewards: [
      { level: 2, rewardCardId: 'card_comp_h2o', rewardCardNameVi: 'Hợp Chất H₂O — Nguồn Sống', signatureFxId: 'fx_attack_hydrogen_beam', signatureFxNameVi: 'Tia Nhiệt Hạch H⁺', elcBonus: 250 },
      { level: 4, rewardCardId: 'card_spell_hydrogen_fuel_cell', rewardCardNameVi: 'Pin Nhiên Liệu Hiđro', signatureFxId: 'fx_skin_h_solar_trail', signatureFxNameVi: 'Vệt Ánh Sáng Plasma', elcBonus: 500 },
    ],
  },
  {
    heroId: 'hero_cl_toxic',
    elementZ: 17,
    elementSymbol: 'Cl',
    elementNameVi: 'Clo',
    tcgCardId: 'card_elem_17_cl',
    passiveTitleVi: 'Sương Mù Oxi Hóa +10% Ăn Mòn',
    passiveDescVi: 'Tăng thời lượng ăn mòn Halogen và giảm hồi máu mục tiêu trúng độc.',
    skinId: 'skin_cl_emerald_vapor',
    skinNameVi: 'Clo Lục Bảo Hoàng Hôn',
    masteryRewards: [
      { level: 2, rewardCardId: 'card_spell_halogen_lockdown', rewardCardNameVi: 'Bão Khí Halogen Khống Chế', signatureFxId: 'fx_attack_chlorine_cloud', signatureFxNameVi: 'Sương Mù Clo Vàng Lục', elcBonus: 250 },
      { level: 4, rewardCardId: 'card_elem_9_f', rewardCardNameVi: 'Flo — Nữ Hoàng Đoạt Electron', signatureFxId: 'fx_skin_cl_venom_crest', signatureFxNameVi: 'Ấn Ký Halogen Tối Thượng', elcBonus: 550 },
    ],
  },
  {
    heroId: 'hero_cu_striker',
    elementZ: 29,
    elementSymbol: 'Cu',
    elementNameVi: 'Đồng',
    tcgCardId: 'card_elem_29_cu',
    passiveTitleVi: 'Dẫn Điện Siêu Tốc +8% Tốc Đánh',
    passiveDescVi: 'Gia tăng tốc độ đánh cơ bản và sát thương cộng hưởng điện hóa.',
    skinId: 'skin_cu_cyber_coil',
    skinNameVi: 'Đồng Cuộn Cảm Lượng Tử',
    masteryRewards: [
      { level: 2, rewardCardId: 'card_trap_faraday_cage', rewardCardNameVi: 'Bẫy Lồng Faraday Cao Áp', signatureFxId: 'fx_attack_copper_arc', signatureFxNameVi: 'Hồ Quang Điện Đồng', elcBonus: 250 },
      { level: 4, rewardCardId: 'card_comp_li_ion_overdrive', rewardCardNameVi: 'Siêu Pin Lithium-Cobalt LiCoO₂', signatureFxId: 'fx_skin_cu_volt_ring', signatureFxNameVi: 'Vòng Điện Trường Cao Áp', elcBonus: 550 },
    ],
  },
  {
    heroId: 'hero_al_vanguard',
    elementZ: 13,
    elementSymbol: 'Al',
    elementNameVi: 'Nhôm',
    tcgCardId: 'card_elem_13_al',
    passiveTitleVi: 'Màng Thụ Động Al₂O₃ +120 Khiên',
    passiveDescVi: 'Tự tạo lớp oxit bảo vệ đầu giao tranh và tăng sát thương phản ứng Nhiệt Nhôm.',
    skinId: 'skin_al_aerospace_alloy',
    skinNameVi: 'Nhôm Hợp Kim Hàng Không',
    masteryRewards: [
      { level: 2, rewardCardId: 'card_spell_thermite_surge', rewardCardNameVi: 'Bùng Nổ Nhiệt Nhôm', signatureFxId: 'fx_defense_oxide_shell', signatureFxNameVi: 'Lớp Giáp Thụ Động Al₂O₃', elcBonus: 250 },
      { level: 4, rewardCardId: 'card_comp_thermite', rewardCardNameVi: 'Hợp Chất Nhiệt Nhôm 2500°C', signatureFxId: 'fx_skin_al_thermite_nova', signatureFxNameVi: 'Sóng Nhiệt Nhôm Siêu Cấp', elcBonus: 550 },
    ],
  },
  {
    heroId: 'hero_o_arsonist',
    elementZ: 8,
    elementSymbol: 'O',
    elementNameVi: 'Oxi',
    tcgCardId: 'card_elem_8_o',
    passiveTitleVi: 'Tầng Ozon O₃ +10% Phép Thuật',
    passiveDescVi: 'Khuếch đại hiệu ứng thiêu đốt và lá chắn Ozon khi giao tranh tổng.',
    skinId: 'skin_o_ozone_seraph',
    skinNameVi: 'Oxi Thiên Sứ Tầng Ozon',
    masteryRewards: [
      { level: 2, rewardCardId: 'card_spell_exothermic_burst', rewardCardNameVi: 'Bùng Nổ Tỏa Nhiệt', signatureFxId: 'fx_attack_ozone_flare', signatureFxNameVi: 'Bão Lửa Oxi Tinh Khiết', elcBonus: 250 },
      { level: 4, rewardCardId: 'card_comp_h2o', rewardCardNameVi: 'Hợp Chất H₂O Tinh Khiết', signatureFxId: 'fx_skin_o_aurora_halo', signatureFxNameVi: 'Quầng Sáng Ozon Lam', elcBonus: 500 },
    ],
  },
  {
    heroId: 'hero_ba_titan',
    elementZ: 56,
    elementSymbol: 'Ba',
    elementNameVi: 'Bari',
    tcgCardId: 'card_elem_56_ba',
    passiveTitleVi: 'Kết Tủa BaSO₄ +150 HP Tối Đa',
    passiveDescVi: 'Kháng hiệu ứng làm chậm và tăng độ bền tường kết tủa BaSO₄.',
    skinId: 'skin_ba_emerald_crystal',
    skinNameVi: 'Bari Tinh Thể Lục Bảo',
    masteryRewards: [
      { level: 2, rewardCardId: 'card_comp_baso4_shield', rewardCardNameVi: 'Khiên Kết Tủa BaSO₄', signatureFxId: 'fx_defense_crystal_wall', signatureFxNameVi: 'Bức Tường Trầm Tích BaSO₄', elcBonus: 250 },
      { level: 4, rewardCardId: 'card_field_alloy_foundry', rewardCardNameVi: 'Lò Hợp Kim Tinh Thể', signatureFxId: 'fx_skin_ba_jade_quake', signatureFxNameVi: 'Địa Chấn Lục Bảo', elcBonus: 550 },
    ],
  },
  {
    heroId: 'hero_c_mage',
    elementZ: 6,
    elementSymbol: 'C',
    elementNameVi: 'Carbon',
    tcgCardId: 'card_elem_6_c',
    passiveTitleVi: 'Mạng Kim Cương +10% Xuyên Kháng',
    passiveDescVi: 'Gia tăng sức mạnh kỹ năng thù hình Kim Cương và Fullerene C₆₀.',
    skinId: 'skin_c_diamond_sovereign',
    skinNameVi: 'Carbon Đế Vương Kim Cương',
    masteryRewards: [
      { level: 2, rewardCardId: 'card_link_4_diamond', rewardCardNameVi: 'Link-4 Tinh Thể Kim Cương', signatureFxId: 'fx_summon_diamond_lattice', signatureFxNameVi: 'Lưới Tứ Diện Kim Cương', elcBonus: 300 },
      { level: 4, rewardCardId: 'card_ritual_fullerene', rewardCardNameVi: 'Đại Cầu Buckyball — C₆₀ Fullerene', signatureFxId: 'fx_skin_c_buckyball_nova', signatureFxNameVi: 'Hào Quang Fullerene C₆₀', elcBonus: 650 },
    ],
  },
  {
    heroId: 'hero_s_assassin',
    elementZ: 16,
    elementSymbol: 'S',
    elementNameVi: 'Lưu Huỳnh',
    tcgCardId: 'card_elem_16_s',
    passiveTitleVi: 'Ngọn Lửa Lam SO₂ +8% Bạo Kích',
    passiveDescVi: 'Kỹ năng kết liễu gây thêm sát thương thiêu đốt axit H₂SO₄.',
    skinId: 'skin_s_volcanic_brimstone',
    skinNameVi: 'Lưu Huỳnh Hỏa Diệm Sơn',
    masteryRewards: [
      { level: 2, rewardCardId: 'card_comp_h2so4', rewardCardNameVi: 'Hợp Chất H₂SO₄ Đặc', signatureFxId: 'fx_attack_sulfur_flame', signatureFxNameVi: 'Ngọn Lửa Xanh Lưu Huỳnh', elcBonus: 250 },
      { level: 4, rewardCardId: 'card_field_acid_sea', rewardCardNameVi: 'Biển Axit Ăn Mòn', signatureFxId: 'fx_skin_s_brimstone_wake', signatureFxNameVi: 'Dấu Ấn Dung Nham S₈', elcBonus: 550 },
    ],
  },
  {
    heroId: 'hero_ca_tank',
    elementZ: 20,
    elementSymbol: 'Ca',
    elementNameVi: 'Canxi',
    tcgCardId: 'card_elem_20_ca',
    passiveTitleVi: 'Khung Xương CaCO₃ +12% Hồi Máu',
    passiveDescVi: 'Tăng hiệu quả hồi phục khi tôi vôi tỏa nhiệt và giảm sát thương nhận vào.',
    skinId: 'skin_ca_marble_colossus',
    skinNameVi: 'Canxi Khổng Lồ Cẩm Thạch',
    masteryRewards: [
      { level: 2, rewardCardId: 'card_comp_caco3', rewardCardNameVi: 'Hợp Chất Đá Vôi CaCO₃', signatureFxId: 'fx_defense_limestone_shell', signatureFxNameVi: 'Pháo Đài Đá Vôi', elcBonus: 250 },
      { level: 4, rewardCardId: 'card_field_chemistry_lab', rewardCardNameVi: 'Phòng Thí Nghiệm Chuẩn Hóa', signatureFxId: 'fx_skin_ca_marble_pulse', signatureFxNameVi: 'Chấn Động Vôi Hóa', elcBonus: 500 },
    ],
  },
  {
    heroId: 'hero_n_marksman',
    elementZ: 7,
    elementSymbol: 'N',
    elementNameVi: 'Nitơ',
    tcgCardId: 'card_elem_7_n',
    passiveTitleVi: 'Liên Kết Ba N≡N +75 Tầm Bắn',
    passiveDescVi: 'Mở rộng tầm hiệu dụng của đạn Nitơ lỏng và tăng thời gian làm chậm.',
    skinId: 'skin_n_cryo_valkyrie',
    skinNameVi: 'Nitơ Lỏng Siêu Lạnh 77K',
    masteryRewards: [
      { level: 2, rewardCardId: 'card_link_3_nitrogen', rewardCardNameVi: 'Link-3 Liên Kết Ba Nitơ', signatureFxId: 'fx_attack_cryo_nitrogen', signatureFxNameVi: 'Bão Nitơ Lỏng 77K', elcBonus: 250 },
      { level: 4, rewardCardId: 'card_comp_aqua_regia_titan', rewardCardNameVi: 'Nước Cường Toan — H[AuCl₄]', signatureFxId: 'fx_skin_n_frost_nova', signatureFxNameVi: 'Tinh Thể Băng Nitơ', elcBonus: 600 },
    ],
  },
];

export function computeLevelFromXp(xp: number): number {
  let lvl = 1;
  for (let i = 1; i < MASTERY_XP_PER_LEVEL.length; i++) {
    if (xp >= MASTERY_XP_PER_LEVEL[i]) lvl = i + 1;
  }
  return lvl;
}

export function loadHeroMasteryState(): Record<string, HeroMasteryProgress> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(MASTERY_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveHeroMasteryState(state: Record<string, HeroMasteryProgress>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(MASTERY_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage limits
  }
}

export function getHeroMastery(heroId: string): HeroMasteryProgress {
  const all = loadHeroMasteryState();
  return (
    all[heroId] || {
      heroId,
      xp: 0,
      level: 1,
      matchesPlayed: 0,
      wins: 0,
      claimedMilestones: [],
    }
  );
}

export function recordMobaHeroMasteryXp(
  heroId: string,
  xpGain: number,
  won: boolean,
): {
  progress: HeroMasteryProgress;
  leveledUp: boolean;
  newlyUnlockedMilestones: number[];
} {
  const all = loadHeroMasteryState();
  const prev = getHeroMastery(heroId);
  const nextXp = prev.xp + Math.max(20, Math.round(xpGain));
  const nextLevel = computeLevelFromXp(nextXp);
  const updated: HeroMasteryProgress = {
    heroId,
    xp: nextXp,
    level: nextLevel,
    matchesPlayed: prev.matchesPlayed + 1,
    wins: prev.wins + (won ? 1 : 0),
    claimedMilestones: [...prev.claimedMilestones],
  };
  all[heroId] = updated;
  saveHeroMasteryState(all);

  const link = HERO_SYNERGY_LINKS.find((l) => l.heroId === heroId);
  const newlyUnlockedMilestones = link
    ? link.masteryRewards
        .filter((r) => r.level > prev.level && r.level <= nextLevel)
        .map((r) => r.level)
    : [];

  return {
    progress: updated,
    leveledUp: nextLevel > prev.level,
    newlyUnlockedMilestones,
  };
}

export function claimHeroMasteryMilestone(
  heroId: string,
  milestoneLevel: number,
): {
  claimed: boolean;
  rewardCardId?: string;
  rewardCardNameVi?: string;
  signatureFxId?: string;
  signatureFxNameVi?: string;
  elcBonus?: number;
} {
  const link = HERO_SYNERGY_LINKS.find((l) => l.heroId === heroId);
  if (!link) return { claimed: false };
  const reward = link.masteryRewards.find((r) => r.level === milestoneLevel);
  if (!reward) return { claimed: false };

  const all = loadHeroMasteryState();
  const progress = getHeroMastery(heroId);
  if (progress.level < milestoneLevel || progress.claimedMilestones.includes(milestoneLevel)) {
    return { claimed: false };
  }

  progress.claimedMilestones = [...progress.claimedMilestones, milestoneLevel];
  all[heroId] = progress;
  saveHeroMasteryState(all);

  return {
    claimed: true,
    rewardCardId: reward.rewardCardId,
    rewardCardNameVi: reward.rewardCardNameVi,
    signatureFxId: reward.signatureFxId,
    signatureFxNameVi: reward.signatureFxNameVi,
    elcBonus: reward.elcBonus,
  };
}

/**
 * Computes all MOBA Hero IDs unlocked either directly in profile OR automatically via owning their TCG card!
 */
export function getSynergyUnlockedHeroes(profile: PlayerProfile): string[] {
  const unlocked = new Set<string>(profile.unlockedHeroes || ['hero_na_brawler', 'hero_fe_warden', 'hero_h_scout']);
  const collection = profile.cardCollection || {};

  for (const link of HERO_SYNERGY_LINKS) {
    const copies = Number(collection[link.tcgCardId] || 0);
    if (copies >= 1) {
      unlocked.add(link.heroId);
    }
  }
  return Array.from(unlocked);
}

export function getHeroSynergyStatus(
  heroId: string,
  profile: PlayerProfile,
  masteryMap?: Record<string, HeroMasteryProgress>,
): HeroSynergyStatus | null {
  const link = HERO_SYNERGY_LINKS.find((l) => l.heroId === heroId);
  if (!link) return null;

  const collection = profile.cardCollection || {};
  const tcgCopiesOwned = Number(collection[link.tcgCardId] || 0);
  const mastery = (masteryMap && masteryMap[heroId]) || getHeroMastery(heroId);
  const nextIdx = Math.min(MASTERY_XP_PER_LEVEL.length - 1, mastery.level);
  const nextMasteryXp = MASTERY_XP_PER_LEVEL[nextIdx] || 2000;

  const claimableMilestones = link.masteryRewards
    .filter((r) => mastery.level >= r.level && !mastery.claimedMilestones.includes(r.level))
    .map((r) => r.level);

  return {
    link,
    tcgCopiesOwned,
    heroUnlockedByTcg: tcgCopiesOwned >= 1 || (profile.unlockedHeroes || []).includes(heroId),
    passiveUnlocked: tcgCopiesOwned >= 2,
    skinUnlocked: tcgCopiesOwned >= 3,
    mastery,
    nextMasteryXp,
    claimableMilestones,
  };
}

export function evaluateCrossModeSynergy(
  profile: PlayerProfile,
  masteryMap?: Record<string, HeroMasteryProgress>,
): CrossModeSynergySummary {
  const loadedMastery = masteryMap || loadHeroMasteryState();
  const heroStatuses: HeroSynergyStatus[] = [];

  for (const link of HERO_SYNERGY_LINKS) {
    const status = getHeroSynergyStatus(link.heroId, profile, loadedMastery);
    if (status) heroStatuses.push(status);
  }

  return {
    totalLinkedHeroes: heroStatuses.length,
    heroesUnlockedBySynergy: heroStatuses.filter((s) => s.heroUnlockedByTcg).length,
    passivesUnlockedCount: heroStatuses.filter((s) => s.passiveUnlocked).length,
    skinsUnlockedCount: heroStatuses.filter((s) => s.skinUnlocked).length,
    totalMasteryLevels: heroStatuses.reduce((acc, s) => acc + s.mastery.level, 0),
    claimableRewardsCount: heroStatuses.reduce((acc, s) => acc + s.claimableMilestones.length, 0),
    heroStatuses,
  };
}

/**
 * Convenience lookup for Card views (Collection / Deck Builder) and 118-Element Periodic Codex.
 */
export function getCardSynergyLink(card: PlayableCardDef, profile: PlayerProfile): HeroSynergyStatus | null {
  const byId = HERO_SYNERGY_LINKS.find(
    (l) => l.tcgCardId === card.id || (card.atomicNumber !== undefined && l.elementZ === card.atomicNumber),
  );
  if (!byId) return null;
  return getHeroSynergyStatus(byId.heroId, profile);
}

export function getElementSynergyInfo(
  zOrSymbol: number | string,
  profile: PlayerProfile,
): {
  elementZ: number;
  symbol: string;
  tcgCardId: string;
  tcgCopiesOwned: number;
  mobaHero?: {
    id: string;
    name_vi: string;
    title_vi: string;
    unlocked: boolean;
    passiveUnlocked: boolean;
    skinUnlocked: boolean;
    masteryLevel: number;
  };
} {
  const elem =
    typeof zOrSymbol === 'number'
      ? ALL_ELEMENTS.find((e) => e.z === zOrSymbol)
      : ALL_ELEMENTS.find((e) => e.symbol.toLowerCase() === zOrSymbol.toLowerCase());

  const z = elem?.z ?? (typeof zOrSymbol === 'number' ? zOrSymbol : 1);
  const symbol = elem?.symbol ?? String(zOrSymbol);
  const tcgCardId = `card_elem_${z}_${symbol.toLowerCase()}`;
  const collection = profile.cardCollection || {};
  const tcgCopiesOwned = Number(collection[tcgCardId] || 0);

  const link = HERO_SYNERGY_LINKS.find((l) => l.elementZ === z);
  if (!link) {
    return { elementZ: z, symbol, tcgCardId, tcgCopiesOwned };
  }

  const status = getHeroSynergyStatus(link.heroId, profile);
  const heroDef = HEROES_CATALOG.find((h) => h.id === link.heroId);

  return {
    elementZ: z,
    symbol,
    tcgCardId: link.tcgCardId,
    tcgCopiesOwned: status?.tcgCopiesOwned ?? tcgCopiesOwned,
    mobaHero: heroDef
      ? {
          id: heroDef.id,
          name_vi: heroDef.name_vi,
          title_vi: heroDef.title_vi,
          unlocked: Boolean(status?.heroUnlockedByTcg),
          passiveUnlocked: Boolean(status?.passiveUnlocked),
          skinUnlocked: Boolean(status?.skinUnlocked),
          masteryLevel: status?.mastery.level ?? 1,
        }
      : undefined,
  };
}
