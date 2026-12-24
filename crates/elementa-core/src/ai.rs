//! 3-Difficulty TCG AI Bot (`Novice`, `Chemist`, `Professor` using heuristic + 2-ply
//! minimax / reaction-combo search) AND Deterministic Grid A* Pathfinding for MOBA 2.5D.

use crate::cards::{card_by_id, CardEffect, CardKind};
use crate::reactions::resolve_reaction_trigger;
use crate::rng::DeterministicRng;
use crate::tcg::{TcgAction, TcgMatchState, BOARD_SLOTS, OVERCHARGE_MAX};
use serde::{Deserialize, Serialize};
use std::cmp::Ordering;
use std::collections::{BinaryHeap, HashMap};

/// 4-Level TCG AI Bot difficulty levels (`Novice`/Easy, `Chemist`/Medium, `Professor`/Hard, `Master`).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum AiDifficulty {
    /// Level 1 (Dễ): Plays legal affordable cards with noisy heuristic (suitable for beginners).
    #[serde(alias = "Easy", alias = "easy", alias = "novice")]
    Novice,
    /// Level 2 (Trung bình): Evaluates reaction combos, favorable trades, and Valence Boost cleanly (1-ply lookahead).
    #[serde(alias = "Medium", alias = "medium", alias = "chemist")]
    Chemist,
    /// Level 3 (Khó): Runs 2-ply minimax with reaction-combo bonus, Fusion priority, and board tempo evaluation.
    #[serde(alias = "Hard", alias = "hard", alias = "professor")]
    Professor,
    /// Level 4 (Cao thủ): Deep lethal-aware 2-ply minimax with wide beam, chain/reaction maximization, and optimal trade pruning.
    #[serde(alias = "master", alias = "Grandmaster", alias = "grandmaster")]
    Master,
}

impl AiDifficulty {
    pub const EASY: Self = Self::Novice;
    pub const MEDIUM: Self = Self::Chemist;
    pub const HARD: Self = Self::Professor;
    pub const MASTER: Self = Self::Master;

    pub fn parse_str(raw: &str) -> Result<Self, String> {
        match raw.trim().to_ascii_lowercase().as_str() {
            "novice" | "easy" | "beginner" | "de" | "1" => Ok(Self::Novice),
            "chemist" | "medium" | "normal" | "trung_binh" | "2" => Ok(Self::Chemist),
            "professor" | "hard" | "expert" | "kho" | "3" => Ok(Self::Professor),
            "master" | "grandmaster" | "cao_thu" | "4" => Ok(Self::Master),
            other => Err(format!(
                "Unknown AI difficulty '{other}'. Expected Easy/Novice, Medium/Chemist, Hard/Professor, or Master."
            )),
        }
    }

    pub fn level(self) -> u8 {
        match self {
            Self::Novice => 1,
            Self::Chemist => 2,
            Self::Professor => 3,
            Self::Master => 4,
        }
    }
}

/// Enumerate all legal candidate actions for `player` in the given match state.
pub fn enumerate_legal_actions(state: &TcgMatchState, player: usize) -> Vec<TcgAction> {
    if state.winner.is_some() || state.active_player != player || player > 1 {
        return Vec::new();
    }
    let me = &state.players[player];
    let opp = &state.players[1 - player];
    let mut actions = Vec::new();

    if me.overcharge >= OVERCHARGE_MAX {
        actions.push(TcgAction::TriggerOvercharge);
    }

    // Deduplicate card IDs in hand to avoid redundant search branches
    let mut seen_hand: Vec<&str> = Vec::new();
    for cid in &me.hand {
        if seen_hand.contains(&cid.as_str()) {
            continue;
        }
        seen_hand.push(cid.as_str());
        let Some(card) = card_by_id(cid) else {
            continue;
        };

        match card.kind {
            CardKind::ElementUnit => {
                if me.electrons >= card.electron_cost {
                    if let Some(empty_slot) = me.board.iter().position(|s| s.is_none()) {
                        actions.push(TcgAction::PlayUnit {
                            card_id: cid.clone(),
                            slot: empty_slot,
                        });
                    }
                }
            }
            CardKind::SpellCompound => {
                if me.electrons >= card.electron_cost {
                    match &card.effect {
                        CardEffect::ApplyStatusAndDamage { aoe, .. } => {
                            if *aoe {
                                actions.push(TcgAction::PlaySpell {
                                    card_id: cid.clone(),
                                    target_slot: None,
                                    target_friendly: false,
                                });
                            } else {
                                let mut added_unit = false;
                                for s in 0..BOARD_SLOTS {
                                    if opp.board[s].is_some() {
                                        actions.push(TcgAction::PlaySpell {
                                            card_id: cid.clone(),
                                            target_slot: Some(s),
                                            target_friendly: false,
                                        });
                                        added_unit = true;
                                    }
                                }
                                if !added_unit {
                                    actions.push(TcgAction::PlaySpell {
                                        card_id: cid.clone(),
                                        target_slot: None,
                                        target_friendly: false,
                                    });
                                }
                            }
                        }
                        CardEffect::CleanseAndHeal { .. } => {
                            actions.push(TcgAction::PlaySpell {
                                card_id: cid.clone(),
                                target_slot: None,
                                target_friendly: true,
                            });
                            for s in 0..BOARD_SLOTS {
                                if let Some(u) = &me.board[s] {
                                    if u.hp < u.max_hp || u.stunned_turns > 0 || u.burn_turns > 0 {
                                        actions.push(TcgAction::PlaySpell {
                                            card_id: cid.clone(),
                                            target_slot: Some(s),
                                            target_friendly: true,
                                        });
                                    }
                                }
                            }
                        }
                        CardEffect::CatalystBuff { .. } | CardEffect::DrawAndEnergy { .. } => {
                            actions.push(TcgAction::PlaySpell {
                                card_id: cid.clone(),
                                target_slot: None,
                                target_friendly: true,
                            });
                        }
                        _ => {}
                    }
                }
            }
            CardKind::FieldEnvironment | CardKind::TrapCounter => {
                if me.electrons >= card.electron_cost {
                    actions.push(TcgAction::PlayFieldOrTrap {
                        card_id: cid.clone(),
                    });
                }
            }
            CardKind::FusionBoss => {
                // Find board slots matching required fusion materials
                let mut picked = Vec::new();
                let mut satisfied = true;
                for req in &card.fusion_materials {
                    let found = (0..BOARD_SLOTS).find(|&s| {
                        !picked.contains(&s)
                            && me.board[s]
                                .as_ref()
                                .is_some_and(|u| u.symbol_or_formula.eq_ignore_ascii_case(req))
                    });
                    if let Some(s) = found {
                        picked.push(s);
                    } else {
                        satisfied = false;
                        break;
                    }
                }
                if satisfied && !picked.is_empty() {
                    let discount = (picked.len() as u8).saturating_mul(2);
                    let eff_cost = card.electron_cost.saturating_sub(discount).max(1);
                    if me.electrons >= eff_cost {
                        let target_slot = picked[0];
                        actions.push(TcgAction::SynthesizeFusion {
                            boss_card_id: cid.clone(),
                            material_slots: picked,
                            target_slot,
                        });
                    }
                }
            }
        }
    }

    // Attacks
    let opp_has_units = opp.unit_count() > 0;
    for a in 0..BOARD_SLOTS {
        let Some(u) = &me.board[a] else {
            continue;
        };
        if u.summoning_sick || u.has_attacked || u.stunned_turns > 0 {
            continue;
        }
        if opp_has_units {
            for d in 0..BOARD_SLOTS {
                if opp.board[d].is_some() {
                    actions.push(TcgAction::AttackUnit {
                        attacker_slot: a,
                        defender_slot: d,
                    });
                }
            }
        } else {
            actions.push(TcgAction::AttackPlayer { attacker_slot: a });
        }
    }

    // Valence boost (sacrifice highest-cost unplayable card if not yet used)
    if !me.valence_boost_used && me.max_electrons < 10 && me.hand.len() >= 2 {
        if let Some(highest) = me
            .hand
            .iter()
            .filter_map(|cid| card_by_id(cid).map(|c| (cid, c.electron_cost)))
            .max_by_key(|(_, cost)| *cost)
        {
            actions.push(TcgAction::ValenceBoost {
                sacrifice_card_id: highest.0.clone(),
            });
        }
    }

    actions.push(TcgAction::EndTurn);
    actions
}

/// Static board evaluation from `perspective`'s point of view (higher is better).
pub fn evaluate_state(state: &TcgMatchState, perspective: usize) -> i32 {
    if let Some(w) = state.winner {
        return if w == perspective { 100_000 } else { -100_000 };
    }
    let me = &state.players[perspective];
    let opp = &state.players[1 - perspective];

    let mut score = (me.hp - opp.hp) * 4 + (me.shield - opp.shield) * 3;
    score += (i32::from(me.max_electrons) - i32::from(opp.max_electrons)) * 35;
    score += (i32::from(me.overcharge) - i32::from(opp.overcharge)) * 2;
    score += (me.hand.len() as i32 - opp.hand.len() as i32) * 20;

    for s in 0..BOARD_SLOTS {
        if let Some(u) = &me.board[s] {
            let eff_atk = me.effective_unit_atk(s, state.field.as_ref());
            score += eff_atk * 2 + u.hp * 2 + u.shield + u.true_damage_on_hit * 3;
            if u.stunned_turns > 0 {
                score -= 40;
            }
        }
        if let Some(u) = &opp.board[s] {
            let eff_atk = opp.effective_unit_atk(s, state.field.as_ref());
            score -= eff_atk * 2 + u.hp * 2 + u.shield + u.true_damage_on_hit * 3;
            if u.stunned_turns > 0 {
                score += 40;
            }
        }
    }

    // Synergy bonus value
    score += me.active_synergies().len() as i32 * 45;
    score -= opp.active_synergies().len() as i32 * 45;

    // Bonus for enemy units primed with reactive statuses matching cards in our hand/board
    let field_cond = state.field.as_ref().map(|f| f.condition_tag.as_str());
    for u in opp.board.iter().flatten() {
        for status in &u.statuses {
            for my_u in me.board.iter().flatten() {
                if resolve_reaction_trigger(&my_u.chemical_tag, status, field_cond).is_some() {
                    score += 35;
                }
            }
        }
    }

    score
}

/// Choose the next deterministic action for the AI bot at the requested difficulty.
pub fn choose_tcg_ai_action(
    state: &TcgMatchState,
    player: usize,
    difficulty: AiDifficulty,
    seed: u64,
) -> TcgAction {
    let candidates = enumerate_legal_actions(state, player);
    if candidates.is_empty() {
        return TcgAction::EndTurn;
    }

    match difficulty {
        AiDifficulty::Novice => {
            let mut rng = DeterministicRng::from_seed(seed ^ u64::from(state.turn));
            // Prefer non-EndTurn actions 75% of the time with light random choice
            let non_end: Vec<&TcgAction> = candidates
                .iter()
                .filter(|a| !matches!(a, TcgAction::EndTurn))
                .collect();
            if !non_end.is_empty() && rng.next_usize(100) < 80 {
                return non_end[rng.next_usize(non_end.len())].clone();
            }
            TcgAction::EndTurn
        }
        AiDifficulty::Chemist => {
            let mut best_action = TcgAction::EndTurn;
            let mut best_score = i32::MIN;
            for action in &candidates {
                let mut sim = state.clone();
                if let Ok(out) = sim.apply_action(player, action.clone()) {
                    let rx_bonus = out.reactions_triggered.len() as i32 * 85;
                    let score = evaluate_state(&sim, player) + rx_bonus;
                    if score > best_score {
                        best_score = score;
                        best_action = action.clone();
                    }
                }
            }
            best_action
        }
        AiDifficulty::Professor | AiDifficulty::Master => {
            let is_master = matches!(difficulty, AiDifficulty::Master);
            let beam_width = if is_master { 14 } else { 8 };
            let ply2_cap = if is_master { 10 } else { 6 };
            let combo_mult = if is_master { 160 } else { 120 };

            // 2-ply minimax + reaction-combo lookahead (capped branching for <3ms latency)
            let mut scored: Vec<(TcgAction, i32, TcgMatchState)> = Vec::new();
            for action in candidates {
                let mut sim = state.clone();
                if let Ok(out) = sim.apply_action(player, action.clone()) {
                    // Master immediately locks onto guaranteed lethal lines
                    if is_master && sim.winner == Some(player) {
                        return action;
                    }
                    let combo_bonus = out.reactions_triggered.len() as i32 * combo_mult;
                    let immediate = evaluate_state(&sim, player) + combo_bonus;
                    scored.push((action, immediate, sim));
                }
            }
            scored.sort_by_key(|a| std::cmp::Reverse(a.1));
            scored.truncate(beam_width);

            let mut best_action = TcgAction::EndTurn;
            let mut best_val = i32::MIN;

            for (action, immediate, sim1) in scored {
                if sim1.winner.is_some() {
                    if immediate > best_val {
                        best_val = immediate;
                        best_action = action;
                    }
                    continue;
                }
                let next_actor = sim1.active_player;
                let ply2_actions = enumerate_legal_actions(&sim1, next_actor);
                let mut ply2_val = if next_actor == player {
                    i32::MIN
                } else {
                    i32::MAX
                };

                for a2 in ply2_actions.into_iter().take(ply2_cap) {
                    let mut sim2 = sim1.clone();
                    if let Ok(out2) = sim2.apply_action(next_actor, a2) {
                        let rx2 = out2.reactions_triggered.len() as i32 * 90;
                        let val2 = evaluate_state(&sim2, player)
                            + if next_actor == player { rx2 } else { -rx2 };
                        if next_actor == player {
                            if val2 > ply2_val {
                                ply2_val = val2;
                            }
                        } else if val2 < ply2_val {
                            ply2_val = val2;
                        }
                    }
                }

                let final_val = if ply2_val == i32::MIN || ply2_val == i32::MAX {
                    immediate
                } else if is_master {
                    (immediate + ply2_val * 3) / 4
                } else {
                    (immediate + ply2_val * 2) / 3
                };

                if final_val > best_val {
                    best_val = final_val;
                    best_action = action;
                }
            }

            best_action
        }
    }
}

// ============================================================================
// MOBA 2.5D DETERMINISTIC GRID A* PATHFINDING
// ============================================================================

/// 2D integer grid coordinate for MOBA navigation mesh.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, PartialOrd, Ord, Serialize, Deserialize)]
pub struct GridPos {
    pub x: i32,
    pub y: i32,
}

impl GridPos {
    pub const fn new(x: i32, y: i32) -> Self {
        Self { x, y }
    }
}

/// Walkability grid for MOBA 2.5D map navigation.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct NavGrid {
    pub width: i32,
    pub height: i32,
    /// `true` means blocked obstacle (wall, turret base, river cliff).
    pub blocked: Vec<bool>,
}

impl NavGrid {
    /// Create an empty walkable navigation grid of size `width x height`.
    pub fn new(width: i32, height: i32) -> Self {
        let w = width.max(1);
        let h = height.max(1);
        Self {
            width: w,
            height: h,
            blocked: vec![false; (w as usize) * (h as usize)],
        }
    }

    pub fn in_bounds(&self, pos: GridPos) -> bool {
        pos.x >= 0 && pos.x < self.width && pos.y >= 0 && pos.y < self.height
    }

    pub fn is_walkable(&self, pos: GridPos) -> bool {
        if !self.in_bounds(pos) {
            return false;
        }
        let idx = (pos.y as usize) * (self.width as usize) + (pos.x as usize);
        !self.blocked[idx]
    }

    pub fn set_blocked(&mut self, pos: GridPos, is_blocked: bool) {
        if self.in_bounds(pos) {
            let idx = (pos.y as usize) * (self.width as usize) + (pos.x as usize);
            self.blocked[idx] = is_blocked;
        }
    }
}

#[derive(Debug, Clone, Copy, Eq, PartialEq)]
struct OpenNode {
    f_score: i32,
    g_score: i32,
    pos: GridPos,
}

impl Ord for OpenNode {
    fn cmp(&self, other: &Self) -> Ordering {
        other
            .f_score
            .cmp(&self.f_score)
            .then_with(|| self.g_score.cmp(&other.g_score))
            .then_with(|| other.pos.cmp(&self.pos))
    }
}

impl PartialOrd for OpenNode {
    fn partial_cmp(&self, other: &Self) -> Option<Ordering> {
        Some(self.cmp(other))
    }
}

/// Octile heuristic (scaled by 10 for integer cardinal=10, diagonal=14 costs).
fn octile_heuristic(a: GridPos, b: GridPos) -> i32 {
    let dx = (a.x - b.x).abs();
    let dy = (a.y - b.y).abs();
    let min = dx.min(dy);
    let max = dx.max(dy);
    14 * min + 10 * (max - min)
}

/// Deterministic 8-directional A* pathfinding on `NavGrid` with corner-cutting prevention.
/// Returns `Some(path)` including `start` and `goal`, or `None` if unreachable or out of bounds.
pub fn find_path_astar(grid: &NavGrid, start: GridPos, goal: GridPos) -> Option<Vec<GridPos>> {
    if !grid.is_walkable(start) || !grid.is_walkable(goal) {
        return None;
    }
    if start == goal {
        return Some(vec![start]);
    }

    let mut open = BinaryHeap::new();
    let mut came_from: HashMap<GridPos, GridPos> = HashMap::new();
    let mut g_scores: HashMap<GridPos, i32> = HashMap::new();

    g_scores.insert(start, 0);
    open.push(OpenNode {
        f_score: octile_heuristic(start, goal),
        g_score: 0,
        pos: start,
    });

    const DIRS: [(i32, i32, i32); 8] = [
        (1, 0, 10),
        (-1, 0, 10),
        (0, 1, 10),
        (0, -1, 10),
        (1, 1, 14),
        (1, -1, 14),
        (-1, 1, 14),
        (-1, -1, 14),
    ];

    while let Some(current) = open.pop() {
        if current.pos == goal {
            let mut path = vec![goal];
            let mut cur = goal;
            while let Some(&prev) = came_from.get(&cur) {
                path.push(prev);
                cur = prev;
            }
            path.reverse();
            return Some(path);
        }

        if current.g_score > *g_scores.get(&current.pos).unwrap_or(&i32::MAX) {
            continue;
        }

        for (dx, dy, step_cost) in DIRS {
            let next = GridPos::new(current.pos.x + dx, current.pos.y + dy);
            if !grid.is_walkable(next) {
                continue;
            }
            // Prevent diagonal corner-cutting through solid obstacles
            if dx != 0 && dy != 0 {
                let adj1 = GridPos::new(current.pos.x + dx, current.pos.y);
                let adj2 = GridPos::new(current.pos.x, current.pos.y + dy);
                if !grid.is_walkable(adj1) || !grid.is_walkable(adj2) {
                    continue;
                }
            }

            let tentative_g = current.g_score + step_cost;
            if tentative_g < *g_scores.get(&next).unwrap_or(&i32::MAX) {
                came_from.insert(next, current.pos);
                g_scores.insert(next, tentative_g);
                open.push(OpenNode {
                    f_score: tentative_g + octile_heuristic(next, goal),
                    g_score: tentative_g,
                    pos: next,
                });
            }
        }
    }

    None
}
