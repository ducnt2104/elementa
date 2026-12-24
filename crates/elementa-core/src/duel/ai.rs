//! 3-Difficulty Yu-Gi-Oh! Official-Logic AI Bot (`Novice`, `Chemist`, `Professor`).
//! Plays 100% legal moves including Normal/Tribute Summon, Fusion/Synchro/Xyz,
//! Set Traps, LIFO Chain Responses, and optimal Battle Phase targeting.

use crate::ai::AiDifficulty;
use crate::duel::state::{DuelAction, DuelState, MonsterPosition};
use crate::rng::DeterministicRng;

fn evaluate_duel_state(state: &DuelState, perspective: usize) -> i32 {
    if let Some(w) = state.winner {
        return if w == perspective { 200_000 } else { -200_000 };
    }
    let me = &state.players[perspective];
    let opp = &state.players[1 - perspective];
    let mut score = (me.lp - opp.lp) * 2;
    score += (me.hand.len() as i32 - opp.hand.len() as i32) * 350;

    let my_f_atk = me.field_atk_mod();
    let opp_f_atk = opp.field_atk_mod();
    for m in me.monster_zones.iter().flatten() {
        score += m.current_atk(my_f_atk) + (m.overlay_units.len() as i32) * 300;
        if m.position == MonsterPosition::FaceUpAttack {
            score += 150;
        }
    }
    for m in opp.monster_zones.iter().flatten() {
        score -= m.current_atk(opp_f_atk) + (m.overlay_units.len() as i32) * 300;
    }
    score += (me.spell_trap_zones.iter().filter(|s| s.is_some()).count() as i32) * 240;
    score -= (opp.spell_trap_zones.iter().filter(|s| s.is_some()).count() as i32) * 240;
    score
}

/// Choose the next deterministic legal `DuelAction` for `player` at `difficulty`.
pub fn choose_duel_ai_action(
    state: &DuelState,
    player: usize,
    difficulty: AiDifficulty,
    seed: u64,
) -> DuelAction {
    let hints = state.compute_legal_actions(player);
    if hints.is_empty() {
        return if !state.chain_stack.is_empty() {
            DuelAction::PassChain
        } else {
            DuelAction::AdvancePhase
        };
    }

    match difficulty {
        AiDifficulty::Novice => {
            let mut rng = DeterministicRng::from_seed(seed ^ u64::from(state.turn));
            let non_pass: Vec<&DuelAction> = hints
                .iter()
                .map(|h| &h.action)
                .filter(|a| !matches!(a, DuelAction::AdvancePhase | DuelAction::PassChain))
                .collect();
            if !non_pass.is_empty() && rng.next_usize(100) < 80 {
                return non_pass[rng.next_usize(non_pass.len())].clone();
            }
            hints
                .last()
                .map(|h| h.action.clone())
                .unwrap_or(DuelAction::AdvancePhase)
        }
        AiDifficulty::Chemist | AiDifficulty::Professor | AiDifficulty::Master => {
            let lookahead_weight = match difficulty {
                AiDifficulty::Master => 3,
                AiDifficulty::Professor => 2,
                _ => 1,
            };
            let is_master = matches!(difficulty, AiDifficulty::Master);
            let mut best_action = hints
                .last()
                .map(|h| h.action.clone())
                .unwrap_or(DuelAction::AdvancePhase);
            let mut best_score = i32::MIN;

            for hint in &hints {
                let mut sim = state.clone();
                if let Ok(out) = sim.apply_action(player, hint.action.clone()) {
                    if is_master && sim.winner == Some(player) {
                        return hint.action.clone();
                    }
                    let mut score = evaluate_duel_state(&sim, player);
                    // Encourage Extra Deck summons, chemistry clashes, and proactive plays
                    match &hint.action {
                        DuelAction::FusionSummon { .. }
                        | DuelAction::SynchroSummon { .. }
                        | DuelAction::XyzSummon { .. } => score += 900 * lookahead_weight,
                        DuelAction::ActivateXyzEffect { .. } => score += 500 * lookahead_weight,
                        DuelAction::SetSpellTrap { .. } => score += 260,
                        DuelAction::AdvancePhase => score -= 50,
                        _ => {}
                    }
                    score += (out.chemistry_clashes.len() as i32) * 450 * lookahead_weight;
                    score += (out.chain_resolutions.len() as i32) * 200 * lookahead_weight;

                    // Master performs a 1-step follow-up / opponent reply evaluation
                    if is_master && sim.winner.is_none() {
                        let next_actor = sim.chain_priority_player.unwrap_or(sim.active_player);
                        let reply_hints = sim.compute_legal_actions(next_actor);
                        let mut reply_best = if next_actor == player {
                            i32::MIN
                        } else {
                            i32::MAX
                        };
                        for rh in reply_hints.iter().take(6) {
                            let mut sim2 = sim.clone();
                            if sim2.apply_action(next_actor, rh.action.clone()).is_ok() {
                                let val2 = evaluate_duel_state(&sim2, player);
                                if next_actor == player {
                                    reply_best = reply_best.max(val2);
                                } else {
                                    reply_best = reply_best.min(val2);
                                }
                            }
                        }
                        if reply_best != i32::MIN && reply_best != i32::MAX {
                            score = (score + reply_best) / 2;
                        }
                    }

                    if score > best_score {
                        best_score = score;
                        best_action = hint.action.clone();
                    }
                }
            }
            best_action
        }
    }
}
