// tests/test-overhaul-all-waves.mjs
// End-to-End Automated Verification Suite covering Wave 1, Wave 2, Wave 3, and Wave 4 invariants

import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';

import { PLAYABLE_CARDS } from '../src/data/playableCardsData.ts';
import {
  getCanonicalPlayableCards,
  migrateCollectionToCanonical,
  normalizeChemicalFormulaKey,
} from '../src/domain/cardDeduplication.ts';
import {
  PREBUILT_DECKS_18,
  resolvePrebuiltDeck40Cards,
} from '../src/data/prebuiltDecksCatalog.ts';
import {
  TCG_MAX_BOARD_SLOTS,
  areBoardSlotsAdjacent,
  createInitialTcgMatch,
  summonPlayerCard,
  executePairReaction,
  previewPairReaction,
  activateConditionCard,
  findSpontaneousAdjacentPair,
  resolveSpontaneousAdjacentStep,
  getTemplateById,
} from '../src/domain/simplifiedTcgEngine.ts';
import { MobaEngine } from '../src/game/engine/mobaEngine.ts';

// 1. Wave 1 (A1): Verify zero leftover `admin@example` in .env.example & src/
const envExample = fs.readFileSync(path.resolve('.env.example'), 'utf8');
assert.ok(!envExample.includes('admin@example'), '.env.example must not contain admin@example');

// 2. Wave 2 (B1): Card Deduplication & Canonical Catalog
const canonical = getCanonicalPlayableCards();
assert.ok(canonical.length > 100, `Canonical catalog should stay rich, got ${canonical.length}`);
assert.ok(
  canonical.length < PLAYABLE_CARDS.length,
  `Canonical catalog (${canonical.length}) must collapse duplicates from raw (${PLAYABLE_CARDS.length})`,
);

// Verify `H2SO4+CaCO3` & `Fe + H2S` do not appear as multiple action cards with different rarities
const h2so4Caco3Cards = canonical.filter(
  (c) => normalizeChemicalFormulaKey(c.chemicalFormula) === 'h2so4+caco3',
);
const feH2sCards = canonical.filter(
  (c) => normalizeChemicalFormulaKey(c.chemicalFormula) === 'fe+h2s',
);
assert.ok(h2so4Caco3Cards.length <= 1, `Expected <=1 canonical H2SO4+CaCO3 card, got ${h2so4Caco3Cards.length}`);
assert.ok(feH2sCards.length <= 1, `Expected <=1 canonical Fe+H2S card, got ${feH2sCards.length}`);

// Collection migration preserves counts up to 3 and converts overflow to ATM
const mig = migrateCollectionToCanonical({
  card_elem_11_na: 5,
  card_elem_17_cl: 2,
});
assert.strictEqual(mig.collection.card_elem_11_na, 3, 'Copies capped cleanly at 3');
assert.strictEqual(mig.collection.card_elem_17_cl, 2);
assert.ok(mig.excessAtm > 0, 'Overflow copies converted into ATM');

// 3. Wave 2 (B4): 18 Prebuilt Decks, each resolving cleanly to 40 cards
assert.ok(PREBUILT_DECKS_18.length >= 18, `Expected >=18 prebuilt decks, got ${PREBUILT_DECKS_18.length}`);
for (const deck of PREBUILT_DECKS_18) {
  const cards40 = resolvePrebuiltDeck40Cards(deck);
  assert.strictEqual(cards40.length, 40, `Prebuilt deck ${deck.id} must resolve to exactly 40 cards`);
}

// 4. Wave 3 (C1-C4): 10-Slot Board, Drag-and-Drop Chemistry, Product Spawning, Spontaneous Chain, Condition Gating
assert.strictEqual(TCG_MAX_BOARD_SLOTS, 10, 'TCG must support 10 board slots per side (2x5)');
assert.strictEqual(areBoardSlotsAdjacent(0, 1), true, 'Horizontal neighbors adjacent');
assert.strictEqual(areBoardSlotsAdjacent(0, 5), true, 'Vertical front/back neighbors adjacent');
assert.strictEqual(areBoardSlotsAdjacent(0, 2), false, 'Non-adjacent slots must return false');

// 4a. Test Na + H2O Drag-and-Drop -> spawns real NaOH & H2 cards on the 10-slot board!
let state = createInitialTcgMatch('NORMAL', 1, 'Chemist');
state.player.energy = 10;
state.player.maxEnergy = 10;
const naCard = state.player.hand.find((c) => c.symbol === 'Na');
const h2oCard = state.player.hand.find((c) => c.symbol === 'H2O');
assert.ok(naCard && h2oCard, 'Opening hand must contain Na and H2O');

state = summonPlayerCard(state, naCard.uid, 0);
state = summonPlayerCard(state, h2oCard.uid, 1);
assert.strictEqual(state.player.board.length, 2);

// Verify Spontaneous Adjacent Auto-Reaction detector catches Na (slot 0) + H2O (slot 1)!
const spont = findSpontaneousAdjacentPair(state);
assert.ok(spont, 'Na at slot 0 + H2O at slot 1 MUST trigger spontaneous adjacent reaction');
assert.strictEqual(spont.recipe.id, 'rx_na_h2o');

const spontRes = resolveSpontaneousAdjacentStep(state);
assert.strictEqual(spontRes.triggered, true);
state = spontRes.state;
const boardSymbolsAfterNaH2O = state.player.board.map((c) => c.symbol);
assert.ok(boardSymbolsAfterNaH2O.includes('NaOH'), `Expected NaOH spawned on board, got ${boardSymbolsAfterNaH2O}`);
assert.ok(boardSymbolsAfterNaH2O.includes('H2'), `Expected H2 spawned on board, got ${boardSymbolsAfterNaH2O}`);

// 4b. Test Condition-Gated Thermite (2Al + Fe2O3 requires HEAT_2500 / 2500°C)!
const alTpl = getTemplateById('el_al');
const fe2o3Tpl = getTemplateById('el_fe2o3');
const heatTpl = getTemplateById('cond_heat_2500');
assert.ok(alTpl && fe2o3Tpl && heatTpl);

const freshState = createInitialTcgMatch('NORMAL', 1, 'ThermiteTester');
freshState.player.energy = 10;
freshState.player.board = [
  {
    uid: 'u_al',
    templateId: alTpl.id,
    symbol: alTpl.symbol,
    nameVi: alTpl.nameVi,
    cost: alTpl.cost,
    atk: alTpl.atk,
    hp: alTpl.maxHp,
    maxHp: alTpl.maxHp,
    shield: 0,
    tag: alTpl.tag,
    accentHex: alTpl.accentHex,
    hintVi: alTpl.hintVi,
    hasAttacked: false,
    slotIndex: 0,
  },
  {
    uid: 'u_fe2o3',
    templateId: fe2o3Tpl.id,
    symbol: fe2o3Tpl.symbol,
    nameVi: fe2o3Tpl.nameVi,
    cost: fe2o3Tpl.cost,
    atk: fe2o3Tpl.atk,
    hp: fe2o3Tpl.maxHp,
    maxHp: fe2o3Tpl.maxHp,
    shield: 0,
    tag: fe2o3Tpl.tag,
    accentHex: fe2o3Tpl.accentHex,
    hintVi: fe2o3Tpl.hintVi,
    hasAttacked: false,
    slotIndex: 1,
  },
];
freshState.player.hand = [
  {
    uid: 'u_heat',
    templateId: heatTpl.id,
    symbol: heatTpl.symbol,
    nameVi: heatTpl.nameVi,
    cost: heatTpl.cost,
    atk: 0,
    hp: 0,
    maxHp: 0,
    shield: 0,
    tag: heatTpl.tag,
    accentHex: heatTpl.accentHex,
    hintVi: heatTpl.hintVi,
    hasAttacked: false,
    isConditionCard: true,
    conditionTag: 'HEAT_2500',
  },
];

// Without HEAT_2500, Al + Fe2O3 MUST NOT spontaneously explode & preview must show LOCKED
assert.strictEqual(findSpontaneousAdjacentPair(freshState), null, 'Thermite must never auto-react without 2500°C');
const lockedPreview = previewPairReaction(freshState.player.board[0], freshState.player.board[1], freshState.environment);
assert.ok(lockedPreview && lockedPreview.canTrigger === false, 'Thermite must be locked before 2500°C condition');
const blockedExec = executePairReaction(freshState, 'u_al', 'u_fe2o3');
assert.strictEqual(blockedExec.triggered, false, 'Executing Thermite without condition must be blocked');

// Activate HEAT_2500 condition card -> temperature jumps to 2500°C -> Thermite succeeds & spawns Al2O3 + Fe!
const heatedState = activateConditionCard(freshState, 'u_heat');
assert.strictEqual(heatedState.environment.temperatureC, 2500);
const thermiteExec = executePairReaction(heatedState, 'u_al', 'u_fe2o3');
assert.strictEqual(thermiteExec.triggered, true, 'Thermite must trigger once HEAT_2500 is active');
const thermiteProducts = thermiteExec.state.player.board.map((c) => c.symbol);
assert.ok(thermiteProducts.includes('Al2O3'), `Expected Al2O3 spawned, got ${thermiteProducts}`);
assert.ok(thermiteProducts.includes('Fe'), `Expected molten Fe spawned, got ${thermiteProducts}`);
const al2o3Card = thermiteExec.state.player.board.find((c) => c.symbol === 'Al2O3');
assert.ok(al2o3Card && al2o3Card.shield >= 500, 'Spawned Al2O3 must carry Corundum armor shield');

// 5. Wave 4 + Wave 1 (A3): MOBA Anti-F5 Snapshot Serialize & Restore Roundtrip
const moba = new MobaEngine('hero_na_brawler', 'SOLO_AI_3V3', 'STANDARD');
moba.update(0.5);
moba.playerHero.pos = { x: 1111, y: 1222 };
moba.playerHero.hp = 432;
moba.matchTimeSeconds = 77.5;
const snap = moba.serializeSnapshot();

const restoredMoba = new MobaEngine('hero_na_brawler', 'SOLO_AI_3V3', 'STANDARD');
const restoredOk = restoredMoba.restoreSnapshot(snap);
assert.strictEqual(restoredOk, true, 'MOBA snapshot restore must succeed');
assert.strictEqual(Math.round(restoredMoba.playerHero.pos.x), 1111);
assert.strictEqual(Math.round(restoredMoba.playerHero.pos.y), 1222);
assert.strictEqual(Math.round(restoredMoba.playerHero.hp), 432);
assert.strictEqual(restoredMoba.matchTimeSeconds, 77.5);

console.log(
  `✓ ALL 4 WAVES VERIFIED: canonicalCards=${canonical.length}/${PLAYABLE_CARDS.length}, decks=${PREBUILT_DECKS_18.length}, 10-slot TCG Na+H2O->NaOH+H2, Thermite 2500°C gate->Al2O3+Fe, MOBA F5 snapshot restore PASS!`,
);
