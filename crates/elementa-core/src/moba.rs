//! Deterministic MOBA 2.5D simulation math:
//! - 12 Elemental Champions (matching `HEROES_CATALOG` plus custom Hero Forge blueprints)
//! - 11 Chemical Items (boots, physical, magic, defense)
//! - Deterministic 2D circle/segment projectile collisions & damage/armor/true-damage math
//! - Inter-hero chemical reaction triggers (e.g., Na + H2O, Al + Fe, Cl + Ag, U fission)
//! - 3v3 & 5v5 lane, tower, minion wave, jungle camp, and Elemental Dragon boss state
//! - `validate_hero_forge_blueprint`: strict Rust stat-bounds & safety validator for AI-generated heroes

use crate::elements::element_by_symbol;
use crate::reactions::resolve_reaction_trigger;
use crate::synergy::{
    validate_skill_loadout, CompiledSkillLoadout, SkillDelivery, SkillPrimitive, SkillSlot,
};
use serde::{Deserialize, Serialize};
use std::sync::OnceLock;
use thiserror::Error;

/// Maximum hero level in Pro MOBA 2.5D.
pub const MAX_HERO_LEVEL: u8 = 15;
/// Minion wave spawn cadence (seconds).
pub const MINION_WAVE_INTERVAL_SECS: f32 = 30.0;
/// Last-hit gold bonus multiplier (+35%).
pub const LAST_HIT_BONUS_PCT: f32 = 0.35;
/// Tower escalating hero damage step (+25% per consecutive shot, max 5 stacks = +125%).
pub const TOWER_ESCALATION_STEP: f32 = 0.25;
pub const TOWER_MAX_ESCALATION_STACKS: u8 = 5;

/// Full CC Timers tracked on every Hero (Stun, Petrify, Slow, Silence, Knockback, Corrosion).
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct CcTimers {
    pub stun: f32,
    pub petrify: f32,
    pub slow: f32,
    pub slow_pct: f32,
    pub silence: f32,
    pub knockback: f32,
    pub corrosion: f32,
    pub corrosion_armor_shred: f32,
}

impl CcTimers {
    pub fn tick(&mut self, dt: f32) {
        self.stun = (self.stun - dt).max(0.0);
        self.petrify = (self.petrify - dt).max(0.0);
        self.slow = (self.slow - dt).max(0.0);
        if self.slow <= 0.0 {
            self.slow_pct = 0.0;
        }
        self.silence = (self.silence - dt).max(0.0);
        self.knockback = (self.knockback - dt).max(0.0);
        self.corrosion = (self.corrosion - dt).max(0.0);
        if self.corrosion <= 0.0 {
            self.corrosion_armor_shred = 0.0;
        }
    }

    pub fn clear_all(&mut self) {
        *self = Self::default();
    }

    pub fn is_immobilized(&self) -> bool {
        self.stun > 0.0 || self.petrify > 0.0 || self.knockback > 0.0
    }

    pub fn is_cast_blocked(&self) -> bool {
        self.stun > 0.0 || self.petrify > 0.0 || self.silence > 0.0
    }
}

/// Active Jungle or Epic Boss buff on a Champion.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum JungleBuffKind {
    /// +20% Cooldown Reduction + bonus mana regeneration.
    CatalystBuff,
    /// Applies burn DoT + slow on hits.
    FusionHeatBuff,
    /// Team-wide +15% AD/AP & spawns Super Minions in all lanes.
    PlasmaDragonBuff,
}

/// Timed active buff instance on a Champion.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct ActiveBuff {
    pub kind: JungleBuffKind,
    pub remaining_secs: f32,
}

/// 5 Classic MOBA Summoner Spells (D/F slots).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum SummonerSpell {
    Flash,
    Heal,
    Cleanse,
    Smite,
    Ignite,
}

impl SummonerSpell {
    pub const fn index(self) -> usize {
        match self {
            Self::Flash => 0,
            Self::Heal => 1,
            Self::Cleanse => 2,
            Self::Smite => 3,
            Self::Ignite => 4,
        }
    }

    pub const fn cooldown_secs(self) -> f32 {
        match self {
            Self::Flash => 180.0,
            Self::Heal => 120.0,
            Self::Cleanse => 120.0,
            Self::Smite => 45.0,
            Self::Ignite => 110.0,
        }
    }
}

/// Tower Aggro visual & targeting state.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub enum TowerAggroState {
    #[default]
    Safe,
    TargetingMinion(u64),
    TargetingPlayer(String),
}

/// Bush / Fog-of-War stealth zone on the Periodic Rift map.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct BushZone {
    pub id: String,
    pub center: Vec2,
    pub radius: f32,
}

/// Floating gold popup event emitted on minion last-hit (+35% bonus) or objective kill.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct GoldPopupEvent {
    pub hero_id: String,
    pub amount: u32,
    pub is_last_hit_bonus: bool,
    pub pos: Vec2,
    pub label: String,
}

/// Emitted whenever a turret fires a shot (tracking escalating damage stacks).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct TowerShotEvent {
    pub tower_id: String,
    pub target_id: String,
    pub target_is_hero: bool,
    pub damage: f32,
    pub escalation_stacks: u8,
    pub aggro_state: TowerAggroState,
}

/// Result of casting a Summoner Spell.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct SummonerCastResult {
    pub spell: SummonerSpell,
    pub hero_id: String,
    pub summary_vi: String,
    pub damage_dealt: f32,
    pub heal_amount: f32,
    pub new_pos: Vec2,
}

/// Result of casting a Card-Forged Q/W/E/R skill inside MOBA 2.5D.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct ForgedSkillCastResult {
    pub hero_id: String,
    pub slot: SkillSlot,
    pub card_id: String,
    pub skill_name_vi: String,
    pub projectile_id: Option<u64>,
    pub instant_damage_total: f32,
    pub shield_granted: f32,
    pub heal_granted: f32,
    pub reactions: Vec<MobaReactionEvent>,
    pub tower_aggro_swapped: bool,
}

/// Combined structured events returned by `MobaMatchState::step_moba_match`.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct MobaStepResult {
    pub reactions: Vec<MobaReactionEvent>,
    pub tower_shots: Vec<TowerShotEvent>,
    pub gold_popups: Vec<GoldPopupEvent>,
    pub wave_spawned: bool,
}

/// Tier classification for branching Chemical Items (Tier 1 -> Tier 2 -> Tier 3).
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
pub enum ItemTier {
    Tier1Basic = 1,
    Tier2Component = 2,
    Tier3Legendary = 3,
}

/// Branching Chemical Item tree definition (supports recipe combine discounts & Quick-Buy).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct BranchingItemDef {
    pub id: &'static str,
    pub name_vi: &'static str,
    pub formula: &'static str,
    pub tier: ItemTier,
    pub total_cost: u32,
    pub recipe_ids: Vec<&'static str>,
    pub bonus_hp: f32,
    pub bonus_mana: f32,
    pub bonus_ad: f32,
    pub bonus_ap: f32,
    pub bonus_armor: f32,
    pub bonus_mr: f32,
    pub bonus_move_speed: f32,
    pub armor_pen_pct: f32,
}

/// 1-Tap Quick-Buy suggestion computed from hero's current gold and owned recipe components.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct QuickBuyOption {
    pub item_id: &'static str,
    pub name_vi: &'static str,
    pub tier: ItemTier,
    pub effective_cost: u32,
    pub affordable: bool,
    pub upgrades_owned_components: usize,
}

static BRANCHING_ITEMS_DB: OnceLock<Vec<BranchingItemDef>> = OnceLock::new();

/// Complete 18-item Tier 1 -> Tier 2 -> Tier 3 Branching Chemical Item catalog.
pub fn branching_items_catalog() -> &'static [BranchingItemDef] {
    BRANCHING_ITEMS_DB.get_or_init(|| {
        vec![
            // Tier 1 Basic Ingredients (6)
            BranchingItemDef { id: "t1_al_powder", name_vi: "Bột Nhôm Nguyên Chất", formula: "Al(s)", tier: ItemTier::Tier1Basic, total_cost: 350, recipe_ids: vec![], bonus_hp: 0.0, bonus_mana: 0.0, bonus_ad: 12.0, bonus_ap: 0.0, bonus_armor: 0.0, bonus_mr: 0.0, bonus_move_speed: 0.0, armor_pen_pct: 0.0 },
            BranchingItemDef { id: "t1_hematite_ore", name_vi: "Quặng Hematit Sắt", formula: "Fe2O3", tier: ItemTier::Tier1Basic, total_cost: 400, recipe_ids: vec![], bonus_hp: 90.0, bonus_mana: 0.0, bonus_ad: 6.0, bonus_ap: 0.0, bonus_armor: 8.0, bonus_mr: 0.0, bonus_move_speed: 0.0, armor_pen_pct: 0.0 },
            BranchingItemDef { id: "t1_electrolyte_drop", name_vi: "Giọt Điện Giải NaCl", formula: "NaCl(aq)", tier: ItemTier::Tier1Basic, total_cost: 350, recipe_ids: vec![], bonus_hp: 0.0, bonus_mana: 140.0, bonus_ad: 0.0, bonus_ap: 14.0, bonus_armor: 0.0, bonus_mr: 0.0, bonus_move_speed: 0.0, armor_pen_pct: 0.0 },
            BranchingItemDef { id: "t1_pt_grain", name_vi: "Hạt Xúc Tác Bạch Kim", formula: "Pt", tier: ItemTier::Tier1Basic, total_cost: 450, recipe_ids: vec![], bonus_hp: 0.0, bonus_mana: 100.0, bonus_ad: 0.0, bonus_ap: 18.0, bonus_armor: 0.0, bonus_mr: 6.0, bonus_move_speed: 0.0, armor_pen_pct: 0.0 },
            BranchingItemDef { id: "t1_bauxite_shard", name_vi: "Mảnh Quặng Bauxit", formula: "Al2O3", tier: ItemTier::Tier1Basic, total_cost: 350, recipe_ids: vec![], bonus_hp: 110.0, bonus_mana: 0.0, bonus_ad: 0.0, bonus_ap: 0.0, bonus_armor: 14.0, bonus_mr: 0.0, bonus_move_speed: 0.0, armor_pen_pct: 0.0 },
            BranchingItemDef { id: "t1_argon_vial", name_vi: "Ống Khí Hiếm Argon", formula: "Ar(g)", tier: ItemTier::Tier1Basic, total_cost: 400, recipe_ids: vec![], bonus_hp: 80.0, bonus_mana: 0.0, bonus_ad: 0.0, bonus_ap: 0.0, bonus_armor: 0.0, bonus_mr: 18.0, bonus_move_speed: 15.0, armor_pen_pct: 0.0 },
            // Tier 2 Intermediate Compounds (6)
            BranchingItemDef { id: "t2_thermite_core", name_vi: "Lõi Nhiệt Nhôm Sơ Cấp", formula: "2Al+Fe2O3", tier: ItemTier::Tier2Component, total_cost: 1200, recipe_ids: vec!["t1_al_powder", "t1_hematite_ore"], bonus_hp: 140.0, bonus_mana: 0.0, bonus_ad: 34.0, bonus_ap: 0.0, bonus_armor: 12.0, bonus_mr: 0.0, bonus_move_speed: 0.0, armor_pen_pct: 0.12 },
            BranchingItemDef { id: "t2_galvanic_coil", name_vi: "Cuộn Dây Điện Hóa", formula: "Cu/Zn", tier: ItemTier::Tier2Component, total_cost: 1150, recipe_ids: vec!["t1_al_powder", "t1_electrolyte_drop"], bonus_hp: 0.0, bonus_mana: 180.0, bonus_ad: 28.0, bonus_ap: 18.0, bonus_armor: 0.0, bonus_mr: 0.0, bonus_move_speed: 20.0, armor_pen_pct: 0.08 },
            BranchingItemDef { id: "t2_catalyst_reactor", name_vi: "Bầu Xúc Tác Pt-Ion", formula: "Pt/NaCl", tier: ItemTier::Tier2Component, total_cost: 1250, recipe_ids: vec!["t1_electrolyte_drop", "t1_pt_grain"], bonus_hp: 0.0, bonus_mana: 300.0, bonus_ad: 0.0, bonus_ap: 45.0, bonus_armor: 0.0, bonus_mr: 12.0, bonus_move_speed: 0.0, armor_pen_pct: 0.0 },
            BranchingItemDef { id: "t2_ozone_condenser", name_vi: "Bộ Ngưng Tụ Ozon", formula: "O3/Ar", tier: ItemTier::Tier2Component, total_cost: 1300, recipe_ids: vec!["t1_pt_grain", "t1_argon_vial"], bonus_hp: 100.0, bonus_mana: 160.0, bonus_ad: 0.0, bonus_ap: 42.0, bonus_armor: 0.0, bonus_mr: 24.0, bonus_move_speed: 20.0, armor_pen_pct: 0.0 },
            BranchingItemDef { id: "t2_passivation_plate", name_vi: "Tấm Giáp Thụ Động", formula: "Al2O3/Ar", tier: ItemTier::Tier2Component, total_cost: 1200, recipe_ids: vec!["t1_bauxite_shard", "t1_argon_vial"], bonus_hp: 250.0, bonus_mana: 0.0, bonus_ad: 0.0, bonus_ap: 0.0, bonus_armor: 32.0, bonus_mr: 26.0, bonus_move_speed: 20.0, armor_pen_pct: 0.0 },
            BranchingItemDef { id: "t2_magnetite_shell", name_vi: "Vỏ Sắt Từ Magnetit", formula: "Fe3O4", tier: ItemTier::Tier2Component, total_cost: 1250, recipe_ids: vec!["t1_hematite_ore", "t1_bauxite_shard"], bonus_hp: 280.0, bonus_mana: 0.0, bonus_ad: 14.0, bonus_ap: 0.0, bonus_armor: 36.0, bonus_mr: 10.0, bonus_move_speed: 0.0, armor_pen_pct: 0.0 },
            // Tier 3 Legendary Finished Artifacts (6)
            BranchingItemDef { id: "t3_thermite_executioner", name_vi: "Đại Đao Nhiệt Nhôm 2500°C", formula: "2Al+Fe2O3->Al2O3+2Fe", tier: ItemTier::Tier3Legendary, total_cost: 2800, recipe_ids: vec!["t2_thermite_core", "t1_al_powder"], bonus_hp: 220.0, bonus_mana: 0.0, bonus_ad: 74.0, bonus_ap: 0.0, bonus_armor: 18.0, bonus_mr: 0.0, bonus_move_speed: 15.0, armor_pen_pct: 0.30 },
            BranchingItemDef { id: "t3_arc_superconductor", name_vi: "Cung Siêu Dẫn YBCO", formula: "YBa2Cu3O7", tier: ItemTier::Tier3Legendary, total_cost: 2700, recipe_ids: vec!["t2_galvanic_coil", "t1_argon_vial"], bonus_hp: 150.0, bonus_mana: 260.0, bonus_ad: 64.0, bonus_ap: 25.0, bonus_armor: 0.0, bonus_mr: 22.0, bonus_move_speed: 45.0, armor_pen_pct: 0.18 },
            BranchingItemDef { id: "t3_quantum_ozone_scepter", name_vi: "Trượng Ozon Lượng Tử", formula: "O3 + Pt", tier: ItemTier::Tier3Legendary, total_cost: 2950, recipe_ids: vec!["t2_catalyst_reactor", "t1_pt_grain"], bonus_hp: 0.0, bonus_mana: 520.0, bonus_ad: 0.0, bonus_ap: 98.0, bonus_armor: 0.0, bonus_mr: 24.0, bonus_move_speed: 15.0, armor_pen_pct: 0.0 },
            BranchingItemDef { id: "t3_cryo_noble_crown", name_vi: "Vương Miện Heli Siêu Hàn", formula: "He(4K) + O3", tier: ItemTier::Tier3Legendary, total_cost: 2850, recipe_ids: vec!["t2_ozone_condenser", "t1_bauxite_shard"], bonus_hp: 300.0, bonus_mana: 320.0, bonus_ad: 0.0, bonus_ap: 78.0, bonus_armor: 25.0, bonus_mr: 45.0, bonus_move_speed: 35.0, armor_pen_pct: 0.0 },
            BranchingItemDef { id: "t3_stainless_citadel", name_vi: "Pháo Đài Inox Bất Hoại", formula: "Fe-Cr-Ni-Al2O3", tier: ItemTier::Tier3Legendary, total_cost: 2750, recipe_ids: vec!["t2_passivation_plate", "t1_hematite_ore"], bonus_hp: 560.0, bonus_mana: 0.0, bonus_ad: 12.0, bonus_ap: 0.0, bonus_armor: 68.0, bonus_mr: 52.0, bonus_move_speed: 30.0, armor_pen_pct: 0.0 },
            BranchingItemDef { id: "t3_barium_aegis_fortress", name_vi: "Chiến Giáp Kết Tủa BaSO4", formula: "BaSO4 + Fe3O4", tier: ItemTier::Tier3Legendary, total_cost: 2800, recipe_ids: vec!["t2_magnetite_shell", "t1_argon_vial"], bonus_hp: 620.0, bonus_mana: 0.0, bonus_ad: 24.0, bonus_ap: 0.0, bonus_armor: 72.0, bonus_mr: 40.0, bonus_move_speed: 20.0, armor_pen_pct: 0.0 },
        ]
    })
}

/// Cumulative XP required to reach Champion Level (`1..=15`).
pub fn hero_xp_for_level(level: u8) -> u32 {
    let l = u32::from(level.clamp(1, MAX_HERO_LEVEL));
    if l <= 1 {
        0
    } else {
        (l - 1) * (l - 1) * 120 + (l - 1) * 180
    }
}

/// MOBA map mode (3v3 compact Periodic Rift or 5v5 full 3-lane Periodic Rift).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum MobaMode {
    ThreeVsThree,
    FiveVsFive,
}

/// Team allegiance.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum Team {
    Blue,
    Red,
}

impl Team {
    pub fn enemy(self) -> Self {
        match self {
            Self::Blue => Self::Red,
            Self::Red => Self::Blue,
        }
    }
}

/// MOBA lane identifiers.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum Lane {
    Top,
    Mid,
    Bot,
}

/// Champion archetype role.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum HeroRole {
    Tank,
    Fighter,
    Mage,
    Marksman,
    Assassin,
    Support,
}

/// Damage type for MOBA mitigation math.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum DamageKind {
    Physical,
    ChemicalMagic,
    /// Unmitigated by armor or magic resist (Radioactive / Thermite / Tower execute).
    True,
}

/// 2D floating-point position on the 2400x2400 Periodic Rift map.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct Vec2 {
    pub x: f32,
    pub y: f32,
}

impl Vec2 {
    pub const fn new(x: f32, y: f32) -> Self {
        Self { x, y }
    }

    pub fn distance_to(self, other: Self) -> f32 {
        let dx = self.x - other.x;
        let dy = self.y - other.y;
        (dx * dx + dy * dy).sqrt()
    }

    pub fn distance_sq(self, other: Self) -> f32 {
        let dx = self.x - other.x;
        let dy = self.y - other.y;
        dx * dx + dy * dy
    }

    pub fn normalized(self) -> Self {
        let len = (self.x * self.x + self.y * self.y).sqrt();
        if len <= 1e-6 {
            Self::new(0.0, 0.0)
        } else {
            Self::new(self.x / len, self.y / len)
        }
    }
}

/// Skill specification for a MOBA Elemental Champion.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct HeroSkill {
    pub slot: &'static str,
    pub name_vi: &'static str,
    pub cooldown_secs: f32,
    pub mana_cost: f32,
    pub base_damage: f32,
    pub range: f32,
    pub radius: f32,
    pub damage_kind: DamageKind,
    pub chemical_tag: &'static str,
}

/// Static Champion definition.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct MobaHeroDef {
    pub id: &'static str,
    pub symbol: &'static str,
    pub name_vi: &'static str,
    pub name_en: &'static str,
    pub role: HeroRole,
    pub max_hp: f32,
    pub max_mana: f32,
    pub attack_damage: f32,
    pub ability_power: f32,
    pub armor: f32,
    pub magic_resist: f32,
    pub move_speed: f32,
    pub attack_range: f32,
    pub skills: Vec<HeroSkill>,
}

/// Static Chemical Item definition.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct MobaItemDef {
    pub id: &'static str,
    pub name_vi: &'static str,
    pub formula: &'static str,
    pub cost: u32,
    pub bonus_hp: f32,
    pub bonus_mana: f32,
    pub bonus_ad: f32,
    pub bonus_ap: f32,
    pub bonus_armor: f32,
    pub bonus_mr: f32,
    pub bonus_move_speed: f32,
    pub armor_pen_pct: f32,
}

static HEROES_DB: OnceLock<Vec<MobaHeroDef>> = OnceLock::new();
static ITEMS_DB: OnceLock<Vec<MobaItemDef>> = OnceLock::new();

/// Return the 12 core MOBA Elemental Champions.
pub fn moba_heroes_catalog() -> &'static [MobaHeroDef] {
    HEROES_DB.get_or_init(|| {
        let mk_skills = |sym: &'static str, dmg_kind: DamageKind, base_q: f32, base_r: f32| {
            vec![
                HeroSkill { slot: "Q", name_vi: "Kỹ năng Q", cooldown_secs: 6.5, mana_cost: 45.0, base_damage: base_q, range: 600.0, radius: 95.0, damage_kind: dmg_kind, chemical_tag: sym },
                HeroSkill { slot: "W", name_vi: "Kỹ năng W", cooldown_secs: 10.0, mana_cost: 55.0, base_damage: base_q * 0.75, range: 320.0, radius: 220.0, damage_kind: dmg_kind, chemical_tag: sym },
                HeroSkill { slot: "E", name_vi: "Kỹ năng E", cooldown_secs: 11.0, mana_cost: 50.0, base_damage: base_q * 0.85, range: 460.0, radius: 110.0, damage_kind: dmg_kind, chemical_tag: sym },
                HeroSkill { slot: "R", name_vi: "Chiêu Cuối R", cooldown_secs: 60.0, mana_cost: 100.0, base_damage: base_r, range: 720.0, radius: 260.0, damage_kind: dmg_kind, chemical_tag: sym },
            ]
        };
        vec![
            MobaHeroDef { id: "hero_na_brawler", symbol: "Na", name_vi: "Natri — Hiệp Sĩ Kiềm Tác", name_en: "Sodium Vanguard", role: HeroRole::Tank, max_hp: 850.0, max_mana: 320.0, attack_damage: 58.0, ability_power: 0.0, armor: 38.0, magic_resist: 32.0, move_speed: 345.0, attack_range: 130.0, skills: mk_skills("Na", DamageKind::ChemicalMagic, 80.0, 210.0) },
            MobaHeroDef { id: "hero_fe_warden", symbol: "Fe", name_vi: "Sắt — Giám Ngục Kim Loại", name_en: "Iron Juggernaut", role: HeroRole::Fighter, max_hp: 840.0, max_mana: 280.0, attack_damage: 62.0, ability_power: 0.0, armor: 40.0, magic_resist: 32.0, move_speed: 340.0, attack_range: 140.0, skills: mk_skills("Fe", DamageKind::Physical, 85.0, 220.0) },
            MobaHeroDef { id: "hero_cl_toxic", symbol: "Cl", name_vi: "Clo — Thích Khách Halogen", name_en: "Chlorine Alchemist", role: HeroRole::Mage, max_hp: 620.0, max_mana: 440.0, attack_damage: 48.0, ability_power: 42.0, armor: 24.0, magic_resist: 34.0, move_speed: 335.0, attack_range: 520.0, skills: mk_skills("Cl", DamageKind::ChemicalMagic, 95.0, 245.0) },
            MobaHeroDef { id: "hero_cu_striker", symbol: "Cu", name_vi: "Đồng — Xạ Thủ Dẫn Điện", name_en: "Copper Arc Striker", role: HeroRole::Marksman, max_hp: 600.0, max_mana: 340.0, attack_damage: 66.0, ability_power: 10.0, armor: 26.0, magic_resist: 28.0, move_speed: 335.0, attack_range: 560.0, skills: mk_skills("Cu", DamageKind::Physical, 82.0, 215.0) },
            MobaHeroDef { id: "hero_al_vanguard", symbol: "Al", name_vi: "Nhôm — Tiên Phong Lưỡng Tính", name_en: "Aluminium Vanguard", role: HeroRole::Tank, max_hp: 880.0, max_mana: 310.0, attack_damage: 56.0, ability_power: 15.0, armor: 42.0, magic_resist: 36.0, move_speed: 340.0, attack_range: 135.0, skills: mk_skills("Al", DamageKind::Physical, 78.0, 230.0) },
            MobaHeroDef { id: "hero_o_arsonist", symbol: "O", name_vi: "Oxi — Pháp Sư Thiêu Đốt", name_en: "Oxygen Pyromancer", role: HeroRole::Mage, max_hp: 610.0, max_mana: 460.0, attack_damage: 45.0, ability_power: 46.0, armor: 22.0, magic_resist: 34.0, move_speed: 340.0, attack_range: 540.0, skills: mk_skills("O", DamageKind::ChemicalMagic, 96.0, 250.0) },
            MobaHeroDef { id: "hero_h_scout", symbol: "H", name_vi: "Hiđro — Trinh Sát Siêu Nhẹ", name_en: "Hydrogen Volt Scout", role: HeroRole::Assassin, max_hp: 590.0, max_mana: 350.0, attack_damage: 64.0, ability_power: 20.0, armor: 24.0, magic_resist: 28.0, move_speed: 365.0, attack_range: 480.0, skills: mk_skills("H", DamageKind::ChemicalMagic, 90.0, 235.0) },
            MobaHeroDef { id: "hero_ba_titan", symbol: "Ba", name_vi: "Bari — Khổng Lồ Kết Tủa", name_en: "Barium Precipitate Titan", role: HeroRole::Tank, max_hp: 910.0, max_mana: 330.0, attack_damage: 54.0, ability_power: 20.0, armor: 44.0, magic_resist: 38.0, move_speed: 330.0, attack_range: 140.0, skills: mk_skills("Ba", DamageKind::ChemicalMagic, 75.0, 200.0) },
            MobaHeroDef { id: "hero_c_mage", symbol: "C", name_vi: "Carbon — Nhà Giả Kim Hữu Cơ", name_en: "Carbon Allotrope Weaver", role: HeroRole::Mage, max_hp: 660.0, max_mana: 430.0, attack_damage: 50.0, ability_power: 44.0, armor: 30.0, magic_resist: 32.0, move_speed: 338.0, attack_range: 520.0, skills: mk_skills("C", DamageKind::ChemicalMagic, 88.0, 240.0) },
            MobaHeroDef { id: "hero_s_assassin", symbol: "S", name_vi: "Lưu Huỳnh — Sát Thủ Hoàng Trầm", name_en: "Sulfur Oleum Blade", role: HeroRole::Assassin, max_hp: 615.0, max_mana: 340.0, attack_damage: 68.0, ability_power: 25.0, armor: 26.0, magic_resist: 30.0, move_speed: 355.0, attack_range: 150.0, skills: mk_skills("S", DamageKind::True, 84.0, 230.0) },
            MobaHeroDef { id: "hero_ca_tank", symbol: "Ca", name_vi: "Canxi — Vệ Binh Vôi Sống", name_en: "Calcium Limestone Warden", role: HeroRole::Tank, max_hp: 890.0, max_mana: 300.0, attack_damage: 57.0, ability_power: 10.0, armor: 45.0, magic_resist: 34.0, move_speed: 332.0, attack_range: 135.0, skills: mk_skills("Ca", DamageKind::Physical, 76.0, 205.0) },
            MobaHeroDef { id: "hero_n_marksman", symbol: "N", name_vi: "Nitơ — Xạ Thủ Khí Trơ", name_en: "Nitrogen Cryo Sniper", role: HeroRole::Marksman, max_hp: 595.0, max_mana: 360.0, attack_damage: 67.0, ability_power: 15.0, armor: 25.0, magic_resist: 30.0, move_speed: 340.0, attack_range: 580.0, skills: mk_skills("N", DamageKind::Physical, 84.0, 225.0) },
        ]
    })
}

/// Return the 11 MOBA Chemical Items catalog.
pub fn moba_items_catalog() -> &'static [MobaItemDef] {
    ITEMS_DB.get_or_init(|| {
        vec![
            MobaItemDef { id: "item_bauxite_boots", name_vi: "Giày Bauxit Siêu Bền", formula: "Al2O3.2H2O", cost: 850, bonus_hp: 0.0, bonus_mana: 0.0, bonus_ad: 0.0, bonus_ap: 0.0, bonus_armor: 15.0, bonus_mr: 25.0, bonus_move_speed: 45.0, armor_pen_pct: 0.0 },
            MobaItemDef { id: "item_light_gas_shoes", name_vi: "Hài Khí Hiếm Tinh Khiết", formula: "He/Ne", cost: 950, bonus_hp: 0.0, bonus_mana: 0.0, bonus_ad: 0.0, bonus_ap: 0.0, bonus_armor: 0.0, bonus_mr: 0.0, bonus_move_speed: 60.0, armor_pen_pct: 0.0 },
            MobaItemDef { id: "item_alkaline_gauntlet", name_vi: "Găng Tay Kiềm Hóa Na+", formula: "NaOH", cost: 2100, bonus_hp: 250.0, bonus_mana: 0.0, bonus_ad: 40.0, bonus_ap: 0.0, bonus_armor: 0.0, bonus_mr: 0.0, bonus_move_speed: 0.0, armor_pen_pct: 0.15 },
            MobaItemDef { id: "item_copper_crystal_bow", name_vi: "Cung Tinh Thể Đồng Đỏ", formula: "Cu(fcc)", cost: 2500, bonus_hp: 0.0, bonus_mana: 0.0, bonus_ad: 55.0, bonus_ap: 0.0, bonus_armor: 0.0, bonus_mr: 0.0, bonus_move_speed: 15.0, armor_pen_pct: 0.0 },
            MobaItemDef { id: "item_thermite_blade", name_vi: "Thanh Kiếm Nhiệt Nhôm", formula: "2Al+Fe2O3", cost: 2800, bonus_hp: 0.0, bonus_mana: 0.0, bonus_ad: 65.0, bonus_ap: 0.0, bonus_armor: 0.0, bonus_mr: 0.0, bonus_move_speed: 0.0, armor_pen_pct: 0.25 },
            MobaItemDef { id: "item_electrolyte_solution", name_vi: "Bình Dung Dịch Điện Phân", formula: "NaCl(aq)", cost: 1400, bonus_hp: 0.0, bonus_mana: 300.0, bonus_ad: 0.0, bonus_ap: 35.0, bonus_armor: 0.0, bonus_mr: 0.0, bonus_move_speed: 0.0, armor_pen_pct: 0.0 },
            MobaItemDef { id: "item_platinum_catalyst", name_vi: "Lõi Xúc Tác Bạch Kim Pt", formula: "Pt(s)", cost: 2400, bonus_hp: 0.0, bonus_mana: 400.0, bonus_ad: 0.0, bonus_ap: 60.0, bonus_armor: 0.0, bonus_mr: 0.0, bonus_move_speed: 0.0, armor_pen_pct: 0.0 },
            MobaItemDef { id: "item_super_ozone_staff", name_vi: "Vương Trượng Ozon O3", formula: "O3(g)", cost: 3000, bonus_hp: 0.0, bonus_mana: 0.0, bonus_ad: 0.0, bonus_ap: 85.0, bonus_armor: 0.0, bonus_mr: 20.0, bonus_move_speed: 0.0, armor_pen_pct: 0.0 },
            MobaItemDef { id: "item_passivation_foil", name_vi: "Màng Oxit Thụ Động Al2O3", formula: "Al2O3", cost: 1900, bonus_hp: 300.0, bonus_mana: 0.0, bonus_ad: 0.0, bonus_ap: 0.0, bonus_armor: 45.0, bonus_mr: 0.0, bonus_move_speed: 0.0, armor_pen_pct: 0.0 },
            MobaItemDef { id: "item_rust_armor", name_vi: "Giáp Gỉ Sét Từ Tính Fe3O4", formula: "Fe3O4", cost: 2400, bonus_hp: 400.0, bonus_mana: 0.0, bonus_ad: 0.0, bonus_ap: 0.0, bonus_armor: 60.0, bonus_mr: 25.0, bonus_move_speed: 0.0, armor_pen_pct: 0.0 },
            MobaItemDef { id: "item_barium_sulfate_fortress", name_vi: "Khiên Kết Tủa Bari BaSO4", formula: "BaSO4", cost: 2700, bonus_hp: 450.0, bonus_mana: 0.0, bonus_ad: 0.0, bonus_ap: 0.0, bonus_armor: 50.0, bonus_mr: 50.0, bonus_move_speed: 0.0, armor_pen_pct: 0.0 },
        ]
    })
}

/// Live hero instance inside a MOBA match.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct HeroEntity {
    pub id: String,
    pub hero_def_id: String,
    pub symbol: String,
    pub team: Team,
    pub pos: Vec2,
    pub radius: f32,
    pub level: u8,
    pub hp: f32,
    pub max_hp: f32,
    pub shield: f32,
    pub mana: f32,
    pub max_mana: f32,
    pub ad: f32,
    pub ap: f32,
    pub armor: f32,
    pub magic_resist: f32,
    pub armor_pen_pct: f32,
    pub move_speed: f32,
    pub gold: u32,
    pub kills: u16,
    pub deaths: u16,
    pub assists: u16,
    pub alive: bool,
    pub respawn_timer: f32,
    pub stun_timer: f32,
    pub elemental_status: Option<String>,
    pub items: Vec<String>,
    // ==================== v4.5 Pro MOBA 2.5D Additive Fields ====================
    #[serde(default)]
    pub xp: u32,
    #[serde(default)]
    pub cc: CcTimers,
    #[serde(default)]
    pub buffs: Vec<ActiveBuff>,
    #[serde(default)]
    pub in_bush: bool,
    #[serde(default)]
    pub stealthed: bool,
    #[serde(default)]
    pub stealth_break_timer: f32,
    #[serde(default)]
    pub summoner_cooldowns: [f32; 5],
    #[serde(default)]
    pub skill_cooldowns: [f32; 4],
    #[serde(default)]
    pub ignite_dps: f32,
    #[serde(default)]
    pub ignite_timer: f32,
    #[serde(default)]
    pub equipped_loadout: Option<CompiledSkillLoadout>,
}

impl HeroEntity {
    /// Effective movement speed accounting for Slow CC timers.
    pub fn effective_move_speed(&self) -> f32 {
        if self.cc.is_immobilized() {
            return 0.0;
        }
        let slow_mult = (1.0 - self.cc.slow_pct.clamp(0.0, 0.85)).max(0.15);
        self.move_speed * slow_mult
    }

    /// Effective armor accounting for Corrosion CC armor shred.
    pub fn effective_armor(&self) -> f32 {
        (self.armor - self.cc.corrosion_armor_shred).max(0.0)
    }

    /// Cooldown reduction percentage from Catalyst Buff (0.0..=0.4).
    pub fn cdr_pct(&self) -> f32 {
        let has_catalyst = self
            .buffs
            .iter()
            .any(|b| b.kind == JungleBuffKind::CatalystBuff && b.remaining_secs > 0.0);
        if has_catalyst { 0.20 } else { 0.0 }
    }

    /// Check if hero currently holds a specific Jungle/Dragon buff.
    pub fn has_buff(&self, kind: JungleBuffKind) -> bool {
        self.buffs
            .iter()
            .any(|b| b.kind == kind && b.remaining_secs > 0.0)
    }
}

/// Parameters for spawning a skillshot projectile in MOBA 2.5D.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct ProjectileSpec {
    pub owner_id: String,
    pub target_pos: Vec2,
    pub speed: f32,
    pub range: f32,
    pub radius: f32,
    pub damage: f32,
    pub damage_kind: DamageKind,
    pub chemical_tag: String,
}

/// Active skillshot projectile on the 2.5D plane.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Projectile {
    pub id: u64,
    pub owner_id: String,
    pub team: Team,
    pub pos: Vec2,
    pub velocity: Vec2,
    pub radius: f32,
    pub remaining_distance: f32,
    pub damage: f32,
    pub damage_kind: DamageKind,
    pub chemical_tag: String,
}

/// Lane defensive turret or Nexus crystal.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct TowerEntity {
    pub id: String,
    pub team: Team,
    pub lane: Lane,
    pub is_nexus: bool,
    pub pos: Vec2,
    pub hp: f32,
    pub max_hp: f32,
    pub attack_damage: f32,
    pub attack_range: f32,
    #[serde(default)]
    pub aggro_state: TowerAggroState,
    #[serde(default)]
    pub consecutive_hero_shots: u8,
    #[serde(default)]
    pub attack_cooldown: f32,
}

/// Lane minion unit.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct MinionEntity {
    pub id: u64,
    pub team: Team,
    pub lane: Lane,
    pub pos: Vec2,
    pub hp: f32,
    pub max_hp: f32,
    pub ad: f32,
    #[serde(default)]
    pub is_super: bool,
    #[serde(default = "default_minion_gold")]
    pub gold_value: u32,
}

fn default_minion_gold() -> u32 {
    40
}

/// Neutral jungle camp or Elemental Dragon epic objective.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct JungleCamp {
    pub id: String,
    pub name_vi: String,
    pub is_dragon: bool,
    pub pos: Vec2,
    pub hp: f32,
    pub max_hp: f32,
    pub alive: bool,
    pub respawn_timer: f32,
    pub gold_reward: u32,
    pub buff_element: String,
}

/// Event emitted when two champions' elemental abilities trigger a real chemical reaction.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct MobaReactionEvent {
    pub reaction_id: String,
    pub balanced_equation: String,
    pub attacker_id: String,
    pub victim_id: String,
    pub bonus_damage: f32,
    pub true_damage: f32,
    pub stun_seconds: f32,
    pub vfx_tag: String,
}

/// Authoritative MOBA 2.5D match state (supports both 3v3 and 5v5).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct MobaMatchState {
    pub mode: MobaMode,
    pub map_size: f32,
    pub elapsed_secs: f32,
    pub heroes: Vec<HeroEntity>,
    pub projectiles: Vec<Projectile>,
    pub towers: Vec<TowerEntity>,
    pub minions: Vec<MinionEntity>,
    pub jungle_camps: Vec<JungleCamp>,
    pub dragon_buffs: (u8, u8),
    pub winner: Option<Team>,
    pub next_entity_id: u64,
    #[serde(default)]
    pub wave_timer: f32,
    #[serde(default)]
    pub bush_zones: Vec<BushZone>,
    #[serde(default)]
    pub team_dragon_buff_timers: (f32, f32),
}

/// Standard MOBA armor/MR damage mitigation formula: `raw * (100 / (100 + effective_resist))`.
/// True damage bypasses all armor and magic resist.
pub fn compute_moba_damage(
    raw_damage: f32,
    kind: DamageKind,
    target_armor: f32,
    target_mr: f32,
    armor_pen_pct: f32,
) -> f32 {
    if raw_damage <= 0.0 || !raw_damage.is_finite() {
        return 0.0;
    }
    match kind {
        DamageKind::True => raw_damage,
        DamageKind::Physical => {
            let eff_armor = (target_armor * (1.0 - armor_pen_pct.clamp(0.0, 0.85))).max(0.0);
            raw_damage * (100.0 / (100.0 + eff_armor))
        }
        DamageKind::ChemicalMagic => {
            let eff_mr = target_mr.max(0.0);
            raw_damage * (100.0 / (100.0 + eff_mr))
        }
    }
}

/// Deterministic circle-to-circle intersection test.
pub fn circles_collide(a: Vec2, ra: f32, b: Vec2, rb: f32) -> bool {
    let sum = (ra + rb).max(0.0);
    a.distance_sq(b) <= sum * sum
}

impl MobaMatchState {
    /// Construct a fresh 3v3 or 5v5 Periodic Rift match with lanes, towers, jungle camps, and Elemental Dragon.
    pub fn new(mode: MobaMode, blue_hero_ids: &[&str], red_hero_ids: &[&str]) -> Self {
        let map_size = 2400.0;
        let catalog = moba_heroes_catalog();
        let mut heroes = Vec::new();

        let spawn_team = |team: Team, ids: &[&str], out: &mut Vec<HeroEntity>| {
            for (idx, hid) in ids.iter().enumerate() {
                let def = catalog
                    .iter()
                    .find(|h| h.id == *hid)
                    .unwrap_or(&catalog[idx % catalog.len()]);
                let base_pos = match team {
                    Team::Blue => Vec2::new(220.0 + (idx as f32) * 45.0, 2180.0 - (idx as f32) * 45.0),
                    Team::Red => Vec2::new(2180.0 - (idx as f32) * 45.0, 220.0 + (idx as f32) * 45.0),
                };
                out.push(HeroEntity {
                    id: format!("{:?}_{}_{}", team, def.symbol, idx),
                    hero_def_id: def.id.to_string(),
                    symbol: def.symbol.to_string(),
                    team,
                    pos: base_pos,
                    radius: 36.0,
                    level: 1,
                    hp: def.max_hp,
                    max_hp: def.max_hp,
                    shield: 0.0,
                    mana: def.max_mana,
                    max_mana: def.max_mana,
                    ad: def.attack_damage,
                    ap: def.ability_power,
                    armor: def.armor,
                    magic_resist: def.magic_resist,
                    armor_pen_pct: 0.0,
                    move_speed: def.move_speed,
                    gold: 500,
                    kills: 0,
                    deaths: 0,
                    assists: 0,
                    alive: true,
                    respawn_timer: 0.0,
                    stun_timer: 0.0,
                    elemental_status: None,
                    items: Vec::new(),
                    xp: 0,
                    cc: CcTimers::default(),
                    buffs: Vec::new(),
                    in_bush: false,
                    stealthed: false,
                    stealth_break_timer: 0.0,
                    summoner_cooldowns: [0.0; 5],
                    skill_cooldowns: [0.0; 4],
                    ignite_dps: 0.0,
                    ignite_timer: 0.0,
                    equipped_loadout: None,
                });
            }
        };

        spawn_team(Team::Blue, blue_hero_ids, &mut heroes);
        spawn_team(Team::Red, red_hero_ids, &mut heroes);

        // Towers & Nexuses
        let lanes: &[Lane] = match mode {
            MobaMode::ThreeVsThree => &[Lane::Mid, Lane::Bot],
            MobaMode::FiveVsFive => &[Lane::Top, Lane::Mid, Lane::Bot],
        };
        let mut towers = vec![
            TowerEntity { id: "blue_nexus".into(), team: Team::Blue, lane: Lane::Mid, is_nexus: true, pos: Vec2::new(200.0, 2200.0), hp: 4000.0, max_hp: 4000.0, attack_damage: 140.0, attack_range: 420.0, aggro_state: TowerAggroState::Safe, consecutive_hero_shots: 0, attack_cooldown: 0.0 },
            TowerEntity { id: "red_nexus".into(), team: Team::Red, lane: Lane::Mid, is_nexus: true, pos: Vec2::new(2200.0, 200.0), hp: 4000.0, max_hp: 4000.0, attack_damage: 140.0, attack_range: 420.0, aggro_state: TowerAggroState::Safe, consecutive_hero_shots: 0, attack_cooldown: 0.0 },
        ];
        for &lane in lanes {
            let (bp, rp) = match lane {
                Lane::Top => (Vec2::new(320.0, 1100.0), Vec2::new(1300.0, 320.0)),
                Lane::Mid => (Vec2::new(820.0, 1580.0), Vec2::new(1580.0, 820.0)),
                Lane::Bot => (Vec2::new(1100.0, 2080.0), Vec2::new(2080.0, 1300.0)),
            };
            towers.push(TowerEntity { id: format!("blue_t1_{lane:?}"), team: Team::Blue, lane, is_nexus: false, pos: bp, hp: 2200.0, max_hp: 2200.0, attack_damage: 110.0, attack_range: 360.0, aggro_state: TowerAggroState::Safe, consecutive_hero_shots: 0, attack_cooldown: 0.0 });
            towers.push(TowerEntity { id: format!("red_t1_{lane:?}"), team: Team::Red, lane, is_nexus: false, pos: rp, hp: 2200.0, max_hp: 2200.0, attack_damage: 110.0, attack_range: 360.0, aggro_state: TowerAggroState::Safe, consecutive_hero_shots: 0, attack_cooldown: 0.0 });
        }

        let jungle_camps = vec![
            JungleCamp { id: "dragon_elemental".into(), name_vi: "Rồng Nguyên Tố Plasma".into(), is_dragon: true, pos: Vec2::new(1520.0, 1520.0), hp: 3200.0, max_hp: 3200.0, alive: true, respawn_timer: 0.0, gold_reward: 350, buff_element: "Pt".into() },
            JungleCamp { id: "jungle_alkali_golem".into(), name_vi: "Golem Nhiệt Hạch Kiềm".into(), is_dragon: false, pos: Vec2::new(880.0, 880.0), hp: 1400.0, max_hp: 1400.0, alive: true, respawn_timer: 0.0, gold_reward: 160, buff_element: "Na".into() },
            JungleCamp { id: "jungle_noble_sentinel".into(), name_vi: "Vệ Binh Xúc Tác Pt".into(), is_dragon: false, pos: Vec2::new(720.0, 1780.0), hp: 1300.0, max_hp: 1300.0, alive: true, respawn_timer: 0.0, gold_reward: 150, buff_element: "Pt".into() },
        ];

        let bush_zones = vec![
            BushZone { id: "bush_mid_river_west".into(), center: Vec2::new(1020.0, 1320.0), radius: 95.0 },
            BushZone { id: "bush_mid_river_east".into(), center: Vec2::new(1380.0, 1080.0), radius: 95.0 },
            BushZone { id: "bush_top_alcove".into(), center: Vec2::new(420.0, 520.0), radius: 90.0 },
            BushZone { id: "bush_bot_alcove".into(), center: Vec2::new(1960.0, 1880.0), radius: 90.0 },
            BushZone { id: "bush_dragon_pit".into(), center: Vec2::new(1650.0, 1620.0), radius: 85.0 },
        ];

        Self {
            mode,
            map_size,
            elapsed_secs: 0.0,
            heroes,
            projectiles: Vec::new(),
            towers,
            minions: Vec::new(),
            jungle_camps,
            dragon_buffs: (0, 0),
            winner: None,
            next_entity_id: 1,
            wave_timer: 0.0,
            bush_zones,
            team_dragon_buff_timers: (0.0, 0.0),
        }
    }

    /// Purchase a chemical item for a hero if they have enough gold and an open slot (max 6 items).
    pub fn buy_item(&mut self, hero_id: &str, item_id: &str) -> Result<(), String> {
        let item = moba_items_catalog()
            .iter()
            .find(|i| i.id == item_id)
            .ok_or_else(|| format!("Unknown MOBA item '{item_id}'"))?;
        let hero = self
            .heroes
            .iter_mut()
            .find(|h| h.id == hero_id)
            .ok_or_else(|| format!("Unknown hero '{hero_id}'"))?;
        if hero.items.len() >= 6 {
            return Err("Inventory full (max 6 items)".to_string());
        }
        if hero.gold < item.cost {
            return Err(format!(
                "Insufficient gold: need {}, have {}",
                item.cost, hero.gold
            ));
        }
        hero.gold -= item.cost;
        hero.items.push(item.id.to_string());
        hero.max_hp += item.bonus_hp;
        hero.hp += item.bonus_hp;
        hero.max_mana += item.bonus_mana;
        hero.mana += item.bonus_mana;
        hero.ad += item.bonus_ad;
        hero.ap += item.bonus_ap;
        hero.armor += item.bonus_armor;
        hero.magic_resist += item.bonus_mr;
        hero.move_speed += item.bonus_move_speed;
        hero.armor_pen_pct = (hero.armor_pen_pct + item.armor_pen_pct).min(0.65);
        Ok(())
    }

    /// Spawn a skillshot projectile from `spec.owner_id` toward `spec.target_pos`.
    pub fn fire_projectile(&mut self, spec: ProjectileSpec) -> Result<u64, String> {
        let owner = self
            .heroes
            .iter()
            .find(|h| h.id == spec.owner_id && h.alive)
            .ok_or_else(|| format!("Hero '{}' is not alive", spec.owner_id))?;
        let dir = Vec2::new(
            spec.target_pos.x - owner.pos.x,
            spec.target_pos.y - owner.pos.y,
        )
        .normalized();
        let id = self.next_entity_id;
        self.next_entity_id += 1;
        let speed = spec.speed.max(1.0);
        self.projectiles.push(Projectile {
            id,
            owner_id: owner.id.clone(),
            team: owner.team,
            pos: owner.pos,
            velocity: Vec2::new(dir.x * speed, dir.y * speed),
            radius: spec.radius.max(5.0),
            remaining_distance: spec.range.max(10.0),
            damage: spec.damage,
            damage_kind: spec.damage_kind,
            chemical_tag: spec.chemical_tag,
        });
        Ok(id)
    }

    /// Spawn a minion wave for all active lanes on both teams.
    /// Teams holding the Plasma Dragon buff automatically deploy an empowered Super Minion!
    pub fn spawn_minion_wave(&mut self) {
        let lanes: &[Lane] = match self.mode {
            MobaMode::ThreeVsThree => &[Lane::Mid, Lane::Bot],
            MobaMode::FiveVsFive => &[Lane::Top, Lane::Mid, Lane::Bot],
        };
        for &lane in lanes {
            for team in [Team::Blue, Team::Red] {
                let start = match team {
                    Team::Blue => Vec2::new(300.0, 2100.0),
                    Team::Red => Vec2::new(2100.0, 300.0),
                };
                let dragon_empowered = match team {
                    Team::Blue => self.team_dragon_buff_timers.0 > 0.0,
                    Team::Red => self.team_dragon_buff_timers.1 > 0.0,
                };
                for i in 0..3 {
                    let id = self.next_entity_id;
                    self.next_entity_id += 1;
                    let is_super = dragon_empowered && i == 0;
                    let hp = if is_super { 950.0 } else { 420.0 };
                    self.minions.push(MinionEntity {
                        id,
                        team,
                        lane,
                        pos: Vec2::new(start.x + (i as f32) * 20.0, start.y),
                        hp,
                        max_hp: hp,
                        ad: if is_super { 55.0 } else { 24.0 },
                        is_super,
                        gold_value: if is_super { 90 } else { 40 },
                    });
                }
            }
        }
    }

    // ==================== v4.5 PRO MOBA 2.5D MECHANICS ====================

    /// Grant XP to a Champion, leveling up smoothly through Levels 1..=15 with stat growth.
    pub fn grant_hero_xp(&mut self, hero_id: &str, amount: u32) -> Result<u8, String> {
        let hero = self
            .heroes
            .iter_mut()
            .find(|h| h.id == hero_id)
            .ok_or_else(|| format!("Unknown hero '{hero_id}'"))?;
        hero.xp = hero.xp.saturating_add(amount);
        while hero.level < MAX_HERO_LEVEL && hero.xp >= hero_xp_for_level(hero.level + 1) {
            hero.level += 1;
            hero.max_hp += 95.0;
            hero.hp += 95.0;
            hero.max_mana += 35.0;
            hero.mana += 35.0;
            hero.ad += 4.2;
            hero.ap += 3.0;
            hero.armor += 3.2;
            hero.magic_resist += 1.8;
        }
        Ok(hero.level)
    }

    /// Purchase a Tier 1 -> Tier 2 -> Tier 3 Branching Chemical Item.
    /// Automatically credits and consumes owned recipe components!
    pub fn buy_branching_item(&mut self, hero_id: &str, item_id: &str) -> Result<u32, String> {
        let item = branching_items_catalog()
            .iter()
            .find(|i| i.id == item_id)
            .ok_or_else(|| format!("Unknown branching item '{item_id}'"))?;
        let hero = self
            .heroes
            .iter_mut()
            .find(|h| h.id == hero_id)
            .ok_or_else(|| format!("Unknown hero '{hero_id}'"))?;

        // Find owned recipe ingredients to consume & deduct from total_cost
        let mut discount = 0u32;
        let mut indices_to_remove = Vec::new();
        for req_id in &item.recipe_ids {
            if let Some(pos) = hero
                .items
                .iter()
                .enumerate()
                .find(|(idx, owned)| !indices_to_remove.contains(idx) && owned.as_str() == *req_id)
                .map(|(idx, _)| idx)
            {
                if let Some(comp) = branching_items_catalog().iter().find(|c| c.id == *req_id) {
                    discount += comp.total_cost;
                    indices_to_remove.push(pos);
                }
            }
        }

        let effective_cost = item.total_cost.saturating_sub(discount);
        let projected_slots = hero.items.len() - indices_to_remove.len() + 1;
        if projected_slots > 6 {
            return Err("Inventory full (max 6 items)".into());
        }
        if hero.gold < effective_cost {
            return Err(format!(
                "Insufficient gold: need {effective_cost}, have {}",
                hero.gold
            ));
        }

        // Remove consumed components (highest index first) & subtract their stats before applying upgraded item stats
        indices_to_remove.sort_unstable_by(|a, b| b.cmp(a));
        for idx in indices_to_remove {
            let removed_id = hero.items.remove(idx);
            if let Some(comp) = branching_items_catalog().iter().find(|c| c.id == removed_id) {
                hero.max_hp = (hero.max_hp - comp.bonus_hp).max(100.0);
                hero.hp = hero.hp.min(hero.max_hp);
                hero.max_mana = (hero.max_mana - comp.bonus_mana).max(50.0);
                hero.mana = hero.mana.min(hero.max_mana);
                hero.ad = (hero.ad - comp.bonus_ad).max(1.0);
                hero.ap = (hero.ap - comp.bonus_ap).max(0.0);
                hero.armor = (hero.armor - comp.bonus_armor).max(0.0);
                hero.magic_resist = (hero.magic_resist - comp.bonus_mr).max(0.0);
                hero.move_speed = (hero.move_speed - comp.bonus_move_speed).max(200.0);
                hero.armor_pen_pct = (hero.armor_pen_pct - comp.armor_pen_pct).max(0.0);
            }
        }

        hero.gold -= effective_cost;
        hero.items.push(item.id.to_string());
        hero.max_hp += item.bonus_hp;
        hero.hp += item.bonus_hp;
        hero.max_mana += item.bonus_mana;
        hero.mana += item.bonus_mana;
        hero.ad += item.bonus_ad;
        hero.ap += item.bonus_ap;
        hero.armor += item.bonus_armor;
        hero.magic_resist += item.bonus_mr;
        hero.move_speed += item.bonus_move_speed;
        hero.armor_pen_pct = (hero.armor_pen_pct + item.armor_pen_pct).min(0.65);

        Ok(effective_cost)
    }

    /// 1-Tap Quick-Buy recommender prioritizing affordable upgrades to owned recipe components.
    pub fn quick_buy_recommendations(&self, hero_id: &str) -> Vec<QuickBuyOption> {
        let Some(hero) = self.heroes.iter().find(|h| h.id == hero_id) else {
            return Vec::new();
        };
        let mut options = Vec::new();
        for item in branching_items_catalog() {
            let mut discount = 0u32;
            let mut matched = 0usize;
            let mut used = Vec::new();
            for req in &item.recipe_ids {
                if let Some(pos) = hero
                    .items
                    .iter()
                    .enumerate()
                    .find(|(idx, own)| !used.contains(idx) && own.as_str() == *req)
                    .map(|(idx, _)| idx)
                {
                    used.push(pos);
                    matched += 1;
                    if let Some(comp) = branching_items_catalog().iter().find(|c| c.id == *req) {
                        discount += comp.total_cost;
                    }
                }
            }
            let eff = item.total_cost.saturating_sub(discount);
            options.push(QuickBuyOption {
                item_id: item.id,
                name_vi: item.name_vi,
                tier: item.tier,
                effective_cost: eff,
                affordable: hero.gold >= eff,
                upgrades_owned_components: matched,
            });
        }
        options.sort_by(|a, b| {
            b.affordable
                .cmp(&a.affordable)
                .then_with(|| b.upgrades_owned_components.cmp(&a.upgrades_owned_components))
                .then_with(|| b.tier.cmp(&a.tier))
                .then_with(|| a.effective_cost.cmp(&b.effective_cost))
        });
        options.truncate(4);
        options
    }

    /// Notify turrets that `attacker_id` damaged enemy hero `victim_id`.
    /// Any living turret allied with `victim_id` that covers `attacker_id` within `attack_range`
    /// IMMEDIATELY swaps aggro to `TargetingPlayer(attacker_id)`.
    pub fn notify_hero_damaged_hero(&mut self, attacker_id: &str, victim_id: &str) -> bool {
        let Some((atk_pos, atk_team)) = self
            .heroes
            .iter()
            .find(|h| h.id == attacker_id && h.alive)
            .map(|h| (h.pos, h.team))
        else {
            return false;
        };
        let Some(vic_team) = self
            .heroes
            .iter()
            .find(|h| h.id == victim_id)
            .map(|h| h.team)
        else {
            return false;
        };
        if atk_team == vic_team {
            return false;
        }

        let mut swapped = false;
        for tower in &mut self.towers {
            if tower.hp > 0.0
                && tower.team == vic_team
                && tower.pos.distance_to(atk_pos) <= tower.attack_range
            {
                let already_same = matches!(
                    &tower.aggro_state,
                    TowerAggroState::TargetingPlayer(id) if id == attacker_id
                );
                if !already_same {
                    tower.aggro_state = TowerAggroState::TargetingPlayer(attacker_id.to_string());
                    tower.consecutive_hero_shots = 0;
                }
                swapped = true;
            }
        }
        swapped
    }

    /// Deal damage from a hero to a lane minion; grants `+35%` Last-Hit Gold Bonus + XP on kill!
    pub fn apply_damage_to_minion(
        &mut self,
        attacker_hero_id: &str,
        minion_id: u64,
        raw_damage: f32,
        kind: DamageKind,
    ) -> Result<Option<GoldPopupEvent>, String> {
        let (atk_team, _atk_pos) = self
            .heroes
            .iter()
            .find(|h| h.id == attacker_hero_id && h.alive)
            .map(|h| (h.team, h.pos))
            .ok_or_else(|| format!("Hero '{attacker_hero_id}' is not alive"))?;

        // Attacking breaks bush stealth
        if let Some(h) = self.heroes.iter_mut().find(|h| h.id == attacker_hero_id) {
            h.stealthed = false;
            h.stealth_break_timer = 2.0;
        }

        let m_idx = self
            .minions
            .iter()
            .position(|m| m.id == minion_id && m.team != atk_team)
            .ok_or_else(|| format!("Enemy minion {minion_id} not found"))?;

        let dealt = compute_moba_damage(raw_damage, kind, 10.0, 10.0, 0.0);
        self.minions[m_idx].hp -= dealt;
        if self.minions[m_idx].hp <= 0.0 {
            let slain = self.minions.remove(m_idx);
            let bonus_gold = ((slain.gold_value as f32) * (1.0 + LAST_HIT_BONUS_PCT)).round() as u32;
            if let Some(h) = self.heroes.iter_mut().find(|h| h.id == attacker_hero_id) {
                h.gold += bonus_gold;
            }
            let _ = self.grant_hero_xp(attacker_hero_id, if slain.is_super { 110 } else { 55 });
            return Ok(Some(GoldPopupEvent {
                hero_id: attacker_hero_id.to_string(),
                amount: bonus_gold,
                is_last_hit_bonus: true,
                pos: slain.pos,
                label: format!("+{bonus_gold}g (Last-Hit +35%!)"),
            }));
        }
        Ok(None)
    }

    /// Deal damage to a Jungle Camp or Plasma Dragon; slaying grants Gold, XP, and Jungle/Dragon Buffs!
    pub fn damage_jungle_camp(
        &mut self,
        hero_id: &str,
        camp_id: &str,
        raw_damage: f32,
        kind: DamageKind,
    ) -> Result<Option<GoldPopupEvent>, String> {
        let hero_team = self
            .heroes
            .iter()
            .find(|h| h.id == hero_id && h.alive)
            .map(|h| h.team)
            .ok_or_else(|| format!("Hero '{hero_id}' is not alive"))?;

        if let Some(h) = self.heroes.iter_mut().find(|h| h.id == hero_id) {
            h.stealthed = false;
            h.stealth_break_timer = 2.0;
        }

        let camp = self
            .jungle_camps
            .iter_mut()
            .find(|c| c.id == camp_id && c.alive)
            .ok_or_else(|| format!("Alive jungle camp '{camp_id}' not found"))?;

        let dealt = compute_moba_damage(raw_damage, kind, 25.0, 25.0, 0.0);
        camp.hp -= dealt;
        if camp.hp <= 0.0 {
            camp.alive = false;
            camp.hp = 0.0;
            camp.respawn_timer = if camp.is_dragon { 180.0 } else { 90.0 };
            let reward = camp.gold_reward;
            let pos = camp.pos;
            let is_dragon = camp.is_dragon;
            let camp_key = camp.id.clone();

            if is_dragon {
                match hero_team {
                    Team::Blue => {
                        self.dragon_buffs.0 = self.dragon_buffs.0.saturating_add(1);
                        self.team_dragon_buff_timers.0 = 120.0;
                    }
                    Team::Red => {
                        self.dragon_buffs.1 = self.dragon_buffs.1.saturating_add(1);
                        self.team_dragon_buff_timers.1 = 120.0;
                    }
                }
                for ally in &mut self.heroes {
                    if ally.team == hero_team {
                        ally.gold += reward / 2;
                        ally.ad *= 1.15;
                        ally.ap = (ally.ap * 1.15).max(ally.ap + 15.0);
                        grant_or_refresh_buff(ally, JungleBuffKind::PlasmaDragonBuff, 120.0);
                    }
                }
                let _ = self.grant_hero_xp(hero_id, 260);
                // Immediately deploy an empowered Super Minion wave for the dragon-slaying team!
                self.spawn_minion_wave();
                return Ok(Some(GoldPopupEvent {
                    hero_id: hero_id.to_string(),
                    amount: reward,
                    is_last_hit_bonus: true,
                    pos,
                    label: format!("+{reward}g Rồng Plasma + Siêu Lính!"),
                }));
            }

            let buff_kind = if camp_key.contains("sentinel") {
                JungleBuffKind::CatalystBuff
            } else {
                JungleBuffKind::FusionHeatBuff
            };
            if let Some(h) = self.heroes.iter_mut().find(|h| h.id == hero_id) {
                h.gold += reward;
                grant_or_refresh_buff(h, buff_kind, 90.0);
            }
            let _ = self.grant_hero_xp(hero_id, 140);
            return Ok(Some(GoldPopupEvent {
                hero_id: hero_id.to_string(),
                amount: reward,
                is_last_hit_bonus: true,
                pos,
                label: format!("+{reward}g ({buff_kind:?})"),
            }));
        }

        Ok(None)
    }

    /// Check whether `hero_id` is visible to `observer_team` (respects Bush Stealth / Fog of War).
    pub fn is_hero_visible_to_team(&self, hero_id: &str, observer_team: Team) -> bool {
        let Some(hero) = self.heroes.iter().find(|h| h.id == hero_id) else {
            return false;
        };
        if hero.team == observer_team || !hero.stealthed {
            return true;
        }
        // Revealed if an observer champion stands inside the same bush radius
        let bush_center = self
            .bush_zones
            .iter()
            .find(|b| b.center.distance_to(hero.pos) <= b.radius);
        if let Some(bush) = bush_center {
            return self.heroes.iter().any(|obs| {
                obs.alive
                    && obs.team == observer_team
                    && bush.center.distance_to(obs.pos) <= bush.radius
            });
        }
        true
    }

    /// Cast one of the 5 Summoner Spells (`Flash`, `Heal`, `Cleanse`, `Smite`, `Ignite`).
    pub fn cast_summoner_spell(
        &mut self,
        hero_id: &str,
        spell: SummonerSpell,
        target_pos: Vec2,
        target_id: Option<&str>,
    ) -> Result<SummonerCastResult, String> {
        let h_idx = self
            .heroes
            .iter()
            .position(|h| h.id == hero_id && h.alive)
            .ok_or_else(|| format!("Hero '{hero_id}' is not alive"))?;

        let cd_slot = spell.index();
        if self.heroes[h_idx].summoner_cooldowns[cd_slot] > 0.0 {
            return Err(format!(
                "Summoner spell {spell:?} on cooldown ({:.1}s)",
                self.heroes[h_idx].summoner_cooldowns[cd_slot]
            ));
        }

        // Cleanse can be cast while CC'd; other spells respect stun/petrify
        if spell != SummonerSpell::Cleanse && self.heroes[h_idx].cc.is_immobilized() {
            return Err("Cannot cast summoner spell while immobilized".into());
        }

        self.heroes[h_idx].summoner_cooldowns[cd_slot] = spell.cooldown_secs();
        let hero_level = self.heroes[h_idx].level;
        let hero_team = self.heroes[h_idx].team;

        match spell {
            SummonerSpell::Flash => {
                let cur = self.heroes[h_idx].pos;
                let dir = Vec2::new(target_pos.x - cur.x, target_pos.y - cur.y);
                let dist = cur.distance_to(target_pos).min(400.0);
                let norm = dir.normalized();
                let next_pos = Vec2::new(
                    (cur.x + norm.x * dist).clamp(40.0, self.map_size - 40.0),
                    (cur.y + norm.y * dist).clamp(40.0, self.map_size - 40.0),
                );
                self.heroes[h_idx].pos = next_pos;
                Ok(SummonerCastResult {
                    spell,
                    hero_id: hero_id.to_string(),
                    summary_vi: "Tốc Biến (Flash) dịch chuyển tức thời!".into(),
                    damage_dealt: 0.0,
                    heal_amount: 0.0,
                    new_pos: next_pos,
                })
            }
            SummonerSpell::Heal => {
                let heal = 110.0 + f32::from(hero_level) * 22.0;
                self.heroes[h_idx].hp = (self.heroes[h_idx].hp + heal).min(self.heroes[h_idx].max_hp);
                let pos = self.heroes[h_idx].pos;
                Ok(SummonerCastResult {
                    spell,
                    hero_id: hero_id.to_string(),
                    summary_vi: format!("Hồi Máu (Heal) +{heal:.0} HP!"),
                    damage_dealt: 0.0,
                    heal_amount: heal,
                    new_pos: pos,
                })
            }
            SummonerSpell::Cleanse => {
                self.heroes[h_idx].cc.clear_all();
                self.heroes[h_idx].stun_timer = 0.0;
                let pos = self.heroes[h_idx].pos;
                Ok(SummonerCastResult {
                    spell,
                    hero_id: hero_id.to_string(),
                    summary_vi: "Thanh Tẩy (Cleanse) giải trừ toàn bộ hiệu ứng khống chế!".into(),
                    damage_dealt: 0.0,
                    heal_amount: 0.0,
                    new_pos: pos,
                })
            }
            SummonerSpell::Smite => {
                let dmg = 450.0 + f32::from(hero_level) * 45.0;
                let target_key = target_id.ok_or("Smite requires a target jungle camp or minion ID")?;
                if self.jungle_camps.iter().any(|c| c.id == target_key && c.alive) {
                    let _ = self.damage_jungle_camp(hero_id, target_key, dmg, DamageKind::True)?;
                } else if let Ok(mid) = target_key.parse::<u64>() {
                    let _ = self.apply_damage_to_minion(hero_id, mid, dmg, DamageKind::True)?;
                } else {
                    return Err(format!("Smite target '{target_key}' not found"));
                }
                let pos = self.heroes[h_idx].pos;
                Ok(SummonerCastResult {
                    spell,
                    hero_id: hero_id.to_string(),
                    summary_vi: format!("Trừng Phạt (Smite) gây {dmg:.0} Sát Thương Chuẩn!"),
                    damage_dealt: dmg,
                    heal_amount: 0.0,
                    new_pos: pos,
                })
            }
            SummonerSpell::Ignite => {
                let target_key = target_id.ok_or("Ignite requires an enemy hero ID")?;
                let t_idx = self
                    .heroes
                    .iter()
                    .position(|h| h.id == target_key && h.alive && h.team != hero_team)
                    .ok_or_else(|| format!("Enemy hero '{target_key}' not found"))?;
                let total_dmg = 80.0 + f32::from(hero_level) * 20.0;
                self.heroes[t_idx].ignite_dps = total_dmg / 5.0;
                self.heroes[t_idx].ignite_timer = 5.0;
                self.heroes[t_idx].cc.corrosion = self.heroes[t_idx].cc.corrosion.max(5.0);
                self.heroes[t_idx].cc.corrosion_armor_shred =
                    self.heroes[t_idx].cc.corrosion_armor_shred.max(10.0);
                self.heroes[h_idx].stealthed = false;
                self.heroes[h_idx].stealth_break_timer = 2.0;
                self.notify_hero_damaged_hero(hero_id, target_key);
                let pos = self.heroes[h_idx].pos;
                Ok(SummonerCastResult {
                    spell,
                    hero_id: hero_id.to_string(),
                    summary_vi: format!("Thiêu Đốt (Ignite) gây {total_dmg:.0} Sát Thương Chuẩn trong 5s!"),
                    damage_dealt: total_dmg,
                    heal_amount: 0.0,
                    new_pos: pos,
                })
            }
        }
    }

    /// Validate and mount a custom Card-Forged `CompiledSkillLoadout` onto a Hero in this MOBA match.
    pub fn equip_hero_skill_loadout(
        &mut self,
        hero_id: &str,
        loadout: CompiledSkillLoadout,
        owned_cards: &[String],
    ) -> Result<(), String> {
        let def_id = self
            .heroes
            .iter()
            .find(|h| h.id == hero_id)
            .map(|h| h.hero_def_id.clone())
            .ok_or_else(|| format!("Unknown hero '{hero_id}'"))?;
        validate_skill_loadout(&def_id, &loadout, owned_cards).map_err(|e| e.to_string())?;
        if let Some(h) = self.heroes.iter_mut().find(|h| h.id == hero_id) {
            h.equipped_loadout = Some(loadout);
        }
        Ok(())
    }

    /// Cast a Card-Forged Q/W/E/R skill mounted via `equip_hero_skill_loadout` inside MOBA 2.5D!
    pub fn cast_forged_skill(
        &mut self,
        hero_id: &str,
        slot: SkillSlot,
        target_pos: Vec2,
    ) -> Result<ForgedSkillCastResult, String> {
        let h_idx = self
            .heroes
            .iter()
            .position(|h| h.id == hero_id && h.alive)
            .ok_or_else(|| format!("Hero '{hero_id}' is not alive"))?;

        if self.heroes[h_idx].cc.is_cast_blocked() {
            return Err("Hero is silenced or stunned and cannot cast skills".into());
        }
        let slot_idx = slot.index();
        if self.heroes[h_idx].skill_cooldowns[slot_idx] > 0.0 {
            return Err(format!(
                "Skill {slot:?} on cooldown ({:.1}s)",
                self.heroes[h_idx].skill_cooldowns[slot_idx]
            ));
        }

        let skill = self.heroes[h_idx]
            .equipped_loadout
            .as_ref()
            .and_then(|l| l.slot_skill(slot))
            .cloned()
            .ok_or_else(|| format!("No forged card skill mounted in slot {slot:?}"))?;

        if self.heroes[h_idx].mana < skill.mana_cost {
            return Err(format!(
                "Insufficient mana: need {:.0}, have {:.0}",
                skill.mana_cost, self.heroes[h_idx].mana
            ));
        }

        // Consume mana, apply CDR-adjusted cooldown, and break bush stealth
        let cdr = self.heroes[h_idx].cdr_pct();
        self.heroes[h_idx].mana -= skill.mana_cost;
        self.heroes[h_idx].skill_cooldowns[slot_idx] = skill.cooldown_secs * (1.0 - cdr);
        self.heroes[h_idx].stealthed = false;
        self.heroes[h_idx].stealth_break_timer = 2.0;

        let caster_team = self.heroes[h_idx].team;
        let scaled_damage =
            skill.damage + (self.heroes[h_idx].ad + self.heroes[h_idx].ap) * skill.scaling_ratio;
        let has_true_prim = skill
            .primitives
            .iter()
            .any(|p| matches!(p, SkillPrimitive::RadioactiveTrueDamage | SkillPrimitive::SuperacidMelt));
        let damage_kind = if has_true_prim {
            DamageKind::True
        } else {
            DamageKind::ChemicalMagic
        };

        // Self shield / heal / dash primitives
        if skill.shield_amount > 0.0 {
            self.heroes[h_idx].shield += skill.shield_amount;
        }
        if skill.heal_amount > 0.0 {
            self.heroes[h_idx].hp =
                (self.heroes[h_idx].hp + skill.heal_amount).min(self.heroes[h_idx].max_hp);
        }
        if skill.delivery == SkillDelivery::DirectionalDash
            || skill.primitives.iter().any(|p| {
                matches!(
                    p,
                    SkillPrimitive::Dash
                        | SkillPrimitive::SublimationBlink
                        | SkillPrimitive::QuantumTunnelDash
                )
            })
        {
            let cur = self.heroes[h_idx].pos;
            let dist = cur.distance_to(target_pos).min(skill.range.min(450.0));
            let norm = Vec2::new(target_pos.x - cur.x, target_pos.y - cur.y).normalized();
            self.heroes[h_idx].pos = Vec2::new(
                (cur.x + norm.x * dist).clamp(40.0, self.map_size - 40.0),
                (cur.y + norm.y * dist).clamp(40.0, self.map_size - 40.0),
            );
        }

        let mut projectile_id = None;
        let mut instant_damage_total = 0.0;
        let mut reactions = Vec::new();
        let mut tower_aggro_swapped = false;

        match skill.delivery {
            SkillDelivery::LineSkillshot | SkillDelivery::ChanneledBeam => {
                let pid = self.fire_projectile(ProjectileSpec {
                    owner_id: hero_id.to_string(),
                    target_pos,
                    speed: 950.0,
                    range: skill.range,
                    radius: 42.0,
                    damage: scaled_damage,
                    damage_kind,
                    chemical_tag: skill.chemical_tag.clone(),
                })?;
                projectile_id = Some(pid);
            }
            _ => {
                // Instant AoE / Aura / Trap / Chain pulse centered on target_pos (clamped to range) or caster
                let origin = if skill.delivery == SkillDelivery::SelfAuraPulse {
                    self.heroes[h_idx].pos
                } else {
                    let cur = self.heroes[h_idx].pos;
                    let d = cur.distance_to(target_pos);
                    if d <= skill.range {
                        target_pos
                    } else {
                        let norm = Vec2::new(target_pos.x - cur.x, target_pos.y - cur.y).normalized();
                        Vec2::new(cur.x + norm.x * skill.range, cur.y + norm.y * skill.range)
                    }
                };
                let aoe_radius = 230.0;
                let mut damaged_victims = Vec::new();
                for enemy in &mut self.heroes {
                    if !enemy.alive || enemy.team == caster_team {
                        continue;
                    }
                    if enemy.pos.distance_to(origin) <= aoe_radius + enemy.radius {
                        let dealt = compute_moba_damage(
                            scaled_damage,
                            damage_kind,
                            enemy.effective_armor(),
                            enemy.magic_resist,
                            0.0,
                        );
                        apply_moba_hit(enemy, dealt, damage_kind == DamageKind::True);
                        instant_damage_total += dealt;
                        damaged_victims.push(enemy.id.clone());

                        // Apply CC from compiled primitives
                        if skill.cc_duration_secs > 0.0 {
                            for prim in &skill.primitives {
                                match prim {
                                    SkillPrimitive::CrystalPetrify | SkillPrimitive::CryoStasisFreeze => {
                                        enemy.cc.petrify = enemy.cc.petrify.max(skill.cc_duration_secs);
                                    }
                                    SkillPrimitive::VacuumSilence => {
                                        enemy.cc.silence = enemy.cc.silence.max(skill.cc_duration_secs);
                                    }
                                    SkillPrimitive::AcidArmorShred | SkillPrimitive::HalogenCorrosionDot => {
                                        enemy.cc.corrosion = enemy.cc.corrosion.max(3.0);
                                        enemy.cc.corrosion_armor_shred = enemy.cc.corrosion_armor_shred.max(15.0);
                                    }
                                    SkillPrimitive::EndothermicFrostSlow => {
                                        enemy.cc.slow = enemy.cc.slow.max(2.5);
                                        enemy.cc.slow_pct = enemy.cc.slow_pct.max(0.35);
                                    }
                                    SkillPrimitive::Knockup | SkillPrimitive::SolvationKnockbackWave => {
                                        enemy.cc.knockback = enemy.cc.knockback.max(skill.cc_duration_secs);
                                    }
                                    _ => {
                                        enemy.cc.stun = enemy.cc.stun.max(skill.cc_duration_secs * 0.5);
                                    }
                                }
                            }
                        }

                        // Trigger real inter-hero chemical reaction!
                        let partner = enemy
                            .elemental_status
                            .clone()
                            .unwrap_or_else(|| enemy.symbol.clone());
                        if let Some(rx) = resolve_reaction_trigger(&skill.chemical_tag, &partner, None) {
                            let bonus = rx.effect.aoe_damage as f32;
                            let td = rx.effect.true_damage as f32;
                            if bonus > 0.0 {
                                apply_moba_hit(enemy, bonus, false);
                                instant_damage_total += bonus;
                            }
                            if td > 0.0 {
                                apply_moba_hit(enemy, td, true);
                                instant_damage_total += td;
                            }
                            enemy.elemental_status = Some(rx.effect.applied_status.to_string());
                            reactions.push(MobaReactionEvent {
                                reaction_id: rx.id.to_string(),
                                balanced_equation: rx.balanced_equation.to_string(),
                                attacker_id: hero_id.to_string(),
                                victim_id: enemy.id.clone(),
                                bonus_damage: bonus,
                                true_damage: td,
                                stun_seconds: f32::from(rx.effect.stun_petrify_turns),
                                vfx_tag: rx.effect.vfx_tag.to_string(),
                            });
                        } else {
                            enemy.elemental_status = Some(skill.chemical_tag.clone());
                        }
                    }
                }
                for vid in damaged_victims {
                    if self.notify_hero_damaged_hero(hero_id, &vid) {
                        tower_aggro_swapped = true;
                    }
                }
            }
        }

        Ok(ForgedSkillCastResult {
            hero_id: hero_id.to_string(),
            slot,
            card_id: skill.card_id,
            skill_name_vi: skill.name_vi,
            projectile_id,
            instant_damage_total,
            shield_granted: skill.shield_amount,
            heal_granted: skill.heal_amount,
            reactions,
            tower_aggro_swapped,
        })
    }

    /// Full Pro MOBA 2.5D simulation step wrapping `tick(dt)` with:
    /// - 30s Minion Wave spawns (with Plasma Dragon Super Minions)
    /// - Tower Aggro prioritization (minions first, hero swap + escalating +25% damage up to +125%)
    /// - Bush Stealth / Fog of War evaluation
    /// - CC timers, Jungle Buff timers, Summoner/Skill cooldowns, and Ignite True DoT!
    pub fn step_moba_match(&mut self, dt: f32) -> MobaStepResult {
        let dt = dt.clamp(0.0, 0.5);
        let mut out = MobaStepResult::default();

        // 1. Tick team dragon timers & 30s minion wave spawner
        self.team_dragon_buff_timers.0 = (self.team_dragon_buff_timers.0 - dt).max(0.0);
        self.team_dragon_buff_timers.1 = (self.team_dragon_buff_timers.1 - dt).max(0.0);
        self.wave_timer += dt;
        if self.wave_timer >= MINION_WAVE_INTERVAL_SECS {
            self.wave_timer -= MINION_WAVE_INTERVAL_SECS;
            self.spawn_minion_wave();
            out.wave_spawned = true;
        }

        // 2. Tick Hero CC timers, buffs, cooldowns, ignite DoT, and Bush Stealth
        let bushes = self.bush_zones.clone();
        for h in &mut self.heroes {
            for cd in &mut h.summoner_cooldowns {
                *cd = (*cd - dt).max(0.0);
            }
            for cd in &mut h.skill_cooldowns {
                *cd = (*cd - dt).max(0.0);
            }
            if !h.alive {
                h.in_bush = false;
                h.stealthed = false;
                continue;
            }
            h.cc.tick(dt);
            h.buffs.retain_mut(|b| {
                b.remaining_secs -= dt;
                b.remaining_secs > 0.0
            });
            if h.has_buff(JungleBuffKind::CatalystBuff) {
                h.mana = (h.mana + 8.0 * dt).min(h.max_mana);
            }
            if h.ignite_timer > 0.0 {
                let burn = h.ignite_dps * dt;
                apply_moba_hit(h, burn, true);
                h.ignite_timer = (h.ignite_timer - dt).max(0.0);
            }
            h.stealth_break_timer = (h.stealth_break_timer - dt).max(0.0);
            let inside = bushes
                .iter()
                .any(|b| b.center.distance_to(h.pos) <= b.radius);
            h.in_bush = inside;
            h.stealthed = inside && h.stealth_break_timer <= 0.0;
        }

        // 3. Run core projectile collision & inter-hero chemical reaction tick
        out.reactions = self.tick(dt);

        // Notify turrets of any projectile hero hits (via reactions or projectile damage)
        let react_pairs: Vec<(String, String)> = out
            .reactions
            .iter()
            .map(|r| (r.attacker_id.clone(), r.victim_id.clone()))
            .collect();
        for (atk, vic) in react_pairs {
            self.notify_hero_damaged_hero(&atk, &vic);
        }

        // 4. Tower Aggro System: target enemy minions first unless locked onto an enemy hero; escalate hero damage +25%/shot (max +125%)
        for t_idx in 0..self.towers.len() {
            if self.towers[t_idx].hp <= 0.0 {
                continue;
            }
            self.towers[t_idx].attack_cooldown =
                (self.towers[t_idx].attack_cooldown - dt).max(0.0);
            let t_pos = self.towers[t_idx].pos;
            let t_range = self.towers[t_idx].attack_range;
            let t_team = self.towers[t_idx].team;
            let t_id = self.towers[t_idx].id.clone();
            let base_dmg = self.towers[t_idx].attack_damage;

            // Validate existing locked hero target is still alive and in range
            let keep_hero_lock = match &self.towers[t_idx].aggro_state {
                TowerAggroState::TargetingPlayer(hid) => self
                    .heroes
                    .iter()
                    .find(|h| h.id == *hid && h.alive && h.team != t_team)
                    .is_some_and(|h| h.pos.distance_to(t_pos) <= t_range),
                _ => false,
            };

            if !keep_hero_lock {
                // Prioritize enemy minions inside turret range FIRST!
                let enemy_minion = self
                    .minions
                    .iter()
                    .find(|m| m.team != t_team && m.hp > 0.0 && m.pos.distance_to(t_pos) <= t_range)
                    .map(|m| m.id);
                if let Some(mid) = enemy_minion {
                    self.towers[t_idx].aggro_state = TowerAggroState::TargetingMinion(mid);
                    self.towers[t_idx].consecutive_hero_shots = 0;
                } else if let Some(ehid) = self
                    .heroes
                    .iter()
                    .find(|h| h.alive && h.team != t_team && h.pos.distance_to(t_pos) <= t_range)
                    .map(|h| h.id.clone())
                {
                    if !matches!(&self.towers[t_idx].aggro_state, TowerAggroState::TargetingPlayer(prev) if prev == &ehid) {
                        self.towers[t_idx].consecutive_hero_shots = 0;
                    }
                    self.towers[t_idx].aggro_state = TowerAggroState::TargetingPlayer(ehid);
                } else {
                    self.towers[t_idx].aggro_state = TowerAggroState::Safe;
                    self.towers[t_idx].consecutive_hero_shots = 0;
                }
            }

            if self.towers[t_idx].attack_cooldown <= 0.0 {
                match self.towers[t_idx].aggro_state.clone() {
                    TowerAggroState::TargetingMinion(mid) => {
                        if let Some(m_pos) = self.minions.iter().position(|m| m.id == mid) {
                            self.minions[m_pos].hp -= base_dmg;
                            if self.minions[m_pos].hp <= 0.0 {
                                self.minions.remove(m_pos);
                            }
                            self.towers[t_idx].attack_cooldown = 1.0;
                            out.tower_shots.push(TowerShotEvent {
                                tower_id: t_id,
                                target_id: mid.to_string(),
                                target_is_hero: false,
                                damage: base_dmg,
                                escalation_stacks: 0,
                                aggro_state: TowerAggroState::TargetingMinion(mid),
                            });
                        }
                    }
                    TowerAggroState::TargetingPlayer(hid) => {
                        let stacks = self.towers[t_idx]
                            .consecutive_hero_shots
                            .min(TOWER_MAX_ESCALATION_STACKS);
                        let escalated_dmg = base_dmg * (1.0 + TOWER_ESCALATION_STEP * f32::from(stacks));
                        if let Some(hero) = self.heroes.iter_mut().find(|h| h.id == hid && h.alive) {
                            let dealt = compute_moba_damage(
                                escalated_dmg,
                                DamageKind::Physical,
                                hero.effective_armor(),
                                hero.magic_resist,
                                0.30,
                            );
                            apply_moba_hit(hero, dealt, false);
                            if hero.hp <= 0.0 {
                                hero.alive = false;
                                hero.deaths += 1;
                                hero.respawn_timer = 10.0 + f32::from(hero.level) * 2.0;
                            }
                            self.towers[t_idx].consecutive_hero_shots =
                                (self.towers[t_idx].consecutive_hero_shots + 1)
                                    .min(TOWER_MAX_ESCALATION_STACKS);
                            self.towers[t_idx].attack_cooldown = 1.0;
                            out.tower_shots.push(TowerShotEvent {
                                tower_id: t_id,
                                target_id: hid.clone(),
                                target_is_hero: true,
                                damage: escalated_dmg,
                                escalation_stacks: stacks,
                                aggro_state: TowerAggroState::TargetingPlayer(hid),
                            });
                        }
                    }
                    TowerAggroState::Safe => {}
                }
            }
        }

        // 5. Jungle camp respawn timers
        for camp in &mut self.jungle_camps {
            if !camp.alive {
                camp.respawn_timer = (camp.respawn_timer - dt).max(0.0);
                if camp.respawn_timer <= 0.0 {
                    camp.alive = true;
                    camp.hp = camp.max_hp;
                }
            }
        }

        out
    }

    /// Advance the deterministic MOBA simulation by `dt` seconds.
    /// Processes projectile movement, circle collisions, inter-hero chemical reactions,
    /// respawn timers, and nexus win checks.
    pub fn tick(&mut self, dt: f32) -> Vec<MobaReactionEvent> {
        let dt = dt.clamp(0.0, 0.5);
        self.elapsed_secs += dt;
        let mut reaction_events = Vec::new();

        // Update hero timers & passive regen
        for h in &mut self.heroes {
            if !h.alive {
                h.respawn_timer = (h.respawn_timer - dt).max(0.0);
                if h.respawn_timer <= 0.0 {
                    h.alive = true;
                    h.hp = h.max_hp;
                    h.mana = h.max_mana;
                }
            } else {
                h.stun_timer = (h.stun_timer - dt).max(0.0);
                h.hp = (h.hp + 4.0 * dt).min(h.max_hp);
                h.mana = (h.mana + 5.0 * dt).min(h.max_mana);
            }
        }

        // Advance projectiles & detect circle collisions against enemy heroes
        let mut surviving = Vec::with_capacity(self.projectiles.len());
        let old_projectiles = std::mem::take(&mut self.projectiles);

        for mut proj in old_projectiles {
            let step_x = proj.velocity.x * dt;
            let step_y = proj.velocity.y * dt;
            proj.pos.x += step_x;
            proj.pos.y += step_y;
            let moved = (step_x * step_x + step_y * step_y).sqrt();
            proj.remaining_distance -= moved;

            let attacker_pen = self
                .heroes
                .iter()
                .find(|h| h.id == proj.owner_id)
                .map_or(0.0, |h| h.armor_pen_pct);

            let mut hit_idx: Option<usize> = None;
            for (idx, target) in self.heroes.iter().enumerate() {
                if target.alive
                    && target.team != proj.team
                    && circles_collide(proj.pos, proj.radius, target.pos, target.radius)
                {
                    hit_idx = Some(idx);
                    break;
                }
            }

            if let Some(idx) = hit_idx {
                let target = &mut self.heroes[idx];
                let dealt = compute_moba_damage(
                    proj.damage,
                    proj.damage_kind,
                    target.armor,
                    target.magic_resist,
                    attacker_pen,
                );
                apply_moba_hit(target, dealt, proj.damage_kind == DamageKind::True);

                // Check inter-hero chemical reaction against target's primed status or native element!
                let reactive_partner = target
                    .elemental_status
                    .clone()
                    .unwrap_or_else(|| target.symbol.clone());

                if let Some(rx) = resolve_reaction_trigger(&proj.chemical_tag, &reactive_partner, None) {
                    let bonus = rx.effect.aoe_damage as f32;
                    let true_dmg = rx.effect.true_damage as f32;
                    let stun_secs = f32::from(rx.effect.stun_petrify_turns) * 1.1;
                    if bonus > 0.0 {
                        let mitigated = compute_moba_damage(
                            bonus,
                            DamageKind::ChemicalMagic,
                            target.armor,
                            target.magic_resist,
                            0.0,
                        );
                        apply_moba_hit(target, mitigated, false);
                    }
                    if true_dmg > 0.0 {
                        apply_moba_hit(target, true_dmg, true);
                    }
                    if stun_secs > 0.0 {
                        target.stun_timer = target.stun_timer.max(stun_secs);
                    }
                    target.elemental_status = Some(rx.effect.applied_status.to_string());

                    reaction_events.push(MobaReactionEvent {
                        reaction_id: rx.id.to_string(),
                        balanced_equation: rx.balanced_equation.to_string(),
                        attacker_id: proj.owner_id.clone(),
                        victim_id: target.id.clone(),
                        bonus_damage: bonus,
                        true_damage: true_dmg,
                        stun_seconds: stun_secs,
                        vfx_tag: rx.effect.vfx_tag.to_string(),
                    });
                } else {
                    target.elemental_status = Some(proj.chemical_tag.clone());
                }

                let victim_died = target.hp <= 0.0;
                if victim_died {
                    target.alive = false;
                    target.hp = 0.0;
                    target.deaths += 1;
                    target.respawn_timer = 10.0 + f32::from(target.level) * 2.0;
                    if let Some(killer) = self.heroes.iter_mut().find(|h| h.id == proj.owner_id) {
                        killer.kills += 1;
                        killer.gold += 300;
                    }
                }
            } else if proj.remaining_distance > 0.0 {
                surviving.push(proj);
            }
        }
        self.projectiles = surviving;

        // Check Nexus destruction
        for tower in &self.towers {
            if tower.is_nexus && tower.hp <= 0.0 {
                self.winner = Some(tower.team.enemy());
            }
        }

        reaction_events
    }
}

fn grant_or_refresh_buff(hero: &mut HeroEntity, kind: JungleBuffKind, duration_secs: f32) {
    if let Some(existing) = hero.buffs.iter_mut().find(|b| b.kind == kind) {
        existing.remaining_secs = existing.remaining_secs.max(duration_secs);
    } else {
        hero.buffs.push(ActiveBuff {
            kind,
            remaining_secs: duration_secs,
        });
    }
}

fn apply_moba_hit(hero: &mut HeroEntity, amount: f32, true_damage: bool) {
    if amount <= 0.0 {
        return;
    }
    if true_damage {
        hero.hp = (hero.hp - amount).max(0.0);
        return;
    }
    if hero.shield >= amount {
        hero.shield -= amount;
    } else {
        let rem = amount - hero.shield;
        hero.shield = 0.0;
        hero.hp = (hero.hp - rem).max(0.0);
    }
}

// ============================================================================
// HERO FORGE AI-GENERATED BLUEPRINT VALIDATOR (STRICT SAFETY & STAT BOUNDS)
// ============================================================================

/// Blueprint produced by an AI generator or user editor for custom MOBA champions.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct HeroForgeBlueprint {
    pub name: String,
    pub element_symbol: String,
    pub role: HeroRole,
    pub max_hp: f32,
    pub max_mana: f32,
    pub attack_damage: f32,
    pub ability_power: f32,
    pub armor: f32,
    pub magic_resist: f32,
    pub move_speed: f32,
    pub attack_range: f32,
    pub skill_q_damage: f32,
    pub skill_q_cooldown: f32,
    pub skill_r_damage: f32,
    pub skill_r_cooldown: f32,
    pub lore: String,
}

/// Validation errors returned by `validate_hero_forge_blueprint`.
#[derive(Debug, Clone, PartialEq, Eq, Error, Serialize, Deserialize)]
pub enum HeroForgeError {
    #[error("Invalid or empty hero name (length must be 2..=48)")]
    InvalidName,
    #[error("Unsafe content detected in hero text fields")]
    UnsafeContent,
    #[error("Unknown periodic element symbol '{0}'")]
    UnknownElement(String),
    #[error("Stat '{stat}' value {value} out of allowed bounds [{min}..={max}]")]
    StatOutOfBounds {
        stat: &'static str,
        value: String,
        min: String,
        max: String,
    },
    #[error("Total combat power budget {budget} exceeds fairness cap {cap}")]
    PowerBudgetExceeded { budget: u32, cap: u32 },
}

/// Strictly validate an AI-generated Hero Forge blueprint so no broken, NaN, XSS/script,
/// non-elemental, or overpowered champion can enter a match.
pub fn validate_hero_forge_blueprint(bp: &HeroForgeBlueprint) -> Result<(), HeroForgeError> {
    let trimmed_name = bp.name.trim();
    if trimmed_name.len() < 2 || trimmed_name.len() > 48 {
        return Err(HeroForgeError::InvalidName);
    }

    // Reject script/HTML injection and profanity/control chars in text fields
    let combined = format!("{} {}", bp.name, bp.lore).to_ascii_lowercase();
    const FORBIDDEN: &[&str] = &[
        "<script",
        "</script",
        "javascript:",
        "onerror=",
        "onload=",
        "<iframe",
        "eval(",
    ];
    if FORBIDDEN.iter().any(|bad| combined.contains(bad))
        || bp.name.chars().any(|c| c.is_control())
        || bp.lore.len() > 600
    {
        return Err(HeroForgeError::UnsafeContent);
    }

    if element_by_symbol(&bp.element_symbol).is_none() {
        return Err(HeroForgeError::UnknownElement(bp.element_symbol.clone()));
    }

    let check = |stat: &'static str, v: f32, min: f32, max: f32| -> Result<(), HeroForgeError> {
        if !v.is_finite() || v < min || v > max {
            return Err(HeroForgeError::StatOutOfBounds {
                stat,
                value: format!("{v}"),
                min: format!("{min}"),
                max: format!("{max}"),
            });
        }
        Ok(())
    };

    check("max_hp", bp.max_hp, 480.0, 960.0)?;
    check("max_mana", bp.max_mana, 200.0, 550.0)?;
    check("attack_damage", bp.attack_damage, 38.0, 78.0)?;
    check("ability_power", bp.ability_power, 0.0, 60.0)?;
    check("armor", bp.armor, 16.0, 52.0)?;
    check("magic_resist", bp.magic_resist, 20.0, 48.0)?;
    check("move_speed", bp.move_speed, 315.0, 375.0)?;
    check("attack_range", bp.attack_range, 115.0, 600.0)?;
    check("skill_q_damage", bp.skill_q_damage, 40.0, 125.0)?;
    check("skill_q_cooldown", bp.skill_q_cooldown, 3.0, 16.0)?;
    check("skill_r_damage", bp.skill_r_damage, 120.0, 310.0)?;
    check("skill_r_cooldown", bp.skill_r_cooldown, 35.0, 140.0)?;

    // Normalized fairness power budget prevents maxing every stat simultaneously
    let budget = ((bp.max_hp / 10.0)
        + bp.attack_damage * 1.4
        + bp.ability_power * 1.3
        + bp.armor * 1.2
        + bp.magic_resist * 1.1
        + (bp.move_speed - 300.0) * 1.5
        + (bp.attack_range / 12.0)
        + (bp.skill_q_damage / bp.skill_q_cooldown) * 3.0
        + (bp.skill_r_damage / bp.skill_r_cooldown) * 8.0) as u32;

    const POWER_BUDGET_CAP: u32 = 460;
    if budget > POWER_BUDGET_CAP {
        return Err(HeroForgeError::PowerBudgetExceeded {
            budget,
            cap: POWER_BUDGET_CAP,
        });
    }

    Ok(())
}
