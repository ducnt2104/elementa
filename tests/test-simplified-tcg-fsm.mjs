// tests/test-simplified-tcg-fsm.mjs
// Verifies P4 Simplified TCG FSM: 4000 LP, auto-refilling Mol energy, 5 slots,
// auto-detected chemical reactions, non-blocking enemy turns, and full playable match to Victory/Defeat.

import assert from 'node:assert';
import {
  createInitialTcgMatch,
  findAvailableReactions,
  summonPlayerCard,
  triggerPlayerReaction,
  attackWithPlayerCard,
  endPlayerTurn,
  runSingleEnemyAiStep,
} from '../src/domain/simplifiedTcgEngine.ts';

let state = createInitialTcgMatch('NORMAL', 1, 'Tester');
assert.strictEqual(state.player.lp, 4000, 'Player starts with 4000 LP');
assert.strictEqual(state.enemy.lp, 4000, 'Enemy starts with 4000 LP');
assert.strictEqual(state.phase, 'PLAYER_TURN');
assert.strictEqual(state.player.energy, 3);
assert.ok(state.player.hand.length >= 4);

// Opening hand is guaranteed to have Na + Cl reaction available
const openingReactions = findAvailableReactions(state.player, state.usedReactionIdsThisTurn);
assert.ok(openingReactions.length >= 1, 'Opening hand should expose at least 1 auto-detected chemical reaction');

// Trigger opening reaction
state = triggerPlayerReaction(state, openingReactions[0].recipe.id);
assert.strictEqual(state.reactionsTriggeredCount, 1);
assert.ok(state.triggeredEquations.length >= 1);

// Summon an affordable card
const prevBoardCount = state.player.board.length;
const playable = state.player.hand.find((c) => !c.isConditionCard && c.cost <= state.player.energy);
assert.ok(playable, 'Should have an affordable card to summon');
state = summonPlayerCard(state, playable.uid);
assert.strictEqual(state.player.board.length, prevBoardCount + 1);

// Attack directly (enemy board empty on turn 1)
const attacker = state.player.board[0];
const prevEnemyLp = state.enemy.lp;
state = attackWithPlayerCard(state, attacker.uid, 'DIRECT');
assert.ok(state.enemy.lp < prevEnemyLp, 'Direct attack should reduce enemy LP');

// Simulate complete match to verify zero stuck turns and guaranteed resolution
let safetyLoops = 0;
while (!state.winner && safetyLoops < 80) {
  safetyLoops++;
  if (state.phase === 'PLAYER_TURN') {
    const rx = findAvailableReactions(state.player, state.usedReactionIdsThisTurn);
    if (rx.length > 0) {
      state = triggerPlayerReaction(state, rx[0].recipe.id);
      if (state.winner) break;
    }
    for (const c of [...state.player.hand]) {
      if (c.cost <= state.player.energy && state.player.board.length < 5) {
        state = summonPlayerCard(state, c.uid);
      }
    }
    for (const unit of [...state.player.board]) {
      const liveUnit = state.player.board.find((u) => u.uid === unit.uid);
      if (!liveUnit || liveUnit.hasAttacked || state.winner) continue;
      if (state.enemy.board.length > 0) {
        state = attackWithPlayerCard(state, liveUnit.uid, state.enemy.board[0].uid);
      } else {
        state = attackWithPlayerCard(state, liveUnit.uid, 'DIRECT');
      }
    }
    if (!state.winner) {
      state = endPlayerTurn(state);
    }
  } else if (state.phase === 'ENEMY_TURN') {
    let aiSteps = 0;
    while (state.phase === 'ENEMY_TURN' && !state.winner && aiSteps < 20) {
      state = runSingleEnemyAiStep(state);
      aiSteps++;
    }
    assert.ok(aiSteps < 20, 'Enemy turn must never loop infinitely');
  }
}

assert.ok(state.winner === 'PLAYER' || state.winner === 'ENEMY', `Match must conclude cleanly (winner=${state.winner}, loops=${safetyLoops})`);
console.log(`✓ Simplified TCG FSM full match passed in ${state.turn} turns (winner=${state.winner}, damage=${state.totalDamageDealt}, reactions=${state.reactionsTriggeredCount})`);
