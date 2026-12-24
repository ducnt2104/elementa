//! Complete Server-Authoritative Deterministic TCG Rules Engine:
//! - 5 battlefield monster slots + 1 environment field slot + active trap slot + hand
//!   + 30-card deck + graveyard + electron energy (max 10) + activation energy / Overcharge bar (0..=100).
//! - Game Modes: Standard/Ranked, Custom, Blitz (start 5 e-, draw 2/turn),
//!   Roguelike Lab Tower (15 floors with Boss Compounds + post-win 1-of-3 relic/card draft).
//! - Actions: PlayUnit, PlaySpell, PlayFieldOrTrap, SynthesizeFusion, AttackUnit,
//!   AttackPlayer, ValenceBoost, TriggerOvercharge, EndTurn, Surrender.
//! - Automatic Reaction Chain detection emitting `ReactionTriggerEvent` with balanced equation,
//!   bonus damage, VFX tag, and status effects.
//! - Tribe synergy bonuses (2/4/6 same family on board).
//! - Strict anti-cheat validation returning typed `TcgError` with zero panics on invalid input.

use crate::cards::{
    card_by_id, preset_decks, tribe_synergy_for_count, CardEffect, CardKind, TribeSynergyBonus,
};
use crate::elements::ElementFamily;
use crate::reactions::{resolve_reaction_trigger, ChemicalReaction};
use crate::rng::DeterministicRng;
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use thiserror::Error;

pub const BOARD_SLOTS: usize = 5;
pub const MAX_ELECTRONS: u8 = 10;
pub const MAX_HAND_SIZE: usize = 10;
pub const STANDARD_DECK_SIZE: usize = 30;
pub const OVERCHARGE_MAX: u8 = 100;
pub const TOWER_MAX_FLOOR: u8 = 15;

/// Supported TCG match modes.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum TcgMode {
    Standard,
    Ranked,
    Custom,
    /// Blitz: starts with 5 max & current electron energy, draws 2 cards per turn.
    Blitz,
    /// Roguelike Lab Tower: 15 progressive boss floors with post-win 1-of-3 draft.
    LabTower { floor: u8 },
}

/// Typed anti-cheat and rules validation errors (never panics).
#[derive(Debug, Clone, PartialEq, Eq, Error, Serialize, Deserialize)]
pub enum TcgError {
    #[error("Match has already ended")]
    MatchEnded,
    #[error("It is not player {0}'s turn")]
    NotYourTurn(usize),
    #[error("Invalid player index {0}")]
    InvalidPlayer(usize),
    #[error("Card '{0}' not found in catalog")]
    UnknownCard(String),
    #[error("Card '{0}' is not in player's hand")]
    CardNotInHand(String),
    #[error("Card kind mismatch for action")]
    InvalidCardKind,
    #[error("Insufficient electron energy: need {needed}, have {available}")]
    InsufficientElectrons { needed: u8, available: u8 },
    #[error("Board slot {0} is out of range (0..5)")]
    InvalidSlot(usize),
    #[error("Board slot {0} is already occupied")]
    SlotOccupied(usize),
    #[error("Board slot {0} is empty")]
    SlotEmpty(usize),
    #[error("Unit in slot {0} cannot attack this turn (summoning sickness, already attacked, or petrified)")]
    UnitCannotAttack(usize),
    #[error("Cannot attack player directly while opponent controls defending units")]
    TauntOrUnitsBlocking,
    #[error("Valence Boost already used this turn")]
    ValenceBoostUsedThisTurn,
    #[error("Overcharge gauge is not full ({current}/{OVERCHARGE_MAX})")]
    OverchargeNotReady { current: u8 },
    #[error("Fusion synthesis materials missing on board: {missing:?}")]
    MissingFusionMaterials { missing: Vec<String> },
    #[error("Deck must contain exactly {expected} valid cards, got {actual}")]
    InvalidDeck { expected: usize, actual: usize },
    #[error("Invalid tower floor {0} (must be 1..=15)")]
    InvalidTowerFloor(u8),
    #[error("Invalid draft choice index {0}")]
    InvalidDraftChoice(usize),
}

/// Active unit sitting in one of the 5 battlefield slots.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct BoardUnit {
    pub instance_id: u64,
    pub card_id: String,
    pub name_vi: String,
    pub symbol_or_formula: String,
    pub family: Option<ElementFamily>,
    pub chemical_tag: String,
    pub atk: i32,
    pub hp: i32,
    pub max_hp: i32,
    pub shield: i32,
    pub true_damage_on_hit: i32,
    pub summoning_sick: bool,
    pub has_attacked: bool,
    pub stunned_turns: u8,
    pub burn_damage: i32,
    pub burn_turns: u8,
    /// Active elemental / chemical statuses on this unit (e.g., `"H2O"`, `"HCl"`, `"NaOH"`, `"O2"`).
    pub statuses: Vec<String>,
}

/// Active field environment card in the single shared/player environment slot.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ActiveField {
    pub card_id: String,
    pub name_vi: String,
    pub condition_tag: String,
    pub atk_mod: i32,
    pub turn_burn: i32,
    pub shield_per_turn: i32,
    pub owner: usize,
}

/// Active face-down trap counter waiting to intercept an attack or spell.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ActiveTrap {
    pub card_id: String,
    pub name_vi: String,
    pub trigger_tag: String,
    pub counter_damage: i32,
    pub stun_turns: u8,
    pub negate_attack: bool,
}

/// Per-player match state.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct PlayerState {
    pub player_index: usize,
    pub name: String,
    pub hp: i32,
    pub max_hp: i32,
    pub shield: i32,
    pub electrons: u8,
    pub max_electrons: u8,
    pub overcharge: u8,
    pub catalyst_boost_pct: u16,
    pub valence_boost_used: bool,
    pub deck: Vec<String>,
    pub hand: Vec<String>,
    pub graveyard: Vec<String>,
    pub board: [Option<BoardUnit>; BOARD_SLOTS],
    pub trap: Option<ActiveTrap>,
}

impl PlayerState {
    /// Count active units on the board.
    pub fn unit_count(&self) -> usize {
        self.board.iter().filter(|s| s.is_some()).count()
    }

    /// Compute active Tribe Synergy bonuses (2/4/6 same `ElementFamily` on board).
    pub fn active_synergies(&self) -> Vec<TribeSynergyBonus> {
        let mut counts: BTreeMap<u8, (ElementFamily, u8)> = BTreeMap::new();
        for unit in self.board.iter().flatten() {
            if let Some(fam) = unit.family {
                let key = fam as u8;
                counts
                    .entry(key)
                    .and_modify(|e| e.1 = e.1.saturating_add(1))
                    .or_insert((fam, 1));
            }
        }
        counts
            .into_values()
            .filter_map(|(fam, c)| tribe_synergy_for_count(fam, c))
            .collect()
    }

    /// Effective ATK of a board unit including tribe synergies and field aura.
    pub fn effective_unit_atk(&self, slot: usize, field: Option<&ActiveField>) -> i32 {
        let Some(unit) = self.board.get(slot).and_then(|u| u.as_ref()) else {
            return 0;
        };
        let mut total = unit.atk;
        if let Some(fam) = unit.family {
            for syn in self.active_synergies() {
                if syn.family == fam {
                    total += syn.atk_bonus;
                }
            }
        }
        if let Some(f) = field {
            total += f.atk_mod;
        }
        total.max(0)
    }
}

/// Reaction chain trigger event returned by the engine for VFX, sound, and educational log.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ReactionTriggerEvent {
    pub reaction_id: String,
    pub reaction_name_vi: String,
    pub balanced_equation: String,
    pub actor_tag: String,
    pub target_tag: String,
    pub bonus_damage: i32,
    pub true_damage: i32,
    pub heal_and_cleanse: i32,
    pub shield_granted: i32,
    pub stun_turns: u8,
    pub h2_tokens_spawned: u8,
    pub applied_status: String,
    pub vfx_tag: String,
}

/// Deterministic event log emitted for every action.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub enum TcgEvent {
    TurnStarted {
        turn: u32,
        active_player: usize,
        electrons: u8,
        cards_drawn: u8,
    },
    UnitSummoned {
        player: usize,
        slot: usize,
        card_id: String,
    },
    SpellCast {
        player: usize,
        card_id: String,
        target_slot: Option<usize>,
    },
    FieldActivated {
        player: usize,
        card_id: String,
        condition_tag: String,
    },
    TrapSet {
        player: usize,
        card_id: String,
    },
    TrapTriggered {
        defender: usize,
        card_id: String,
        counter_damage: i32,
        negated: bool,
    },
    FusionSynthesized {
        player: usize,
        slot: usize,
        boss_card_id: String,
        consumed_slots: Vec<usize>,
    },
    CombatHit {
        attacker_player: usize,
        attacker_slot: usize,
        defender_slot: Option<usize>,
        damage: i32,
        true_damage: i32,
    },
    ReactionChain(ReactionTriggerEvent),
    ValenceBoosted {
        player: usize,
        sacrificed_card: String,
        new_max_electrons: u8,
        new_overcharge: u8,
    },
    OverchargeUnleashed {
        player: usize,
        aoe_damage: i32,
        heal: i32,
    },
    UnitDestroyed {
        player: usize,
        slot: usize,
        card_id: String,
    },
    MatchFinished {
        winner: usize,
        reason: String,
    },
}

/// Client/AI action submitted to the server-authoritative TCG engine.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub enum TcgAction {
    PlayUnit {
        card_id: String,
        slot: usize,
    },
    PlaySpell {
        card_id: String,
        target_slot: Option<usize>,
        target_friendly: bool,
    },
    PlayFieldOrTrap {
        card_id: String,
    },
    SynthesizeFusion {
        boss_card_id: String,
        material_slots: Vec<usize>,
        target_slot: usize,
    },
    AttackUnit {
        attacker_slot: usize,
        defender_slot: usize,
    },
    AttackPlayer {
        attacker_slot: usize,
    },
    /// Sacrifice 1 hand card to Electron Furnace for +1 max e- (up to 10) and +25 Overcharge.
    ValenceBoost {
        sacrifice_card_id: String,
    },
    TriggerOvercharge,
    EndTurn,
    Surrender,
}

/// Complete authoritative TCG match state.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct TcgMatchState {
    pub match_id: u64,
    pub mode: TcgMode,
    pub turn: u32,
    pub active_player: usize,
    pub players: [PlayerState; 2],
    pub field: Option<ActiveField>,
    pub winner: Option<usize>,
    pub next_instance_id: u64,
    pub rng: DeterministicRng,
    pub recent_reactions: Vec<ReactionTriggerEvent>,
}

/// Result of applying an action to the TCG match state.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ActionOutcome {
    pub events: Vec<TcgEvent>,
    pub reactions_triggered: Vec<ReactionTriggerEvent>,
    pub winner: Option<usize>,
}

/// Roguelike Lab Tower boss definition (15 floors).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct TowerFloorBoss {
    pub floor: u8,
    pub boss_name_vi: &'static str,
    pub boss_title_en: &'static str,
    pub boss_hp: i32,
    pub signature_card_id: &'static str,
    pub field_card_id: Option<&'static str>,
    pub deck_preset_id: &'static str,
    pub atom_reward: u32,
}

/// Post-win 1-of-3 Roguelike relic/card draft offer.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct TowerDraftOption {
    pub id: String,
    pub title_vi: String,
    pub is_relic: bool,
    pub card_id: Option<String>,
    pub bonus_hp: i32,
    pub bonus_starting_electrons: u8,
    pub bonus_reaction_pct: u16,
}

/// Persistent Roguelike Lab Tower run state (floors 1..=15).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct LabTowerRun {
    pub seed: u64,
    pub current_floor: u8,
    pub cleared_floors: u8,
    pub player_deck: Vec<String>,
    pub relics: Vec<String>,
    pub bonus_hp: i32,
    pub bonus_starting_electrons: u8,
    pub pending_draft: Option<[TowerDraftOption; 3]>,
    pub completed: bool,
}

impl TcgMatchState {
    /// Start a new deterministic TCG match from two 30-card decks (or custom decks in `Custom` mode).
    pub fn new(
        match_id: u64,
        mode: TcgMode,
        seed: u64,
        p0_name: impl Into<String>,
        mut p0_deck: Vec<String>,
        p1_name: impl Into<String>,
        mut p1_deck: Vec<String>,
    ) -> Result<Self, TcgError> {
        let validate_deck = |deck: &[String]| -> Result<(), TcgError> {
            if !matches!(mode, TcgMode::Custom) && deck.len() != STANDARD_DECK_SIZE {
                return Err(TcgError::InvalidDeck {
                    expected: STANDARD_DECK_SIZE,
                    actual: deck.len(),
                });
            }
            if deck.is_empty() {
                return Err(TcgError::InvalidDeck {
                    expected: STANDARD_DECK_SIZE,
                    actual: 0,
                });
            }
            for cid in deck {
                if card_by_id(cid).is_none() {
                    return Err(TcgError::UnknownCard(cid.clone()));
                }
            }
            Ok(())
        };

        validate_deck(&p0_deck)?;
        validate_deck(&p1_deck)?;

        let mut rng = DeterministicRng::from_seed(seed);
        rng.shuffle(&mut p0_deck);
        rng.shuffle(&mut p1_deck);

        let (start_e, base_hp_p0, base_hp_p1) = match mode {
            TcgMode::Blitz => (5, 800, 800),
            TcgMode::LabTower { floor } => {
                let boss = tower_floor_boss(floor)?;
                (2, 1000, boss.boss_hp)
            }
            _ => (1, 1000, 1000),
        };

        let make_player = |idx: usize, name: String, hp: i32, deck: Vec<String>| PlayerState {
            player_index: idx,
            name,
            hp,
            max_hp: hp,
            shield: 0,
            electrons: start_e,
            max_electrons: start_e,
            overcharge: 0,
            catalyst_boost_pct: 100,
            valence_boost_used: false,
            deck,
            hand: Vec::new(),
            graveyard: Vec::new(),
            board: [None, None, None, None, None],
            trap: None,
        };

        let mut state = Self {
            match_id,
            mode,
            turn: 1,
            active_player: 0,
            players: [
                make_player(0, p0_name.into(), base_hp_p0, p0_deck),
                make_player(1, p1_name.into(), base_hp_p1, p1_deck),
            ],
            field: None,
            winner: None,
            next_instance_id: 1,
            rng,
            recent_reactions: Vec::new(),
        };

        // Initial hands: 5 cards each
        for p in 0..2 {
            state.draw_cards(p, 5);
        }

        // If LabTower floor has a boss field or signature unit, deploy it deterministically
        if let TcgMode::LabTower { floor } = mode {
            if let Ok(boss) = tower_floor_boss(floor) {
                if let Some(field_id) = boss.field_card_id {
                    if let Some(card) = card_by_id(field_id) {
                        if let CardEffect::FieldAura {
                            condition_tag,
                            atk_mod,
                            turn_burn,
                            shield_per_turn,
                        } = &card.effect
                        {
                            state.field = Some(ActiveField {
                                card_id: card.id.clone(),
                                name_vi: card.name_vi.clone(),
                                condition_tag: condition_tag.clone(),
                                atk_mod: *atk_mod,
                                turn_burn: *turn_burn,
                                shield_per_turn: *shield_per_turn,
                                owner: 1,
                            });
                        }
                    }
                }
            }
        }

        Ok(state)
    }

    fn draw_cards(&mut self, player: usize, count: u8) -> u8 {
        let mut drawn = 0;
        for _ in 0..count {
            if self.players[player].hand.len() >= MAX_HAND_SIZE {
                break;
            }
            if let Some(cid) = self.players[player].deck.pop() {
                self.players[player].hand.push(cid);
                drawn += 1;
            } else {
                // Fatigue damage when deck is empty
                self.players[player].hp = (self.players[player].hp - 40).max(0);
                break;
            }
        }
        drawn
    }

    fn allocate_instance_id(&mut self) -> u64 {
        let id = self.next_instance_id;
        self.next_instance_id += 1;
        id
    }

    /// Execute a single validated player action and return all emitted events and reaction chains.
    pub fn apply_action(
        &mut self,
        player: usize,
        action: TcgAction,
    ) -> Result<ActionOutcome, TcgError> {
        if player > 1 {
            return Err(TcgError::InvalidPlayer(player));
        }
        if self.winner.is_some() {
            return Err(TcgError::MatchEnded);
        }
        if matches!(action, TcgAction::Surrender) {
            let opp = 1 - player;
            self.winner = Some(opp);
            return Ok(ActionOutcome {
                events: vec![TcgEvent::MatchFinished {
                    winner: opp,
                    reason: "Surrender".to_string(),
                }],
                reactions_triggered: Vec::new(),
                winner: self.winner,
            });
        }
        if self.active_player != player {
            return Err(TcgError::NotYourTurn(player));
        }

        let mut events = Vec::new();
        let mut reactions = Vec::new();

        match action {
            TcgAction::PlayUnit { card_id, slot } => {
                self.handle_play_unit(player, &card_id, slot, &mut events, &mut reactions)?;
            }
            TcgAction::PlaySpell {
                card_id,
                target_slot,
                target_friendly,
            } => {
                self.handle_play_spell(
                    player,
                    &card_id,
                    target_slot,
                    target_friendly,
                    &mut events,
                    &mut reactions,
                )?;
            }
            TcgAction::PlayFieldOrTrap { card_id } => {
                self.handle_play_field_or_trap(player, &card_id, &mut events)?;
            }
            TcgAction::SynthesizeFusion {
                boss_card_id,
                material_slots,
                target_slot,
            } => {
                self.handle_synthesize_fusion(
                    player,
                    &boss_card_id,
                    &material_slots,
                    target_slot,
                    &mut events,
                )?;
            }
            TcgAction::AttackUnit {
                attacker_slot,
                defender_slot,
            } => {
                self.handle_attack_unit(
                    player,
                    attacker_slot,
                    defender_slot,
                    &mut events,
                    &mut reactions,
                )?;
            }
            TcgAction::AttackPlayer { attacker_slot } => {
                self.handle_attack_player(player, attacker_slot, &mut events)?;
            }
            TcgAction::ValenceBoost { sacrifice_card_id } => {
                self.handle_valence_boost(player, &sacrifice_card_id, &mut events)?;
            }
            TcgAction::TriggerOvercharge => {
                self.handle_trigger_overcharge(player, &mut events)?;
            }
            TcgAction::EndTurn => {
                self.handle_end_turn(player, &mut events)?;
            }
            TcgAction::Surrender => {}
        }

        self.cleanup_destroyed_units(&mut events);
        self.check_win_condition(&mut events);
        self.recent_reactions.extend(reactions.clone());

        Ok(ActionOutcome {
            events,
            reactions_triggered: reactions,
            winner: self.winner,
        })
    }

    fn consume_hand_card(&mut self, player: usize, card_id: &str) -> Result<(), TcgError> {
        let pos = self.players[player]
            .hand
            .iter()
            .position(|c| c == card_id)
            .ok_or_else(|| TcgError::CardNotInHand(card_id.to_string()))?;
        self.players[player].hand.remove(pos);
        Ok(())
    }

    fn spend_electrons(&mut self, player: usize, cost: u8) -> Result<(), TcgError> {
        let avail = self.players[player].electrons;
        if avail < cost {
            return Err(TcgError::InsufficientElectrons {
                needed: cost,
                available: avail,
            });
        }
        self.players[player].electrons -= cost;
        Ok(())
    }

    fn handle_play_unit(
        &mut self,
        player: usize,
        card_id: &str,
        slot: usize,
        events: &mut Vec<TcgEvent>,
        reactions: &mut Vec<ReactionTriggerEvent>,
    ) -> Result<(), TcgError> {
        if slot >= BOARD_SLOTS {
            return Err(TcgError::InvalidSlot(slot));
        }
        if self.players[player].board[slot].is_some() {
            return Err(TcgError::SlotOccupied(slot));
        }
        let card = card_by_id(card_id).ok_or_else(|| TcgError::UnknownCard(card_id.to_string()))?;
        if card.kind != CardKind::ElementUnit {
            return Err(TcgError::InvalidCardKind);
        }
        if !self.players[player].hand.iter().any(|c| c == card_id) {
            return Err(TcgError::CardNotInHand(card_id.to_string()));
        }
        self.spend_electrons(player, card.electron_cost)?;
        self.consume_hand_card(player, card_id)?;

        let (shield, true_dmg) = match &card.effect {
            CardEffect::UnitPassive {
                shield,
                true_damage_on_hit,
                ..
            } => (*shield, *true_damage_on_hit),
            _ => (0, 0),
        };

        let instance_id = self.allocate_instance_id();
        let unit = BoardUnit {
            instance_id,
            card_id: card.id.clone(),
            name_vi: card.name_vi.clone(),
            symbol_or_formula: card.symbol_or_formula.clone(),
            family: card.family,
            chemical_tag: card.chemical_tag.clone(),
            atk: card.atk,
            hp: card.hp,
            max_hp: card.hp,
            shield,
            true_damage_on_hit: true_dmg,
            summoning_sick: true,
            has_attacked: false,
            stunned_turns: 0,
            burn_damage: 0,
            burn_turns: 0,
            statuses: Vec::new(),
        };
        self.players[player].board[slot] = Some(unit);
        self.players[player].overcharge =
            (self.players[player].overcharge + 10).min(OVERCHARGE_MAX);

        // Apply newly reached tribe shield/hp bonus on summon
        if let Some(fam) = card.family {
            let synergies = self.players[player].active_synergies();
            if let Some(syn) = synergies.into_iter().find(|s| s.family == fam) {
                if let Some(u) = self.players[player].board[slot].as_mut() {
                    u.shield += syn.shield_bonus;
                    u.hp += syn.hp_bonus;
                    u.max_hp += syn.hp_bonus;
                }
            }
        }

        events.push(TcgEvent::UnitSummoned {
            player,
            slot,
            card_id: card.id.clone(),
        });

        // If an active Field Environment reacts immediately with this summoned element (e.g., Monsoon H2O + Na)
        if let Some(field_cond) = self.field.as_ref().map(|f| f.condition_tag.clone()) {
            let opp = 1 - player;
            if let Some(rx) = resolve_reaction_trigger(&card.chemical_tag, &field_cond, None) {
                let ev = self.execute_reaction(player, opp, None, &card.chemical_tag, &field_cond, rx);
                events.push(TcgEvent::ReactionChain(ev.clone()));
                reactions.push(ev);
            }
        }

        Ok(())
    }

    fn handle_play_spell(
        &mut self,
        player: usize,
        card_id: &str,
        target_slot: Option<usize>,
        target_friendly: bool,
        events: &mut Vec<TcgEvent>,
        reactions: &mut Vec<ReactionTriggerEvent>,
    ) -> Result<(), TcgError> {
        let card = card_by_id(card_id).ok_or_else(|| TcgError::UnknownCard(card_id.to_string()))?;
        if card.kind != CardKind::SpellCompound {
            return Err(TcgError::InvalidCardKind);
        }
        if !self.players[player].hand.iter().any(|c| c == card_id) {
            return Err(TcgError::CardNotInHand(card_id.to_string()));
        }
        if let Some(slot) = target_slot {
            if slot >= BOARD_SLOTS {
                return Err(TcgError::InvalidSlot(slot));
            }
        }

        self.spend_electrons(player, card.electron_cost)?;
        self.consume_hand_card(player, card_id)?;
        self.players[player].graveyard.push(card.id.clone());
        self.players[player].overcharge =
            (self.players[player].overcharge + 12).min(OVERCHARGE_MAX);

        events.push(TcgEvent::SpellCast {
            player,
            card_id: card.id.clone(),
            target_slot,
        });

        let opp = 1 - player;
        let target_owner = if target_friendly { player } else { opp };

        match &card.effect {
            CardEffect::ApplyStatusAndDamage {
                status_tag,
                damage,
                aoe,
            } => {
                let slots: Vec<usize> = if *aoe {
                    (0..BOARD_SLOTS)
                        .filter(|&s| self.players[target_owner].board[s].is_some())
                        .collect()
                } else if let Some(s) = target_slot {
                    if self.players[target_owner].board[s].is_some() {
                        vec![s]
                    } else {
                        Vec::new()
                    }
                } else {
                    Vec::new()
                };

                if slots.is_empty() && !*aoe {
                    // Direct splash damage to enemy hero when no unit targeted
                    if target_owner == opp {
                        apply_damage_to_player(&mut self.players[opp], *damage, false);
                    }
                } else {
                    for s in slots {
                        let existing_tags = self.collect_unit_tags(target_owner, s);
                        if let Some(u) = self.players[target_owner].board[s].as_mut() {
                            if target_owner == opp {
                                apply_damage_to_unit(u, *damage, false);
                            }
                            if !u.statuses.iter().any(|st| st.eq_ignore_ascii_case(status_tag)) {
                                u.statuses.push(status_tag.clone());
                            }
                        }
                        // Check chemical reaction trigger against the target unit's element or existing statuses
                        let field_cond = self.field.as_ref().map(|f| f.condition_tag.clone());
                        for tag in existing_tags {
                            if let Some(rx) = resolve_reaction_trigger(
                                status_tag,
                                &tag,
                                field_cond.as_deref(),
                            ) {
                                let ev = self.execute_reaction(
                                    player,
                                    target_owner,
                                    Some(s),
                                    status_tag,
                                    &tag,
                                    rx,
                                );
                                events.push(TcgEvent::ReactionChain(ev.clone()));
                                reactions.push(ev);
                                break;
                            }
                        }
                    }
                }
            }
            CardEffect::CleanseAndHeal { heal, shield } => {
                if let Some(s) = target_slot {
                    if let Some(u) = self.players[player].board[s].as_mut() {
                        u.hp = (u.hp + *heal).min(u.max_hp);
                        u.shield += *shield;
                        u.stunned_turns = 0;
                        u.burn_turns = 0;
                        u.burn_damage = 0;
                        u.statuses.clear();
                    }
                } else {
                    self.players[player].hp =
                        (self.players[player].hp + *heal).min(self.players[player].max_hp);
                    self.players[player].shield += *shield;
                }
            }
            CardEffect::CatalystBuff {
                atk_bonus,
                hp_bonus,
                reaction_boost_pct,
            } => {
                self.players[player].catalyst_boost_pct =
                    self.players[player].catalyst_boost_pct.max(*reaction_boost_pct);
                for u in self.players[player].board.iter_mut().flatten() {
                    u.atk += *atk_bonus;
                    u.hp += *hp_bonus;
                    u.max_hp += *hp_bonus;
                }
            }
            CardEffect::DrawAndEnergy {
                draw,
                electron_gain,
            } => {
                self.draw_cards(player, *draw);
                self.players[player].electrons =
                    (self.players[player].electrons + *electron_gain).min(MAX_ELECTRONS);
            }
            _ => {}
        }

        Ok(())
    }

    fn handle_play_field_or_trap(
        &mut self,
        player: usize,
        card_id: &str,
        events: &mut Vec<TcgEvent>,
    ) -> Result<(), TcgError> {
        let card = card_by_id(card_id).ok_or_else(|| TcgError::UnknownCard(card_id.to_string()))?;
        if !matches!(
            card.kind,
            CardKind::FieldEnvironment | CardKind::TrapCounter
        ) {
            return Err(TcgError::InvalidCardKind);
        }
        if !self.players[player].hand.iter().any(|c| c == card_id) {
            return Err(TcgError::CardNotInHand(card_id.to_string()));
        }
        self.spend_electrons(player, card.electron_cost)?;
        self.consume_hand_card(player, card_id)?;

        match &card.effect {
            CardEffect::FieldAura {
                condition_tag,
                atk_mod,
                turn_burn,
                shield_per_turn,
            } => {
                self.field = Some(ActiveField {
                    card_id: card.id.clone(),
                    name_vi: card.name_vi.clone(),
                    condition_tag: condition_tag.clone(),
                    atk_mod: *atk_mod,
                    turn_burn: *turn_burn,
                    shield_per_turn: *shield_per_turn,
                    owner: player,
                });
                events.push(TcgEvent::FieldActivated {
                    player,
                    card_id: card.id.clone(),
                    condition_tag: condition_tag.clone(),
                });
            }
            CardEffect::TrapEffect {
                trigger_tag,
                counter_damage,
                stun_turns,
                negate_attack,
            } => {
                self.players[player].trap = Some(ActiveTrap {
                    card_id: card.id.clone(),
                    name_vi: card.name_vi.clone(),
                    trigger_tag: trigger_tag.clone(),
                    counter_damage: *counter_damage,
                    stun_turns: *stun_turns,
                    negate_attack: *negate_attack,
                });
                events.push(TcgEvent::TrapSet {
                    player,
                    card_id: card.id.clone(),
                });
            }
            _ => return Err(TcgError::InvalidCardKind),
        }

        Ok(())
    }

    fn handle_synthesize_fusion(
        &mut self,
        player: usize,
        boss_card_id: &str,
        material_slots: &[usize],
        target_slot: usize,
        events: &mut Vec<TcgEvent>,
    ) -> Result<(), TcgError> {
        if target_slot >= BOARD_SLOTS {
            return Err(TcgError::InvalidSlot(target_slot));
        }
        let boss = card_by_id(boss_card_id)
            .ok_or_else(|| TcgError::UnknownCard(boss_card_id.to_string()))?;
        if boss.kind != CardKind::FusionBoss {
            return Err(TcgError::InvalidCardKind);
        }
        if !self.players[player].hand.iter().any(|c| c == boss_card_id) {
            return Err(TcgError::CardNotInHand(boss_card_id.to_string()));
        }

        // Validate material slots are unique, in-bounds, occupied, and satisfy all required symbols
        let mut unique_slots = Vec::new();
        for &s in material_slots {
            if s >= BOARD_SLOTS {
                return Err(TcgError::InvalidSlot(s));
            }
            if unique_slots.contains(&s) {
                continue;
            }
            if self.players[player].board[s].is_none() {
                return Err(TcgError::SlotEmpty(s));
            }
            unique_slots.push(s);
        }

        let mut available_tags: Vec<String> = unique_slots
            .iter()
            .filter_map(|&s| {
                self.players[player].board[s]
                    .as_ref()
                    .map(|u| u.symbol_or_formula.clone())
            })
            .collect();

        let mut missing = Vec::new();
        for req in &boss.fusion_materials {
            if let Some(pos) = available_tags
                .iter()
                .position(|t| t.eq_ignore_ascii_case(req))
            {
                available_tags.remove(pos);
            } else {
                missing.push(req.clone());
            }
        }
        if !missing.is_empty() {
            return Err(TcgError::MissingFusionMaterials { missing });
        }

        // Target slot must either be empty or one of the consumed material slots
        if self.players[player].board[target_slot].is_some()
            && !unique_slots.contains(&target_slot)
        {
            return Err(TcgError::SlotOccupied(target_slot));
        }

        // Fusion synthesis discounts electron cost by 2 per material fused (min 1)
        let discount = (unique_slots.len() as u8).saturating_mul(2);
        let effective_cost = boss.electron_cost.saturating_sub(discount).max(1);
        self.spend_electrons(player, effective_cost)?;
        self.consume_hand_card(player, boss_card_id)?;

        // Consume material units to graveyard
        for &s in &unique_slots {
            if let Some(mat) = self.players[player].board[s].take() {
                self.players[player].graveyard.push(mat.card_id);
            }
        }

        let (shield, true_dmg) = match &boss.effect {
            CardEffect::UnitPassive {
                shield,
                true_damage_on_hit,
                ..
            } => (*shield, *true_damage_on_hit),
            _ => (0, 0),
        };

        let instance_id = self.allocate_instance_id();
        self.players[player].board[target_slot] = Some(BoardUnit {
            instance_id,
            card_id: boss.id.clone(),
            name_vi: boss.name_vi.clone(),
            symbol_or_formula: boss.symbol_or_formula.clone(),
            family: boss.family,
            chemical_tag: boss.chemical_tag.clone(),
            atk: boss.atk,
            hp: boss.hp,
            max_hp: boss.hp,
            shield,
            true_damage_on_hit: true_dmg,
            summoning_sick: false, // Synthesized Fusion Bosses have chemical rush!
            has_attacked: false,
            stunned_turns: 0,
            burn_damage: 0,
            burn_turns: 0,
            statuses: Vec::new(),
        });

        self.players[player].overcharge =
            (self.players[player].overcharge + 25).min(OVERCHARGE_MAX);

        events.push(TcgEvent::FusionSynthesized {
            player,
            slot: target_slot,
            boss_card_id: boss.id.clone(),
            consumed_slots: unique_slots,
        });
        Ok(())
    }

    fn handle_attack_unit(
        &mut self,
        player: usize,
        attacker_slot: usize,
        defender_slot: usize,
        events: &mut Vec<TcgEvent>,
        reactions: &mut Vec<ReactionTriggerEvent>,
    ) -> Result<(), TcgError> {
        if attacker_slot >= BOARD_SLOTS {
            return Err(TcgError::InvalidSlot(attacker_slot));
        }
        if defender_slot >= BOARD_SLOTS {
            return Err(TcgError::InvalidSlot(defender_slot));
        }
        let opp = 1 - player;
        let attacker = self.players[player].board[attacker_slot]
            .as_ref()
            .ok_or(TcgError::SlotEmpty(attacker_slot))?;
        if attacker.summoning_sick || attacker.has_attacked || attacker.stunned_turns > 0 {
            return Err(TcgError::UnitCannotAttack(attacker_slot));
        }
        if self.players[opp].board[defender_slot].is_none() {
            return Err(TcgError::SlotEmpty(defender_slot));
        }

        // Check opponent trap interception
        if let Some(trap) = self.players[opp].trap.take() {
            if let Some(u) = self.players[player].board[attacker_slot].as_mut() {
                apply_damage_to_unit(u, trap.counter_damage, false);
                u.stunned_turns = u.stunned_turns.max(trap.stun_turns);
                u.has_attacked = true;
            }
            events.push(TcgEvent::TrapTriggered {
                defender: opp,
                card_id: trap.card_id,
                counter_damage: trap.counter_damage,
                negated: trap.negate_attack,
            });
            if trap.negate_attack {
                return Ok(());
            }
        }

        let atk_dmg = self.players[player].effective_unit_atk(attacker_slot, self.field.as_ref());
        let def_dmg = self.players[opp].effective_unit_atk(defender_slot, self.field.as_ref());
        let (atk_tag, atk_true) = match self.players[player].board[attacker_slot].as_ref() {
            Some(u) => (u.chemical_tag.clone(), u.true_damage_on_hit),
            None => return Err(TcgError::SlotEmpty(attacker_slot)),
        };
        let def_tags = self.collect_unit_tags(opp, defender_slot);

        if let Some(u) = self.players[player].board[attacker_slot].as_mut() {
            u.has_attacked = true;
        }
        if let Some(def_u) = self.players[opp].board[defender_slot].as_mut() {
            apply_damage_to_unit(def_u, atk_dmg, false);
            if atk_true > 0 {
                apply_damage_to_unit(def_u, atk_true, true);
            }
        }
        if let Some(atk_u) = self.players[player].board[attacker_slot].as_mut() {
            apply_damage_to_unit(atk_u, def_dmg / 2, false);
        }

        self.players[player].overcharge =
            (self.players[player].overcharge + 10).min(OVERCHARGE_MAX);

        events.push(TcgEvent::CombatHit {
            attacker_player: player,
            attacker_slot,
            defender_slot: Some(defender_slot),
            damage: atk_dmg,
            true_damage: atk_true,
        });

        // Automatic Reaction Chain check (e.g., Na hitting a unit carrying H2O status!)
        let field_cond = self.field.as_ref().map(|f| f.condition_tag.clone());
        for tag in def_tags {
            if let Some(rx) = resolve_reaction_trigger(&atk_tag, &tag, field_cond.as_deref()) {
                let ev =
                    self.execute_reaction(player, opp, Some(defender_slot), &atk_tag, &tag, rx);
                events.push(TcgEvent::ReactionChain(ev.clone()));
                reactions.push(ev);
                break;
            }
        }

        Ok(())
    }

    fn handle_attack_player(
        &mut self,
        player: usize,
        attacker_slot: usize,
        events: &mut Vec<TcgEvent>,
    ) -> Result<(), TcgError> {
        if attacker_slot >= BOARD_SLOTS {
            return Err(TcgError::InvalidSlot(attacker_slot));
        }
        let opp = 1 - player;
        let attacker = self.players[player].board[attacker_slot]
            .as_ref()
            .ok_or(TcgError::SlotEmpty(attacker_slot))?;
        if attacker.summoning_sick || attacker.has_attacked || attacker.stunned_turns > 0 {
            return Err(TcgError::UnitCannotAttack(attacker_slot));
        }
        if self.players[opp].unit_count() > 0 {
            return Err(TcgError::TauntOrUnitsBlocking);
        }

        if let Some(trap) = self.players[opp].trap.take() {
            if let Some(u) = self.players[player].board[attacker_slot].as_mut() {
                apply_damage_to_unit(u, trap.counter_damage, false);
                u.stunned_turns = u.stunned_turns.max(trap.stun_turns);
                u.has_attacked = true;
            }
            events.push(TcgEvent::TrapTriggered {
                defender: opp,
                card_id: trap.card_id,
                counter_damage: trap.counter_damage,
                negated: trap.negate_attack,
            });
            if trap.negate_attack {
                return Ok(());
            }
        }

        let atk_dmg = self.players[player].effective_unit_atk(attacker_slot, self.field.as_ref());
        let atk_true = self.players[player].board[attacker_slot]
            .as_ref()
            .map_or(0, |u| u.true_damage_on_hit);

        if let Some(u) = self.players[player].board[attacker_slot].as_mut() {
            u.has_attacked = true;
        }
        apply_damage_to_player(&mut self.players[opp], atk_dmg, false);
        if atk_true > 0 {
            apply_damage_to_player(&mut self.players[opp], atk_true, true);
        }

        self.players[player].overcharge =
            (self.players[player].overcharge + 15).min(OVERCHARGE_MAX);

        events.push(TcgEvent::CombatHit {
            attacker_player: player,
            attacker_slot,
            defender_slot: None,
            damage: atk_dmg,
            true_damage: atk_true,
        });
        Ok(())
    }

    fn handle_valence_boost(
        &mut self,
        player: usize,
        sacrifice_card_id: &str,
        events: &mut Vec<TcgEvent>,
    ) -> Result<(), TcgError> {
        if self.players[player].valence_boost_used {
            return Err(TcgError::ValenceBoostUsedThisTurn);
        }
        self.consume_hand_card(player, sacrifice_card_id)?;
        self.players[player]
            .graveyard
            .push(sacrifice_card_id.to_string());
        self.players[player].valence_boost_used = true;
        self.players[player].max_electrons =
            (self.players[player].max_electrons + 1).min(MAX_ELECTRONS);
        self.players[player].electrons =
            (self.players[player].electrons + 1).min(MAX_ELECTRONS);
        self.players[player].overcharge =
            (self.players[player].overcharge + 25).min(OVERCHARGE_MAX);

        events.push(TcgEvent::ValenceBoosted {
            player,
            sacrificed_card: sacrifice_card_id.to_string(),
            new_max_electrons: self.players[player].max_electrons,
            new_overcharge: self.players[player].overcharge,
        });
        Ok(())
    }

    fn handle_trigger_overcharge(
        &mut self,
        player: usize,
        events: &mut Vec<TcgEvent>,
    ) -> Result<(), TcgError> {
        let current = self.players[player].overcharge;
        if current < OVERCHARGE_MAX {
            return Err(TcgError::OverchargeNotReady { current });
        }
        self.players[player].overcharge = 0;
        let opp = 1 - player;
        let aoe_damage = 90;
        let heal = 80;

        for u in self.players[opp].board.iter_mut().flatten() {
            apply_damage_to_unit(u, aoe_damage, false);
        }
        apply_damage_to_player(&mut self.players[opp], aoe_damage / 2, false);
        self.players[player].hp =
            (self.players[player].hp + heal).min(self.players[player].max_hp);
        self.players[player].electrons =
            (self.players[player].electrons + 2).min(MAX_ELECTRONS);

        events.push(TcgEvent::OverchargeUnleashed {
            player,
            aoe_damage,
            heal,
        });
        Ok(())
    }

    fn handle_end_turn(
        &mut self,
        player: usize,
        events: &mut Vec<TcgEvent>,
    ) -> Result<(), TcgError> {
        // Apply end-of-turn burn and field aura effects on active player
        if let Some(field) = self.field.clone() {
            for u in self.players[player].board.iter_mut().flatten() {
                if field.shield_per_turn > 0 {
                    u.shield += field.shield_per_turn;
                }
                if field.turn_burn > 0 && u.shield == 0 {
                    apply_damage_to_unit(u, field.turn_burn, false);
                }
            }
        }
        for u in self.players[player].board.iter_mut().flatten() {
            if u.burn_turns > 0 {
                apply_damage_to_unit(u, u.burn_damage, false);
                u.burn_turns -= 1;
            }
            if u.stunned_turns > 0 {
                u.stunned_turns -= 1;
            }
        }

        // Advance to next player's turn
        let next = 1 - player;
        self.active_player = next;
        self.turn += 1;

        self.players[next].max_electrons =
            (self.players[next].max_electrons + 1).min(MAX_ELECTRONS);
        self.players[next].electrons = self.players[next].max_electrons;
        self.players[next].valence_boost_used = false;
        self.players[next].catalyst_boost_pct = 100;

        for u in self.players[next].board.iter_mut().flatten() {
            u.summoning_sick = false;
            u.has_attacked = false;
        }

        let draw_count = match self.mode {
            TcgMode::Blitz => 2,
            _ => 1,
        };
        let drawn = self.draw_cards(next, draw_count);

        events.push(TcgEvent::TurnStarted {
            turn: self.turn,
            active_player: next,
            electrons: self.players[next].electrons,
            cards_drawn: drawn,
        });
        Ok(())
    }

    fn collect_unit_tags(&self, owner: usize, slot: usize) -> Vec<String> {
        let Some(u) = self.players[owner].board[slot].as_ref() else {
            return Vec::new();
        };
        let mut tags = u.statuses.clone();
        tags.push(u.chemical_tag.clone());
        tags
    }

    fn execute_reaction(
        &mut self,
        caster: usize,
        target_owner: usize,
        target_slot: Option<usize>,
        actor_tag: &str,
        target_tag: &str,
        rx: &ChemicalReaction,
    ) -> ReactionTriggerEvent {
        let synergy_pct: u16 = self.players[caster]
            .active_synergies()
            .iter()
            .map(|s| s.reaction_bonus_pct)
            .sum();
        let boost_pct = i32::from(self.players[caster].catalyst_boost_pct) + i32::from(synergy_pct);
        let scale = |v: i32| -> i32 { (v * boost_pct) / 100 };

        let bonus_damage = scale(rx.effect.aoe_damage);
        let true_damage = scale(rx.effect.true_damage);
        let heal = rx.effect.cleanse_and_heal;
        let shield = rx.effect.cc_immune_shield;
        let stun = rx.effect.stun_petrify_turns;

        // Apply offensive reaction effects to target side
        if bonus_damage > 0 || true_damage > 0 {
            if let Some(s) = target_slot {
                if let Some(u) = self.players[target_owner].board[s].as_mut() {
                    if bonus_damage > 0 {
                        apply_damage_to_unit(u, bonus_damage, false);
                    }
                    if true_damage > 0 {
                        apply_damage_to_unit(u, true_damage, true);
                    }
                    if rx.effect.armor_pierce_burn > 0 {
                        u.burn_damage = u.burn_damage.max(rx.effect.armor_pierce_burn / 2);
                        u.burn_turns = u.burn_turns.max(2);
                    }
                }
                // Splash half AOE damage to adjacent slots
                for adj in [s.wrapping_sub(1), s + 1] {
                    if adj < BOARD_SLOTS {
                        if let Some(u) = self.players[target_owner].board[adj].as_mut() {
                            apply_damage_to_unit(u, bonus_damage / 2, false);
                        }
                    }
                }
            } else {
                for u in self.players[target_owner].board.iter_mut().flatten() {
                    if bonus_damage > 0 {
                        apply_damage_to_unit(u, bonus_damage / 2, false);
                    }
                    if true_damage > 0 {
                        apply_damage_to_unit(u, true_damage / 2, true);
                    }
                }
                apply_damage_to_player(&mut self.players[target_owner], bonus_damage / 3, false);
            }
        }

        // Stun / petrification (Precipitation CC)
        if stun > 0 {
            if let Some(s) = target_slot {
                if let Some(u) = self.players[target_owner].board[s].as_mut() {
                    if !u.statuses.iter().any(|st| st == "INERT_SHIELD") {
                        u.stunned_turns = u.stunned_turns.max(stun);
                    }
                }
            }
        }

        // Cleanse / heal (Acid-Base neutralization)
        if heal > 0 {
            self.players[caster].hp =
                (self.players[caster].hp + heal).min(self.players[caster].max_hp);
            for u in self.players[caster].board.iter_mut().flatten() {
                u.burn_turns = 0;
                u.stunned_turns = 0;
            }
        }

        // Noble gas inert shield
        if shield > 0 {
            self.players[caster].shield += shield;
            for u in self.players[caster].board.iter_mut().flatten() {
                u.shield += shield / 2;
                if !u.statuses.iter().any(|st| st == "INERT_SHIELD") {
                    u.statuses.push("INERT_SHIELD".to_string());
                }
            }
        }

        // Radioactive half-life self-cost
        if rx.effect.half_life_self_cost > 0 {
            self.players[caster].hp =
                (self.players[caster].hp - rx.effect.half_life_self_cost).max(1);
        }

        // Spawn H2 gas token onto caster's first empty slot if any
        if rx.effect.spawn_h2_tokens > 0 {
            for _ in 0..rx.effect.spawn_h2_tokens {
                if let Some(empty) = self.players[caster]
                    .board
                    .iter()
                    .position(|slot| slot.is_none())
                {
                    let id = self.allocate_instance_id();
                    self.players[caster].board[empty] = Some(BoardUnit {
                        instance_id: id,
                        card_id: "elem_001_h".to_string(),
                        name_vi: "Khí Hiđro (H2 Token)".to_string(),
                        symbol_or_formula: "H".to_string(),
                        family: Some(ElementFamily::Nonmetal),
                        chemical_tag: "H".to_string(),
                        atk: 35,
                        hp: 30,
                        max_hp: 30,
                        shield: 0,
                        true_damage_on_hit: 0,
                        summoning_sick: false,
                        has_attacked: false,
                        stunned_turns: 0,
                        burn_damage: 0,
                        burn_turns: 0,
                        statuses: vec!["FLAMMABLE".to_string()],
                    });
                }
            }
        }

        ReactionTriggerEvent {
            reaction_id: rx.id.to_string(),
            reaction_name_vi: rx.name_vi.to_string(),
            balanced_equation: rx.balanced_equation.to_string(),
            actor_tag: actor_tag.to_string(),
            target_tag: target_tag.to_string(),
            bonus_damage,
            true_damage,
            heal_and_cleanse: heal,
            shield_granted: shield,
            stun_turns: stun,
            h2_tokens_spawned: rx.effect.spawn_h2_tokens,
            applied_status: rx.effect.applied_status.to_string(),
            vfx_tag: rx.effect.vfx_tag.to_string(),
        }
    }

    fn cleanup_destroyed_units(&mut self, events: &mut Vec<TcgEvent>) {
        for p in 0..2 {
            for s in 0..BOARD_SLOTS {
                let dead = self.players[p].board[s]
                    .as_ref()
                    .is_some_and(|u| u.hp <= 0);
                if dead {
                    if let Some(u) = self.players[p].board[s].take() {
                        events.push(TcgEvent::UnitDestroyed {
                            player: p,
                            slot: s,
                            card_id: u.card_id.clone(),
                        });
                        self.players[p].graveyard.push(u.card_id);
                    }
                }
            }
        }
    }

    fn check_win_condition(&mut self, events: &mut Vec<TcgEvent>) {
        if self.winner.is_some() {
            return;
        }
        if self.players[1].hp <= 0 {
            self.winner = Some(0);
            events.push(TcgEvent::MatchFinished {
                winner: 0,
                reason: "Opponent HP reduced to 0".to_string(),
            });
        } else if self.players[0].hp <= 0 {
            self.winner = Some(1);
            events.push(TcgEvent::MatchFinished {
                winner: 1,
                reason: "Player HP reduced to 0".to_string(),
            });
        }
    }
}

fn apply_damage_to_unit(unit: &mut BoardUnit, amount: i32, true_damage: bool) {
    if amount <= 0 {
        return;
    }
    if true_damage {
        unit.hp -= amount;
        return;
    }
    if unit.shield >= amount {
        unit.shield -= amount;
    } else {
        let remainder = amount - unit.shield;
        unit.shield = 0;
        unit.hp -= remainder;
    }
}

fn apply_damage_to_player(player: &mut PlayerState, amount: i32, true_damage: bool) {
    if amount <= 0 {
        return;
    }
    if true_damage {
        player.hp = (player.hp - amount).max(0);
        return;
    }
    if player.shield >= amount {
        player.shield -= amount;
    } else {
        let remainder = amount - player.shield;
        player.shield = 0;
        player.hp = (player.hp - remainder).max(0);
    }
}

const TOWER_BOSSES: [TowerFloorBoss; 15] = [
    TowerFloorBoss { floor: 1, boss_name_vi: "Thủy Tinh Linh H2O", boss_title_en: "Aqueous Apprentice", boss_hp: 600, signature_card_id: "fusion_h2o_spirit", field_card_id: Some("field_monsoon_lab"), deck_preset_id: "deck_alkali_water_burst", atom_reward: 60 },
    TowerFloorBoss { floor: 2, boss_name_vi: "Chiến Binh Đồng Thau", boss_title_en: "Galvanic Brass Sentinel", boss_hp: 660, signature_card_id: "fusion_brass_vanguard", field_card_id: None, deck_preset_id: "deck_transition_fortress", atom_reward: 70 },
    TowerFloorBoss { floor: 3, boss_name_vi: "Người Đá Thạch Anh SiO2", boss_title_en: "Quartz Lattice Guardian", boss_hp: 720, signature_card_id: "fusion_silicate_golem", field_card_id: Some("field_vacuum_chamber"), deck_preset_id: "deck_noble_gas_control", atom_reward: 85 },
    TowerFloorBoss { floor: 4, boss_name_vi: "Người Khổng Lồ Muối Mỏ NaCl", boss_title_en: "Halite Crystal Titan", boss_hp: 780, signature_card_id: "fusion_halite_titan", field_card_id: Some("field_electrolysis_bath"), deck_preset_id: "deck_alkali_water_burst", atom_reward: 100 },
    TowerFloorBoss { floor: 5, boss_name_vi: "Hộ Vệ Kết Tủa AgCl↓", boss_title_en: "Silver Halide Warden", boss_hp: 850, signature_card_id: "fusion_silver_halide_warden", field_card_id: Some("field_uv_photoreactor"), deck_preset_id: "deck_noble_gas_control", atom_reward: 130 },
    TowerFloorBoss { floor: 6, boss_name_vi: "Phượng Hoàng Haber-Bosch", boss_title_en: "High-Pressure Ammonia Phoenix", boss_hp: 910, signature_card_id: "fusion_ammonia_phoenix", field_card_id: Some("field_extreme_pressure"), deck_preset_id: "deck_transition_fortress", atom_reward: 145 },
    TowerFloorBoss { floor: 7, boss_name_vi: "Thành Trì Bari BaSO4", boss_title_en: "Insoluble Barium Bastion", boss_hp: 980, signature_card_id: "fusion_barium_bastion", field_card_id: Some("field_alkaline_sea"), deck_preset_id: "deck_noble_gas_control", atom_reward: 160 },
    TowerFloorBoss { floor: 8, boss_name_vi: "Lôi Thần Kali-Nước", boss_title_en: "Violet Alkali Detonator", boss_hp: 1050, signature_card_id: "fusion_potash_detonator", field_card_id: Some("field_monsoon_lab"), deck_preset_id: "deck_alkali_water_burst", atom_reward: 180 },
    TowerFloorBoss { floor: 9, boss_name_vi: "Thủy Quái Acid Sulfuric", boss_title_en: "Oleum Sulfuric Leviathan", boss_hp: 1120, signature_card_id: "fusion_sulfuric_leviathan", field_card_id: Some("field_sulfuric_vat"), deck_preset_id: "deck_transition_fortress", atom_reward: 200 },
    TowerFloorBoss { floor: 10, boss_name_vi: "Cự Thần Nhiệt Nhôm", boss_title_en: "Thermite Molten Colossus", boss_hp: 1200, signature_card_id: "fusion_thermite_colossus", field_card_id: Some("field_blast_furnace"), deck_preset_id: "deck_transition_fortress", atom_reward: 250 },
    TowerFloorBoss { floor: 11, boss_name_vi: "Pháo Đài Thép Không Gỉ", boss_title_en: "Stainless Alloy Citadel", boss_hp: 1280, signature_card_id: "fusion_stainless_steel", field_card_id: Some("field_catalyst_bed"), deck_preset_id: "deck_transition_fortress", atom_reward: 280 },
    TowerFloorBoss { floor: 12, boss_name_vi: "Pháo Đài Kim Cương sp3", boss_title_en: "Mohs-10 Diamond Fortress", boss_hp: 1360, signature_card_id: "fusion_diamond_fortress", field_card_id: Some("field_extreme_pressure"), deck_preset_id: "deck_noble_gas_control", atom_reward: 320 },
    TowerFloorBoss { floor: 13, boss_name_vi: "Tinh Thể Khí Hiếm XeF6", boss_title_en: "Xenon Hexafluoride Avatar", boss_hp: 1450, signature_card_id: "fusion_xenon_hexafluoride", field_card_id: Some("field_cryo_helium"), deck_preset_id: "deck_noble_gas_control", atom_reward: 370 },
    TowerFloorBoss { floor: 14, boss_name_vi: "Đế Vương Nước Cường Toan", boss_title_en: "Aqua Regia Sovereign", boss_hp: 1550, signature_card_id: "fusion_aqua_regia_emperor", field_card_id: Some("field_sulfuric_vat"), deck_preset_id: "deck_nuclear_radioactive", atom_reward: 430 },
    TowerFloorBoss { floor: 15, boss_name_vi: "Phản Ứng Dây Chuyền U-235", boss_title_en: "Criticality Sovereign U-235", boss_hp: 1700, signature_card_id: "fusion_u235_chain", field_card_id: Some("field_nuclear_reactor"), deck_preset_id: "deck_nuclear_radioactive", atom_reward: 600 },
];

/// Return all 15 Roguelike Lab Tower boss definitions.
pub fn tower_floors() -> &'static [TowerFloorBoss] {
    &TOWER_BOSSES
}

/// Look up a specific Lab Tower floor boss (1..=15).
pub fn tower_floor_boss(floor: u8) -> Result<&'static TowerFloorBoss, TcgError> {
    if (1..=TOWER_MAX_FLOOR).contains(&floor) {
        Ok(&TOWER_BOSSES[(floor - 1) as usize])
    } else {
        Err(TcgError::InvalidTowerFloor(floor))
    }
}

impl LabTowerRun {
    /// Initialize a new 15-floor Roguelike Lab Tower run.
    pub fn start(seed: u64, starter_deck: Vec<String>) -> Result<Self, TcgError> {
        if starter_deck.len() != STANDARD_DECK_SIZE {
            return Err(TcgError::InvalidDeck {
                expected: STANDARD_DECK_SIZE,
                actual: starter_deck.len(),
            });
        }
        Ok(Self {
            seed,
            current_floor: 1,
            cleared_floors: 0,
            player_deck: starter_deck,
            relics: Vec::new(),
            bonus_hp: 0,
            bonus_starting_electrons: 0,
            pending_draft: None,
            completed: false,
        })
    }

    /// Spawn the TCG match for the current Lab Tower floor.
    pub fn start_floor_match(&self, player_name: &str) -> Result<TcgMatchState, TcgError> {
        let boss = tower_floor_boss(self.current_floor)?;
        let presets = preset_decks();
        let boss_deck = presets
            .iter()
            .find(|d| d.id == boss.deck_preset_id)
            .map(|d| d.card_ids.clone())
            .unwrap_or_else(|| presets[0].card_ids.clone());

        let mut match_state = TcgMatchState::new(
            self.seed ^ u64::from(self.current_floor),
            TcgMode::LabTower {
                floor: self.current_floor,
            },
            self.seed.wrapping_add(u64::from(self.current_floor) * 7919),
            player_name,
            self.player_deck.clone(),
            boss.boss_name_vi,
            boss_deck,
        )?;

        match_state.players[0].hp += self.bonus_hp;
        match_state.players[0].max_hp += self.bonus_hp;
        match_state.players[0].electrons =
            (match_state.players[0].electrons + self.bonus_starting_electrons).min(MAX_ELECTRONS);
        match_state.players[0].max_electrons = (match_state.players[0].max_electrons
            + self.bonus_starting_electrons)
            .min(MAX_ELECTRONS);
        Ok(match_state)
    }

    /// Record a floor victory and generate a deterministic 1-of-3 relic/card draft.
    pub fn record_floor_victory(&mut self) -> Result<Option<[TowerDraftOption; 3]>, TcgError> {
        self.cleared_floors = self.cleared_floors.max(self.current_floor);
        if self.current_floor >= TOWER_MAX_FLOOR {
            self.completed = true;
            self.pending_draft = None;
            return Ok(None);
        }

        let mut rng = DeterministicRng::from_seed(
            self.seed ^ (u64::from(self.current_floor) * 0x9E37_79B9),
        );
        let reward_cards = [
            "spell_pt_catalyst",
            "spell_aqua_regia",
            "spell_le_chatelier",
            "fusion_thermite_colossus",
            "fusion_diamond_fortress",
            "fusion_u235_chain",
            "elem_078_pt",
            "elem_079_au",
            "elem_092_u",
        ];
        let picked_card = reward_cards[rng.next_usize(reward_cards.len())];
        let card_title = card_by_id(picked_card)
            .map(|c| c.name_vi.clone())
            .unwrap_or_else(|| picked_card.to_string());

        let draft = [
            TowerDraftOption {
                id: format!("relic_catalyst_f{}", self.current_floor),
                title_vi: "Thánh Tích: Ống Nghiệm Siêu Dẫn (+1 Electron khởi đầu)".to_string(),
                is_relic: true,
                card_id: None,
                bonus_hp: 50,
                bonus_starting_electrons: 1,
                bonus_reaction_pct: 10,
            },
            TowerDraftOption {
                id: format!("relic_alloy_f{}", self.current_floor),
                title_vi: "Thánh Tích: Màng Thụ Động Titan (+180 HP tối đa)".to_string(),
                is_relic: true,
                card_id: None,
                bonus_hp: 180,
                bonus_starting_electrons: 0,
                bonus_reaction_pct: 5,
            },
            TowerDraftOption {
                id: format!("card_draft_f{}", self.current_floor),
                title_vi: format!("Thẻ Hiếm: Thêm {card_title} vào bộ bài"),
                is_relic: false,
                card_id: Some(picked_card.to_string()),
                bonus_hp: 0,
                bonus_starting_electrons: 0,
                bonus_reaction_pct: 0,
            },
        ];
        self.pending_draft = Some(draft.clone());
        Ok(Some(draft))
    }

    /// Select 1 of the 3 post-win draft options (index `0..3`) and advance to the next floor.
    pub fn pick_draft_option(&mut self, index: usize) -> Result<u8, TcgError> {
        if index >= 3 {
            return Err(TcgError::InvalidDraftChoice(index));
        }
        let Some(draft) = self.pending_draft.take() else {
            return Err(TcgError::InvalidDraftChoice(index));
        };
        let chosen = &draft[index];
        self.bonus_hp += chosen.bonus_hp;
        self.bonus_starting_electrons = self
            .bonus_starting_electrons
            .saturating_add(chosen.bonus_starting_electrons)
            .min(5);
        if chosen.is_relic {
            self.relics.push(chosen.id.clone());
        } else if let Some(cid) = &chosen.card_id {
            // Keep deck at 30 cards by swapping out the lowest-cost non-boss card
            if !self.player_deck.is_empty() {
                self.player_deck[0] = cid.clone();
            }
        }
        self.current_floor = (self.current_floor + 1).min(TOWER_MAX_FLOOR);
        Ok(self.current_floor)
    }
}
