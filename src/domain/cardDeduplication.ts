// src/domain/cardDeduplication.ts
// Master Card Catalog Deduplication & Canonical Entity Mapping (Wave 2 — B1)
// Enforces: 1 Chemical Entity / Formula / Reaction = 1 Canonical Card ID (`canonicalId`),
// eliminating junk duplicate pulls (e.g. multiple `H2SO4+CaCO3` or `Fe + H2S` cards at different rarities)
// while safely migrating existing player collections without losing any owned cards or value.

import { PLAYABLE_CARDS, CORE_PLAYABLE_CARDS } from '../data/playableCardsData';
import type { CardRarity, PlayableCardDef } from './cardGameTypes';
import { ATM_RECYCLE_YIELDS } from './currencySystem';

const RARITY_PRIORITY: Record<CardRarity, number> = {
  COMMON: 1,
  RARE: 2,
  SUPER_RARE: 3,
  ULTRA_RARE: 4,
  SECRET_RARE: 5,
};

const CORE_ID_SET = new Set(CORE_PLAYABLE_CARDS.map((c) => c.id));

/**
 * Normalizes chemical formula/equation strings so `Fe + H2S`, `Fe+H2S`, `H2SO4 + CaCO3`, `H₂SO₄+CaCO₃`
 * resolve to the exact same canonical entity key.
 */
export function normalizeChemicalFormulaKey(raw?: string): string {
  if (!raw) return '';
  return raw
    .normalize('NFKC')
    .replace(/[₀₁₂₃₄₅₆₇₈₉]/g, (ch) => String('₀₁₂₃₄₅₆₇₈₉'.indexOf(ch)))
    .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻]/g, '')
    .replace(/[↓↑⇌→⟶]/g, '')
    .replace(/\s+/g, '')
    .toLowerCase();
}

/**
 * Computes a stable entity key for deduplication:
 * - Elements: keyed by atomicNumber (`elem:Z`) or normalized formula
 * - Compounds / Spells / Traps: keyed by normalized `cardTypeGroup + formula` (or normalized base name when formula absent)
 */
export function computeCanonicalEntityKey(card: PlayableCardDef): string {
  // Always keep every distinct handcrafted Core card unique by its own id/formula role
  if (card.cardType === 'ELEMENT_MONSTER' && typeof card.atomicNumber === 'number' && card.atomicNumber >= 1) {
    return `elem:${card.atomicNumber}`;
  }

  const normFormula = normalizeChemicalFormulaKey(card.chemicalFormula);
  const normBaseName = card.name
    .normalize('NFKC')
    .replace(/\s*\((?:Bản|Variant|Tier|Cấp|V\d+|#\d+)[^)]*\)/gi, '')
    .replace(/\s*[-–—]\s*(?:Thường|Hiếm|Sử Thi|Huyền Thoại|Thần Thoại|Common|Rare|SR|UR|SEC)\s*$/i, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

  // Group Spell vs Trap vs Monster separately only when they are genuine core mechanics;
  // for same-formula reaction cards (e.g. multiple `H2SO4+CaCO3` or `Fe + H2S` traps/spells), collapse them to ONE!
  if (normFormula.length >= 2) {
    const bucket =
      card.cardType === 'ELEMENT_MONSTER' ||
      card.cardType === 'COMPOUND_MONSTER' ||
      card.cardType === 'LINK_MONSTER' ||
      card.cardType === 'SYNCHRO_MONSTER' ||
      card.cardType === 'XYZ_MONSTER' ||
      card.cardType === 'PENDULUM_MONSTER' ||
      card.cardType === 'RITUAL_MONSTER'
        ? 'entity'
        : 'action';
    return `${bucket}:${normFormula}`;
  }

  return `name:${card.cardType}:${normBaseName}`;
}

interface DeduplicationIndex {
  canonicalCards: PlayableCardDef[];
  canonicalById: Map<string, PlayableCardDef>;
  aliasToCanonicalId: Map<string, string>;
}

let cachedIndex: DeduplicationIndex | null = null;

function buildDeduplicationIndex(): DeduplicationIndex {
  const bestByKey = new Map<string, PlayableCardDef>();
  const keyByCardId = new Map<string, string>();

  const cardScore = (card: PlayableCardDef): number => {
    const isExactBaseElement = /^card_elem_\d+_[a-z]{1,2}$/i.test(card.id) ? 150_000 : 0;
    const isCore = CORE_ID_SET.has(card.id) ? 100_000 : 0;
    const isElement118 = card.id.startsWith('card_elem_') ? 50_000 : 0;
    const isComp = card.id.startsWith('card_comp_') ? 20_000 : 0;
    const isSpellTrapCore =
      card.id.startsWith('card_spell_') || card.id.startsWith('card_trap_') ? 15_000 : 0;
    const rarityScore = (RARITY_PRIORITY[card.rarity] ?? 1) * 100;
    const loreBonus = Math.min(80, Math.floor((card.scientificLore?.length ?? 0) / 4));
    return (
      isExactBaseElement +
      isCore +
      isElement118 +
      isComp +
      isSpellTrapCore +
      rarityScore +
      loreBonus
    );
  };

  for (const card of PLAYABLE_CARDS) {
    const key = computeCanonicalEntityKey(card);
    keyByCardId.set(card.id, key);
    const prev = bestByKey.get(key);
    if (!prev || cardScore(card) > cardScore(prev)) {
      bestByKey.set(key, card);
    }
  }

  const canonicalCards: PlayableCardDef[] = [];
  const canonicalById = new Map<string, PlayableCardDef>();
  for (const card of bestByKey.values()) {
    canonicalCards.push(card);
    canonicalById.set(card.id, card);
  }

  const aliasToCanonicalId = new Map<string, string>();
  for (const card of PLAYABLE_CARDS) {
    const key = keyByCardId.get(card.id)!;
    const winner = bestByKey.get(key)!;
    aliasToCanonicalId.set(card.id, winner.id);
  }

  return { canonicalCards, canonicalById, aliasToCanonicalId };
}

function getIndex(): DeduplicationIndex {
  if (!cachedIndex) {
    cachedIndex = buildDeduplicationIndex();
  }
  return cachedIndex;
}

/**
 * Returns the clean deduplicated Master Catalog (1 canonical card per chemical formula/entity).
 */
export function getCanonicalPlayableCards(): PlayableCardDef[] {
  return getIndex().canonicalCards;
}

/**
 * Resolves any legacy/duplicate batch card ID to its authoritative canonical ID.
 */
export function resolveCanonicalCardId(cardId: string): string {
  return getIndex().aliasToCanonicalId.get(cardId) ?? cardId;
}

/**
 * Looks up the authoritative canonical PlayableCardDef for any ID (including legacy aliases).
 */
export function getCanonicalCardById(cardId: string): PlayableCardDef | undefined {
  const idx = getIndex();
  const resolved = idx.aliasToCanonicalId.get(cardId) ?? cardId;
  return idx.canonicalById.get(resolved);
}

/**
 * Safely migrates a player's `cardCollection` map to canonical IDs:
 * - Merges counts of duplicate variant IDs into the single canonical ID
 * - Caps copies at 3 per canonical card and converts any overflow > 3 into ATM compensation
 */
export function migrateCollectionToCanonical(
  collection: Record<string, number>,
): {
  collection: Record<string, number>;
  excessAtm: number;
  mergedCount: number;
  changed: boolean;
} {
  const next: Record<string, number> = {};
  let excessAtm = 0;
  let mergedCount = 0;
  let changed = false;

  for (const [rawId, rawCount] of Object.entries(collection || {})) {
    const count = Math.max(0, Math.trunc(Number(rawCount) || 0));
    if (count <= 0) continue;

    const canonicalId = resolveCanonicalCardId(rawId);
    if (canonicalId !== rawId) {
      changed = true;
      mergedCount += 1;
    }

    const existing = next[canonicalId] || 0;
    const total = existing + count;
    if (total > 3) {
      const overflow = total - 3;
      const card = getCanonicalCardById(canonicalId);
      const atmYield = card ? (ATM_RECYCLE_YIELDS[card.rarity] ?? 2) : 2;
      excessAtm += overflow * atmYield;
      next[canonicalId] = 3;
      changed = true;
    } else {
      next[canonicalId] = total;
    }
  }

  return { collection: next, excessAtm, mergedCount, changed };
}

/**
 * Maps a deck's card ID array to canonical IDs while obeying the 3-copy deck limit.
 */
export function deduplicateDeckIds(deckIds: string[]): string[] {
  const counts: Record<string, number> = {};
  const result: string[] = [];
  for (const rawId of deckIds || []) {
    const cid = resolveCanonicalCardId(rawId);
    const cur = counts[cid] || 0;
    if (cur < 3) {
      counts[cid] = cur + 1;
      result.push(cid);
    }
  }
  return result;
}
