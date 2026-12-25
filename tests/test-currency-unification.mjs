// tests/test-currency-unification.mjs
// Verifies strict 2-currency unification (ELC & ATM only), 1 ATM = 10 ELC value ratio,
// sharp reward/pricing differentiation, and zero legacy Tokens/Shards strings in active Shop/Crafting/Missions UI.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  ATM_CRAFTING_COSTS,
  ATM_RECYCLE_YIELDS,
  ATM_TO_ELC_VALUE_RATIO,
  CURRENCY_METADATA,
  UNIFIED_ECONOMY_PRICES,
} from '../src/domain/currencySystem.ts';
import {
  SHARD_CRAFTING_COSTS,
  SHARD_RECYCLE_YIELDS,
} from '../src/domain/shardsEconomy.ts';
import { CANONICAL_MISSIONS } from '../src/domain/missionsEngine.ts';
import { CANONICAL_TIMED_EVENTS, DAILY_LOGIN_CALENDAR } from '../src/domain/eventsEngine.ts';

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`  [PASS] ${name}`);
}

console.log('=== Unified Two-Tier Currency (ELC & ATM) Verification ===');

test('Exactly 2 canonical currencies (ELC & ATM) with 10:1 value ratio', () => {
  assert.deepEqual(Object.keys(CURRENCY_METADATA).sort(), ['ATM', 'ELC']);
  assert.equal(ATM_TO_ELC_VALUE_RATIO, 10);
  assert.equal(
    UNIFIED_ECONOMY_PRICES.SEASON_PASS_PREMIUM_ELC / UNIFIED_ECONOMY_PRICES.SEASON_PASS_PREMIUM_ATM,
    10,
  );
  assert.equal(UNIFIED_ECONOMY_PRICES.BOOSTER_PACK_10X_ELC, UNIFIED_ECONOMY_PRICES.BOOSTER_PACK_1X_ELC * 9);
});

test('ATM crafting & recycle tables maintain sharp 10x scarcity & exact 4:1 ratio', () => {
  assert.deepEqual(SHARD_CRAFTING_COSTS, ATM_CRAFTING_COSTS);
  assert.deepEqual(SHARD_RECYCLE_YIELDS, ATM_RECYCLE_YIELDS);
  assert.equal(ATM_CRAFTING_COSTS.COMMON, 6);
  assert.equal(ATM_CRAFTING_COSTS.ULTRA_RARE, 100);
  assert.equal(ATM_CRAFTING_COSTS.SECRET_RARE, 240);
  assert.equal(ATM_CRAFTING_COSTS.RARE / ATM_RECYCLE_YIELDS.RARE, 4);
  assert.equal(ATM_CRAFTING_COSTS.ULTRA_RARE / ATM_RECYCLE_YIELDS.ULTRA_RARE, 4);
  assert.equal(ATM_CRAFTING_COSTS.SECRET_RARE / ATM_RECYCLE_YIELDS.SECRET_RARE, 4);
  // Daily UR single (65 ATM) must be strictly cheaper than crafting UR (100 ATM)
  assert.ok(UNIFIED_ECONOMY_PRICES.DAILY_SINGLE_ULTRA_RARE_ATM < ATM_CRAFTING_COSTS.ULTRA_RARE);
});

test('Missions & Events maintain sharp ELC >> ATM differentiation (ratio >= 15x on dailies/events)', () => {
  for (const m of CANONICAL_MISSIONS) {
    assert.ok(
      m.reward.knowledgeTokens >= m.reward.elementalShards * 15,
      `Mission ${m.id} ELC (${m.reward.knowledgeTokens}) should be >= 15x ATM (${m.reward.elementalShards})`,
    );
  }
  for (const evt of CANONICAL_TIMED_EVENTS) {
    assert.ok(
      evt.rewards.knowledgeTokens >= evt.rewards.elementalShards * 20,
      `Event ${evt.id} ELC (${evt.rewards.knowledgeTokens}) should be >= 20x ATM (${evt.rewards.elementalShards})`,
    );
  }
  const day7 = DAILY_LOGIN_CALENDAR.find((d) => d.day === 7);
  assert.ok(day7 && (day7.tokens || 0) >= (day7.shards || 0) * 20);
});

test('Active Shop, Crafting, Marketplace, Pack Detail & Tear modals contain zero legacy Tokens/Shards/Mảnh UI labels', () => {
  const filesToAudit = [
    'src/components/shop/BoosterShopTab.tsx',
    'src/components/shop/DailyMarketplaceSection.tsx',
    'src/components/shop/CardCraftingModal.tsx',
    'src/components/shop/PackDetailModal.tsx',
    'src/components/v4/CosmeticShopV4Tab.tsx',
    'src/vfx/BoosterTearModal.tsx',
    'src/domain/shardsEconomy.ts',
    'src/domain/missionsEngine.ts',
    'src/domain/eventsEngine.ts',
  ];
  const forbiddenPatterns = [
    /\bTokens:/,
    /\bShards:/,
    /Elemental Shards/,
    /Knowledge Tokens/,
    /Mảnh Nguyên Tố/,
    />\s*Mảnh\s*</,
    /\d+\s+Tokens\b/,
    /\d+\s+Shards\b/,
  ];

  for (const rel of filesToAudit) {
    const content = fs.readFileSync(path.resolve(rel), 'utf8');
    for (const pat of forbiddenPatterns) {
      assert.equal(
        pat.test(content),
        false,
        `Legacy currency label ${pat} still found in ${rel}`,
      );
    }
  }
});

console.log(`\nALL ${passed} CURRENCY UNIFICATION TESTS PASSED!`);
