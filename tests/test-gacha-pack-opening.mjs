// tests/test-gacha-pack-opening.mjs
// Verifies AAA Pack Opening Choreography helpers, Rarity Palettes, 5-card batch pagination,
// center arc offsets, and Booster Pack roll/ELC-deduction/ATM-duplicate persistence invariants.

import assert from 'node:assert/strict';
import {
  computeSlotCenterOffsetPercent,
  GACHA_TIMINGS,
  getGachaPaletteForRarity,
  getHighestRarityInPack,
  getVisibleBatchIndices,
  isHighDramaRarity,
  rarityToVisualTier,
} from '../src/domain/gachaChoreography.ts';
import {
  executeBoosterPackRoll,
  THEMATIC_BOOSTER_BOXES,
} from '../src/components/shop/BoosterShopTab.tsx';
import { UNIFIED_ECONOMY_PRICES } from '../src/domain/currencySystem.ts';

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`  [PASS] ${name}`);
}

console.log('=== AAA Full-Screen Pack Opening (/rewards/open) Verification ===');

test('Highest rarity resolution & visual palettes map Blue / Violet / Gold-Prismatic accurately', () => {
  const commonCards = [{ rarity: 'COMMON' }, { rarity: 'RARE' }];
  const epicCards = [{ rarity: 'COMMON' }, { rarity: 'SUPER_RARE' }, { rarity: 'RARE' }];
  const legendaryCards = [{ rarity: 'RARE' }, { rarity: 'ULTRA_RARE' }, { rarity: 'SUPER_RARE' }];
  const secretCards = [{ rarity: 'ULTRA_RARE' }, { rarity: 'SECRET_RARE' }];

  assert.equal(getHighestRarityInPack(commonCards), 'RARE');
  assert.equal(getHighestRarityInPack(epicCards), 'SUPER_RARE');
  assert.equal(getHighestRarityInPack(legendaryCards), 'ULTRA_RARE');
  assert.equal(getHighestRarityInPack(secretCards), 'SECRET_RARE');

  assert.equal(rarityToVisualTier('COMMON'), 'STANDARD');
  assert.equal(rarityToVisualTier('RARE'), 'STANDARD');
  assert.equal(rarityToVisualTier('SUPER_RARE'), 'EPIC');
  assert.equal(rarityToVisualTier('ULTRA_RARE'), 'LEGENDARY');
  assert.equal(rarityToVisualTier('SECRET_RARE'), 'LEGENDARY');

  assert.equal(getGachaPaletteForRarity('RARE').tier, 'STANDARD');
  assert.equal(getGachaPaletteForRarity('SUPER_RARE').tier, 'EPIC');
  assert.equal(getGachaPaletteForRarity('ULTRA_RARE').isPrismatic, false);
  assert.equal(getGachaPaletteForRarity('SECRET_RARE').isPrismatic, true);

  assert.equal(isHighDramaRarity('COMMON'), false);
  assert.equal(isHighDramaRarity('RARE'), false);
  assert.equal(isHighDramaRarity('SUPER_RARE'), true);
  assert.equal(isHighDramaRarity('ULTRA_RARE'), true);
  assert.equal(isHighDramaRarity('SECRET_RARE'), true);
});

test('Zero-scroll 5-card batch pagination handles 1x (5 cards) and 10x (50 cards) cleanly', () => {
  assert.deepEqual(getVisibleBatchIndices(5, 0, 5), [0, 1, 2, 3, 4]);
  assert.deepEqual(getVisibleBatchIndices(50, 0, 5), [0, 1, 2, 3, 4]);
  assert.deepEqual(getVisibleBatchIndices(50, 9, 5), [45, 46, 47, 48, 49]);
  assert.deepEqual(getVisibleBatchIndices(50, 10, 5), []);
});

test('Arc burst slot offsets are symmetrical around center card #2', () => {
  const left = computeSlotCenterOffsetPercent(0, 5);
  const mid = computeSlotCenterOffsetPercent(2, 5);
  const right = computeSlotCenterOffsetPercent(4, 5);
  assert.equal(mid.offsetXPercent, 0);
  assert.equal(mid.fanDeg, 0);
  assert.equal(left.offsetXPercent, -right.offsetXPercent);
  assert.equal(left.fanDeg, -right.fanDeg);
  assert.ok(GACHA_TIMINGS.ANTICIPATION_MS >= 1000 && GACHA_TIMINGS.BIG_BANG_MS >= 500);
  assert.ok(GACHA_TIMINGS.DRAMATIC_PREFLIP_MS >= 180 && GACHA_TIMINGS.DOMINO_STAGGER_MS === 120);
});

test('executeBoosterPackRoll deducts 150 ELC, saves 5 cards, converts >3 copies into ATM & blocks low ELC', () => {
  const samplePack = THEMATIC_BOOSTER_BOXES[0].subPacks[0];

  const poorProfile = {
    knowledgeTokens: 100,
    elementalShards: 10,
    hasClaimedFree10Pack: true,
    cardCollection: {},
  };
  const failRes = executeBoosterPackRoll(samplePack, 1, false, poorProfile);
  assert.equal(failRes.ok, false);
  assert.ok(failRes.error.includes('ELC'));

  const richProfile = {
    knowledgeTokens: 2000,
    elementalShards: 50,
    hasClaimedFree10Pack: false,
    cardCollection: {},
  };
  const okRes = executeBoosterPackRoll(samplePack, 1, false, richProfile);
  assert.equal(okRes.ok, true);
  assert.equal(okRes.session.cards.length, 5);
  assert.equal(okRes.session.costElc, UNIFIED_ECONOMY_PRICES.BOOSTER_PACK_1X_ELC);
  assert.equal(okRes.nextKnowledgeTokens, 2000 - UNIFIED_ECONOMY_PRICES.BOOSTER_PACK_1X_ELC);
  const totalStored = Object.values(okRes.nextCardCollection).reduce((s, n) => s + n, 0);
  assert.equal(totalStored + okRes.session.duplicateIndices.length, 5);

  const tenRes = executeBoosterPackRoll(samplePack, 10, false, richProfile);
  assert.equal(tenRes.ok, true);
  assert.equal(tenRes.session.cards.length, 50);
  assert.equal(tenRes.nextKnowledgeTokens, 2000 - UNIFIED_ECONOMY_PRICES.BOOSTER_PACK_10X_ELC);
});

console.log(`\nALL ${passed} AAA GACHA PACK OPENING TESTS PASSED!`);
