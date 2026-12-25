// src/domain/gachaChoreography.ts
// Pure State, Rarity Visual Palette & Batch Helpers for AAA Full-Screen Pack Opening (/rewards/open)

import type { CardRarity, PlayableCardDef } from './cardGameTypes';
import type { BoosterSubPackDef } from '../components/shop/BoosterShopTab';

export type GachaStage = 'ANTICIPATION' | 'BIG_BANG' | 'REVEAL' | 'GATHERING';

export type GachaRarityTier = 'STANDARD' | 'EPIC' | 'LEGENDARY';

export interface GachaRarityPalette {
  tier: GachaRarityTier;
  labelVi: string;
  primaryHex: string;
  secondaryHex: string;
  accentHex: string;
  glowRgba: string;
  flashBg: string;
  ringClass: string;
  badgeClass: string;
  isPrismatic: boolean;
}

export interface GachaPackOpenSession {
  sessionId: number;
  packId: string;
  packName: string;
  subPack: BoosterSubPackDef;
  pullCount: 1 | 10;
  costElc: number;
  cards: PlayableCardDef[];
  newCardIndices?: number[];
  duplicateIndices: number[];
  duplicateAtmByIndex: Record<number, number>;
  totalAtmGained: number;
  isFreePull: boolean;
}

export const GACHA_TIMINGS = {
  ANTICIPATION_MS: 1250,
  BIG_BANG_MS: 620,
  DRAMATIC_PREFLIP_MS: 210,
  DOMINO_STAGGER_MS: 120,
  GATHER_MS: 360,
} as const;

export const RARITY_RANK: Record<CardRarity, number> = {
  COMMON: 1,
  RARE: 2,
  SUPER_RARE: 3,
  ULTRA_RARE: 4,
  SECRET_RARE: 5,
};

export function rarityToVisualTier(rarity: CardRarity): GachaRarityTier {
  if (rarity === 'ULTRA_RARE' || rarity === 'SECRET_RARE') return 'LEGENDARY';
  if (rarity === 'SUPER_RARE') return 'EPIC';
  return 'STANDARD';
}

export function getHighestRarityInPack(cards: PlayableCardDef[]): CardRarity {
  if (!cards || cards.length === 0) return 'RARE';
  let best: CardRarity = 'COMMON';
  for (const c of cards) {
    if ((RARITY_RANK[c.rarity] ?? 1) > (RARITY_RANK[best] ?? 1)) {
      best = c.rarity;
    }
  }
  return best;
}

export function getGachaPaletteForRarity(rarity: CardRarity): GachaRarityPalette {
  const tier = rarityToVisualTier(rarity);
  if (tier === 'LEGENDARY') {
    const isSecret = rarity === 'SECRET_RARE';
    return {
      tier: 'LEGENDARY',
      labelVi: isSecret ? 'THẦN THOẠI (SECRET)' : 'HUYỀN THOẠI (ULTRA)',
      primaryHex: '#fbbf24',
      secondaryHex: isSecret ? '#f472b6' : '#f59e0b',
      accentHex: '#22d3ee',
      glowRgba: 'rgba(251, 191, 36, 0.72)',
      flashBg:
        'radial-gradient(circle at center, rgba(255,255,255,0.96) 0%, rgba(251,191,36,0.75) 42%, rgba(244,114,182,0.28) 78%, transparent 100%)',
      ringClass: 'border-amber-300 shadow-[0_0_28px_rgba(251,191,36,0.55)]',
      badgeClass:
        'bg-gradient-to-r from-amber-300 via-yellow-200 to-rose-300 text-slate-950 font-black',
      isPrismatic: isSecret,
    };
  }

  if (tier === 'EPIC') {
    return {
      tier: 'EPIC',
      labelVi: 'SỬ THI (SUPER RARE)',
      primaryHex: '#c084fc',
      secondaryHex: '#a855f7',
      accentHex: '#e879f9',
      glowRgba: 'rgba(192, 132, 252, 0.68)',
      flashBg:
        'radial-gradient(circle at center, rgba(255,255,255,0.92) 0%, rgba(192,132,252,0.68) 45%, rgba(168,85,247,0.24) 80%, transparent 100%)',
      ringClass: 'border-purple-400 shadow-[0_0_24px_rgba(192,132,252,0.5)]',
      badgeClass: 'bg-purple-500/30 border border-purple-300/70 text-purple-100 font-extrabold',
      isPrismatic: false,
    };
  }

  const isRare = rarity === 'RARE';
  return {
    tier: 'STANDARD',
    labelVi: isRare ? 'HIẾM (RARE)' : 'THƯỜNG (COMMON)',
    primaryHex: '#38bdf8',
    secondaryHex: '#22d3ee',
    accentHex: '#818cf8',
    glowRgba: 'rgba(56, 189, 248, 0.55)',
    flashBg:
      'radial-gradient(circle at center, rgba(255,255,255,0.88) 0%, rgba(56,189,248,0.55) 45%, rgba(34,211,238,0.18) 80%, transparent 100%)',
    ringClass: 'border-cyan-400/80 shadow-[0_0_18px_rgba(56,189,248,0.4)]',
    badgeClass: isRare
      ? 'bg-sky-500/25 border border-sky-300/60 text-sky-100 font-bold'
      : 'bg-slate-800/90 border border-slate-500/60 text-slate-200 font-bold',
    isPrismatic: false,
  };
}

export function isHighDramaRarity(rarity: CardRarity): boolean {
  return rarity === 'SUPER_RARE' || rarity === 'ULTRA_RARE' || rarity === 'SECRET_RARE';
}

/**
 * Slices a 5-card or 50-card pull into zero-scroll 5-card stage batches.
 */
export function getVisibleBatchIndices(
  totalCards: number,
  batchIndex: number,
  batchSize = 5,
): number[] {
  const start = Math.max(0, batchIndex) * batchSize;
  const end = Math.min(totalCards, start + batchSize);
  const indices: number[] = [];
  for (let i = start; i < end; i++) {
    indices.push(i);
  }
  return indices;
}

/**
 * Computes starting center-relative arc offset for each slot in a 5-card row (for Big Bang burst & Gather).
 */
export function computeSlotCenterOffsetPercent(slotIdx: number, slotCount = 5): {
  offsetXPercent: number;
  arcLiftPx: number;
  fanDeg: number;
} {
  const mid = (slotCount - 1) / 2;
  const dist = slotIdx - mid; // -2, -1, 0, +1, +2
  return {
    offsetXPercent: dist === 0 ? 0 : -dist * 105,
    arcLiftPx: -34 - Math.abs(dist) * 14,
    fanDeg: dist === 0 ? 0 : dist * 8,
  };
}
