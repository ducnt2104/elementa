// src/domain/currencySystem.ts
// Single Source of Truth for ELEMENTA's Two-Tier Unified Currency System:
// - ELC (Elementa Coin): Everyday Soft Currency (1x baseline — earned abundantly in matches & dailies)
// - ATM (Atomium): Premium Rare Currency (10x value — 1 ATM ≈ 10 ELC — crafting, UR/SEC singles, cosmetics & pass)
//
// Legacy internal storage fields (`profile.knowledgeTokens` -> ELC, `profile.elementalShards` -> ATM)
// are preserved strictly for backward compatibility with existing localStorage/MongoDB data,
// while ALL user-facing displays, pricing, and rewards strictly use ELC and ATM.

import type { CardRarity } from './cardGameTypes';

export type UnifiedCurrencyCode = 'ELC' | 'ATM';

export const ATM_TO_ELC_VALUE_RATIO = 10; // 1 ATM ≈ 10 ELC (sharp 10x value differentiation)

export interface CurrencyMetadata {
  code: UnifiedCurrencyCode;
  nameVi: string;
  tierLabelVi: string;
  valueBadgeVi: string;
  descriptionVi: string;
  earnSourcesVi: string[];
  spendUsesVi: string[];
}

export const CURRENCY_METADATA: Record<UnifiedCurrencyCode, CurrencyMetadata> = {
  ELC: {
    code: 'ELC',
    nameVi: 'Elementa Coin (ELC)',
    tierLabelVi: 'Tiền Phổ Thông · Lưu Thông Hằng Ngày',
    valueBadgeVi: 'Giá trị cơ sở (1×)',
    descriptionVi:
      'Đồng tiền chiến đấu phổ thông, kiếm dồi dào từ mọi trận TCG/MOBA, nhiệm vụ ngày và quà điểm danh.',
    earnSourcesVi: [
      'Thắng trận TCG / MOBA: +120 – 250 ELC',
      'Nhiệm vụ ngày & Quà chợ ngày: +150 – 300 ELC',
      'Sự kiện, Mốc sưu tập & Thẻ Mùa Giải: +300 – 2.000 ELC',
    ],
    spendUsesVi: [
      'Mở Gói Bài Nguyên Tố: 150 ELC / gói (1.350 ELC / 10 gói)',
      'Mua thẻ lẻ Common → Super Rare tại Chợ Ngày: 80 – 550 ELC',
      'Mở khóa Tướng Nguyên Tố MOBA: 1.500 ELC · Bộ Bài Mẫu: 850 – 1.400 ELC',
    ],
  },
  ATM: {
    code: 'ATM',
    nameVi: 'Atomium (ATM)',
    tierLabelVi: 'Tinh Thể Cao Cấp · Quý Hiếm Gấp 10×',
    valueBadgeVi: '1 ATM ≈ 10 ELC',
    descriptionVi:
      'Tinh thể nguyên tử cao cấp có giá trị gấp 10 lần ELC. Dùng cho chế tạo thẻ chỉ định, thẻ cực hiếm và ngoại trang độc quyền.',
    earnSourcesVi: [
      'Thắng Xếp Hạng / Leo Tháp 15 Tầng: +12 – 25 ATM',
      'Nhiệm vụ ngày (+5–8 ATM), Tuần (+30–40 ATM), Sự kiện (+50–80 ATM)',
      'Phân rã thẻ trùng lặp (>3 bản sao): +2 → +60 ATM tùy độ hiếm',
    ],
    spendUsesVi: [
      'Xưởng Chế Tạo Thẻ Chỉ Định: 6 ATM (Common) → 100 ATM (UR) → 240 ATM (SEC)',
      'Mua trực tiếp thẻ Ultra / Secret Rare ưu đãi Chợ Ngày: 65 ATM',
      'Skin Tướng, Chủ Đề, Khung Avatar, Bàn Đấu & Thẻ Mùa Giải Cao Cấp (45 – 350 ATM)',
    ],
  },
};

export const UNIFIED_ECONOMY_PRICES = {
  BOOSTER_PACK_1X_ELC: 150,
  BOOSTER_PACK_10X_ELC: 1350, // 10% savings vs 1500 ELC
  HERO_UNLOCK_ELC: 1500,
  DAILY_FREE_ELC: 200,
  DAILY_SINGLE_COMMON_ELC: 80,
  DAILY_SINGLE_RARE_ELC: 220,
  DAILY_SINGLE_SUPER_RARE_ELC: 550,
  DAILY_SINGLE_ULTRA_RARE_ATM: 65, // Sharp ATM premium exclusive (~650 ELC value, 35% off 100 ATM craft!)
  SEASON_PASS_PREMIUM_ATM: 300,
  SEASON_PASS_PREMIUM_ELC: 3000, // Exact 10:1 equivalence with 300 ATM
} as const;

// Card Crafting & Duplicate Recycling in ATM (1 ATM ≈ 10 ELC, 4:1 Craft-to-Recycle ratio)
export const ATM_CRAFTING_COSTS: Record<CardRarity, number> = {
  COMMON: 6,
  RARE: 16,
  SUPER_RARE: 40,
  ULTRA_RARE: 100,
  SECRET_RARE: 240,
};

export const ATM_RECYCLE_YIELDS: Record<CardRarity, number> = {
  COMMON: 2,
  RARE: 4,
  SUPER_RARE: 10,
  ULTRA_RARE: 25,
  SECRET_RARE: 60,
};

export function formatCurrencyAmount(amount: number, currency: UnifiedCurrencyCode): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(amount) ? amount : 0));
  return `${safe.toLocaleString('vi-VN')} ${currency}`;
}

export function formatCompactCurrency(amount: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(amount) ? amount : 0));
  if (safe >= 1_000_000) return `${(safe / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (safe >= 10_000) return `${Math.round(safe / 1_000)}K`;
  return safe.toLocaleString('vi-VN');
}
