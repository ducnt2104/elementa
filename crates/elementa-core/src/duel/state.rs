//! Data structures, events, errors, chain links, and legal action highlights
//! for the ELEMENTA v4.5 Yu-Gi-Oh! Official-Logic Duel Engine.

use crate::elements::ElementFamily;
use serde::{Deserialize, Serialize};
use thiserror::Error;

pub const MAX_CHAIN_LINKS: usize = 16;

/// Duel format mode.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum DuelMode {
    /// Official Master Rules: 8000 LP, 5 Monster Zones, 5 Spell/Trap Zones, 1 Field Zone, 40–60 Main, <=15 Extra.
    Standard,
    /// Speed Duel (Tốc Chiến): 4000 LP, 3 Monster Zones, 3 Spell/Trap Zones, 1 Field Zone, 20–30 Main, <=15 Extra.
    SpeedDuel,
}

impl DuelMode {
    pub const fn starting_lp(self) -> i32 {
        match self {
            Self::Standard => 8000,
            Self::SpeedDuel => 4000,
        }
    }

    pub const fn zone_count(self) -> usize {
        match self {
            Self::Standard => 5,
            Self::SpeedDuel => 3,
        }
    }

    pub const fn main_deck_bounds(self) -> (usize, usize) {
        match self {
            Self::Standard => (40, 60),
            Self::SpeedDuel => (20, 30),
        }
    }

    pub const fn max_extra_deck(self) -> usize {
        15
    }

    pub const fn starting_hand_size(self) -> usize {
        match self {
            Self::Standard => 5,
            Self::SpeedDuel => 4,
        }
    }
}

/// 6-Phase Official Duel Turn FSM.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum DuelPhase {
    DrawPhase,
    StandbyPhase,
    MainPhase1,
    BattlePhase,
    MainPhase2,
    EndPhase,
}

impl DuelPhase {
    pub const fn next_linear(self) -> Self {
        match self {
            Self::DrawPhase => Self::StandbyPhase,
            Self::StandbyPhase => Self::MainPhase1,
            Self::MainPhase1 => Self::BattlePhase,
            Self::BattlePhase => Self::MainPhase2,
            Self::MainPhase2 => Self::EndPhase,
            Self::EndPhase => Self::DrawPhase,
        }
    }
}

/// Monster battlefield stance.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum MonsterPosition {
    FaceUpAttack,
    FaceUpDefense,
    FaceDownDefense,
}

/// Official Spell Speed hierarchy (SS1 < SS2 < SS3).
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
pub enum SpellSpeed {
    /// Normal/Equip/Field/Continuous Spells & Ignition Effects (cannot chain).
    SS1 = 1,
    /// Quick-Play Spells, Normal/Continuous Traps, Quick Effects (can chain to SS1/SS2).
    SS2 = 2,
    /// Counter Traps (can chain to SS1/SS2/SS3; ONLY SS3 can chain to SS3!).
    SS3 = 3,
}

/// Fine-grained Yu-Gi-Oh! card subtype.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum DuelCardSubtype {
    EffectMonster,
    TunerMonster,
    FlipMonster,
    FusionMonster,
    SynchroMonster,
    XyzMonster,
    NormalSpell,
    QuickPlaySpell,
    EquipSpell,
    FieldSpell,
    ContinuousSpell,
    NormalTrap,
    ContinuousTrap,
    CounterTrap,
}

impl DuelCardSubtype {
    pub const fn is_monster(self) -> bool {
        matches!(
            self,
            Self::EffectMonster
                | Self::TunerMonster
                | Self::FlipMonster
                | Self::FusionMonster
                | Self::SynchroMonster
                | Self::XyzMonster
        )
    }

    pub const fn is_extra_deck(self) -> bool {
        matches!(
            self,
            Self::FusionMonster | Self::SynchroMonster | Self::XyzMonster
        )
    }

    pub const fn is_spell(self) -> bool {
        matches!(
            self,
            Self::NormalSpell
                | Self::QuickPlaySpell
                | Self::EquipSpell
                | Self::FieldSpell
                | Self::ContinuousSpell
        )
    }

    pub const fn is_trap(self) -> bool {
        matches!(
            self,
            Self::NormalTrap | Self::ContinuousTrap | Self::CounterTrap
        )
    }

    pub const fn spell_speed(self) -> SpellSpeed {
        match self {
            Self::CounterTrap => SpellSpeed::SS3,
            Self::QuickPlaySpell | Self::NormalTrap | Self::ContinuousTrap => SpellSpeed::SS2,
            _ => SpellSpeed::SS1,
        }
    }
}

/// Flip effect triggered when a Face-Down Defense monster is flipped Face-Up.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub enum FlipEffectKind {
    None,
    /// Deals direct LP burn to opponent and prints chemical message.
    BurnLp(i32),
    /// Draws 1 card when flipped.
    DrawOne,
    /// Boosts all friendly monsters' ATK/DEF by amount.
    BoostAllies(i32),
    /// Weakens attacker ATK by amount (corrosion / precipitation).
    WeakenAttacker(i32),
    /// Restores controller LP.
    HealLp(i32),
}

/// Spell/Trap or Xyz activation effect payload.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub enum DuelEffectKind {
    None,
    /// Deal LP burn damage to opponent.
    BurnOpponentLp(i32),
    /// Restore controller LP.
    HealControllerLp(i32),
    /// Boost target friendly monster's ATK and DEF.
    BuffMonster { atk: i32, def: i32 },
    /// Weaken target opponent monster's ATK and DEF.
    DebuffEnemyMonster { atk: i32, def: i32 },
    /// Destroy target opponent monster and send it to GY.
    DestroyEnemyMonster,
    /// Banish target opponent monster.
    BanishEnemyMonster,
    /// Draw N cards.
    DrawCards(u8),
    /// Negate the immediately preceding Chain Link (Counter Trap SS3).
    NegatePreviousChainLink { burn: i32 },
    /// Field aura modifying ATK/DEF globally and supplying chemical condition tag.
    FieldEnvironmentAura {
        condition_tag: String,
        atk_bonus: i32,
        def_bonus: i32,
    },
    /// Chemical Polymerization spell enabling Fusion Summons.
    FusionSynthesisSpell,
}

/// Derived Yu-Gi-Oh! card combat & rules profile for any card ID in ELEMENTA.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct DuelCardProfile {
    pub card_id: String,
    pub name_vi: String,
    pub symbol_or_formula: String,
    pub subtype: DuelCardSubtype,
    /// Level (1..=12) for Main/Fusion/Synchro monsters, or Rank (1..=12) for Xyz monsters.
    pub stars: u8,
    pub atk: i32,
    pub def: i32,
    pub family: Option<ElementFamily>,
    pub chemical_tag: String,
    pub piercing: bool,
    pub flip_effect: FlipEffectKind,
    pub effect: DuelEffectKind,
    /// Required material element symbols for Fusion monsters.
    pub fusion_materials: Vec<String>,
    /// Number of same-star materials required for Xyz Overlay (usually 2).
    pub xyz_material_count: u8,
}

/// Active monster residing in a Monster Zone.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct DuelMonster {
    pub instance_id: u64,
    pub card_id: String,
    pub name_vi: String,
    pub symbol_or_formula: String,
    pub subtype: DuelCardSubtype,
    pub stars: u8,
    pub base_atk: i32,
    pub base_def: i32,
    pub atk_mod: i32,
    pub def_mod: i32,
    pub family: Option<ElementFamily>,
    pub chemical_tag: String,
    pub position: MonsterPosition,
    pub piercing: bool,
    pub summoned_turn: u32,
    pub position_changed_this_turn: bool,
    pub attacked_this_turn: bool,
    pub flip_triggered: bool,
    pub stunned_turns: u8,
    /// Attached Xyz Overlay Units (detached to trigger Xyz effects).
    pub overlay_units: Vec<String>,
}

impl DuelMonster {
    pub fn current_atk(&self, field_atk_mod: i32) -> i32 {
        (self.base_atk + self.atk_mod + field_atk_mod).max(0)
    }

    pub fn current_def(&self, field_def_mod: i32) -> i32 {
        (self.base_def + self.def_mod + field_def_mod).max(0)
    }

    pub const fn is_face_up(&self) -> bool {
        !matches!(self.position, MonsterPosition::FaceDownDefense)
    }

    pub const fn is_tuner(&self) -> bool {
        matches!(self.subtype, DuelCardSubtype::TunerMonster)
    }
}

/// Face-down or active Continuous/Equip card placed in a Spell/Trap Zone.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct SetSpellTrap {
    pub instance_id: u64,
    pub card_id: String,
    pub subtype: DuelCardSubtype,
    pub face_up: bool,
    pub set_turn: u32,
    pub equipped_monster_zone: Option<usize>,
}

/// Active Field Spell occupying the player's Field Zone.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ActiveDuelField {
    pub card_id: String,
    pub name_vi: String,
    pub condition_tag: String,
    pub atk_bonus: i32,
    pub def_bonus: i32,
}

/// Single link on the LIFO Chain Stack (`CL1 -> CL2 -> CL3 ...`).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ChainLink {
    pub link_number: u8,
    pub player: usize,
    pub card_id: String,
    pub subtype: DuelCardSubtype,
    pub spell_speed: SpellSpeed,
    pub source_zone: Option<usize>,
    pub target_player: Option<usize>,
    pub target_zone: Option<usize>,
    pub effect: DuelEffectKind,
    pub negated: bool,
}

/// Structured resolution trace emitted as each Chain Link resolves in strict LIFO order (`CLn -> ... -> CL1`).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ChainResolutionEvent {
    pub link_number: u8,
    pub player: usize,
    pub card_id: String,
    pub spell_speed: SpellSpeed,
    pub negated: bool,
    pub negated_target_link: Option<u8>,
    pub summary_vi: String,
}

/// Chemistry Clash triggered during Battle Step / Damage Step via `reactions.rs`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ChemistryClashEvent {
    pub reaction_id: String,
    pub reaction_name_vi: String,
    pub balanced_equation: String,
    pub attacker_tag: String,
    pub defender_tag: String,
    pub bonus_lp_damage: i32,
    pub atk_swing: i32,
    pub stun_turns: u8,
    pub heal_lp: i32,
    pub vfx_tag: String,
}

/// Smart UX legal action highlight color for frontend glows (`VfxCard3D`).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum ActionHighlightColor {
    /// Blue glow: Normal Summon, Set, Tribute, Fusion, Synchro, Xyz, Flip Summon.
    SummonBlue,
    /// Gold glow: Activate Spell, Trap, Counter Trap, Xyz Detach, Chain response.
    ActivateGold,
    /// Crimson glow: Attack monster or Direct Attack.
    AttackRed,
    /// Neutral phase / pass control.
    PhaseNeutral,
}

/// Categorized legal action hint computed by `DuelState::compute_legal_actions`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct LegalActionHint {
    pub highlight: ActionHighlightColor,
    pub label_vi: String,
    pub action: DuelAction,
}

/// Complete per-player state in a Yu-Gi-Oh! Duel.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct DuelPlayerState {
    pub player_index: usize,
    pub name: String,
    pub lp: i32,
    pub main_deck: Vec<String>,
    pub extra_deck: Vec<String>,
    pub hand: Vec<String>,
    pub monster_zones: Vec<Option<DuelMonster>>,
    pub spell_trap_zones: Vec<Option<SetSpellTrap>>,
    pub field_zone: Option<ActiveDuelField>,
    pub graveyard: Vec<String>,
    pub banished: Vec<String>,
    pub normal_summon_used: bool,
}

impl DuelPlayerState {
    pub fn monster_count(&self) -> usize {
        self.monster_zones.iter().filter(|m| m.is_some()).count()
    }

    pub fn field_atk_mod(&self) -> i32 {
        self.field_zone.as_ref().map_or(0, |f| f.atk_bonus)
    }

    pub fn field_def_mod(&self) -> i32 {
        self.field_zone.as_ref().map_or(0, |f| f.def_bonus)
    }
}

/// Structured event log emitted by every Duel action.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub enum DuelEvent {
    PhaseChanged {
        turn: u32,
        active_player: usize,
        phase: DuelPhase,
    },
    CardDrawn {
        player: usize,
        card_id: String,
    },
    Turn1DrawSkipped {
        player: usize,
    },
    MonsterSummoned {
        player: usize,
        zone: usize,
        card_id: String,
        position: MonsterPosition,
        summon_kind: String,
        tributed_zones: Vec<usize>,
    },
    PositionChanged {
        player: usize,
        zone: usize,
        new_position: MonsterPosition,
    },
    FlipEffectTriggered {
        player: usize,
        zone: usize,
        card_id: String,
        summary_vi: String,
    },
    SpellTrapSet {
        player: usize,
        zone: usize,
        card_id: String,
    },
    ChainLinkAdded {
        link_number: u8,
        player: usize,
        card_id: String,
        spell_speed: SpellSpeed,
    },
    ChainResolved(Vec<ChainResolutionEvent>),
    XyzMaterialDetached {
        player: usize,
        zone: usize,
        detached_card_id: String,
    },
    AttackDeclared {
        attacker_player: usize,
        attacker_zone: usize,
        target_zone: Option<usize>,
    },
    ChemistryClash(ChemistryClashEvent),
    BattleDamage {
        victim_player: usize,
        amount: i32,
        piercing: bool,
        reflected: bool,
    },
    MonsterDestroyed {
        player: usize,
        zone: usize,
        card_id: String,
    },
    MonsterBanished {
        player: usize,
        zone: usize,
        card_id: String,
    },
    DuelEnded {
        winner: usize,
        reason: String,
    },
}

/// All player/AI actions supported by the Yu-Gi-Oh! Official-Logic Duel Engine.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub enum DuelAction {
    AdvancePhase,
    /// Normal Summon (FaceUpAttack) or Normal Set (FaceDownDefense). 1/turn; Stars 5-6 need 1 tribute, 7-12 need 2 tributes.
    NormalSummonOrSet {
        card_id: String,
        zone: usize,
        face_down_defense: bool,
        tribute_zones: Vec<usize>,
    },
    /// Change stance of a monster (FaceUpAttack <-> FaceUpDefense, or Flip Summon FaceDownDefense -> FaceUpAttack).
    ChangePosition {
        zone: usize,
    },
    /// Special Summon Fusion Boss from Extra Deck using a Synthesis Spell in hand + material monsters on field/hand.
    FusionSummon {
        extra_card_id: String,
        synthesis_spell_id: String,
        field_material_zones: Vec<usize>,
        hand_material_ids: Vec<String>,
        target_zone: usize,
    },
    /// Special Summon Synchro Monster from Extra Deck using 1 Tuner + >=1 non-Tuner whose stars sum exactly to target stars.
    SynchroSummon {
        extra_card_id: String,
        tuner_zone: usize,
        non_tuner_zones: Vec<usize>,
        target_zone: usize,
    },
    /// Special Summon Xyz Monster from Extra Deck by overlaying 2 same-star monsters on field as `overlay_units`.
    XyzSummon {
        extra_card_id: String,
        material_zones: Vec<usize>,
        target_zone: usize,
    },
    /// Detach 1 overlay unit from a face-up Xyz monster to trigger its Ignition/Quick effect onto Chain.
    ActivateXyzEffect {
        zone: usize,
        target_zone: Option<usize>,
    },
    /// Set a Spell or Trap card face-down into a Spell/Trap zone.
    SetSpellTrap {
        card_id: String,
        zone: usize,
    },
    /// Activate a Spell directly from hand (Normal/QuickPlay/Equip/Field/Continuous).
    ActivateSpellFromHand {
        card_id: String,
        target_player: Option<usize>,
        target_zone: Option<usize>,
    },
    /// Activate a previously Set Spell/Trap in a Spell/Trap zone (enforces same-turn Set rule & Spell Speed).
    ActivateSetSpellTrap {
        zone: usize,
        target_player: Option<usize>,
        target_zone: Option<usize>,
    },
    /// Pass chain priority. When both players pass (or opponent has no legal response), resolves the Chain LIFO.
    PassChain,
    /// Safety anti-softlock timeout resolution of the active Chain Stack.
    ResolveChainTimeout,
    /// Declare an attack in BattlePhase (`target_zone = None` for Direct Attack).
    DeclareAttack {
        attacker_zone: usize,
        target_zone: Option<usize>,
    },
    Surrender,
}

/// Typed anti-cheat and official rules validation errors (zero panics).
#[derive(Debug, Clone, PartialEq, Eq, Error, Serialize, Deserialize)]
pub enum DuelError {
    #[error("Duel has already ended")]
    DuelEnded,
    #[error("Invalid player index {0}")]
    InvalidPlayer(usize),
    #[error("It is not player {0}'s turn or chain priority")]
    NotYourPriority(usize),
    #[error("Action not allowed in phase {0:?}")]
    WrongPhase(DuelPhase),
    #[error("Cannot enter Battle Phase on Turn 1")]
    Turn1NoBattlePhase,
    #[error("Cannot perform main-phase actions while a Chain is actively building")]
    ChainInProgress,
    #[error("No active Chain to pass or resolve")]
    NoActiveChain,
    #[error("Unknown card '{0}'")]
    UnknownCard(String),
    #[error("Card '{0}' is not in hand")]
    CardNotInHand(String),
    #[error("Card '{0}' is not in Extra Deck")]
    CardNotInExtraDeck(String),
    #[error("Invalid card subtype for action")]
    InvalidCardSubtype,
    #[error("Invalid zone index {0}")]
    InvalidZone(usize),
    #[error("Zone {0} is already occupied")]
    ZoneOccupied(usize),
    #[error("Zone {0} is empty")]
    ZoneEmpty(usize),
    #[error("Normal Summon / Set already used this turn")]
    NormalSummonAlreadyUsed,
    #[error("Invalid tribute count for {stars}-star monster: required {required}, provided {provided}")]
    InvalidTributeCount {
        stars: u8,
        required: usize,
        provided: usize,
    },
    #[error("Cannot change position (summoned this turn, already changed, or already attacked)")]
    PositionChangeForbidden,
    #[error("Cannot activate Set Trap or Quick-Play Spell on the same turn it was Set")]
    SameTurnSetRestriction,
    #[error("Spell Speed {attempted:?} cannot chain to Spell Speed {required:?}")]
    InsufficientSpellSpeed {
        attempted: SpellSpeed,
        required: SpellSpeed,
    },
    #[error("Chain link limit ({MAX_CHAIN_LINKS}) reached")]
    ChainLimitReached,
    #[error("Fusion materials incomplete: missing {missing:?}")]
    FusionMaterialsMissing { missing: Vec<String> },
    #[error("Synchro requirements failed: {0}")]
    SynchroRequirementFailed(String),
    #[error("Xyz overlay requirements failed: {0}")]
    XyzRequirementFailed(String),
    #[error("Xyz monster has no overlay units remaining to detach")]
    NoOverlayUnits,
    #[error("Monster in zone {0} cannot attack (must be Face-Up Attack, not stunned, not already attacked)")]
    MonsterCannotAttack(usize),
    #[error("Cannot Direct Attack while opponent controls monsters")]
    DirectAttackBlocked,
    #[error("Invalid deck size: got {actual}, expected {min}..={max}")]
    InvalidDeckSize {
        actual: usize,
        min: usize,
        max: usize,
    },
    #[error("Extra Deck exceeds limit of {max} cards (got {actual})")]
    ExtraDeckTooLarge { actual: usize, max: usize },
}

/// Complete authoritative Yu-Gi-Oh! Official-Logic Duel State.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct DuelState {
    pub duel_id: u64,
    pub mode: DuelMode,
    pub turn: u32,
    pub active_player: usize,
    pub phase: DuelPhase,
    pub auto_skip_empty_phases: bool,
    pub players: [DuelPlayerState; 2],
    /// LIFO Chain Stack (`CL1` at index 0, `CLn` at back).
    pub chain_stack: Vec<ChainLink>,
    /// Player currently prompted to add a Chain Link or PassChain.
    pub chain_priority_player: Option<usize>,
    /// Consecutive `PassChain` calls; when >= 2, Chain resolves immediately LIFO.
    pub chain_consecutive_passes: u8,
    pub entered_battle_this_turn: bool,
    pub winner: Option<usize>,
    pub next_instance_id: u64,
    pub rng: crate::rng::DeterministicRng,
}

/// Result returned by `DuelState::apply_action`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct DuelActionOutcome {
    pub events: Vec<DuelEvent>,
    pub chain_resolutions: Vec<ChainResolutionEvent>,
    pub chemistry_clashes: Vec<ChemistryClashEvent>,
    pub winner: Option<usize>,
}
