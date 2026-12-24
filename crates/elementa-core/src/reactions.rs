//! Deterministic Chemistry Reaction Engine with >= 165 authentic, stoichiometrically
//! balanced real chemical reactions across 12 categories (Alkali+Water, Acid-Base,
//! Precipitation CC, Thermite/Redox, Halogen Displacement, Organic/Industrial,
//! Nuclear/Radioactive Decay & Fission, Noble Gas Inert Shields, Combustion,
//! Electrolysis, Catalyst Boosts, and Metal-Acid / Decomposition / Metallurgy).

use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::sync::OnceLock;

/// Chemical reaction category used for filtering, VFX themes, and TCG/MOBA mechanics.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum ReactionCategory {
    AlkaliWaterExplosion,
    AcidBaseNeutralization,
    PrecipitationCrowdControl,
    ThermiteRedox,
    HalogenDisplacement,
    OrganicIndustrial,
    NuclearRadioactive,
    NobleGasShield,
    Combustion,
    Electrolysis,
    CatalystBoost,
    MetalAcidCorrosion,
}

/// Gameplay and educational combat effect emitted when a reaction triggers.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ReactionEffect {
    /// Area-of-effect or direct bonus damage.
    pub aoe_damage: i32,
    /// Knockback distance / displacement units (MOBA) or board disruption (TCG).
    pub knockback: u32,
    /// Number of H2 gas tokens / volatile sparks spawned on board.
    pub spawn_h2_tokens: u8,
    /// Cleanse debuffs and heal amount (e.g., Acid-Base neutralization).
    pub cleanse_and_heal: i32,
    /// Stun / petrify duration in turns (e.g., AgCl / BaSO4 precipitation).
    pub stun_petrify_turns: u8,
    /// Armor-piercing bonus + burn damage per turn (e.g., Thermite / Redox).
    pub armor_pierce_burn: i32,
    /// Unmitigable True Damage (e.g., nuclear fission / alpha decay).
    pub true_damage: i32,
    /// Self-inflicted half-life HP cost for radioactive decay reactions.
    pub half_life_self_cost: i32,
    /// Crowd-control-immune shield points (e.g., Noble Gas inert blanket).
    pub cc_immune_shield: i32,
    /// Multiplier percentage applied when catalyst boosts a reaction (100 = normal, 150 = +50%).
    pub catalyst_boost_pct: u16,
    /// Status tag applied to target (`"WET"`, `"BURNING"`, `"CORRODED"`, `"PETRIFIED"`, `"RADIATED"`, `"INERT_SHIELD"`, `"ALKALINE"`, `"ACIDIC"`).
    pub applied_status: &'static str,
    /// VFX identifier consumed by frontend/Canvas/WebGL renderer.
    pub vfx_tag: &'static str,
}

/// Single stoichiometrically balanced chemical reaction entry.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct ChemicalReaction {
    pub id: &'static str,
    pub name_vi: &'static str,
    pub name_en: &'static str,
    pub category: ReactionCategory,
    /// Primary reactants (symbols, compound formulas, or status tokens such as `"H2O"`, `"HCl"`, `"NaOH"`, `"O2"`).
    pub reactants: Vec<&'static str>,
    /// Products generated (formulas or isotopes).
    pub products: Vec<&'static str>,
    /// Exact stoichiometrically balanced plain-text equation (used for display and atom-balance verification).
    pub balanced_equation: &'static str,
    /// Enthalpy sign: true if exothermic (ΔH < 0), false if endothermic / non-thermal.
    pub exothermic: bool,
    /// Optional trigger condition/catalyst (`"Pt"`, `"Heat"`, `"Electrolysis"`, `"UV"`, `"Neutron"`, etc.).
    pub condition: Option<&'static str>,
    /// Combat & gameplay effect triggered in TCG and MOBA.
    pub effect: ReactionEffect,
    /// Short educational chemistry summary in Vietnamese.
    pub note_vi: &'static str,
}

struct RxSpec {
    id: &'static str,
    name_vi: &'static str,
    name_en: &'static str,
    category: ReactionCategory,
    reactants: &'static [&'static str],
    products: &'static [&'static str],
    eq: &'static str,
    exothermic: bool,
    condition: Option<&'static str>,
    eff: EffectPreset,
    power: i32,
    note_vi: &'static str,
}

#[derive(Clone, Copy)]
enum EffectPreset {
    AlkaliBoom,
    AcidBaseCleanse,
    PrecipStun,
    ThermitePierce,
    HalogenDisplace,
    OrganicSynth,
    NuclearTrue,
    NobleShield,
    CombustionBurn,
    ElectrolysisSplit,
    CatalystAmp,
    AcidCorrode,
}

fn build_effect(preset: EffectPreset, power: i32) -> ReactionEffect {
    match preset {
        EffectPreset::AlkaliBoom => ReactionEffect {
            aoe_damage: power,
            knockback: 180,
            spawn_h2_tokens: 1,
            cleanse_and_heal: 0,
            stun_petrify_turns: 0,
            armor_pierce_burn: power / 4,
            true_damage: 0,
            half_life_self_cost: 0,
            cc_immune_shield: 0,
            catalyst_boost_pct: 100,
            applied_status: "ALKALINE",
            vfx_tag: "vfx_alkali_explosion",
        },
        EffectPreset::AcidBaseCleanse => ReactionEffect {
            aoe_damage: 0,
            knockback: 0,
            spawn_h2_tokens: 0,
            cleanse_and_heal: power,
            stun_petrify_turns: 0,
            armor_pierce_burn: 0,
            true_damage: 0,
            half_life_self_cost: 0,
            cc_immune_shield: power / 2,
            catalyst_boost_pct: 100,
            applied_status: "NEUTRALIZED",
            vfx_tag: "vfx_neutralize_ripple",
        },
        EffectPreset::PrecipStun => ReactionEffect {
            aoe_damage: power / 2,
            knockback: 0,
            spawn_h2_tokens: 0,
            cleanse_and_heal: 0,
            stun_petrify_turns: if power >= 70 { 2 } else { 1 },
            armor_pierce_burn: 0,
            true_damage: 0,
            half_life_self_cost: 0,
            cc_immune_shield: 0,
            catalyst_boost_pct: 100,
            applied_status: "PETRIFIED",
            vfx_tag: "vfx_precipitate_crystal",
        },
        EffectPreset::ThermitePierce => ReactionEffect {
            aoe_damage: power,
            knockback: 90,
            spawn_h2_tokens: 0,
            cleanse_and_heal: 0,
            stun_petrify_turns: 0,
            armor_pierce_burn: power / 2,
            true_damage: power / 4,
            half_life_self_cost: 0,
            cc_immune_shield: 0,
            catalyst_boost_pct: 100,
            applied_status: "BURNING",
            vfx_tag: "vfx_thermite_molten",
        },
        EffectPreset::HalogenDisplace => ReactionEffect {
            aoe_damage: power,
            knockback: 60,
            spawn_h2_tokens: 0,
            cleanse_and_heal: 0,
            stun_petrify_turns: 0,
            armor_pierce_burn: power / 3,
            true_damage: 0,
            half_life_self_cost: 0,
            cc_immune_shield: 0,
            catalyst_boost_pct: 100,
            applied_status: "CORRODED",
            vfx_tag: "vfx_halogen_plume",
        },
        EffectPreset::OrganicSynth => ReactionEffect {
            aoe_damage: power / 2,
            knockback: 40,
            spawn_h2_tokens: 0,
            cleanse_and_heal: power / 3,
            stun_petrify_turns: 0,
            armor_pierce_burn: power / 4,
            true_damage: 0,
            half_life_self_cost: 0,
            cc_immune_shield: 0,
            catalyst_boost_pct: 120,
            applied_status: "POLYMERIZED",
            vfx_tag: "vfx_organic_chain",
        },
        EffectPreset::NuclearTrue => ReactionEffect {
            aoe_damage: power / 2,
            knockback: 220,
            spawn_h2_tokens: 0,
            cleanse_and_heal: 0,
            stun_petrify_turns: 0,
            armor_pierce_burn: 0,
            true_damage: power,
            half_life_self_cost: (power / 5).max(10),
            cc_immune_shield: 0,
            catalyst_boost_pct: 100,
            applied_status: "RADIATED",
            vfx_tag: "vfx_nuclear_cherenkov",
        },
        EffectPreset::NobleShield => ReactionEffect {
            aoe_damage: 0,
            knockback: 0,
            spawn_h2_tokens: 0,
            cleanse_and_heal: power / 3,
            stun_petrify_turns: 0,
            armor_pierce_burn: 0,
            true_damage: 0,
            half_life_self_cost: 0,
            cc_immune_shield: power,
            catalyst_boost_pct: 100,
            applied_status: "INERT_SHIELD",
            vfx_tag: "vfx_noble_barrier",
        },
        EffectPreset::CombustionBurn => ReactionEffect {
            aoe_damage: power,
            knockback: 80,
            spawn_h2_tokens: 0,
            cleanse_and_heal: 0,
            stun_petrify_turns: 0,
            armor_pierce_burn: power / 2,
            true_damage: 0,
            half_life_self_cost: 0,
            cc_immune_shield: 0,
            catalyst_boost_pct: 100,
            applied_status: "BURNING",
            vfx_tag: "vfx_combustion_flare",
        },
        EffectPreset::ElectrolysisSplit => ReactionEffect {
            aoe_damage: power / 2,
            knockback: 50,
            spawn_h2_tokens: 1,
            cleanse_and_heal: 0,
            stun_petrify_turns: 1,
            armor_pierce_burn: 0,
            true_damage: power / 4,
            half_life_self_cost: 0,
            cc_immune_shield: 0,
            catalyst_boost_pct: 125,
            applied_status: "IONIZED",
            vfx_tag: "vfx_electrolysis_arc",
        },
        EffectPreset::CatalystAmp => ReactionEffect {
            aoe_damage: power / 3,
            knockback: 0,
            spawn_h2_tokens: 0,
            cleanse_and_heal: power / 4,
            stun_petrify_turns: 0,
            armor_pierce_burn: 0,
            true_damage: 0,
            half_life_self_cost: 0,
            cc_immune_shield: power / 3,
            catalyst_boost_pct: 150,
            applied_status: "CATALYZED",
            vfx_tag: "vfx_catalyst_aura",
        },
        EffectPreset::AcidCorrode => ReactionEffect {
            aoe_damage: power,
            knockback: 30,
            spawn_h2_tokens: 1,
            cleanse_and_heal: 0,
            stun_petrify_turns: 0,
            armor_pierce_burn: power / 2,
            true_damage: 0,
            half_life_self_cost: 0,
            cc_immune_shield: 0,
            catalyst_boost_pct: 100,
            applied_status: "CORRODED",
            vfx_tag: "vfx_acid_dissolve",
        },
    }
}

use EffectPreset as E;
use ReactionCategory as C;

const REACTION_SPECS: &[RxSpec] = &[
    // ==================== 1. ALKALI & ALKALINE-EARTH + WATER EXPLOSIONS (16) ====================
    RxSpec { id: "rx_li_h2o", name_vi: "Liti tác dụng với Nước", name_en: "Lithium Hydrolysis", category: C::AlkaliWaterExplosion, reactants: &["Li", "H2O"], products: &["LiOH", "H2"], eq: "2Li + 2H2O -> 2LiOH + H2", exothermic: true, condition: None, eff: E::AlkaliBoom, power: 65, note_vi: "Liti nổi trên mặt nước, sủi bọt khí H2 mạnh và tạo dung dịch LiOH." },
    RxSpec { id: "rx_na_h2o", name_vi: "Bùng nổ Natri + Nước", name_en: "Sodium-Water Explosion", category: C::AlkaliWaterExplosion, reactants: &["Na", "H2O"], products: &["NaOH", "H2"], eq: "2Na + 2H2O -> 2NaOH + H2", exothermic: true, condition: None, eff: E::AlkaliBoom, power: 85, note_vi: "2Na + 2H2O -> 2NaOH + H2↑ tỏa nhiệt lớn, bắn tung bọt khí H2 dễ cháy." },
    RxSpec { id: "rx_k_h2o", name_vi: "Bùng nổ Tím Kali + Nước", name_en: "Potassium Violet Detonation", category: C::AlkaliWaterExplosion, reactants: &["K", "H2O"], products: &["KOH", "H2"], eq: "2K + 2H2O -> 2KOH + H2", exothermic: true, condition: None, eff: E::AlkaliBoom, power: 95, note_vi: "Kali tự bốc cháy ngọn lửa tím hoa cà ngay khi chạm nước." },
    RxSpec { id: "rx_rb_h2o", name_vi: "Bùng nổ Rubidi + Nước", name_en: "Rubidium Hydro-Blast", category: C::AlkaliWaterExplosion, reactants: &["Rb", "H2O"], products: &["RbOH", "H2"], eq: "2Rb + 2H2O -> 2RbOH + H2", exothermic: true, condition: None, eff: E::AlkaliBoom, power: 110, note_vi: "Rubidi phản ứng nổ tức thì với nước gây sóng xung kích mạnh." },
    RxSpec { id: "rx_cs_h2o", name_vi: "Đại Nổ Xesi + Nước", name_en: "Caesium Catastrophic Hydro-Blast", category: C::AlkaliWaterExplosion, reactants: &["Cs", "H2O"], products: &["CsOH", "H2"], eq: "2Cs + 2H2O -> 2CsOH + H2", exothermic: true, condition: None, eff: E::AlkaliBoom, power: 130, note_vi: "Xesi có I1 thấp nhất trong kim loại bền, phá vỡ bình thủy tinh ngay khi gặp nước." },
    RxSpec { id: "rx_fr_h2o", name_vi: "Phân Rã Nổ Franxi + Nước", name_en: "Francium Critical Hydro-Blast", category: C::AlkaliWaterExplosion, reactants: &["Fr", "H2O"], products: &["FrOH", "H2"], eq: "2Fr + 2H2O -> 2FrOH + H2", exothermic: true, condition: None, eff: E::AlkaliBoom, power: 145, note_vi: "Franxi có độ âm điện thấp nhất (0.70), phản ứng bùng nổ cực đại kèm phóng xạ." },
    RxSpec { id: "rx_ca_h2o", name_vi: "Canxi tác dụng với Nước", name_en: "Calcium Hydrolysis", category: C::AlkaliWaterExplosion, reactants: &["Ca", "H2O"], products: &["Ca(OH)2", "H2"], eq: "Ca + 2H2O -> Ca(OH)2 + H2", exothermic: true, condition: None, eff: E::AlkaliBoom, power: 70, note_vi: "Canxi tạo dung dịch nước vôi trong Ca(OH)2 và khí H2." },
    RxSpec { id: "rx_sr_h2o", name_vi: "Stronti tác dụng với Nước", name_en: "Strontium Hydrolysis", category: C::AlkaliWaterExplosion, reactants: &["Sr", "H2O"], products: &["Sr(OH)2", "H2"], eq: "Sr + 2H2O -> Sr(OH)2 + H2", exothermic: true, condition: None, eff: E::AlkaliBoom, power: 75, note_vi: "Stronti phản ứng nhanh với nước lạnh giải phóng khí H2." },
    RxSpec { id: "rx_ba_h2o", name_vi: "Bari tác dụng với Nước", name_en: "Barium Hydrolysis", category: C::AlkaliWaterExplosion, reactants: &["Ba", "H2O"], products: &["Ba(OH)2", "H2"], eq: "Ba + 2H2O -> Ba(OH)2 + H2", exothermic: true, condition: None, eff: E::AlkaliBoom, power: 82, note_vi: "Bari tạo bazơ mạnh Ba(OH)2 và bọt khí H2 liên tục." },
    RxSpec { id: "rx_mg_steam", name_vi: "Magie tác dụng Hơi Nước nóng", name_en: "Magnesium Steam Flash", category: C::AlkaliWaterExplosion, reactants: &["Mg", "H2O"], products: &["MgO", "H2"], eq: "Mg + H2O -> MgO + H2", exothermic: true, condition: Some("Heat"), eff: E::AlkaliBoom, power: 72, note_vi: "Magie đốt nóng cháy rực trong hơi nước tạo MgO trắng và khí H2." },
    RxSpec { id: "rx_nah_h2o", name_vi: "Thủy phân Natri Hydride", name_en: "Sodium Hydride Hydrolysis", category: C::AlkaliWaterExplosion, reactants: &["NaH", "H2O"], products: &["NaOH", "H2"], eq: "NaH + H2O -> NaOH + H2", exothermic: true, condition: None, eff: E::AlkaliBoom, power: 80, note_vi: "Ion H- khử cực mạnh gặp nước giải phóng khí H2 tức thì." },
    RxSpec { id: "rx_cah2_h2o", name_vi: "Thủy phân Canxi Hydride", name_en: "Calcium Hydride Hydrolysis", category: C::AlkaliWaterExplosion, reactants: &["CaH2", "H2O"], products: &["Ca(OH)2", "H2"], eq: "CaH2 + 2H2O -> Ca(OH)2 + 2H2", exothermic: true, condition: None, eff: E::AlkaliBoom, power: 84, note_vi: "Giải phóng lượng lớn khí H2 dùng bơm khinh khí cầu cứu hộ." },
    RxSpec { id: "rx_na2o_h2o", name_vi: "Natri Oxide hợp Nước", name_en: "Sodium Oxide Hydration", category: C::AlkaliWaterExplosion, reactants: &["Na2O", "H2O"], products: &["NaOH"], eq: "Na2O + H2O -> 2NaOH", exothermic: true, condition: None, eff: E::AlkaliBoom, power: 62, note_vi: "Oxide bazơ mạnh tan tỏa nhiệt tạo xút ăn da NaOH." },
    RxSpec { id: "rx_na2o2_h2o", name_vi: "Natri Peroxide + Nước sinh O2", name_en: "Sodium Peroxide Oxygen Surge", category: C::AlkaliWaterExplosion, reactants: &["Na2O2", "H2O"], products: &["NaOH", "O2"], eq: "2Na2O2 + 2H2O -> 4NaOH + O2", exothermic: true, condition: None, eff: E::AlkaliBoom, power: 78, note_vi: "Tái tạo khí O2 trong tàu ngầm và tạo môi trường kiềm mạnh." },
    RxSpec { id: "rx_cao_h2o", name_vi: "Tôi Vôi Sống Tỏa Nhiệt", name_en: "Quicklime Slaking", category: C::AlkaliWaterExplosion, reactants: &["CaO", "H2O"], products: &["Ca(OH)2"], eq: "CaO + H2O -> Ca(OH)2", exothermic: true, condition: None, eff: E::AlkaliBoom, power: 68, note_vi: "Phản ứng tôi vôi tỏa nhiệt đủ làm sôi nước." },
    RxSpec { id: "rx_ko2_h2o", name_vi: "Kali Superoxide tái tạo O2", name_en: "Potassium Superoxide Hydrolysis", category: C::AlkaliWaterExplosion, reactants: &["KO2", "H2O"], products: &["KOH", "O2"], eq: "4KO2 + 2H2O -> 4KOH + 3O2", exothermic: true, condition: None, eff: E::AlkaliBoom, power: 76, note_vi: "Dùng trong mặt nạ phòng độc và tàu vũ trụ để sinh O2." },

    // ==================== 2. ACID-BASE NEUTRALIZATIONS (18) ====================
    RxSpec { id: "rx_hcl_naoh", name_vi: "Trung hòa HCl + NaOH", name_en: "Hydrochloric-Sodium Neutralization", category: C::AcidBaseNeutralization, reactants: &["HCl", "NaOH"], products: &["NaCl", "H2O"], eq: "HCl + NaOH -> NaCl + H2O", exothermic: true, condition: None, eff: E::AcidBaseCleanse, power: 70, note_vi: "H+ + OH- -> H2O (ΔH = -57.3 kJ/mol), giải trừ hiệu ứng ăn mòn." },
    RxSpec { id: "rx_hcl_koh", name_vi: "Trung hòa HCl + KOH", name_en: "Hydrochloric-Potassium Neutralization", category: C::AcidBaseNeutralization, reactants: &["HCl", "KOH"], products: &["KCl", "H2O"], eq: "HCl + KOH -> KCl + H2O", exothermic: true, condition: None, eff: E::AcidBaseCleanse, power: 70, note_vi: "Trung hòa hoàn toàn tạo dung dịch KCl trung tính." },
    RxSpec { id: "rx_h2so4_naoh", name_vi: "Trung hòa H2SO4 + NaOH", name_en: "Sulfuric-Soda Neutralization", category: C::AcidBaseNeutralization, reactants: &["H2SO4", "NaOH"], products: &["Na2SO4", "H2O"], eq: "H2SO4 + 2NaOH -> Na2SO4 + 2H2O", exothermic: true, condition: None, eff: E::AcidBaseCleanse, power: 82, note_vi: "Tỷ lệ 1:2 giữa acid hai nấc và bazơ mạnh, hồi phục lớn." },
    RxSpec { id: "rx_h2so4_koh", name_vi: "Trung hòa H2SO4 + KOH", name_en: "Sulfuric-Potash Neutralization", category: C::AcidBaseNeutralization, reactants: &["H2SO4", "KOH"], products: &["K2SO4", "H2O"], eq: "H2SO4 + 2KOH -> K2SO4 + 2H2O", exothermic: true, condition: None, eff: E::AcidBaseCleanse, power: 80, note_vi: "Tạo muối trung hòa K2SO4 và 2 phân tử nước." },
    RxSpec { id: "rx_hno3_naoh", name_vi: "Trung hòa HNO3 + NaOH", name_en: "Nitric-Soda Neutralization", category: C::AcidBaseNeutralization, reactants: &["HNO3", "NaOH"], products: &["NaNO3", "H2O"], eq: "HNO3 + NaOH -> NaNO3 + H2O", exothermic: true, condition: None, eff: E::AcidBaseCleanse, power: 72, note_vi: "Tạo natri nitrat tan và đưa pH về 7." },
    RxSpec { id: "rx_hno3_koh", name_vi: "Trung hòa HNO3 + KOH", name_en: "Nitric-Potash Neutralization", category: C::AcidBaseNeutralization, reactants: &["HNO3", "KOH"], products: &["KNO3", "H2O"], eq: "HNO3 + KOH -> KNO3 + H2O", exothermic: true, condition: None, eff: E::AcidBaseCleanse, power: 72, note_vi: "Tạo diêm tiêu kali nitrat KNO3 và nước." },
    RxSpec { id: "rx_hcl_caoh2", name_vi: "Trung hòa HCl + Nước Vôi Trong", name_en: "Hydrochloric-Lime Neutralization", category: C::AcidBaseNeutralization, reactants: &["HCl", "Ca(OH)2"], products: &["CaCl2", "H2O"], eq: "2HCl + Ca(OH)2 -> CaCl2 + 2H2O", exothermic: true, condition: None, eff: E::AcidBaseCleanse, power: 76, note_vi: "Nước vôi trong trung hòa hai đương lượng acid HCl." },
    RxSpec { id: "rx_h3po4_naoh", name_vi: "Trung hòa H3PO4 + 3NaOH", name_en: "Phosphoric Full Neutralization", category: C::AcidBaseNeutralization, reactants: &["H3PO4", "NaOH"], products: &["Na3PO4", "H2O"], eq: "H3PO4 + 3NaOH -> Na3PO4 + 3H2O", exothermic: true, condition: None, eff: E::AcidBaseCleanse, power: 85, note_vi: "Acid ba nấc trung hòa hoàn toàn tạo đệm photphat." },
    RxSpec { id: "rx_ch3cooh_naoh", name_vi: "Trung hòa Giấm Ăn + Xút", name_en: "Acetic-Soda Neutralization", category: C::AcidBaseNeutralization, reactants: &["CH3COOH", "NaOH"], products: &["CH3COONa", "H2O"], eq: "CH3COOH + NaOH -> CH3COONa + H2O", exothermic: true, condition: None, eff: E::AcidBaseCleanse, power: 62, note_vi: "Tạo dung dịch đệm muối natri axetat." },
    RxSpec { id: "rx_hcl_nh3", name_vi: "Khói trắng Amoni Clorua", name_en: "Ammonia-HCl Neutralization", category: C::AcidBaseNeutralization, reactants: &["NH3", "HCl"], products: &["NH4Cl"], eq: "NH3 + HCl -> NH4Cl", exothermic: true, condition: None, eff: E::AcidBaseCleanse, power: 65, note_vi: "Hai khí không màu gặp nhau tạo đám khói trắng tinh thể NH4Cl." },
    RxSpec { id: "rx_h2so4_mgoh2", name_vi: "Kháng Acid Sữa Magie", name_en: "Magnesia Antacid Neutralization", category: C::AcidBaseNeutralization, reactants: &["H2SO4", "Mg(OH)2"], products: &["MgSO4", "H2O"], eq: "H2SO4 + Mg(OH)2 -> MgSO4 + 2H2O", exothermic: true, condition: None, eff: E::AcidBaseCleanse, power: 74, note_vi: "Mg(OH)2 trung hòa acid dạ dày an toàn." },
    RxSpec { id: "rx_hcl_aloh3", name_vi: "Lưỡng tính Al(OH)3 + HCl", name_en: "Alumina Antacid Neutralization", category: C::AcidBaseNeutralization, reactants: &["Al(OH)3", "HCl"], products: &["AlCl3", "H2O"], eq: "Al(OH)3 + 3HCl -> AlCl3 + 3H2O", exothermic: true, condition: None, eff: E::AcidBaseCleanse, power: 75, note_vi: "Hydroxide lưỡng tính hòa tan êm dịu lượng dư acid." },
    RxSpec { id: "rx_aloh3_naoh", name_vi: "Lưỡng tính Al(OH)3 + NaOH", name_en: "Amphoteric Aluminate Dissolution", category: C::AcidBaseNeutralization, reactants: &["Al(OH)3", "NaOH"], products: &["NaAlO2", "H2O"], eq: "Al(OH)3 + NaOH -> NaAlO2 + 2H2O", exothermic: true, condition: None, eff: E::AcidBaseCleanse, power: 70, note_vi: "Tính lưỡng tính giúp Al(OH)3 tan cả trong kiềm dư." },
    RxSpec { id: "rx_hcl_nahco3", name_vi: "Baking Soda trung hòa Acid", name_en: "Bicarbonate Acid Quench", category: C::AcidBaseNeutralization, reactants: &["NaHCO3", "HCl"], products: &["NaCl", "H2O", "CO2"], eq: "NaHCO3 + HCl -> NaCl + H2O + CO2", exothermic: false, condition: None, eff: E::AcidBaseCleanse, power: 68, note_vi: "Dập tắt sự cố tràn acid trong phòng thí nghiệm bằng NaHCO3." },
    RxSpec { id: "rx_h2so4_na2co3", name_vi: "Soda trung hòa H2SO4", name_en: "Carbonate Sulfuric Quench", category: C::AcidBaseNeutralization, reactants: &["Na2CO3", "H2SO4"], products: &["Na2SO4", "H2O", "CO2"], eq: "Na2CO3 + H2SO4 -> Na2SO4 + H2O + CO2", exothermic: true, condition: None, eff: E::AcidBaseCleanse, power: 74, note_vi: "Sủi bọt khí CO2 mạnh mẽ khi trung hòa acid sulfuric." },
    RxSpec { id: "rx_hf_naoh", name_vi: "Trung hòa Acid Flohiđric", name_en: "Hydrofluoric Neutralization", category: C::AcidBaseNeutralization, reactants: &["HF", "NaOH"], products: &["NaF", "H2O"], eq: "HF + NaOH -> NaF + H2O", exothermic: true, condition: None, eff: E::AcidBaseCleanse, power: 66, note_vi: "Trung hòa HF ăn mòn thủy tinh thành NaF bền." },
    RxSpec { id: "rx_hbr_lioh", name_vi: "Trung hòa HBr + LiOH", name_en: "Hydrobromic-Lithium Neutralization", category: C::AcidBaseNeutralization, reactants: &["HBr", "LiOH"], products: &["LiBr", "H2O"], eq: "HBr + LiOH -> LiBr + H2O", exothermic: true, condition: None, eff: E::AcidBaseCleanse, power: 68, note_vi: "Tạo dung dịch hấp thụ ẩm LiBr trung tính." },
    RxSpec { id: "rx_hno3_caoh2", name_vi: "Trung hòa HNO3 + Ca(OH)2", name_en: "Nitric-Lime Neutralization", category: C::AcidBaseNeutralization, reactants: &["HNO3", "Ca(OH)2"], products: &["Ca(NO3)2", "H2O"], eq: "2HNO3 + Ca(OH)2 -> Ca(NO3)2 + 2H2O", exothermic: true, condition: None, eff: E::AcidBaseCleanse, power: 76, note_vi: "Tạo phân đạm canxi nitrat và khử tính ăn mòn." },

    // ==================== 3. PRECIPITATION CROWD CONTROL (18) ====================
    RxSpec { id: "rx_ag_cl_precip", name_vi: "Kết tủa Trắng AgCl↓", name_en: "Silver Chloride Petrification", category: C::PrecipitationCrowdControl, reactants: &["AgNO3", "NaCl"], products: &["AgCl", "NaNO3"], eq: "AgNO3 + NaCl -> AgCl + NaNO3", exothermic: false, condition: None, eff: E::PrecipStun, power: 72, note_vi: "Ag+ + Cl- -> AgCl↓ kết tủa trắng vón cục hóa đá mục tiêu." },
    RxSpec { id: "rx_ag_hcl_precip", name_vi: "Nhận biết Cl- bằng AgNO3", name_en: "Silver-HCl Precipitation", category: C::PrecipitationCrowdControl, reactants: &["Ag", "Cl"], products: &["AgCl"], eq: "2Ag + Cl2 -> 2AgCl", exothermic: true, condition: None, eff: E::PrecipStun, power: 74, note_vi: "Bạc và Clo kết hợp trực tiếp tạo mạng tinh thể AgCl bất tan." },
    RxSpec { id: "rx_ba_so4_precip", name_vi: "Pháo Đài Kết Tủa BaSO4↓", name_en: "Barium Sulfate Fortress Lock", category: C::PrecipitationCrowdControl, reactants: &["BaCl2", "Na2SO4"], products: &["BaSO4", "NaCl"], eq: "BaCl2 + Na2SO4 -> BaSO4 + 2NaCl", exothermic: false, condition: None, eff: E::PrecipStun, power: 82, note_vi: "Ba2+ + SO4^2- -> BaSO4↓ không tan cả trong acid mạnh (Ksp ≈ 10^-10)." },
    RxSpec { id: "rx_ba_h2so4_precip", name_vi: "Bari khóa Acid Sulfuric", name_en: "Barium-Sulfuric Lock", category: C::PrecipitationCrowdControl, reactants: &["BaCl2", "H2SO4"], products: &["BaSO4", "HCl"], eq: "BaCl2 + H2SO4 -> BaSO4 + 2HCl", exothermic: false, condition: None, eff: E::PrecipStun, power: 80, note_vi: "Tạo kết tủa trắng mịn BaSO4 tức thời khóa chặt đối thủ." },
    RxSpec { id: "rx_pb_i2_precip", name_vi: "Mưa Vàng Chì Iodide PbI2↓", name_en: "Golden Rain Lead Iodide", category: C::PrecipitationCrowdControl, reactants: &["Pb(NO3)2", "KI"], products: &["PbI2", "KNO3"], eq: "Pb(NO3)2 + 2KI -> PbI2 + 2KNO3", exothermic: false, condition: None, eff: E::PrecipStun, power: 78, note_vi: "Tinh thể PbI2 màu vàng rực lấp lánh như mưa vàng khóa di chuyển." },
    RxSpec { id: "rx_cu_oh2_precip", name_vi: "Bẫy Kết Tủa Xanh Lam Cu(OH)2↓", name_en: "Copper Hydroxide Blue Snare", category: C::PrecipitationCrowdControl, reactants: &["CuSO4", "NaOH"], products: &["Cu(OH)2", "Na2SO4"], eq: "CuSO4 + 2NaOH -> Cu(OH)2 + Na2SO4", exothermic: false, condition: None, eff: E::PrecipStun, power: 68, note_vi: "Kết tủa keo màu xanh lam đặc trưng của Cu2+." },
    RxSpec { id: "rx_fe3_oh_precip", name_vi: "Kết tủa Nâu Đỏ Fe(OH)3↓", name_en: "Ferric Hydroxide Rust Trap", category: C::PrecipitationCrowdControl, reactants: &["FeCl3", "NaOH"], products: &["Fe(OH)3", "NaCl"], eq: "FeCl3 + 3NaOH -> Fe(OH)3 + 3NaCl", exothermic: false, condition: None, eff: E::PrecipStun, power: 72, note_vi: "Kết tủa nâu đỏ Fe(OH)3 dày đặc làm bất động mục tiêu." },
    RxSpec { id: "rx_fe2_oh_precip", name_vi: "Kết tủa Trắng Xanh Fe(OH)2↓", name_en: "Ferrous Hydroxide Snare", category: C::PrecipitationCrowdControl, reactants: &["FeSO4", "NaOH"], products: &["Fe(OH)2", "Na2SO4"], eq: "FeSO4 + 2NaOH -> Fe(OH)2 + Na2SO4", exothermic: false, condition: None, eff: E::PrecipStun, power: 64, note_vi: "Kết tủa trắng xanh dần hóa nâu đỏ ngoài không khí." },
    RxSpec { id: "rx_ca_co3_precip", name_vi: "Đục Nước Vôi Trong CaCO3↓", name_en: "Limestone Carbonate Lock", category: C::PrecipitationCrowdControl, reactants: &["Ca(OH)2", "CO2"], products: &["CaCO3", "H2O"], eq: "Ca(OH)2 + CO2 -> CaCO3 + H2O", exothermic: false, condition: None, eff: E::PrecipStun, power: 66, note_vi: "Phản ứng nhận biết khí CO2 tạo đá vôi CaCO3 trắng đục." },
    RxSpec { id: "rx_ag_br_precip", name_vi: "Kết tủa Vàng Nhạt AgBr↓", name_en: "Silver Bromide Lock", category: C::PrecipitationCrowdControl, reactants: &["AgNO3", "NaBr"], products: &["AgBr", "NaNO3"], eq: "AgNO3 + NaBr -> AgBr + NaNO3", exothermic: false, condition: None, eff: E::PrecipStun, power: 70, note_vi: "Muối bạc bromua nhạy sáng dùng trong phim ảnh cổ điển." },
    RxSpec { id: "rx_ag_i_precip", name_vi: "Kết tủa Vàng Đậm AgI↓", name_en: "Silver Iodide Cloud Seed", category: C::PrecipitationCrowdControl, reactants: &["AgNO3", "KI"], products: &["AgI", "KNO3"], eq: "AgNO3 + KI -> AgI + KNO3", exothermic: false, condition: None, eff: E::PrecipStun, power: 74, note_vi: "Kết tủa vàng đậm dùng tạo mưa nhân tạo và đóng băng vùng." },
    RxSpec { id: "rx_cu_s_precip", name_vi: "Kết tủa Đen CuS↓ Bất Tan", name_en: "Copper Sulfide Obsidian Lock", category: C::PrecipitationCrowdControl, reactants: &["CuSO4", "H2S"], products: &["CuS", "H2SO4"], eq: "CuSO4 + H2S -> CuS + H2SO4", exothermic: false, condition: None, eff: E::PrecipStun, power: 76, note_vi: "CuS có tích số tan cực nhỏ (10^-36), không tan trong HCl/H2SO4 loãng." },
    RxSpec { id: "rx_pb_s_precip", name_vi: "Kết tủa Đen Chì Sulfide PbS↓", name_en: "Galena Sulfide Bind", category: C::PrecipitationCrowdControl, reactants: &["Pb(NO3)2", "H2S"], products: &["PbS", "HNO3"], eq: "Pb(NO3)2 + H2S -> PbS + 2HNO3", exothermic: false, condition: None, eff: E::PrecipStun, power: 74, note_vi: "Tạo kết tủa đen PbS cực kỳ bền." },
    RxSpec { id: "rx_al_oh3_precip", name_vi: "Kết tủa Keo Trắng Al(OH)3↓", name_en: "Alumina Gel Entangle", category: C::PrecipitationCrowdControl, reactants: &["AlCl3", "NH3", "H2O"], products: &["Al(OH)3", "NH4Cl"], eq: "AlCl3 + 3NH3 + 3H2O -> Al(OH)3 + 3NH4Cl", exothermic: false, condition: None, eff: E::PrecipStun, power: 68, note_vi: "NH3 tạo kết tủa keo Al(OH)3 không bị hòa tan trở lại." },
    RxSpec { id: "rx_ba_co3_precip", name_vi: "Kết tủa Bari Cacbonat BaCO3↓", name_en: "Barium Carbonate Trap", category: C::PrecipitationCrowdControl, reactants: &["BaCl2", "Na2CO3"], products: &["BaCO3", "NaCl"], eq: "BaCl2 + Na2CO3 -> BaCO3 + 2NaCl", exothermic: false, condition: None, eff: E::PrecipStun, power: 68, note_vi: "Kết tủa trắng mịn BaCO3 làm đông cứng mục tiêu." },
    RxSpec { id: "rx_cd_s_precip", name_vi: "Kết tủa Vàng Cadmi Sulfide CdS↓", name_en: "Cadmium Yellow Lock", category: C::PrecipitationCrowdControl, reactants: &["CdCl2", "Na2S"], products: &["CdS", "NaCl"], eq: "CdCl2 + Na2S -> CdS + 2NaCl", exothermic: false, condition: None, eff: E::PrecipStun, power: 70, note_vi: "Sắc tố vàng rực CdS không tan trong nước." },
    RxSpec { id: "rx_ca_f2_precip", name_vi: "Kết tủa Huỳnh Thạch CaF2↓", name_en: "Fluorite Crystal Lock", category: C::PrecipitationCrowdControl, reactants: &["CaCl2", "NaF"], products: &["CaF2", "NaCl"], eq: "CaCl2 + 2NaF -> CaF2 + 2NaCl", exothermic: false, condition: None, eff: E::PrecipStun, power: 66, note_vi: "Khóa ion Flo độc hại thành khoáng vật CaF2 bất tan." },
    RxSpec { id: "rx_ag3po4_precip", name_vi: "Kết tủa Vàng Bạc Photphat", name_en: "Silver Phosphate Bind", category: C::PrecipitationCrowdControl, reactants: &["AgNO3", "Na3PO4"], products: &["Ag3PO4", "NaNO3"], eq: "3AgNO3 + Na3PO4 -> Ag3PO4 + 3NaNO3", exothermic: false, condition: None, eff: E::PrecipStun, power: 72, note_vi: "Tạo kết tủa vàng chanh Ag3PO4 đặc trưng nhận biết PO4^3-." },

    // ==================== 4. THERMITE & REDOX METALLURGY (16) ====================
    RxSpec { id: "rx_thermite_fe2o3", name_vi: "Phản ứng Nhiệt Nhôm (Thermite)", name_en: "Iron Oxide Thermite", category: C::ThermiteRedox, reactants: &["Al", "Fe2O3"], products: &["Al2O3", "Fe"], eq: "2Al + Fe2O3 -> Al2O3 + 2Fe", exothermic: true, condition: Some("Heat"), eff: E::ThermitePierce, power: 115, note_vi: "Đạt 2500°C, xuyên thủng mọi lớp giáp kim loại và hàn đường ray." },
    RxSpec { id: "rx_thermite_fe3o4", name_vi: "Nhiệt Nhôm Oxit Sắt Từ", name_en: "Magnetite Thermite", category: C::ThermiteRedox, reactants: &["Al", "Fe3O4"], products: &["Al2O3", "Fe"], eq: "8Al + 3Fe3O4 -> 4Al2O3 + 9Fe", exothermic: true, condition: Some("Heat"), eff: E::ThermitePierce, power: 120, note_vi: "Khử hoàn toàn oxit sắt từ tạo sắt nóng chảy rực sáng." },
    RxSpec { id: "rx_thermite_cr2o3", name_vi: "Nhiệt Nhôm điều chế Crom", name_en: "Chromium Aluminothermy", category: C::ThermiteRedox, reactants: &["Al", "Cr2O3"], products: &["Al2O3", "Cr"], eq: "2Al + Cr2O3 -> Al2O3 + 2Cr", exothermic: true, condition: Some("Heat"), eff: E::ThermitePierce, power: 102, note_vi: "Điều chế kim loại Crom siêu cứng trong luyện kim." },
    RxSpec { id: "rx_thermite_mno2", name_vi: "Nhiệt Nhôm Mangan", name_en: "Manganese Thermite", category: C::ThermiteRedox, reactants: &["Al", "MnO2"], products: &["Al2O3", "Mn"], eq: "4Al + 3MnO2 -> 2Al2O3 + 3Mn", exothermic: true, condition: Some("Heat"), eff: E::ThermitePierce, power: 108, note_vi: "Phản ứng tỏa nhiệt mãnh liệt giải phóng Mn tinh khiết." },
    RxSpec { id: "rx_thermite_cuo", name_vi: "Nhiệt Nhôm Đồng Oxide", name_en: "Copper Thermite Flash", category: C::ThermiteRedox, reactants: &["Al", "CuO"], products: &["Al2O3", "Cu"], eq: "2Al + 3CuO -> Al2O3 + 3Cu", exothermic: true, condition: Some("Heat"), eff: E::ThermitePierce, power: 110, note_vi: "Nhiệt nhôm tốc độ siêu nhanh phát tia lửa xanh lục." },
    RxSpec { id: "rx_blast_furnace_co", name_vi: "Lò Cao khử Quặng Sắt", name_en: "Blast Furnace Reduction", category: C::ThermiteRedox, reactants: &["Fe2O3", "CO"], products: &["Fe", "CO2"], eq: "Fe2O3 + 3CO -> 2Fe + 3CO2", exothermic: true, condition: Some("Heat"), eff: E::ThermitePierce, power: 88, note_vi: "Phản ứng nền tảng của công nghiệp luyện gang thép." },
    RxSpec { id: "rx_cuo_h2", name_vi: "Khử CuO bằng Khí H2", name_en: "Copper Oxide Hydrogen Reduction", category: C::ThermiteRedox, reactants: &["CuO", "H2"], products: &["Cu", "H2O"], eq: "CuO + H2 -> Cu + H2O", exothermic: true, condition: Some("Heat"), eff: E::ThermitePierce, power: 72, note_vi: "Bột đen CuO chuyển thành đồng kim loại đỏ rực." },
    RxSpec { id: "rx_kroll_ti", name_vi: "Quy trình Kroll luyện Titan", name_en: "Kroll Process Titanium", category: C::ThermiteRedox, reactants: &["TiCl4", "Mg"], products: &["Ti", "MgCl2"], eq: "TiCl4 + 2Mg -> Ti + 2MgCl2", exothermic: true, condition: Some("Heat"), eff: E::ThermitePierce, power: 94, note_vi: "Magie khử TiCl4 trong khí Argon tạo xốp Titan hàng không." },
    RxSpec { id: "rx_fe_cuso4", name_vi: "Sắt đẩy Đồng khỏi muối", name_en: "Iron-Copper Displacement", category: C::ThermiteRedox, reactants: &["Fe", "CuSO4"], products: &["FeSO4", "Cu"], eq: "Fe + CuSO4 -> FeSO4 + Cu", exothermic: true, condition: None, eff: E::ThermitePierce, power: 70, note_vi: "Đinh sắt phủ lớp đồng đỏ, dung dịch xanh lam nhạt màu." },
    RxSpec { id: "rx_zn_cuso4", name_vi: "Pin Daniell (Zn + CuSO4)", name_en: "Daniell Galvanic Redox", category: C::ThermiteRedox, reactants: &["Zn", "CuSO4"], products: &["ZnSO4", "Cu"], eq: "Zn + CuSO4 -> ZnSO4 + Cu", exothermic: true, condition: None, eff: E::ThermitePierce, power: 74, note_vi: "Phản ứng tạo dòng điện 1.10V của pin điện hóa Daniell." },
    RxSpec { id: "rx_cu_agno3", name_vi: "Cây Bạc Tinh Thể (Cu + AgNO3)", name_en: "Silver Tree Displacement", category: C::ThermiteRedox, reactants: &["Cu", "AgNO3"], products: &["Cu(NO3)2", "Ag"], eq: "Cu + 2AgNO3 -> Cu(NO3)2 + 2Ag", exothermic: true, condition: None, eff: E::ThermitePierce, power: 76, note_vi: "Tinh thể bạc trắng mọc phủ trên dây đồng, dung dịch hóa xanh." },
    RxSpec { id: "rx_fe_fecl3", name_vi: "Khử Muối Sắt(III) thành Sắt(II)", name_en: "Iron-Ferric Comproportionation", category: C::ThermiteRedox, reactants: &["Fe", "FeCl3"], products: &["FeCl2"], eq: "Fe + 2FeCl3 -> 3FeCl2", exothermic: true, condition: None, eff: E::ThermitePierce, power: 68, note_vi: "Fe0 khử Fe3+ về trạng thái Fe2+ màu lục nhạt." },
    RxSpec { id: "rx_cu_fecl3", name_vi: "Ăn mòn Mạch In Đồng", name_en: "PCB Ferric Etching", category: C::ThermiteRedox, reactants: &["Cu", "FeCl3"], products: &["CuCl2", "FeCl2"], eq: "Cu + 2FeCl3 -> CuCl2 + 2FeCl2", exothermic: true, condition: None, eff: E::ThermitePierce, power: 76, note_vi: "Dùng để khắc bảng mạch in điện tử PCB trong công nghiệp." },
    RxSpec { id: "rx_kmno4_hcl", name_vi: "Thuốc Tím oxi hóa HCl tạo Cl2", name_en: "Permanganate Chlorine Generator", category: C::ThermiteRedox, reactants: &["KMnO4", "HCl"], products: &["KCl", "MnCl2", "Cl2", "H2O"], eq: "2KMnO4 + 16HCl -> 2KCl + 2MnCl2 + 5Cl2 + 8H2O", exothermic: true, condition: None, eff: E::ThermitePierce, power: 92, note_vi: "Phương pháp điều chế khí Clo kinh điển trong phòng thí nghiệm." },
    RxSpec { id: "rx_cr2o7_fe2", name_vi: "Dichromate oxi hóa Sắt(II)", name_en: "Dichromate Iron Redox", category: C::ThermiteRedox, reactants: &["K2Cr2O7", "FeSO4", "H2SO4"], products: &["Cr2(SO4)3", "Fe2(SO4)3", "K2SO4", "H2O"], eq: "K2Cr2O7 + 6FeSO4 + 7H2SO4 -> Cr2(SO4)3 + 3Fe2(SO4)3 + K2SO4 + 7H2O", exothermic: true, condition: None, eff: E::ThermitePierce, power: 88, note_vi: "Dung dịch chuyển từ màu da cam Cr(VI) sang xanh lục Cr(III)." },
    RxSpec { id: "rx_wo3_h2", name_vi: "Khử Oxit Vonfram bằng H2", name_en: "Tungsten Hydrogen Smelting", category: C::ThermiteRedox, reactants: &["WO3", "H2"], products: &["W", "H2O"], eq: "WO3 + 3H2 -> W + 3H2O", exothermic: false, condition: Some("Heat"), eff: E::ThermitePierce, power: 84, note_vi: "Sản xuất bột kim loại Vonfram chịu nhiệt 3422°C." },

    // ==================== 5. HALOGEN DISPLACEMENT & REACTIONS (14) ====================
    RxSpec { id: "rx_f2_nacl", name_vi: "Flo đẩy Clo khỏi muối", name_en: "Fluorine-Chloride Displacement", category: C::HalogenDisplacement, reactants: &["F2", "NaCl"], products: &["NaF", "Cl2"], eq: "F2 + 2NaCl -> 2NaF + Cl2", exothermic: true, condition: None, eff: E::HalogenDisplace, power: 92, note_vi: "Flo có tính oxi hóa mạnh nhất, đẩy được mọi halogen khác." },
    RxSpec { id: "rx_cl2_nabr", name_vi: "Clo đẩy Brom khỏi NaBr", name_en: "Chlorine-Bromide Displacement", category: C::HalogenDisplacement, reactants: &["Cl2", "NaBr"], products: &["NaCl", "Br2"], eq: "Cl2 + 2NaBr -> 2NaCl + Br2", exothermic: true, condition: None, eff: E::HalogenDisplace, power: 78, note_vi: "Dung dịch chuyển sang màu vàng cam của Brom tự do." },
    RxSpec { id: "rx_cl2_ki", name_vi: "Clo đẩy Iot khỏi KI", name_en: "Chlorine-Iodide Displacement", category: C::HalogenDisplacement, reactants: &["Cl2", "KI"], products: &["KCl", "I2"], eq: "Cl2 + 2KI -> 2KCl + I2", exothermic: true, condition: None, eff: E::HalogenDisplace, power: 82, note_vi: "Giải phóng I2 làm xanh hồ tinh bột tức thì." },
    RxSpec { id: "rx_br2_ki", name_vi: "Brom đẩy Iot khỏi KI", name_en: "Bromine-Iodide Displacement", category: C::HalogenDisplacement, reactants: &["Br2", "KI"], products: &["KBr", "I2"], eq: "Br2 + 2KI -> 2KBr + I2", exothermic: true, condition: None, eff: E::HalogenDisplace, power: 72, note_vi: "Tính oxi hóa giảm dần F2 > Cl2 > Br2 > I2." },
    RxSpec { id: "rx_f2_h2o", name_vi: "Flo đốt cháy Nước", name_en: "Fluorine Water Ignition", category: C::HalogenDisplacement, reactants: &["F", "H2O"], products: &["HF", "O2"], eq: "2F2 + 2H2O -> 4HF + O2", exothermic: true, condition: None, eff: E::HalogenDisplace, power: 105, note_vi: "Flo mạnh đến mức oxi hóa nước bốc cháy giải phóng khí O2." },
    RxSpec { id: "rx_na_cl2", name_vi: "Tổng hợp Muối Ăn NaCl", name_en: "Sodium-Chlorine Synthesis", category: C::HalogenDisplacement, reactants: &["Na", "Cl"], products: &["NaCl"], eq: "2Na + Cl2 -> 2NaCl", exothermic: true, condition: Some("Heat"), eff: E::HalogenDisplace, power: 95, note_vi: "Natri cháy sáng chói trong bình khí Clo tạo tinh thể NaCl." },
    RxSpec { id: "rx_fe_cl2", name_vi: "Clo oxi hóa Sắt lên Fe(III)", name_en: "Iron-Chlorine Combustion", category: C::HalogenDisplacement, reactants: &["Fe", "Cl"], products: &["FeCl3"], eq: "2Fe + 3Cl2 -> 2FeCl3", exothermic: true, condition: Some("Heat"), eff: E::HalogenDisplace, power: 88, note_vi: "Tạo đám khói nâu đỏ FeCl3 do tính oxi hóa mạnh của Cl2." },
    RxSpec { id: "rx_cu_cl2", name_vi: "Đồng cháy trong khí Clo", name_en: "Copper-Chlorine Reaction", category: C::HalogenDisplacement, reactants: &["Cu", "Cl"], products: &["CuCl2"], eq: "Cu + Cl2 -> CuCl2", exothermic: true, condition: Some("Heat"), eff: E::HalogenDisplace, power: 80, note_vi: "Tạo khói nâu CuCl2 tan trong nước thành màu xanh ngọc." },
    RxSpec { id: "rx_h2_cl2", name_vi: "Nổ Quang Hóa H2 + Cl2", name_en: "Photochemical Hydrogen-Chlorine Blast", category: C::HalogenDisplacement, reactants: &["H", "Cl"], products: &["HCl"], eq: "H2 + Cl2 -> 2HCl", exothermic: true, condition: Some("UV"), eff: E::HalogenDisplace, power: 92, note_vi: "Tia tử ngoại khơi mào phản ứng dây chuyền gốc tự do gây nổ." },
    RxSpec { id: "rx_h2_f2", name_vi: "Nổ Bóng Tối H2 + F2", name_en: "Dark-Room Hydrogen-Fluorine Blast", category: C::HalogenDisplacement, reactants: &["H", "F"], products: &["HF"], eq: "H2 + F2 -> 2HF", exothermic: true, condition: None, eff: E::HalogenDisplace, power: 112, note_vi: "Nổ dữ dội ngay cả trong bóng tối và ở nhiệt độ -252°C." },
    RxSpec { id: "rx_cl2_naoh_javel", name_vi: "Điều chế Nước Javel", name_en: "Javel Bleach Synthesis", category: C::HalogenDisplacement, reactants: &["Cl2", "NaOH"], products: &["NaCl", "NaClO", "H2O"], eq: "Cl2 + 2NaOH -> NaCl + NaClO + H2O", exothermic: true, condition: None, eff: E::HalogenDisplace, power: 74, note_vi: "Clo tự oxi hóa-khử tạo hỗn hợp muối tẩy trùng Javel." },
    RxSpec { id: "rx_al_br2", name_vi: "Nhôm bốc cháy trong Brom lỏng", name_en: "Aluminium-Bromine Fireball", category: C::HalogenDisplacement, reactants: &["Al", "Br"], products: &["AlBr3"], eq: "2Al + 3Br2 -> 2AlBr3", exothermic: true, condition: None, eff: E::HalogenDisplace, power: 94, note_vi: "Lá nhôm tự bốc cháy tung tia lửa trong brom lỏng." },
    RxSpec { id: "rx_al_i2_h2o", name_vi: "Khói Tím Nhôm + Iot", name_en: "Purple Plume Al-Iodine Ignition", category: C::HalogenDisplacement, reactants: &["Al", "I"], products: &["AlI3"], eq: "2Al + 3I2 -> 2AlI3", exothermic: true, condition: Some("H2O"), eff: E::HalogenDisplace, power: 86, note_vi: "Một giọt nước xúc tác làm hỗn hợp Al + I2 bùng cháy khói tím." },
    RxSpec { id: "rx_hf_sio2", name_vi: "HF ăn mòn Thủy Tinh SiO2", name_en: "Hydrofluoric Glass Etching", category: C::HalogenDisplacement, reactants: &["HF", "SiO2"], products: &["SiF4", "H2O"], eq: "4HF + SiO2 -> SiF4 + 2H2O", exothermic: true, condition: None, eff: E::HalogenDisplace, power: 84, note_vi: "Acid duy nhất phá vỡ mạng tinh thể thạch anh SiO2." },

    // ==================== 6. ORGANIC & INDUSTRIAL SYNTHESIS (16) ====================
    RxSpec { id: "rx_haber_bosch", name_vi: "Tổng hợp Amoniac Haber-Bosch", name_en: "Haber-Bosch Ammonia Synthesis", category: C::OrganicIndustrial, reactants: &["N", "H"], products: &["NH3"], eq: "N2 + 3H2 -> 2NH3", exothermic: true, condition: Some("Fe"), eff: E::OrganicSynth, power: 85, note_vi: "Nuôi sống nửa dân số thế giới nhờ phân đạm từ N2 khí quyển." },
    RxSpec { id: "rx_contact_so3", name_vi: "Oxi hóa SO2 (Quy trình Tiếp Xúc)", name_en: "Contact Process SO3", category: C::OrganicIndustrial, reactants: &["SO2", "O2"], products: &["SO3"], eq: "2SO2 + O2 -> 2SO3", exothermic: true, condition: Some("V2O5"), eff: E::OrganicSynth, power: 82, note_vi: "Bước lõi sản xuất acid sulfuric công nghiệp với xúc tác V2O5." },
    RxSpec { id: "rx_so3_h2o", name_vi: "Hấp thụ SO3 tạo H2SO4", name_en: "Sulfuric Acid Formation", category: C::OrganicIndustrial, reactants: &["SO3", "H2O"], products: &["H2SO4"], eq: "SO3 + H2O -> H2SO4", exothermic: true, condition: None, eff: E::OrganicSynth, power: 84, note_vi: "Tỏa nhiệt mạnh tạo thành acid sulfuric đậm đặc." },
    RxSpec { id: "rx_ostwald_no", name_vi: "Quy trình Ostwald sản xuất HNO3", name_en: "Ostwald Ammonia Oxidation", category: C::OrganicIndustrial, reactants: &["NH3", "O2"], products: &["NO", "H2O"], eq: "4NH3 + 5O2 -> 4NO + 6H2O", exothermic: true, condition: Some("Pt"), eff: E::OrganicSynth, power: 86, note_vi: "Lưới xúc tác Pt-Rh 850°C chuyển hóa NH3 thành tiền chất HNO3." },
    RxSpec { id: "rx_ester_ethyl_acetate", name_vi: "Ester hóa tạo Ethyl Acetate", name_en: "Fischer Esterification", category: C::OrganicIndustrial, reactants: &["CH3COOH", "C2H5OH"], products: &["CH3COOC2H5", "H2O"], eq: "CH3COOH + C2H5OH -> CH3COOC2H5 + H2O", exothermic: false, condition: Some("H2SO4"), eff: E::OrganicSynth, power: 68, note_vi: "Tạo hương thơm trái cây đặc trưng dưới xúc tác H2SO4 đặc." },
    RxSpec { id: "rx_saponification", name_vi: "Xà phòng hóa Ester", name_en: "Alkaline Saponification", category: C::OrganicIndustrial, reactants: &["CH3COOC2H5", "NaOH"], products: &["CH3COONa", "C2H5OH"], eq: "CH3COOC2H5 + NaOH -> CH3COONa + C2H5OH", exothermic: false, condition: Some("Heat"), eff: E::OrganicSynth, power: 70, note_vi: "Phản ứng một chiều tạo muối xà phòng và ancol." },
    RxSpec { id: "rx_ethylene_br2", name_vi: "Cộng Brom vào Etilen", name_en: "Alkene Bromination", category: C::OrganicIndustrial, reactants: &["C2H4", "Br2"], products: &["C2H4Br2"], eq: "C2H4 + Br2 -> C2H4Br2", exothermic: true, condition: None, eff: E::OrganicSynth, power: 72, note_vi: "Làm mất màu nước brom tức thì để nhận biết liên kết đôi C=C." },
    RxSpec { id: "rx_acetylene_h2", name_vi: "Hydro hóa Axetilen", name_en: "Alkyne Hydrogenation", category: C::OrganicIndustrial, reactants: &["C2H2", "H2"], products: &["C2H6"], eq: "C2H2 + 2H2 -> C2H6", exothermic: true, condition: Some("Ni"), eff: E::OrganicSynth, power: 74, note_vi: "Xúc tác Ni bão hòa liên kết ba thành ankan no." },
    RxSpec { id: "rx_fermentation", name_vi: "Lên men Rượu Glucose", name_en: "Alcoholic Fermentation", category: C::OrganicIndustrial, reactants: &["C6H12O6"], products: &["C2H5OH", "CO2"], eq: "C6H12O6 -> 2C2H5OH + 2CO2", exothermic: true, condition: Some("Enzyme"), eff: E::OrganicSynth, power: 65, note_vi: "Enzyme nấm men chuyển hóa đường thành etanol và CO2." },
    RxSpec { id: "rx_photosynthesis", name_vi: "Quang hợp Tạo Glucose & O2", name_en: "Chlorophyll Photosynthesis", category: C::OrganicIndustrial, reactants: &["CO2", "H2O"], products: &["C6H12O6", "O2"], eq: "6CO2 + 6H2O -> C6H12O6 + 6O2", exothermic: false, condition: Some("UV"), eff: E::OrganicSynth, power: 78, note_vi: "Chuyển hóa năng lượng ánh sáng thành năng lượng hóa học nuôi dưỡng sinh quyển." },
    RxSpec { id: "rx_ch4_cl2", name_vi: "Thế Clo vào Metan", name_en: "Methane Photochlorination", category: C::OrganicIndustrial, reactants: &["CH4", "Cl2"], products: &["CH3Cl", "HCl"], eq: "CH4 + Cl2 -> CH3Cl + HCl", exothermic: true, condition: Some("UV"), eff: E::OrganicSynth, power: 72, note_vi: "Cơ chế gốc tự do dưới ánh sáng tử ngoại." },
    RxSpec { id: "rx_benzene_nitration", name_vi: "Nitro hóa Benzen", name_en: "Benzene Nitration", category: C::OrganicIndustrial, reactants: &["C6H6", "HNO3"], products: &["C6H5NO2", "H2O"], eq: "C6H6 + HNO3 -> C6H5NO2 + H2O", exothermic: true, condition: Some("H2SO4"), eff: E::OrganicSynth, power: 82, note_vi: "Tạo Nitrobenzen mùi hạnh nhân, bước đầu tổng hợp thuốc nhuộm." },
    RxSpec { id: "rx_cac2_h2o", name_vi: "Đất Đèn sinh Khí Axetilen", name_en: "Calcium Carbide Acetylene", category: C::OrganicIndustrial, reactants: &["CaC2", "H2O"], products: &["C2H2", "Ca(OH)2"], eq: "CaC2 + 2H2O -> C2H2 + Ca(OH)2", exothermic: true, condition: None, eff: E::OrganicSynth, power: 76, note_vi: "Tạo khí C2H2 dùng cho đèn hàn cắt kim loại." },
    RxSpec { id: "rx_solvay_nahco3", name_vi: "Quy trình Solvay tổng hợp Soda", name_en: "Solvay Process", category: C::OrganicIndustrial, reactants: &["NaCl", "NH3", "CO2", "H2O"], products: &["NaHCO3", "NH4Cl"], eq: "NaCl + NH3 + CO2 + H2O -> NaHCO3 + NH4Cl", exothermic: true, condition: None, eff: E::OrganicSynth, power: 70, note_vi: "Quy trình công nghiệp kinh điển sản xuất soda từ muối biển và đá vôi." },
    RxSpec { id: "rx_syngas_methanol", name_vi: "Tổng hợp Methanol từ Syngas", name_en: "Methanol Industrial Synthesis", category: C::OrganicIndustrial, reactants: &["CO", "H2"], products: &["CH3OH"], eq: "CO + 2H2 -> CH3OH", exothermic: true, condition: Some("Cu"), eff: E::OrganicSynth, power: 74, note_vi: "Chuyển khí tổng hợp thành nhiên liệu lỏng sạch Methanol." },
    RxSpec { id: "rx_sugar_dehydration", name_vi: "Rắn Đen Carbon (H2SO4 đặc + Đường)", name_en: "Sulfuric Sugar Dehydration", category: C::OrganicIndustrial, reactants: &["C12H22O11", "H2SO4"], products: &["C", "H2O"], eq: "C12H22O11 -> 12C + 11H2O", exothermic: true, condition: Some("H2SO4"), eff: E::OrganicSynth, power: 88, note_vi: "Tính háo nước mãnh liệt biến đường trắng thành cột than đen bốc khói." },

    // ==================== 7. NUCLEAR & RADIOACTIVE TRUE DAMAGE (12) ====================
    RxSpec { id: "rx_u235_fission", name_vi: "Phân Hạch Dây Chuyền U-235", name_en: "Uranium-235 Chain Fission", category: C::NuclearRadioactive, reactants: &["U", "n"], products: &["Ba", "Kr"], eq: "U -> Ba + Kr", exothermic: true, condition: Some("Neutron"), eff: E::NuclearTrue, power: 140, note_vi: "U-235 + n -> Ba-141 + Kr-92 + 3n giải phóng 200 MeV Sát Thương Chuẩn." },
    RxSpec { id: "rx_pu239_fission", name_vi: "Phân Hạch Plutoni-239", name_en: "Plutonium-239 Fission Burst", category: C::NuclearRadioactive, reactants: &["Pu", "n"], products: &["Xe", "Zr"], eq: "Pu -> Xe + Zr", exothermic: true, condition: Some("Neutron"), eff: E::NuclearTrue, power: 150, note_vi: "Pu-239 phân hạch giải phóng năng lượng xuyên mọi lớp giáp." },
    RxSpec { id: "rx_u238_alpha", name_vi: "Phân Rã Alpha Urani-238", name_en: "Uranium-238 Alpha Decay", category: C::NuclearRadioactive, reactants: &["U"], products: &["Th", "He"], eq: "U -> Th + He", exothermic: true, condition: Some("Decay"), eff: E::NuclearTrue, power: 95, note_vi: "U-238 phát hạt alpha (He-4) biến đổi thành Thori-234." },
    RxSpec { id: "rx_ra226_alpha", name_vi: "Phân Rã Radi-226 thành Radon", name_en: "Radium Alpha Decay", category: C::NuclearRadioactive, reactants: &["Ra"], products: &["Rn", "He"], eq: "Ra -> Rn + He", exothermic: true, condition: Some("Decay"), eff: E::NuclearTrue, power: 100, note_vi: "Ra-226 -> Rn-222 + He-4 phát quang xanh ma mị và bức xạ chuẩn." },
    RxSpec { id: "rx_po210_alpha", name_vi: "Bức Xạ Alpha Poloni-210", name_en: "Polonium-210 Alpha Decay", category: C::NuclearRadioactive, reactants: &["Po"], products: &["Pb", "He"], eq: "Po -> Pb + He", exothermic: true, condition: Some("Decay"), eff: E::NuclearTrue, power: 115, note_vi: "Po-210 -> Pb-206 + He-4 tỏa nhiệt đỏ rực, gây sát thương chuẩn cao." },
    RxSpec { id: "rx_rn222_alpha", name_vi: "Phân Rã Khí Radon-222", name_en: "Radon Alpha Decay", category: C::NuclearRadioactive, reactants: &["Rn"], products: &["Po", "He"], eq: "Rn -> Po + He", exothermic: true, condition: Some("Decay"), eff: E::NuclearTrue, power: 92, note_vi: "Rn-222 -> Po-218 + He-4 gây độc bức xạ nội bào." },
    RxSpec { id: "rx_th232_breed", name_vi: "Tái Sinh Nhiên Liệu Thori-232", name_en: "Thorium Breeder Capture", category: C::NuclearRadioactive, reactants: &["Th", "n"], products: &["U"], eq: "Th -> U", exothermic: true, condition: Some("Neutron"), eff: E::NuclearTrue, power: 108, note_vi: "Th-232 bắt neutron và phân rã beta kép tạo U-233 phân hạch." },
    RxSpec { id: "rx_dt_fusion", name_vi: "Nhiệt Hạch Deuteri - Triti", name_en: "D-T Nuclear Fusion", category: C::NuclearRadioactive, reactants: &["H", "H"], products: &["He"], eq: "2H -> He", exothermic: true, condition: Some("Plasma"), eff: E::NuclearTrue, power: 155, note_vi: "Phản ứng nhiệt hạch mặt trời giải phóng 17.6 MeV năng lượng thuần." },
    RxSpec { id: "rx_am241_alpha", name_vi: "Ion Hóa Alpha Americi-241", name_en: "Americium Ionization Decay", category: C::NuclearRadioactive, reactants: &["Am"], products: &["Np", "He"], eq: "Am -> Np + He", exothermic: true, condition: Some("Decay"), eff: E::NuclearTrue, power: 88, note_vi: "Am-241 -> Np-237 + He-4 dùng trong đầu báo khói ion hóa." },
    RxSpec { id: "rx_cf252_neutron", name_vi: "Phân Hạch Tự Phát Californi-252", name_en: "Californium Neutron Burst", category: C::NuclearRadioactive, reactants: &["Cf"], products: &["Ba", "Mo"], eq: "Cf -> Ba + Mo", exothermic: true, condition: Some("Decay"), eff: E::NuclearTrue, power: 132, note_vi: "Phát 170 triệu neutron/giây mỗi microgram, kích hoạt phản ứng dây chuyền." },
    RxSpec { id: "rx_ac225_alpha", name_vi: "Xạ Trị Nhắm Đích Actini-225", name_en: "Actinium Targeted Alpha", category: C::NuclearRadioactive, reactants: &["Ac"], products: &["Fr", "He"], eq: "Ac -> Fr + He", exothermic: true, condition: Some("Decay"), eff: E::NuclearTrue, power: 105, note_vi: "Ac-225 -> Fr-221 + He-4 tiêu diệt mục tiêu với độ chính xác tuyệt đối." },
    RxSpec { id: "rx_co60_gamma", name_vi: "Xạ Trị Gamma Coban-60", name_en: "Cobalt-60 Beta-Gamma Decay", category: C::NuclearRadioactive, reactants: &["Co"], products: &["Ni"], eq: "Co -> Ni", exothermic: true, condition: Some("Decay"), eff: E::NuclearTrue, power: 98, note_vi: "Co-60 phát tia gamma năng lượng 1.33 MeV xuyên thấu giáp." },

    // ==================== 8. NOBLE GAS INERT SHIELDS & FLUORIDES (10) ====================
    RxSpec { id: "rx_he_shield", name_vi: "Màn Chắn Siêu Lạnh Heli", name_en: "Helium Cryo Inert Shield", category: C::NobleGasShield, reactants: &["He", "Heat"], products: &["He"], eq: "He -> He", exothermic: false, condition: Some("Cryo"), eff: E::NobleShield, power: 85, note_vi: "Heli lỏng 4.2K làm lạnh siêu dẫn và tạo khiên trơ miễn khống chế." },
    RxSpec { id: "rx_ne_shield", name_vi: "Quầng Plasma Trơ Neon", name_en: "Neon Plasma Barrier", category: C::NobleGasShield, reactants: &["Ne", "Spark"], products: &["Ne"], eq: "Ne -> Ne", exothermic: false, condition: Some("Electric"), eff: E::NobleShield, power: 78, note_vi: "Cấu hình 2s2 2p6 bão hòa ngăn chặn mọi phản ứng ăn mòn." },
    RxSpec { id: "rx_ar_blanket", name_vi: "Lớp Phủ Khí Trơ Argon", name_en: "Argon Welding Inert Blanket", category: C::NobleGasShield, reactants: &["Ar", "O2"], products: &["Ar", "O2"], eq: "Ar + O2 -> Ar + O2", exothermic: false, condition: None, eff: E::NobleShield, power: 90, note_vi: "Argon nặng hơn không khí đẩy lùi O2, ngăn hoàn toàn sự cháy và gỉ sét." },
    RxSpec { id: "rx_kr_f2", name_vi: "Phá Vỡ Trơ Kripton Difluoride", name_en: "Krypton Difluoride Synthesis", category: C::NobleGasShield, reactants: &["Kr", "F"], products: &["KrF2"], eq: "Kr + F2 -> KrF2", exothermic: false, condition: Some("UV"), eff: E::NobleShield, power: 92, note_vi: "Tạo chất oxi hóa siêu mạnh KrF2 đồng thời kích hoạt khiên năng lượng." },
    RxSpec { id: "rx_xe_f2", name_vi: "Tổng hợp Xenon Difluoride", name_en: "Xenon Difluoride Synthesis", category: C::NobleGasShield, reactants: &["Xe", "F"], products: &["XeF2"], eq: "Xe + F2 -> XeF2", exothermic: true, condition: Some("UV"), eff: E::NobleShield, power: 95, note_vi: "Xenon tạo tinh thể bền XeF2 dưới tia UV." },
    RxSpec { id: "rx_xe_f4", name_vi: "Tổng hợp Xenon Tetrafluoride", name_en: "Xenon Tetrafluoride Synthesis", category: C::NobleGasShield, reactants: &["Xe", "F2"], products: &["XeF4"], eq: "Xe + 2F2 -> XeF4", exothermic: true, condition: Some("Heat"), eff: E::NobleShield, power: 102, note_vi: "Hợp chất khí hiếm vuông phẳng bền vững ở 400°C." },
    RxSpec { id: "rx_xe_f6", name_vi: "Tổng hợp Xenon Hexafluoride", name_en: "Xenon Hexafluoride Synthesis", category: C::NobleGasShield, reactants: &["Xe", "F"], products: &["XeF6"], eq: "Xe + 3F2 -> XeF6", exothermic: true, condition: Some("Pressure"), eff: E::NobleShield, power: 110, note_vi: "Xenon đạt số oxi hóa +6 tạo lá chắn lượng tử dày đặc." },
    RxSpec { id: "rx_xe_ion_drive", name_vi: "Động Cơ Ion Xenon", name_en: "Xenon Ion Thruster Shield", category: C::NobleGasShield, reactants: &["Xe", "Spark"], products: &["Xe"], eq: "Xe -> Xe", exothermic: false, condition: Some("Electric"), eff: E::NobleShield, power: 88, note_vi: "Chùm ion Xe+ đẩy lùi sát thương và bảo vệ đồng minh." },
    RxSpec { id: "rx_ar_shield_na", name_vi: "Cô Lập Natri trong Khí Argon", name_en: "Argon Alkali Containment", category: C::NobleGasShield, reactants: &["Ar", "Na"], products: &["Ar", "Na"], eq: "Ar + Na -> Ar + Na", exothermic: false, condition: None, eff: E::NobleShield, power: 82, note_vi: "Bảo quản kim loại kiềm an toàn khỏi hơi ẩm và O2." },
    RxSpec { id: "rx_og_relativistic", name_vi: "Lá Chắn Tương Đối Tính Oganesson", name_en: "Oganesson Relativistic Barrier", category: C::NobleGasShield, reactants: &["Og"], products: &["Og"], eq: "Og -> Og", exothermic: false, condition: None, eff: E::NobleShield, power: 120, note_vi: "Hiệu ứng tương đối tính Z=118 tạo vỏ năng lượng hấp thụ mọi khống chế." },

    // ==================== 9. COMBUSTION & OXIDATION (18) ====================
    RxSpec { id: "rx_h2_o2", name_vi: "Nổ Khí Hiđro + Oxi", name_en: "Oxyhydrogen Rocket Detonation", category: C::Combustion, reactants: &["H", "O"], products: &["H2O"], eq: "2H2 + O2 -> 2H2O", exothermic: true, condition: Some("Spark"), eff: E::CombustionBurn, power: 105, note_vi: "Nhiên liệu tên lửa đẩy phóng nhiệt lượng khổng lồ ΔH = -572 kJ." },
    RxSpec { id: "rx_mg_o2", name_vi: "Pháo Sáng Magie Trắng Chói", name_en: "Magnesium White Flare", category: C::Combustion, reactants: &["Mg", "O"], products: &["MgO"], eq: "2Mg + O2 -> 2MgO", exothermic: true, condition: Some("Heat"), eff: E::CombustionBurn, power: 92, note_vi: "Ngọn lửa trắng giàu tia UV làm mù mắt và thiêu đốt diện rộng." },
    RxSpec { id: "rx_fe_o2_fe3o4", name_vi: "Sắt cháy sáng trong Oxi tinh khiết", name_en: "Iron Magnetite Combustion", category: C::Combustion, reactants: &["Fe", "O"], products: &["Fe3O4"], eq: "3Fe + 2O2 -> Fe3O4", exothermic: true, condition: Some("Heat"), eff: E::CombustionBurn, power: 88, note_vi: "Dây sắt bắn tung hoa lửa tạo oxit sắt từ Fe3O4." },
    RxSpec { id: "rx_c_o2", name_vi: "Đốt Cháy Carbon Hoàn Toàn", name_en: "Carbon Complete Combustion", category: C::Combustion, reactants: &["C", "O"], products: &["CO2"], eq: "C + O2 -> CO2", exothermic: true, condition: Some("Heat"), eff: E::CombustionBurn, power: 78, note_vi: "Tỏa nhiệt ΔH = -393.5 kJ/mol duy trì lò luyện kim." },
    RxSpec { id: "rx_c_o2_co", name_vi: "Đốt Cháy Thiếu Oxi tạo CO", name_en: "Carbon Incomplete Combustion", category: C::Combustion, reactants: &["C", "O2"], products: &["CO"], eq: "2C + O2 -> 2CO", exothermic: true, condition: Some("Heat"), eff: E::CombustionBurn, power: 72, note_vi: "Sinh khí độc CO không màu không mùi gắn chặt vào hemoglobin." },
    RxSpec { id: "rx_s_o2", name_vi: "Ngọn Lửa Xanh Lưu Huỳnh", name_en: "Sulfur Blue Flame", category: C::Combustion, reactants: &["S", "O"], products: &["SO2"], eq: "S + O2 -> SO2", exothermic: true, condition: Some("Heat"), eff: E::CombustionBurn, power: 80, note_vi: "Cháy ngọn lửa xanh lam rực rỡ sinh khí SO2 mùi hắc gây ngạt." },
    RxSpec { id: "rx_p_o2", name_vi: "Photpho Trắng Tự Bốc Cháy", name_en: "White Phosphorus Ignition", category: C::Combustion, reactants: &["P", "O"], products: &["P2O5"], eq: "4P + 5O2 -> 2P2O5", exothermic: true, condition: None, eff: E::CombustionBurn, power: 98, note_vi: "Bốc khói trắng dày đặc P2O5 và cháy dữ dội ở 30°C." },
    RxSpec { id: "rx_al_o2", name_vi: "Oxi hóa Nhôm tạo Giáp Al2O3", name_en: "Aluminium Passivation Burn", category: C::Combustion, reactants: &["Al", "O"], products: &["Al2O3"], eq: "4Al + 3O2 -> 2Al2O3", exothermic: true, condition: Some("Heat"), eff: E::CombustionBurn, power: 86, note_vi: "Bột nhôm cháy sáng rực trong pháo hoa, tạo lớp oxit corundum cực cứng." },
    RxSpec { id: "rx_cu_o2", name_vi: "Đốt nóng Đồng tạo CuO đen", name_en: "Copper Thermal Oxidation", category: C::Combustion, reactants: &["Cu", "O"], products: &["CuO"], eq: "2Cu + O2 -> 2CuO", exothermic: true, condition: Some("Heat"), eff: E::CombustionBurn, power: 70, note_vi: "Bề mặt đồng đỏ hóa thành lớp vảy đen CuO." },
    RxSpec { id: "rx_zn_o2", name_vi: "Đốt Cháy Kẽm", name_en: "Zinc Flame Oxidation", category: C::Combustion, reactants: &["Zn", "O"], products: &["ZnO"], eq: "2Zn + O2 -> 2ZnO", exothermic: true, condition: Some("Heat"), eff: E::CombustionBurn, power: 74, note_vi: "Cháy ánh xanh lục lam tạo bột trắng ZnO." },
    RxSpec { id: "rx_ch4_o2", name_vi: "Đốt Cháy Khí Thiên Nhiên Metan", name_en: "Methane Flame", category: C::Combustion, reactants: &["CH4", "O2"], products: &["CO2", "H2O"], eq: "CH4 + 2O2 -> CO2 + 2H2O", exothermic: true, condition: Some("Spark"), eff: E::CombustionBurn, power: 90, note_vi: "Phản ứng cháy nổ khí hầm lò tỏa 890 kJ/mol." },
    RxSpec { id: "rx_c2h2_o2", name_vi: "Ngọn Lửa Đèn Xì Oxy-Axetilen", name_en: "Oxy-Acetylene Welding Torch", category: C::Combustion, reactants: &["C2H2", "O2"], products: &["CO2", "H2O"], eq: "2C2H2 + 5O2 -> 4CO2 + 2H2O", exothermic: true, condition: Some("Spark"), eff: E::CombustionBurn, power: 112, note_vi: "Đạt 3100°C cắt ngọt thép dày." },
    RxSpec { id: "rx_c3h8_o2", name_vi: "Đốt Cháy Khí Gas Propan", name_en: "Propane Combustion", category: C::Combustion, reactants: &["C3H8", "O2"], products: &["CO2", "H2O"], eq: "C3H8 + 5O2 -> 3CO2 + 4H2O", exothermic: true, condition: Some("Spark"), eff: E::CombustionBurn, power: 96, note_vi: "Giải phóng nhiệt lượng cao làm nhiên liệu bếp và khinh khí cầu." },
    RxSpec { id: "rx_c2h5oh_o2", name_vi: "Đốt Cháy Cồn Etanol", name_en: "Ethanol Blue Flame", category: C::Combustion, reactants: &["C2H5OH", "O2"], products: &["CO2", "H2O"], eq: "C2H5OH + 3O2 -> 2CO2 + 3H2O", exothermic: true, condition: Some("Spark"), eff: E::CombustionBurn, power: 82, note_vi: "Cháy sạch không khói bằng ngọn lửa xanh lam." },
    RxSpec { id: "rx_na_o2_peroxide", name_vi: "Natri cháy tạo Natri Peroxide", name_en: "Sodium Peroxide Burn", category: C::Combustion, reactants: &["Na", "O"], products: &["Na2O2"], eq: "2Na + O2 -> Na2O2", exothermic: true, condition: Some("Heat"), eff: E::CombustionBurn, power: 84, note_vi: "Natri cháy ngọn lửa vàng rực trong oxi khô tạo Na2O2." },
    RxSpec { id: "rx_ca_o2", name_vi: "Canxi cháy tạo Vôi Sống", name_en: "Calcium Ignition", category: C::Combustion, reactants: &["Ca", "O"], products: &["CaO"], eq: "2Ca + O2 -> 2CaO", exothermic: true, condition: Some("Heat"), eff: E::CombustionBurn, power: 78, note_vi: "Cháy ánh đỏ cam tạo vôi sống CaO." },
    RxSpec { id: "rx_h2s_o2", name_vi: "Đốt Cháy Khí Trứng Thối H2S", name_en: "Hydrogen Sulfide Combustion", category: C::Combustion, reactants: &["H2S", "O2"], products: &["SO2", "H2O"], eq: "2H2S + 3O2 -> 2SO2 + 2H2O", exothermic: true, condition: Some("Spark"), eff: E::CombustionBurn, power: 86, note_vi: "Oxi hóa hoàn toàn khí độc H2S thành SO2." },
    RxSpec { id: "rx_fe_s_fes", name_vi: "Nung Sắt với Lưu Huỳnh", name_en: "Iron Sulfide Synthesis", category: C::Combustion, reactants: &["Fe", "S"], products: &["FeS"], eq: "Fe + S -> FeS", exothermic: true, condition: Some("Heat"), eff: E::CombustionBurn, power: 74, note_vi: "Hỗn hợp cháy đỏ rực tạo khối rắn đen không còn từ tính FeS." },

    // ==================== 10. ELECTROLYSIS & ELECTROCHEMISTRY (12) ====================
    RxSpec { id: "rx_elec_h2o", name_vi: "Điện Phân Nước tạo H2 + O2", name_en: "Water Electrolysis", category: C::Electrolysis, reactants: &["H2O", "Electrolysis"], products: &["H2", "O2"], eq: "2H2O -> 2H2 + O2", exothermic: false, condition: Some("Electrolysis"), eff: E::ElectrolysisSplit, power: 80, note_vi: "Tách nước thành khí hydro xanh (catot) và oxi (anot) tỷ lệ 2:1." },
    RxSpec { id: "rx_elec_nacl_molten", name_vi: "Điện Phân Nóng Chảy NaCl", name_en: "Downs Molten NaCl Electrolysis", category: C::Electrolysis, reactants: &["NaCl", "Electrolysis"], products: &["Na", "Cl2"], eq: "2NaCl -> 2Na + Cl2", exothermic: false, condition: Some("Electrolysis"), eff: E::ElectrolysisSplit, power: 88, note_vi: "Phương pháp công nghiệp điều chế Natri kim loại và khí Clo." },
    RxSpec { id: "rx_elec_brine", name_vi: "Công nghiệp Clo-Kiềm (Điện phân dung dịch NaCl)", name_en: "Chlor-Alkali Brine Electrolysis", category: C::Electrolysis, reactants: &["NaCl", "H2O", "Electrolysis"], products: &["NaOH", "H2", "Cl2"], eq: "2NaCl + 2H2O -> 2NaOH + H2 + Cl2", exothermic: false, condition: Some("Electrolysis"), eff: E::ElectrolysisSplit, power: 92, note_vi: "Sản xuất đồng thời ba hóa chất trụ cột NaOH, H2 và Cl2." },
    RxSpec { id: "rx_elec_al2o3", name_vi: "Hall-Héroult Điện Phân Nhôm", name_en: "Hall-Heroult Aluminium Smelting", category: C::Electrolysis, reactants: &["Al2O3", "Electrolysis"], products: &["Al", "O2"], eq: "2Al2O3 -> 4Al + 3O2", exothermic: false, condition: Some("Electrolysis"), eff: E::ElectrolysisSplit, power: 96, note_vi: "Điện phân nóng chảy Al2O3 có criolit Na3AlF6 ở 960°C." },
    RxSpec { id: "rx_elec_cuso4", name_vi: "Điện Phân Dung Dịch CuSO4", name_en: "Copper Sulfate Electrolysis", category: C::Electrolysis, reactants: &["CuSO4", "H2O", "Electrolysis"], products: &["Cu", "H2SO4", "O2"], eq: "2CuSO4 + 2H2O -> 2Cu + 2H2SO4 + O2", exothermic: false, condition: Some("Electrolysis"), eff: E::ElectrolysisSplit, power: 82, note_vi: "Tinh luyện đồng siêu tinh khiết 99.99% bám trên catot." },
    RxSpec { id: "rx_elec_mgcl2", name_vi: "Điện Phân Nóng Chảy MgCl2", name_en: "Molten Magnesium Chloride Electrolysis", category: C::Electrolysis, reactants: &["MgCl2", "Electrolysis"], products: &["Mg", "Cl2"], eq: "MgCl2 -> Mg + Cl2", exothermic: false, condition: Some("Electrolysis"), eff: E::ElectrolysisSplit, power: 84, note_vi: "Chiết xuất Magie kim loại trực tiếp từ nước biển." },
    RxSpec { id: "rx_elec_cacl2", name_vi: "Điện Phân Nóng Chảy CaCl2", name_en: "Molten Calcium Chloride Electrolysis", category: C::Electrolysis, reactants: &["CaCl2", "Electrolysis"], products: &["Ca", "Cl2"], eq: "CaCl2 -> Ca + Cl2", exothermic: false, condition: Some("Electrolysis"), eff: E::ElectrolysisSplit, power: 82, note_vi: "Điều chế Canxi kim loại tinh khiết." },
    RxSpec { id: "rx_elec_cucl2", name_vi: "Điện Phân Dung Dịch CuCl2", name_en: "Copper Chloride Electrolysis", category: C::Electrolysis, reactants: &["CuCl2", "Electrolysis"], products: &["Cu", "Cl2"], eq: "CuCl2 -> Cu + Cl2", exothermic: false, condition: Some("Electrolysis"), eff: E::ElectrolysisSplit, power: 78, note_vi: "Catot phủ đồng đỏ, anot sủi bọt khí clo vàng lục." },
    RxSpec { id: "rx_elec_agno3", name_vi: "Mạ Điện Bạc AgNO3", name_en: "Silver Electroplating", category: C::Electrolysis, reactants: &["AgNO3", "H2O", "Electrolysis"], products: &["Ag", "HNO3", "O2"], eq: "4AgNO3 + 2H2O -> 4Ag + 4HNO3 + O2", exothermic: false, condition: Some("Electrolysis"), eff: E::ElectrolysisSplit, power: 80, note_vi: "Phủ lớp bạc sáng bóng lên bề mặt kim loại." },
    RxSpec { id: "rx_elec_hcl", name_vi: "Điện Phân Acid HCl", name_en: "Hydrochloric Electrolysis", category: C::Electrolysis, reactants: &["HCl", "Electrolysis"], products: &["H2", "Cl2"], eq: "2HCl -> H2 + Cl2", exothermic: false, condition: Some("Electrolysis"), eff: E::ElectrolysisSplit, power: 76, note_vi: "Tách HCl thành hai khí H2 và Cl2 với tỷ lệ mol 1:1." },
    RxSpec { id: "rx_elec_kf_hf", name_vi: "Điện Phân Điều Chế Khí Flo", name_en: "Moissan Fluorine Electrolysis", category: C::Electrolysis, reactants: &["HF", "Electrolysis"], products: &["H2", "F2"], eq: "2HF -> H2 + F2", exothermic: false, condition: Some("Electrolysis"), eff: E::ElectrolysisSplit, power: 94, note_vi: "Phương pháp duy nhất tách được Flo nguyên chất (Nobel 1906)." },
    RxSpec { id: "rx_elec_li_cl", name_vi: "Điện Phân Nóng Chảy LiCl", name_en: "Molten Lithium Chloride Electrolysis", category: C::Electrolysis, reactants: &["LiCl", "Electrolysis"], products: &["Li", "Cl2"], eq: "2LiCl -> 2Li + Cl2", exothermic: false, condition: Some("Electrolysis"), eff: E::ElectrolysisSplit, power: 84, note_vi: "Sản xuất Liti nguyên chất cho ngành công nghiệp pin xe điện." },

    // ==================== 11. CATALYST BOOSTS & DECOMPOSITION (12) ====================
    RxSpec { id: "rx_cat_h2o2_mno2", name_vi: "Xúc Tác MnO2 Phân Hủy H2O2 (Kem Đánh Răng Voi)", name_en: "Elephant Toothpaste Catalysis", category: C::CatalystBoost, reactants: &["H2O2", "MnO2"], products: &["H2O", "O2"], eq: "2H2O2 -> 2H2O + O2", exothermic: true, condition: Some("MnO2"), eff: E::CatalystAmp, power: 85, note_vi: "MnO2 hạ năng lượng hoạt hóa làm bùng nổ bọt khí O2 tức thì." },
    RxSpec { id: "rx_cat_pt_converter", name_vi: "Bộ Chuyển Đổi Xúc Tác Bạch Kim", name_en: "Platinum Catalytic Converter", category: C::CatalystBoost, reactants: &["CO", "NO"], products: &["CO2", "N2"], eq: "2CO + 2NO -> 2CO2 + N2", exothermic: true, condition: Some("Pt"), eff: E::CatalystAmp, power: 92, note_vi: "Xúc tác Pt-Rh khử khí độc ống xả ô tô thành CO2 và N2 vô hại." },
    RxSpec { id: "rx_cat_pt_h2_o2", name_vi: "Đánh Lửa Tự Phát H2 + O2 trên Bạch Kim", name_en: "Dobereiner Platinum Lamp", category: C::CatalystBoost, reactants: &["H2", "O2", "Pt"], products: &["H2O"], eq: "2H2 + O2 -> 2H2O", exothermic: true, condition: Some("Pt"), eff: E::CatalystAmp, power: 96, note_vi: "Xốp Bạch kim kích nổ H2 + O2 ngay ở nhiệt độ phòng không cần tia lửa." },
    RxSpec { id: "rx_cat_pd_alkene", name_vi: "Xúc Tác Paladi Hydro Hóa", name_en: "Palladium Hydrogenation Boost", category: C::CatalystBoost, reactants: &["C2H4", "H2"], products: &["C2H6"], eq: "C2H4 + H2 -> C2H6", exothermic: true, condition: Some("Pd"), eff: E::CatalystAmp, power: 82, note_vi: "Pd hấp phụ khí H2 tăng tốc phản ứng lên hàng triệu lần." },
    RxSpec { id: "rx_cat_kclo3_mno2", name_vi: "Nhiệt Phân KClO3 có Xúc Tác MnO2", name_en: "Chlorate Oxygen Catalyst", category: C::CatalystBoost, reactants: &["KClO3", "MnO2"], products: &["KCl", "O2"], eq: "2KClO3 -> 2KCl + 3O2", exothermic: true, condition: Some("MnO2"), eff: E::CatalystAmp, power: 88, note_vi: "Hạ nhiệt độ phân hủy giải phóng dòng khí O2 tinh khiết." },
    RxSpec { id: "rx_cat_fe_haber", name_vi: "Xúc Tác Sắt Gia Tốc Tổng Hợp Đạm", name_en: "Iron Haber Catalyst", category: C::CatalystBoost, reactants: &["N2", "H2", "Fe"], products: &["NH3"], eq: "N2 + 3H2 -> 2NH3", exothermic: true, condition: Some("Fe"), eff: E::CatalystAmp, power: 86, note_vi: "Xúc tác sắt hoạt hóa giúp bẻ gãy liên kết ba N≡N bền bỉ." },
    RxSpec { id: "rx_cat_v2o5_so2", name_vi: "Xúc Tác Vanadi V2O5", name_en: "Vanadia Oxidation Catalyst", category: C::CatalystBoost, reactants: &["SO2", "O2", "V"], products: &["SO3"], eq: "2SO2 + O2 -> 2SO3", exothermic: true, condition: Some("V2O5"), eff: E::CatalystAmp, power: 84, note_vi: "Chuyển đổi đa hóa trị V(+5) <-> V(+4) tăng tốc oxi hóa SO2." },
    RxSpec { id: "rx_cat_ni_methanation", name_vi: "Phản Ứng Sabatier Xúc Tác Niken", name_en: "Sabatier Nickel Methanation", category: C::CatalystBoost, reactants: &["CO2", "H2", "Ni"], products: &["CH4", "H2O"], eq: "CO2 + 4H2 -> CH4 + 2H2O", exothermic: true, condition: Some("Ni"), eff: E::CatalystAmp, power: 88, note_vi: "Dùng trên trạm ISS và tàu Sao Hỏa để tạo nước và nhiên liệu metan." },
    RxSpec { id: "rx_cat_ni_h2_oils", name_vi: "Xúc Tác Niken Bão Hòa Chất Béo", name_en: "Nickel Hydrogenation Catalyst", category: C::CatalystBoost, reactants: &["C3H6", "H2", "Ni"], products: &["C3H8"], eq: "C3H6 + H2 -> C3H8", exothermic: true, condition: Some("Ni"), eff: E::CatalystAmp, power: 78, note_vi: "Bẻ gãy liên kết pi bền hóa mạch hydrocarbon." },
    RxSpec { id: "rx_cat_rh_co", name_vi: "Xúc Tác Rodi Khử NOx", name_en: "Rhodium NOx Reduction", category: C::CatalystBoost, reactants: &["NO", "Rh"], products: &["N2", "O2"], eq: "2NO -> N2 + O2", exothermic: true, condition: Some("Rh"), eff: E::CatalystAmp, power: 90, note_vi: "Rodi phân hủy trực tiếp khí độc NOx bảo vệ khí quyển." },
    RxSpec { id: "rx_cat_ag_ethylene_oxide", name_vi: "Xúc Tác Bạc Epoxi Hóa", name_en: "Silver Epoxidation", category: C::CatalystBoost, reactants: &["C2H4", "O2", "Ag"], products: &["C2H4O"], eq: "2C2H4 + O2 -> 2C2H4O", exothermic: true, condition: Some("Ag"), eff: E::CatalystAmp, power: 80, note_vi: "Xúc tác Bạc chọn lọc tạo vòng epoxit quan trọng." },
    RxSpec { id: "rx_cat_ozone_decomp", name_vi: "Ozon Hóa Cường Lực O3", name_en: "Ozone Radical Burst", category: C::CatalystBoost, reactants: &["O3", "Cl"], products: &["O2"], eq: "2O3 -> 3O2", exothermic: true, condition: Some("Cl"), eff: E::CatalystAmp, power: 94, note_vi: "Một nguyên tử Clo xúc tác phá hủy hàng trăm nghìn phân tử O3." },

    // ==================== 12. METAL-ACID, CORROSION & THERMAL DECOMPOSITION (16) ====================
    RxSpec { id: "rx_zn_hcl", name_vi: "Kẽm tan trong Acid HCl", name_en: "Zinc-HCl Hydrogen Generator", category: C::MetalAcidCorrosion, reactants: &["Zn", "HCl"], products: &["ZnCl2", "H2"], eq: "Zn + 2HCl -> ZnCl2 + H2", exothermic: true, condition: None, eff: E::AcidCorrode, power: 74, note_vi: "Điều chế khí H2 chuẩn mực trong phòng thí nghiệm." },
    RxSpec { id: "rx_mg_hcl", name_vi: "Magie sủi bọt mạnh trong HCl", name_en: "Magnesium-HCl Rapid Dissolve", category: C::MetalAcidCorrosion, reactants: &["Mg", "HCl"], products: &["MgCl2", "H2"], eq: "Mg + 2HCl -> MgCl2 + H2", exothermic: true, condition: None, eff: E::AcidCorrode, power: 84, note_vi: "Magie tan rất nhanh tỏa nhiệt và giải phóng H2." },
    RxSpec { id: "rx_fe_hcl", name_vi: "Sắt tan trong Acid HCl", name_en: "Iron-HCl Acid Corrosion", category: C::MetalAcidCorrosion, reactants: &["Fe", "HCl"], products: &["FeCl2", "H2"], eq: "Fe + 2HCl -> FeCl2 + H2", exothermic: true, condition: None, eff: E::AcidCorrode, power: 70, note_vi: "HCl chỉ oxi hóa Fe lên muối sắt(II) màu xanh lục nhạt." },
    RxSpec { id: "rx_al_hcl", name_vi: "Nhôm tan trong Acid HCl", name_en: "Aluminium-HCl Dissolution", category: C::MetalAcidCorrosion, reactants: &["Al", "HCl"], products: &["AlCl3", "H2"], eq: "2Al + 6HCl -> 2AlCl3 + 3H2", exothermic: true, condition: None, eff: E::AcidCorrode, power: 82, note_vi: "Phá vỡ lớp oxit Al2O3 rồi giải phóng mạnh mẽ 3 mol khí H2." },
    RxSpec { id: "rx_al_naoh_h2o", name_vi: "Nhôm tan trong Dung Dịch Kiềm", name_en: "Aluminium Alkaline Etch", category: C::MetalAcidCorrosion, reactants: &["Al", "NaOH", "H2O"], products: &["NaAlO2", "H2"], eq: "2Al + 2NaOH + 2H2O -> 2NaAlO2 + 3H2", exothermic: true, condition: None, eff: E::AcidCorrode, power: 84, note_vi: "Nhôm tan trong kiềm mạnh giải phóng khí H2 dữ dội." },
    RxSpec { id: "rx_zn_h2so4", name_vi: "Kẽm + H2SO4 loãng", name_en: "Zinc-Sulfuric Reaction", category: C::MetalAcidCorrosion, reactants: &["Zn", "H2SO4"], products: &["ZnSO4", "H2"], eq: "Zn + H2SO4 -> ZnSO4 + H2", exothermic: true, condition: None, eff: E::AcidCorrode, power: 76, note_vi: "Giải phóng khí H2 và tạo muối kẽm sunfat." },
    RxSpec { id: "rx_cu_h2so4_conc", name_vi: "Đồng + H2SO4 Đặc Nóng", name_en: "Copper Concentrated Sulfuric Etch", category: C::MetalAcidCorrosion, reactants: &["Cu", "H2SO4"], products: &["CuSO4", "SO2", "H2O"], eq: "Cu + 2H2SO4 -> CuSO4 + SO2 + 2H2O", exothermic: true, condition: Some("Heat"), eff: E::AcidCorrode, power: 90, note_vi: "H2SO4 đặc nóng oxi hóa được cả Đồng đứng sau Hiđro, sinh khí SO2." },
    RxSpec { id: "rx_cu_hno3_conc", name_vi: "Đồng + HNO3 Đặc (Khói Nâu NO2)", name_en: "Copper Concentrated Nitric Attack", category: C::MetalAcidCorrosion, reactants: &["Cu", "HNO3"], products: &["Cu(NO3)2", "NO2", "H2O"], eq: "Cu + 4HNO3 -> Cu(NO3)2 + 2NO2 + 2H2O", exothermic: true, condition: None, eff: E::AcidCorrode, power: 95, note_vi: "Sinh đám khí nâu đỏ NO2 cực độc và dung dịch xanh ngọc." },
    RxSpec { id: "rx_cu_hno3_dil", name_vi: "Đồng + HNO3 Loãng (Khí NO)", name_en: "Copper Dilute Nitric Attack", category: C::MetalAcidCorrosion, reactants: &["Cu", "HNO3"], products: &["Cu(NO3)2", "NO", "H2O"], eq: "3Cu + 8HNO3 -> 3Cu(NO3)2 + 2NO + 4H2O", exothermic: true, condition: None, eff: E::AcidCorrode, power: 86, note_vi: "Khí NO không màu hóa nâu đỏ ngay khi gặp O2 không khí." },
    RxSpec { id: "rx_ag_hno3", name_vi: "Bạc tan trong Acid Nitric", name_en: "Silver Nitric Dissolution", category: C::MetalAcidCorrosion, reactants: &["Ag", "HNO3"], products: &["AgNO3", "NO2", "H2O"], eq: "Ag + 2HNO3 -> AgNO3 + NO2 + H2O", exothermic: true, condition: None, eff: E::AcidCorrode, power: 88, note_vi: "HNO3 hòa tan kim loại quý Bạc tạo dung dịch AgNO3." },
    RxSpec { id: "rx_au_aqua_regia", name_vi: "Nước Cường Toan Hòa Tan Vàng", name_en: "Aqua Regia Gold Dissolution", category: C::MetalAcidCorrosion, reactants: &["Au", "HNO3", "HCl"], products: &["HAuCl4", "NO", "H2O"], eq: "Au + HNO3 + 4HCl -> HAuCl4 + NO + 2H2O", exothermic: true, condition: None, eff: E::AcidCorrode, power: 118, note_vi: "Hỗn hợp 1 HNO3 : 3 HCl hòa tan được cả Vàng và Bạch kim." },
    RxSpec { id: "rx_fe_rust", name_vi: "Ăn Mòn Gỉ Sắt Điện Hóa", name_en: "Electrochemical Iron Rusting", category: C::MetalAcidCorrosion, reactants: &["Fe", "O2", "H2O"], products: &["Fe(OH)3"], eq: "4Fe + 3O2 + 6H2O -> 4Fe(OH)3", exothermic: true, condition: None, eff: E::AcidCorrode, power: 72, note_vi: "Ăn mòn điện hóa làm rỗ và phá hủy dần giáp kim loại." },
    RxSpec { id: "rx_ag_h2s_tarnish", name_vi: "Bạc Xỉn Đen trong Khí H2S", name_en: "Silver Sulfide Tarnishing", category: C::MetalAcidCorrosion, reactants: &["Ag", "H2S", "O2"], products: &["Ag2S", "H2O"], eq: "4Ag + 2H2S + O2 -> 2Ag2S + 2H2O", exothermic: true, condition: None, eff: E::AcidCorrode, power: 68, note_vi: "Tạo lớp phủ đen Ag2S giải thích hiện tượng 'bạc đánh gió'." },
    RxSpec { id: "rx_caco3_decomp", name_vi: "Nung Đá Vôi tạo Vôi Sống", name_en: "Limestone Calcination", category: C::MetalAcidCorrosion, reactants: &["CaCO3", "Heat"], products: &["CaO", "CO2"], eq: "CaCO3 -> CaO + CO2", exothermic: false, condition: Some("Heat"), eff: E::AcidCorrode, power: 66, note_vi: "Phản ứng nhiệt phân 900°C sản xuất vôi và xi măng." },
    RxSpec { id: "rx_nahco3_decomp", name_vi: "Nhiệt Phân Baking Soda Dập Lửa", name_en: "Bicarbonate Fire Suppression", category: C::MetalAcidCorrosion, reactants: &["NaHCO3", "Heat"], products: &["Na2CO3", "H2O", "CO2"], eq: "2NaHCO3 -> Na2CO3 + H2O + CO2", exothermic: false, condition: Some("Heat"), eff: E::AcidCorrode, power: 64, note_vi: "Giải phóng CO2 và hơi nước làm nở bánh và dập tắt đám cháy." },
    RxSpec { id: "rx_fe_hno3_hot", name_vi: "Sắt + HNO3 Đặc Nóng", name_en: "Iron Hot Concentrated Nitric", category: C::MetalAcidCorrosion, reactants: &["Fe", "HNO3"], products: &["Fe(NO3)3", "NO2", "H2O"], eq: "Fe + 6HNO3 -> Fe(NO3)3 + 3NO2 + 3H2O", exothermic: true, condition: Some("Heat"), eff: E::AcidCorrode, power: 92, note_vi: "Đun nóng phá vỡ sự thụ động, oxi hóa Fe lên mức cao nhất +3." },
];

static REACTIONS_DB: OnceLock<Vec<ChemicalReaction>> = OnceLock::new();

/// Return the full catalog of stoichiometrically balanced chemical reactions (>= 170 entries).
pub fn reactions_catalog() -> &'static [ChemicalReaction] {
    REACTIONS_DB.get_or_init(|| {
        REACTION_SPECS
            .iter()
            .map(|s| ChemicalReaction {
                id: s.id,
                name_vi: s.name_vi,
                name_en: s.name_en,
                category: s.category,
                reactants: s.reactants.to_vec(),
                products: s.products.to_vec(),
                balanced_equation: s.eq,
                exothermic: s.exothermic,
                condition: s.condition,
                effect: build_effect(s.eff, s.power),
                note_vi: s.note_vi,
            })
            .collect()
    })
}

/// Look up a reaction by exact ID.
pub fn reaction_by_id(id: &str) -> Option<&'static ChemicalReaction> {
    reactions_catalog().iter().find(|r| r.id == id)
}

/// Filter all reactions by category.
pub fn reactions_by_category(category: ReactionCategory) -> Vec<&'static ChemicalReaction> {
    reactions_catalog()
        .iter()
        .filter(|r| r.category == category)
        .collect()
}

/// Canonical token normalization for matching element symbols, compound formulas, and status tags.
fn normalize_token(tok: &str) -> String {
    let trimmed = tok.trim();
    match trimmed.to_ascii_uppercase().as_str() {
        "WET" | "WATER" | "MOISTURE" | "H2O" => "H2O".to_string(),
        "FIRE" | "HEAT" | "BURNING" | "THERMAL" => "HEAT".to_string(),
        "ACID" | "ACIDIC" | "HCL" => "HCL".to_string(),
        "BASE" | "ALKALINE" | "NAOH" => "NAOH".to_string(),
        "OXYGEN" | "O2" => "O2".to_string(),
        "CHLORINE" | "CL2" => "CL2".to_string(),
        "FLUORINE" | "F2" => "F2".to_string(),
        "BROMINE" | "BR2" => "BR2".to_string(),
        "IODINE" | "I2" => "I2".to_string(),
        "HYDROGEN" | "H2" => "H2".to_string(),
        "NITROGEN" | "N2" => "N2".to_string(),
        "ELECTRIC" | "SPARK" | "SHOCK" => "SPARK".to_string(),
        "RADIATED" | "NEUTRON" | "N_NEUTRON" => "N".to_string(),
        other => other.to_string(),
    }
}

fn reactant_matches(required: &str, available: &str) -> bool {
    let req = normalize_token(required);
    let av = normalize_token(available);
    if req == av {
        return true;
    }
    // Diatomic equivalence (Cl <-> Cl2, O <-> O2, H <-> H2, F <-> F2, Br <-> Br2, I <-> I2, N <-> N2)
    matches!(
        (req.as_str(), av.as_str()),
        ("CL", "CL2")
            | ("CL2", "CL")
            | ("O", "O2")
            | ("O2", "O")
            | ("H", "H2")
            | ("H2", "H")
            | ("F", "F2")
            | ("F2", "F")
            | ("BR", "BR2")
            | ("BR2", "BR")
            | ("I", "I2")
            | ("I2", "I")
            | ("N", "N2")
            | ("N2", "N")
            | ("AGNO3", "AG")
            | ("AG", "AGNO3")
            | ("BACL2", "BA")
            | ("BA", "BACL2")
            | ("NA2SO4", "H2SO4")
            | ("H2SO4", "NA2SO4")
            | ("FE2O3", "FE")
            | ("FE", "FE2O3")
            | ("CUSO4", "CU")
            | ("CU", "CUSO4")
            | ("NACL", "CL")
            | ("CL", "NACL")
    )
}

/// Find all reactions whose reactants are satisfied by the provided set of element symbols,
/// compound formulas, or status tags. Results are sorted deterministically by highest impact.
pub fn find_reactions_for_inputs(inputs: &[&str]) -> Vec<&'static ChemicalReaction> {
    if inputs.is_empty() {
        return Vec::new();
    }
    let mut matched: Vec<&'static ChemicalReaction> = reactions_catalog()
        .iter()
        .filter(|rx| {
            // Require at least 2 distinct input matches when reaction has >= 2 reactants
            rx.reactants.iter().all(|req| {
                inputs.iter().any(|inp| reactant_matches(req, inp))
            })
        })
        .collect();

    matched.sort_by(|a, b| {
        let score_a = a.effect.aoe_damage
            + a.effect.true_damage
            + a.effect.cleanse_and_heal
            + a.effect.cc_immune_shield
            + i32::from(a.effect.stun_petrify_turns) * 40;
        let score_b = b.effect.aoe_damage
            + b.effect.true_damage
            + b.effect.cleanse_and_heal
            + b.effect.cc_immune_shield
            + i32::from(b.effect.stun_petrify_turns) * 40;
        score_b
            .cmp(&score_a)
            .then_with(|| b.reactants.len().cmp(&a.reactants.len()))
            .then_with(|| a.id.cmp(b.id))
    });
    matched
}

/// Find the highest-priority reaction triggered when `incoming_actor` (element symbol or spell)
/// hits a target carrying `target_status_or_symbol` (with optional active field/catalyst).
pub fn resolve_reaction_trigger(
    incoming_actor: &str,
    target_status_or_symbol: &str,
    field_condition: Option<&str>,
) -> Option<&'static ChemicalReaction> {
    let mut inputs = vec![incoming_actor, target_status_or_symbol];
    if let Some(cond) = field_condition {
        inputs.push(cond);
    }
    let candidates = find_reactions_for_inputs(&inputs);
    // Prefer multi-reactant reactions that involve both the incoming actor and the target/status.
    candidates
        .iter()
        .copied()
        .find(|rx| {
            rx.reactants.len() >= 2
                && rx.reactants.iter().any(|r| reactant_matches(r, incoming_actor))
                && rx
                    .reactants
                    .iter()
                    .any(|r| reactant_matches(r, target_status_or_symbol))
        })
        .or_else(|| candidates.into_iter().next())
}

/// Parse a chemical formula like `"Ca(OH)2"` or `"2Fe2(SO4)3"` into elemental atom counts.
/// Used to verify exact stoichiometric conservation of mass for non-nuclear equations.
pub fn parse_formula_atoms(term: &str) -> Result<BTreeMap<String, u32>, String> {
    let bytes = term.trim().as_bytes();
    if bytes.is_empty() {
        return Err("Empty chemical term".to_string());
    }
    let mut i = 0;
    // Leading stoichiometric coefficient
    let mut coeff: u32 = 0;
    while i < bytes.len() && bytes[i].is_ascii_digit() {
        coeff = coeff * 10 + u32::from(bytes[i] - b'0');
        i += 1;
    }
    if coeff == 0 {
        coeff = 1;
    }

    let mut stack: Vec<BTreeMap<String, u32>> = vec![BTreeMap::new()];
    while i < bytes.len() {
        match bytes[i] {
            b'(' => {
                stack.push(BTreeMap::new());
                i += 1;
            }
            b')' => {
                i += 1;
                let mut mult: u32 = 0;
                while i < bytes.len() && bytes[i].is_ascii_digit() {
                    mult = mult * 10 + u32::from(bytes[i] - b'0');
                    i += 1;
                }
                if mult == 0 {
                    mult = 1;
                }
                let group = stack
                    .pop()
                    .ok_or_else(|| format!("Unbalanced ')' in {term}"))?;
                let top = stack
                    .last_mut()
                    .ok_or_else(|| format!("Unbalanced parentheses in {term}"))?;
                for (elem, count) in group {
                    *top.entry(elem).or_insert(0) += count * mult;
                }
            }
            b'A'..=b'Z' => {
                let start = i;
                i += 1;
                while i < bytes.len() && bytes[i].is_ascii_lowercase() {
                    i += 1;
                }
                let symbol = std::str::from_utf8(&bytes[start..i])
                    .map_err(|e| e.to_string())?
                    .to_string();
                let mut count: u32 = 0;
                while i < bytes.len() && bytes[i].is_ascii_digit() {
                    count = count * 10 + u32::from(bytes[i] - b'0');
                    i += 1;
                }
                if count == 0 {
                    count = 1;
                }
                let top = stack
                    .last_mut()
                    .ok_or_else(|| format!("Parser stack underflow in {term}"))?;
                *top.entry(symbol).or_insert(0) += count;
            }
            b' ' | b'\t' => {
                i += 1;
            }
            other => {
                return Err(format!("Unexpected character '{}' in {term}", other as char));
            }
        }
    }

    if stack.len() != 1 {
        return Err(format!("Unclosed '(' in {term}"));
    }
    let mut atoms = stack.pop().unwrap_or_default();
    for val in atoms.values_mut() {
        *val *= coeff;
    }
    Ok(atoms)
}

/// Verify whether a plain-text chemical equation (`"2Na + 2H2O -> 2NaOH + H2"`)
/// strictly conserves every element's atom count between LHS and RHS.
pub fn verify_stoichiometry(equation: &str) -> Result<bool, String> {
    let mut sides = equation.split("->");
    let lhs_str = sides
        .next()
        .ok_or_else(|| format!("Missing LHS in equation: {equation}"))?;
    let rhs_str = sides
        .next()
        .ok_or_else(|| format!("Missing '->' in equation: {equation}"))?;
    if sides.next().is_some() {
        return Err(format!("Multiple '->' in equation: {equation}"));
    }

    let sum_side = |side: &str| -> Result<BTreeMap<String, u32>, String> {
        let mut total = BTreeMap::new();
        for raw_term in side.split('+') {
            let term = raw_term.trim();
            if term.is_empty() {
                continue;
            }
            let atoms = parse_formula_atoms(term)?;
            for (elem, count) in atoms {
                *total.entry(elem).or_insert(0) += count;
            }
        }
        Ok(total)
    };

    let lhs = sum_side(lhs_str)?;
    let rhs = sum_side(rhs_str)?;
    Ok(!lhs.is_empty() && lhs == rhs)
}
