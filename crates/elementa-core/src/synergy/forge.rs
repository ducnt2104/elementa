//! Card-to-MOBA Skill Forge Compiler, 48 Composable Skill Primitives,
//! Unique Hero Kits (12 Champions), and Slot Power Budget Balance Guard.

use crate::cards::{card_by_id, card_catalog, CardEffect, CardKind, TcgCard};
use crate::elements::{element_by_symbol, ElementFamily};
use crate::moba::moba_heroes_catalog;
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::sync::OnceLock;
use thiserror::Error;

/// Maximum number of saved custom Skill Forge loadouts per MOBA Hero.
pub const MAX_SAVED_LOADOUTS_PER_HERO: usize = 3;

/// MOBA active skill slot forged from a TCG card.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, PartialOrd, Ord, Serialize, Deserialize)]
pub enum SkillSlot {
    Q,
    W,
    E,
    R,
}

impl SkillSlot {
    /// Strict maximum combat power budget enforced by the Rust Balance Guard.
    pub const fn power_budget(self) -> u32 {
        match self {
            Self::Q => 100,
            Self::W => 110,
            Self::E => 120,
            Self::R => 220,
        }
    }

    pub const fn index(self) -> usize {
        match self {
            Self::Q => 0,
            Self::W => 1,
            Self::E => 2,
            Self::R => 3,
        }
    }

    /// Strict allowed stat bounds `(max_dmg, min_cd, max_cd, min_mana, max_mana, max_range, max_cc_secs)`.
    pub const fn stat_bounds(self) -> (f32, f32, f32, f32, f32, f32, f32) {
        match self {
            Self::Q => (115.0, 4.0, 12.0, 30.0, 65.0, 680.0, 1.0),
            Self::W => (105.0, 6.0, 16.0, 35.0, 75.0, 620.0, 1.25),
            Self::E => (120.0, 7.0, 18.0, 40.0, 80.0, 650.0, 1.5),
            Self::R => (280.0, 45.0, 120.0, 85.0, 130.0, 820.0, 2.25),
        }
    }
}

/// 48 Composable Chemical Combat Primitives used to construct unique MOBA hero kits
/// and card-forged skills without copy-pasted templates.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, PartialOrd, Ord, Serialize, Deserialize)]
pub enum SkillPrimitive {
    Dash,
    Pull,
    Knockup,
    StanceSwap,
    HiddenTrap,
    ProjectileReflect,
    IsotopeClone,
    ReactionChainDetonate,
    ShieldAbsorb,
    RadioactiveTrueDamage,
    HalfLifeRevive,
    AcidArmorShred,
    CrystalPetrify,
    VacuumSilence,
    ElectroChainBounce,
    ThermalOverheat,
    NobleInvulnerability,
    MagneticTether,
    AlkaliHydroBlast,
    VaporCloudStealth,
    CatalystCooldownReset,
    OxidePassivationArmor,
    AmphotericModeShift,
    HalogenCorrosionDot,
    PlasmaBeamSweep,
    SublimationBlink,
    EndothermicFrostSlow,
    ExothermicShockwave,
    OsmoticLifeDrain,
    PhotolysisFlashBlind,
    PrecipitationWall,
    SuperacidMelt,
    GalvanicLinkBuff,
    CryoStasisFreeze,
    PolymerSnareNet,
    OzonePurgeAura,
    NeutronFissionSplit,
    ElectronOverloadBurst,
    AllotropeLatticeFortify,
    BufferCleansePulse,
    TitrationExecute,
    CombustionIgniteTrail,
    ElectrolysisManaSiphon,
    ChelateSuppressBind,
    AromaticResonanceHaste,
    SolvationKnockbackWave,
    EquilibriumDamageReversal,
    QuantumTunnelDash,
}

impl SkillPrimitive {
    /// Complete array of all 48 composable primitives.
    pub const ALL: [Self; 48] = [
        Self::Dash,
        Self::Pull,
        Self::Knockup,
        Self::StanceSwap,
        Self::HiddenTrap,
        Self::ProjectileReflect,
        Self::IsotopeClone,
        Self::ReactionChainDetonate,
        Self::ShieldAbsorb,
        Self::RadioactiveTrueDamage,
        Self::HalfLifeRevive,
        Self::AcidArmorShred,
        Self::CrystalPetrify,
        Self::VacuumSilence,
        Self::ElectroChainBounce,
        Self::ThermalOverheat,
        Self::NobleInvulnerability,
        Self::MagneticTether,
        Self::AlkaliHydroBlast,
        Self::VaporCloudStealth,
        Self::CatalystCooldownReset,
        Self::OxidePassivationArmor,
        Self::AmphotericModeShift,
        Self::HalogenCorrosionDot,
        Self::PlasmaBeamSweep,
        Self::SublimationBlink,
        Self::EndothermicFrostSlow,
        Self::ExothermicShockwave,
        Self::OsmoticLifeDrain,
        Self::PhotolysisFlashBlind,
        Self::PrecipitationWall,
        Self::SuperacidMelt,
        Self::GalvanicLinkBuff,
        Self::CryoStasisFreeze,
        Self::PolymerSnareNet,
        Self::OzonePurgeAura,
        Self::NeutronFissionSplit,
        Self::ElectronOverloadBurst,
        Self::AllotropeLatticeFortify,
        Self::BufferCleansePulse,
        Self::TitrationExecute,
        Self::CombustionIgniteTrail,
        Self::ElectrolysisManaSiphon,
        Self::ChelateSuppressBind,
        Self::AromaticResonanceHaste,
        Self::SolvationKnockbackWave,
        Self::EquilibriumDamageReversal,
        Self::QuantumTunnelDash,
    ];

    /// Power budget weight contributed by this primitive.
    pub const fn power_weight(self) -> u32 {
        match self {
            Self::RadioactiveTrueDamage
            | Self::HalfLifeRevive
            | Self::NobleInvulnerability
            | Self::NeutronFissionSplit
            | Self::SuperacidMelt => 24,
            Self::CrystalPetrify
            | Self::CryoStasisFreeze
            | Self::Knockup
            | Self::Pull
            | Self::VacuumSilence
            | Self::ProjectileReflect
            | Self::CatalystCooldownReset
            | Self::EquilibriumDamageReversal => 18,
            Self::Dash
            | Self::SublimationBlink
            | Self::QuantumTunnelDash
            | Self::ReactionChainDetonate
            | Self::AlkaliHydroBlast
            | Self::ThermalOverheat
            | Self::TitrationExecute => 14,
            _ => 10,
        }
    }
}

/// Mechanical delivery geometry of a MOBA skill.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum SkillDelivery {
    LineSkillshot,
    GroundAoeZone,
    SelfAuraPulse,
    DirectionalDash,
    DeployableTrap,
    ChanneledBeam,
    TargetedChain,
    WallBarrier,
}

/// Chemical reaction group determining hero element compatibility & combo synergy.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum ReactionGroup {
    AqueousAlkali,
    AcidBase,
    Precipitation,
    ThermiteMetallurgy,
    HalogenOxidation,
    OrganicAllotrope,
    NuclearIsotope,
    NobleCryo,
    ElectroCatalysis,
    UniversalLab,
}

/// Unique single-ability kit entry for a MOBA Champion.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct HeroDefaultAbility {
    pub slot: &'static str,
    pub id: &'static str,
    pub name_vi: &'static str,
    pub delivery: SkillDelivery,
    pub primitives: Vec<SkillPrimitive>,
    pub cooldown_secs: f32,
    pub mana_cost: f32,
    pub base_damage: f32,
    pub range: f32,
}

/// Complete unique default kit (1 Passive + 4 Skills Q/W/E/R) for one MOBA Hero.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct HeroKitSpec {
    pub hero_id: &'static str,
    pub element_symbol: &'static str,
    pub passive: HeroDefaultAbility,
    pub q: HeroDefaultAbility,
    pub w: HeroDefaultAbility,
    pub e: HeroDefaultAbility,
    pub r: HeroDefaultAbility,
}

impl HeroKitSpec {
    /// Canonical structural signature proving two heroes do not share the same kit.
    pub fn kit_signature(&self) -> Vec<(SkillDelivery, Vec<SkillPrimitive>)> {
        vec![
            (self.passive.delivery, self.passive.primitives.clone()),
            (self.q.delivery, self.q.primitives.clone()),
            (self.w.delivery, self.w.primitives.clone()),
            (self.e.delivery, self.e.primitives.clone()),
            (self.r.delivery, self.r.primitives.clone()),
        ]
    }
}

static HERO_KITS: OnceLock<Vec<HeroKitSpec>> = OnceLock::new();

/// Return the 12 strictly unique default MOBA Champion Kits (1 Passive + Q/W/E/R each).
pub fn hero_unique_kits() -> &'static [HeroKitSpec] {
    use SkillDelivery as D;
    use SkillPrimitive as P;

    HERO_KITS.get_or_init(|| {
        let ab = |slot: &'static str,
                  id: &'static str,
                  name_vi: &'static str,
                  delivery: D,
                  primitives: &[P],
                  cd: f32,
                  mana: f32,
                  dmg: f32,
                  range: f32| HeroDefaultAbility {
            slot,
            id,
            name_vi,
            delivery,
            primitives: primitives.to_vec(),
            cooldown_secs: cd,
            mana_cost: mana,
            base_damage: dmg,
            range,
        };

        vec![
            // 1. Na — Sodium Vanguard
            HeroKitSpec {
                hero_id: "hero_na_brawler",
                element_symbol: "Na",
                passive: ab("P", "na_p_v45", "Bùng Nổ Kiềm 3s1", D::SelfAuraPulse, &[P::AlkaliHydroBlast, P::ExothermicShockwave], 0.0, 0.0, 28.0, 200.0),
                q: ab("Q", "na_q_v45", "Thủy Kích Bạo Liệt", D::LineSkillshot, &[P::SolvationKnockbackWave, P::ReactionChainDetonate], 7.0, 45.0, 82.0, 600.0),
                w: ab("W", "na_w_v45", "Hào Quang Xút NaOH", D::SelfAuraPulse, &[P::AcidArmorShred, P::ShieldAbsorb], 10.0, 55.0, 50.0, 280.0),
                e: ab("E", "na_e_v45", "Lao Đột Kích Kim Loại", D::DirectionalDash, &[P::Dash, P::Knockup], 11.0, 50.0, 72.0, 450.0),
                r: ab("R", "na_r_v45", "Đại Bùng Nổ Enthalpy", D::GroundAoeZone, &[P::AlkaliHydroBlast, P::Knockup, P::ReactionChainDetonate], 65.0, 100.0, 220.0, 720.0),
            },
            // 2. Fe — Iron Juggernaut
            HeroKitSpec {
                hero_id: "hero_fe_warden",
                element_symbol: "Fe",
                passive: ab("P", "fe_p_v45", "Lõi Sắt Từ Fe3O4", D::SelfAuraPulse, &[P::OxidePassivationArmor, P::MagneticTether], 0.0, 0.0, 20.0, 180.0),
                q: ab("Q", "fe_q_v45", "Thiết Trảo Nung Đỏ", D::LineSkillshot, &[P::ThermalOverheat, P::AcidArmorShred], 6.5, 40.0, 85.0, 500.0),
                w: ab("W", "fe_w_v45", "Khiên Gỉ Sét Phản Đòn", D::SelfAuraPulse, &[P::ProjectileReflect, P::ShieldAbsorb], 12.0, 50.0, 45.0, 260.0),
                e: ab("E", "fe_e_v45", "Từ Trường Kéo Khóa", D::TargetedChain, &[P::Pull, P::MagneticTether], 11.0, 55.0, 68.0, 480.0),
                r: ab("R", "fe_r_v45", "Bão Nhiệt Nhôm Cực Hạn", D::GroundAoeZone, &[P::ThermalOverheat, P::SuperacidMelt, P::ExothermicShockwave], 70.0, 100.0, 235.0, 680.0),
            },
            // 3. Cl — Chlorine Alchemist
            HeroKitSpec {
                hero_id: "hero_cl_toxic",
                element_symbol: "Cl",
                passive: ab("P", "cl_p_v45", "Ái Lực Electron 3p5", D::TargetedChain, &[P::HalogenCorrosionDot], 0.0, 0.0, 22.0, 520.0),
                q: ab("Q", "cl_q_v45", "Đám Mây Khí Độc Cl2", D::GroundAoeZone, &[P::HalogenCorrosionDot, P::VacuumSilence], 7.5, 50.0, 92.0, 640.0),
                w: ab("W", "cl_w_v45", "Tia Axit Ăn Mòn HCl", D::LineSkillshot, &[P::AcidArmorShred, P::TitrationExecute], 8.0, 50.0, 88.0, 650.0),
                e: ab("E", "cl_e_v45", "Thanh Tẩy Javel", D::SelfAuraPulse, &[P::BufferCleansePulse, P::AromaticResonanceHaste], 13.0, 60.0, 0.0, 300.0),
                r: ab("R", "cl_r_v45", "Bão Oxi Hóa Halogen", D::ChanneledBeam, &[P::HalogenCorrosionDot, P::PhotolysisFlashBlind, P::ReactionChainDetonate], 68.0, 105.0, 245.0, 740.0),
            },
            // 4. Cu — Copper Arc Striker
            HeroKitSpec {
                hero_id: "hero_cu_striker",
                element_symbol: "Cu",
                passive: ab("P", "cu_p_v45", "Dẫn Điện Mạng FCC", D::TargetedChain, &[P::ElectroChainBounce], 0.0, 0.0, 24.0, 560.0),
                q: ab("Q", "cu_q_v45", "Mũi Tên Đồng Đỏ", D::LineSkillshot, &[P::ElectroChainBounce, P::GalvanicLinkBuff], 5.5, 40.0, 86.0, 660.0),
                w: ab("W", "cu_w_v45", "Bẫy Kết Tủa Cu(OH)2", D::DeployableTrap, &[P::HiddenTrap, P::CrystalPetrify], 11.0, 55.0, 70.0, 560.0),
                e: ab("E", "cu_e_v45", "Lướt Điện Cực Bật Lùi", D::DirectionalDash, &[P::QuantumTunnelDash, P::ElectrolysisManaSiphon], 10.0, 45.0, 60.0, 440.0),
                r: ab("R", "cu_r_v45", "Hỏa Tiễn Lửa Lam Cu2+", D::ChanneledBeam, &[P::PlasmaBeamSweep, P::ElectroChainBounce], 62.0, 95.0, 225.0, 780.0),
            },
            // 5. Al — Aluminium Vanguard
            HeroKitSpec {
                hero_id: "hero_al_vanguard",
                element_symbol: "Al",
                passive: ab("P", "al_p_v45", "Màng Oxit Thụ Động Al2O3", D::SelfAuraPulse, &[P::OxidePassivationArmor, P::AmphotericModeShift], 0.0, 0.0, 0.0, 180.0),
                q: ab("Q", "al_q_v45", "Quyền Nhôm Lưỡng Tính", D::LineSkillshot, &[P::StanceSwap, P::SolvationKnockbackWave], 6.5, 40.0, 78.0, 460.0),
                w: ab("W", "al_w_v45", "Pháo Đài Corundum", D::WallBarrier, &[P::ShieldAbsorb, P::OxidePassivationArmor], 12.0, 55.0, 40.0, 420.0),
                e: ab("E", "al_e_v45", "Cú Húc Điện Phân Hall", D::DirectionalDash, &[P::Dash, P::AcidArmorShred], 10.5, 50.0, 76.0, 480.0),
                r: ab("R", "al_r_v45", "Siêu Phản Ứng Nhiệt Nhôm", D::GroundAoeZone, &[P::ThermalOverheat, P::RadioactiveTrueDamage], 70.0, 100.0, 240.0, 660.0),
            },
            // 6. O — Oxygen Pyromancer
            HeroKitSpec {
                hero_id: "hero_o_arsonist",
                element_symbol: "O",
                passive: ab("P", "o_p_v45", "Thuận Từ O2 Duy Trì Cháy", D::SelfAuraPulse, &[P::CombustionIgniteTrail], 0.0, 0.0, 25.0, 420.0),
                q: ab("Q", "o_q_v45", "Cầu Lửa Oxi Nguyên Chất", D::LineSkillshot, &[P::CombustionIgniteTrail, P::ExothermicShockwave], 6.0, 45.0, 96.0, 660.0),
                w: ab("W", "o_w_v45", "Vòng Ozon Thanh Tẩy O3", D::SelfAuraPulse, &[P::OzonePurgeAura, P::BufferCleansePulse], 11.0, 60.0, 72.0, 380.0),
                e: ab("E", "o_e_v45", "Áp Suất Hô Hấp Đẩy Lùi", D::GroundAoeZone, &[P::SolvationKnockbackWave, P::PhotolysisFlashBlind], 10.0, 55.0, 74.0, 560.0),
                r: ab("R", "o_r_v45", "Bão Siêu Ozon +2.07V", D::GroundAoeZone, &[P::OzonePurgeAura, P::CombustionIgniteTrail, P::TitrationExecute], 66.0, 105.0, 255.0, 760.0),
            },
            // 7. H — Hydrogen Volt Scout
            HeroKitSpec {
                hero_id: "hero_h_scout",
                element_symbol: "H",
                passive: ab("P", "h_p_v45", "Khí Nhẹ Nhất Vũ Trụ", D::SelfAuraPulse, &[P::AromaticResonanceHaste, P::ElectronOverloadBurst], 0.0, 0.0, 20.0, 300.0),
                q: ab("Q", "h_q_v45", "Mũi Tên Proton H+", D::LineSkillshot, &[P::ElectronOverloadBurst, P::ReactionChainDetonate], 5.0, 35.0, 90.0, 640.0),
                w: ab("W", "h_w_v45", "Phân Thân Đồng Vị D-T", D::SelfAuraPulse, &[P::IsotopeClone, P::VaporCloudStealth], 12.0, 50.0, 55.0, 360.0),
                e: ab("E", "h_e_v45", "Bước Nhảy Lượng Tử 1s1", D::DirectionalDash, &[P::SublimationBlink, P::CatalystCooldownReset], 9.5, 45.0, 68.0, 500.0),
                r: ab("R", "h_r_v45", "Nhiệt Hạch Mặt Trời D-T", D::ChanneledBeam, &[P::NeutronFissionSplit, P::RadioactiveTrueDamage], 65.0, 100.0, 250.0, 760.0),
            },
            // 8. Ba — Barium Precipitate Titan
            HeroKitSpec {
                hero_id: "hero_ba_titan",
                element_symbol: "Ba",
                passive: ab("P", "ba_p_v45", "Tích Số Tan Ksp 10^-10", D::SelfAuraPulse, &[P::ShieldAbsorb, P::CrystalPetrify], 0.0, 0.0, 18.0, 220.0),
                q: ab("Q", "ba_q_v45", "Sóng Bari Sunfat BaSO4", D::LineSkillshot, &[P::CrystalPetrify, P::EndothermicFrostSlow], 8.0, 50.0, 78.0, 560.0),
                w: ab("W", "ba_w_v45", "Vách Tường BaSO4 Bất Hoại", D::WallBarrier, &[P::PrecipitationWall, P::NobleInvulnerability], 14.0, 65.0, 45.0, 500.0),
                e: ab("E", "ba_e_v45", "Pháo Hoa Lục Quang", D::GroundAoeZone, &[P::PhotolysisFlashBlind, P::Knockup], 11.0, 55.0, 72.0, 520.0),
                r: ab("R", "ba_r_v45", "Pháo Đài Kết Tủa Tuyệt Đối", D::GroundAoeZone, &[P::PrecipitationWall, P::CrystalPetrify, P::ChelateSuppressBind], 72.0, 105.0, 215.0, 680.0),
            },
            // 9. C — Carbon Allotrope Weaver
            HeroKitSpec {
                hero_id: "hero_c_mage",
                element_symbol: "C",
                passive: ab("P", "c_p_v45", "Thù Hình sp2/sp3 Biến Ảo", D::SelfAuraPulse, &[P::AllotropeLatticeFortify, P::StanceSwap], 0.0, 0.0, 22.0, 320.0),
                q: ab("Q", "c_q_v45", "Bẫy Kim Cương Mohs-10", D::DeployableTrap, &[P::HiddenTrap, P::PolymerSnareNet], 8.0, 45.0, 88.0, 600.0),
                w: ab("W", "c_w_v45", "Giáp Nano Graphene", D::SelfAuraPulse, &[P::AllotropeLatticeFortify, P::ProjectileReflect], 11.0, 55.0, 40.0, 320.0),
                e: ab("E", "c_e_v45", "Nhiệt Phân Mạch Hữu Cơ", D::TargetedChain, &[P::PolymerSnareNet, P::OsmoticLifeDrain], 9.5, 55.0, 82.0, 580.0),
                r: ab("R", "c_r_v45", "Thù Hình Kim Cương Tối Thượng", D::GroundAoeZone, &[P::AllotropeLatticeFortify, P::CrystalPetrify, P::EquilibriumDamageReversal], 70.0, 100.0, 240.0, 700.0),
            },
            // 10. S — Sulfur Oleum Blade
            HeroKitSpec {
                hero_id: "hero_s_assassin",
                element_symbol: "S",
                passive: ab("P", "s_p_v45", "Háo Nước Hóa Than H2SO4", D::SelfAuraPulse, &[P::SuperacidMelt, P::OsmoticLifeDrain], 0.0, 0.0, 26.0, 220.0),
                q: ab("Q", "s_q_v45", "Hơi Ngạt Lưu Huỳnh SO2", D::GroundAoeZone, &[P::VacuumSilence, P::HalogenCorrosionDot], 7.0, 45.0, 86.0, 560.0),
                w: ab("W", "s_w_v45", "Vết Chém Acid Đậm Đặc", D::LineSkillshot, &[P::SuperacidMelt, P::TitrationExecute], 8.5, 50.0, 94.0, 480.0),
                e: ab("E", "s_e_v45", "Tốc Biến Vòng S8", D::DirectionalDash, &[P::SublimationBlink, P::VaporCloudStealth], 10.0, 50.0, 74.0, 520.0),
                r: ab("R", "s_r_v45", "Bão Lửa Oleum Hỏa Ngục", D::GroundAoeZone, &[P::SuperacidMelt, P::RadioactiveTrueDamage, P::CombustionIgniteTrail], 68.0, 100.0, 248.0, 680.0),
            },
            // 11. Ca — Calcium Limestone Warden
            HeroKitSpec {
                hero_id: "hero_ca_tank",
                element_symbol: "Ca",
                passive: ab("P", "ca_p_v45", "Vỏ Bọc Đá Vôi CaCO3", D::SelfAuraPulse, &[P::ShieldAbsorb, P::HalfLifeRevive], 0.0, 0.0, 16.0, 200.0),
                q: ab("Q", "ca_q_v45", "Đập Tôi Vôi CaO+H2O", D::GroundAoeZone, &[P::ExothermicShockwave, P::EndothermicFrostSlow], 7.5, 45.0, 80.0, 440.0),
                w: ab("W", "ca_w_v45", "Hóa Cứng Thạch Cao", D::SelfAuraPulse, &[P::NobleInvulnerability, P::BufferCleansePulse], 14.0, 60.0, 0.0, 260.0),
                e: ab("E", "ca_e_v45", "Cú Húc Xương Cốt", D::DirectionalDash, &[P::Dash, P::Pull], 11.0, 50.0, 74.0, 460.0),
                r: ab("R", "ca_r_v45", "Địa Chấn Nhũ Đá Karst", D::WallBarrier, &[P::Knockup, P::PrecipitationWall, P::ExothermicShockwave], 72.0, 100.0, 218.0, 680.0),
            },
            // 12. N — Nitrogen Cryo Sniper
            HeroKitSpec {
                hero_id: "hero_n_marksman",
                element_symbol: "N",
                passive: ab("P", "n_p_v45", "Liên Kết Ba N≡N 945 kJ", D::SelfAuraPulse, &[P::NobleInvulnerability, P::EndothermicFrostSlow], 0.0, 0.0, 20.0, 580.0),
                q: ab("Q", "n_q_v45", "Đạn Nitơ Lỏng -196°C", D::LineSkillshot, &[P::CryoStasisFreeze, P::EndothermicFrostSlow], 6.5, 45.0, 88.0, 680.0),
                w: ab("W", "n_w_v45", "Khiên Khí Nén Trơ", D::SelfAuraPulse, &[P::ShieldAbsorb, P::EquilibriumDamageReversal], 12.0, 55.0, 0.0, 320.0),
                e: ab("E", "n_e_v45", "Phản Lực Haber-Bosch", D::DirectionalDash, &[P::QuantumTunnelDash, P::AromaticResonanceHaste], 10.5, 50.0, 64.0, 500.0),
                r: ab("R", "n_r_v45", "Đại Bác Nitrate Siêu Thanh", D::ChanneledBeam, &[P::CryoStasisFreeze, P::TitrationExecute, P::SolvationKnockbackWave], 66.0, 100.0, 242.0, 800.0),
            },
        ]
    })
}

/// Look up a unique default hero kit by hero ID.
pub fn hero_kit_by_id(hero_id: &str) -> Option<&'static HeroKitSpec> {
    hero_unique_kits().iter().find(|k| k.hero_id == hero_id)
}

/// Card-to-MOBA Skill Blueprint mapping any non-element TCG card into a MOBA skill template.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct MobaSkillBlueprint {
    pub card_id: String,
    pub name_vi: String,
    pub formula: String,
    pub delivery: SkillDelivery,
    pub primitives: [SkillPrimitive; 2],
    pub reaction_group: ReactionGroup,
    /// Element symbols or family tags (`"ALL"` for universal lab catalysts/buffers).
    pub compatible_elements: Vec<String>,
    pub chemical_tag: String,
    pub raw_base_damage: f32,
    pub raw_cooldown: f32,
    pub raw_mana_cost: f32,
    pub raw_range: f32,
    pub raw_cc_secs: f32,
    pub signature_key: String,
}

/// Compiled, balance-guarded MOBA skill ready to mount into a Q/W/E/R slot.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct CompiledMobaSkill {
    pub card_id: String,
    pub slot: SkillSlot,
    pub name_vi: String,
    pub formula: String,
    pub chemical_tag: String,
    pub delivery: SkillDelivery,
    pub primitives: Vec<SkillPrimitive>,
    pub damage: f32,
    pub scaling_ratio: f32,
    pub cooldown_secs: f32,
    pub mana_cost: f32,
    pub range: f32,
    pub cc_duration_secs: f32,
    pub shield_amount: f32,
    pub heal_amount: f32,
    pub computed_power_budget: u32,
    pub max_slot_budget: u32,
}

/// Custom Q/W/E/R skill loadout forged from cards for a single MOBA Hero.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct CompiledSkillLoadout {
    pub loadout_name: String,
    pub q: Option<CompiledMobaSkill>,
    pub w: Option<CompiledMobaSkill>,
    pub e: Option<CompiledMobaSkill>,
    pub r: Option<CompiledMobaSkill>,
}

impl CompiledSkillLoadout {
    pub fn slot_skill(&self, slot: SkillSlot) -> Option<&CompiledMobaSkill> {
        match slot {
            SkillSlot::Q => self.q.as_ref(),
            SkillSlot::W => self.w.as_ref(),
            SkillSlot::E => self.e.as_ref(),
            SkillSlot::R => self.r.as_ref(),
        }
    }

    pub fn set_slot_skill(&mut self, slot: SkillSlot, skill: Option<CompiledMobaSkill>) {
        match slot {
            SkillSlot::Q => self.q = skill,
            SkillSlot::W => self.w = skill,
            SkillSlot::E => self.e = skill,
            SkillSlot::R => self.r = skill,
        }
    }
}

/// Up to 3 saved custom loadouts per Hero (`#[serde(default)]` safe for existing profiles).
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct HeroSavedLoadouts {
    pub hero_id: String,
    pub active_index: usize,
    pub loadouts: Vec<CompiledSkillLoadout>,
}

/// Errors emitted by the Rust Skill Forge Compiler & Balance Guard.
#[derive(Debug, Clone, PartialEq, Eq, Error, Serialize, Deserialize)]
pub enum SkillForgeError {
    #[error("Unknown card '{0}'")]
    UnknownCard(String),
    #[error("Card '{0}' is an Element Unit and cannot be forged into a skill slot (use Spells, Traps, Fields, or Fusions)")]
    CardNotForgeable(String),
    #[error("Player does not own card '{0}'")]
    CardNotOwned(String),
    #[error("Unknown hero or element '{0}'")]
    UnknownHeroOrElement(String),
    #[error("Card '{card_id}' is chemically incompatible with element '{hero_element}'")]
    IncompatibleElement { card_id: String, hero_element: String },
    #[error("Duplicate card '{0}' cannot be equipped in multiple slots of the same loadout")]
    DuplicateCardInLoadout(String),
    #[error("Skill '{card_id}' in slot {slot:?} exceeds power budget ({actual} > {budget})")]
    PowerBudgetExceeded {
        card_id: String,
        slot: SkillSlot,
        actual: u32,
        budget: u32,
    },
    #[error("Exceeded maximum saved loadouts per hero ({MAX_SAVED_LOADOUTS_PER_HERO})")]
    TooManySavedLoadouts,
}

fn classify_card_chemistry(card: &TcgCard) -> (ReactionGroup, Vec<String>, SkillPrimitive) {
    let tag = card.chemical_tag.to_ascii_uppercase();
    let id = card.id.as_str();
    if id.contains("u235") || id.contains("pu239") || id.contains("neutron") || id.contains("nuclear") || id.contains("tokamak") || id.contains("scram") || id.contains("lead") {
        return (
            ReactionGroup::NuclearIsotope,
            vec!["U", "Pu", "Th", "Ra", "Po", "Ac", "Pb", "H", "B", "Cd", "ALL"]
                .into_iter()
                .map(String::from)
                .collect(),
            SkillPrimitive::RadioactiveTrueDamage,
        );
    }
    if id.contains("h2o") || id.contains("alkali") || id.contains("monsoon") || id.contains("potash") || id.contains("caesium") || id.contains("halite") || tag == "H2O" || tag == "NA" || tag == "K" {
        return (
            ReactionGroup::AqueousAlkali,
            vec!["Li", "Na", "K", "Rb", "Cs", "Fr", "H", "O", "Ca", "Ba", "Cl"]
                .into_iter()
                .map(String::from)
                .collect(),
            SkillPrimitive::AlkaliHydroBlast,
        );
    }
    if id.contains("precip") || id.contains("agno3") || id.contains("bacl2") || id.contains("barium") || id.contains("silver") || id.contains("golden_rain") || id.contains("pbno3") || id.contains("ki_") {
        return (
            ReactionGroup::Precipitation,
            vec!["Ag", "Ba", "Cl", "Pb", "I", "Cu", "Fe", "Ca", "S", "Br"]
                .into_iter()
                .map(String::from)
                .collect(),
            SkillPrimitive::CrystalPetrify,
        );
    }
    if id.contains("thermite") || id.contains("steel") || id.contains("blast") || id.contains("fe2o3") || id.contains("fecl3") || id.contains("titanium") || id.contains("tungsten") || id.contains("brass") || id.contains("passivation") || id.contains("magnesia") {
        return (
            ReactionGroup::ThermiteMetallurgy,
            vec!["Al", "Fe", "Cr", "Ti", "W", "Cu", "Zn", "Mg", "C", "Ni", "Mn", "O"]
                .into_iter()
                .map(String::from)
                .collect(),
            SkillPrimitive::ThermalOverheat,
        );
    }
    if id.contains("hcl") || id.contains("h2so4") || id.contains("hno3") || id.contains("aqua_regia") || id.contains("naoh") || id.contains("koh") || id.contains("neutral") || id.contains("acid") || id.contains("oleum") || id.contains("superacid") || id.contains("sulfuric") || id.contains("buffer") || id.contains("soda") || id.contains("nahco3") || id.contains("caoh2") || id.contains("h3po4") || id.contains("acetic") {
        return (
            ReactionGroup::AcidBase,
            vec!["H", "Cl", "S", "N", "O", "Na", "K", "Ca", "Al", "Fe", "Cu", "Zn", "Au", "Pt"]
                .into_iter()
                .map(String::from)
                .collect(),
            SkillPrimitive::AcidArmorShred,
        );
    }
    if id.contains("cl2") || id.contains("f2") || id.contains("hf") || id.contains("uv") || id.contains("javel") || id.contains("kclo3") || id.contains("ozone") || id.contains("ozonation") || tag == "CL2" || tag == "F2" || tag == "O3" {
        return (
            ReactionGroup::HalogenOxidation,
            vec!["F", "Cl", "Br", "I", "O", "S", "N", "H", "Xe", "Kr", "Cu", "Fe"]
                .into_iter()
                .map(String::from)
                .collect(),
            SkillPrimitive::HalogenCorrosionDot,
        );
    }
    if id.contains("noble") || id.contains("cryo") || id.contains("vacuum") || id.contains("xenon") || id.contains("helium") || id.contains("solar") {
        return (
            ReactionGroup::NobleCryo,
            vec!["He", "Ne", "Ar", "Kr", "Xe", "Og", "N", "F", "H", "ALL"]
                .into_iter()
                .map(String::from)
                .collect(),
            SkillPrimitive::NobleInvulnerability,
        );
    }
    if id.contains("diamond") || id.contains("graphene") || id.contains("benzene") || id.contains("methane") || id.contains("acetylene") || id.contains("ethanol") || id.contains("glucose") || id.contains("cac2") || id.contains("silicate") || id.contains("co2") {
        return (
            ReactionGroup::OrganicAllotrope,
            vec!["C", "H", "O", "N", "Si", "Ca", "S", "P"]
                .into_iter()
                .map(String::from)
                .collect(),
            SkillPrimitive::AllotropeLatticeFortify,
        );
    }
    if id.contains("electro") || id.contains("spark") || id.contains("pt") || id.contains("pd") || id.contains("ni_") || id.contains("mno2") || id.contains("v2o5") || id.contains("faraday") || id.contains("ybco") || id.contains("neodymium") || id.contains("cryolite") || id.contains("catalyst") || id.contains("cisplatin") {
        return (
            ReactionGroup::ElectroCatalysis,
            vec!["Pt", "Pd", "Ni", "Cu", "Fe", "Mn", "V", "Nd", "Ba", "Al", "Na", "Cl", "H", "O", "ALL"]
                .into_iter()
                .map(String::from)
                .collect(),
            SkillPrimitive::ElectroChainBounce,
        );
    }

    (
        ReactionGroup::UniversalLab,
        vec!["ALL".to_string()],
        SkillPrimitive::ReactionChainDetonate,
    )
}

static BLUEPRINTS_DB: OnceLock<Vec<MobaSkillBlueprint>> = OnceLock::new();

/// Build and cache a chemically grounded, strictly unique `MobaSkillBlueprint` for EVERY
/// non-element card in `cards.rs` (Spells, Compounds, Fields, Traps, Fusion Bosses = 117 blueprints).
pub fn skill_blueprints_catalog() -> &'static [MobaSkillBlueprint] {
    BLUEPRINTS_DB.get_or_init(|| {
        const DELIVERIES: [SkillDelivery; 8] = [
            SkillDelivery::LineSkillshot,
            SkillDelivery::GroundAoeZone,
            SkillDelivery::SelfAuraPulse,
            SkillDelivery::DirectionalDash,
            SkillDelivery::DeployableTrap,
            SkillDelivery::ChanneledBeam,
            SkillDelivery::TargetedChain,
            SkillDelivery::WallBarrier,
        ];

        let mut blueprints = Vec::new();
        let mut used_signatures: HashSet<String> = HashSet::new();

        for (seq, card) in card_catalog()
            .iter()
            .filter(|c| c.kind != CardKind::ElementUnit)
            .enumerate()
        {
            let (group, compatible, base_primary) = classify_card_chemistry(card);

            // Derive initial delivery and stats from card kind and effect
            let mut delivery = match card.kind {
                CardKind::TrapCounter => SkillDelivery::DeployableTrap,
                CardKind::FieldEnvironment => SkillDelivery::GroundAoeZone,
                CardKind::FusionBoss => SkillDelivery::ChanneledBeam,
                CardKind::SpellCompound => match &card.effect {
                    CardEffect::ApplyStatusAndDamage { aoe: true, .. } => SkillDelivery::GroundAoeZone,
                    CardEffect::ApplyStatusAndDamage { aoe: false, .. } => SkillDelivery::LineSkillshot,
                    CardEffect::CleanseAndHeal { .. } => SkillDelivery::SelfAuraPulse,
                    CardEffect::CatalystBuff { .. } => SkillDelivery::TargetedChain,
                    CardEffect::DrawAndEnergy { .. } => SkillDelivery::DirectionalDash,
                    _ => SkillDelivery::LineSkillshot,
                },
                CardKind::ElementUnit => SkillDelivery::LineSkillshot,
            };

            let (raw_dmg, raw_cc) = match &card.effect {
                CardEffect::ApplyStatusAndDamage { damage, .. } => ((*damage as f32).max(45.0), 0.5),
                CardEffect::CleanseAndHeal { heal, shield } => (((*heal + *shield) as f32) * 0.45, 0.25),
                CardEffect::CatalystBuff { atk_bonus, .. } => ((*atk_bonus as f32) * 2.5 + 35.0, 0.4),
                CardEffect::DrawAndEnergy { electron_gain, .. } => (50.0 + f32::from(*electron_gain) * 12.0, 0.35),
                CardEffect::FieldAura { atk_mod, turn_burn, .. } => (65.0 + (*atk_mod + *turn_burn) as f32, 0.75),
                CardEffect::TrapEffect { counter_damage, stun_turns, .. } => ((*counter_damage as f32).max(50.0), f32::from(*stun_turns) * 0.8),
                CardEffect::UnitPassive { true_damage_on_hit, .. } => ((card.atk as f32) * 0.9 + (*true_damage_on_hit as f32), 1.0),
            };

            // Pick a guaranteed unique (delivery, primary, secondary, group) combination
            let mut primary = base_primary;
            let mut secondary = SkillPrimitive::ALL[(seq * 7 + 3) % SkillPrimitive::ALL.len()];
            if secondary == primary {
                secondary = SkillPrimitive::ALL[(seq * 7 + 4) % SkillPrimitive::ALL.len()];
            }

            let mut attempt = 0usize;
            let signature_key = loop {
                let candidate = format!(
                    "{:?}|{:?}|{:?}|{:?}",
                    delivery, primary, secondary, group
                );
                if used_signatures.insert(candidate.clone()) {
                    break candidate;
                }
                attempt += 1;
                let s_idx = (seq * 7 + 3 + attempt) % SkillPrimitive::ALL.len();
                secondary = SkillPrimitive::ALL[s_idx];
                if attempt >= SkillPrimitive::ALL.len() {
                    let d_idx = (seq + attempt / SkillPrimitive::ALL.len()) % DELIVERIES.len();
                    delivery = DELIVERIES[d_idx];
                    let p_idx = (seq + attempt / 8) % SkillPrimitive::ALL.len();
                    primary = SkillPrimitive::ALL[p_idx];
                }
                if secondary == primary {
                    secondary = SkillPrimitive::ALL[(s_idx + 1) % SkillPrimitive::ALL.len()];
                }
            };

            blueprints.push(MobaSkillBlueprint {
                card_id: card.id.clone(),
                name_vi: card.name_vi.clone(),
                formula: card.symbol_or_formula.clone(),
                delivery,
                primitives: [primary, secondary],
                reaction_group: group,
                compatible_elements: compatible,
                chemical_tag: card.chemical_tag.clone(),
                raw_base_damage: raw_dmg.clamp(35.0, 290.0),
                raw_cooldown: (4.5 + f32::from(card.electron_cost) * 1.4).clamp(4.5, 80.0),
                raw_mana_cost: (32.0 + f32::from(card.electron_cost) * 8.0).clamp(32.0, 120.0),
                raw_range: match delivery {
                    SkillDelivery::SelfAuraPulse => 320.0,
                    SkillDelivery::DirectionalDash => 460.0,
                    SkillDelivery::WallBarrier => 500.0,
                    SkillDelivery::DeployableTrap => 560.0,
                    SkillDelivery::GroundAoeZone => 620.0,
                    SkillDelivery::TargetedChain => 580.0,
                    SkillDelivery::LineSkillshot => 660.0,
                    SkillDelivery::ChanneledBeam => 760.0,
                },
                raw_cc_secs: raw_cc,
                signature_key,
            });
        }

        blueprints
    })
}

/// Look up a `MobaSkillBlueprint` by card ID.
pub fn skill_blueprint_by_card_id(card_id: &str) -> Option<&'static MobaSkillBlueprint> {
    skill_blueprints_catalog().iter().find(|b| b.card_id == card_id)
}

fn is_element_compatible(bp: &MobaSkillBlueprint, hero_element: &str) -> bool {
    if bp.compatible_elements.iter().any(|e| e == "ALL") {
        return true;
    }
    if bp
        .compatible_elements
        .iter()
        .any(|e| e.eq_ignore_ascii_case(hero_element))
    {
        return true;
    }
    // Family-level chemical affinity (e.g., any Alkali Metal can forge AqueousAlkali spells)
    if let Some(elem) = element_by_symbol(hero_element) {
        return matches!(
            (bp.reaction_group, elem.family),
            (
                ReactionGroup::AqueousAlkali,
                ElementFamily::AlkaliMetal | ElementFamily::AlkalineEarth
            ) | (
                ReactionGroup::ThermiteMetallurgy,
                ElementFamily::TransitionMetal | ElementFamily::PostTransition
            ) | (ReactionGroup::HalogenOxidation, ElementFamily::Halogen)
                | (ReactionGroup::NobleCryo, ElementFamily::NobleGas)
                | (
                    ReactionGroup::NuclearIsotope,
                    ElementFamily::Actinide | ElementFamily::Lanthanide
                )
                | (
                    ReactionGroup::OrganicAllotrope,
                    ElementFamily::Nonmetal | ElementFamily::Metalloid
                )
                | (ReactionGroup::UniversalLab, _)
        );
    }
    false
}

/// List all chemically compatible, player-owned cards that can be forged into MOBA skills
/// for `hero_element` (element symbol like `"Na"` or `"Fe"`).
pub fn list_compatible_skill_cards(
    hero_element: &str,
    owned_cards: &[String],
) -> Vec<&'static MobaSkillBlueprint> {
    if element_by_symbol(hero_element).is_none() {
        return Vec::new();
    }
    let owned: HashSet<&str> = owned_cards.iter().map(String::as_str).collect();
    skill_blueprints_catalog()
        .iter()
        .filter(|bp| owned.contains(bp.card_id.as_str()) && is_element_compatible(bp, hero_element))
        .collect()
}

/// Compute normalized combat power score for a compiled skill so the Balance Guard can enforce caps.
fn compute_skill_power_score(
    damage: f32,
    cooldown: f32,
    range: f32,
    cc_secs: f32,
    shield: f32,
    heal: f32,
    primitives: &[SkillPrimitive],
) -> u32 {
    let dps_term = (damage / cooldown.max(3.0)) * 2.4;
    let burst_term = damage * 0.28;
    let range_term = (range / 45.0).min(18.0);
    let cc_term = cc_secs * 18.0;
    let sustain_term = (shield + heal) * 0.14;
    let prim_term: u32 = primitives.iter().map(|p| p.power_weight()).sum();
    (dps_term + burst_term + range_term + cc_term + sustain_term) as u32 + prim_term
}

/// Compile a player-owned TCG card into a strict Balance-Guarded MOBA skill for `slot` (Q/W/E/R).
/// Enforces ownership, chemical compatibility, and exact Power Budgets (`Q=100, W=110, E=120, R=220`).
pub fn compile_card_to_moba_skill(
    hero_element: &str,
    slot: SkillSlot,
    card_id: &str,
    owned_cards: &[String],
) -> Result<CompiledMobaSkill, SkillForgeError> {
    if element_by_symbol(hero_element).is_none() {
        return Err(SkillForgeError::UnknownHeroOrElement(hero_element.to_string()));
    }
    let card = card_by_id(card_id).ok_or_else(|| SkillForgeError::UnknownCard(card_id.to_string()))?;
    if card.kind == CardKind::ElementUnit {
        return Err(SkillForgeError::CardNotForgeable(card_id.to_string()));
    }
    if !owned_cards.iter().any(|c| c == card_id) {
        return Err(SkillForgeError::CardNotOwned(card_id.to_string()));
    }
    let bp = skill_blueprint_by_card_id(card_id)
        .ok_or_else(|| SkillForgeError::CardNotForgeable(card_id.to_string()))?;
    if !is_element_compatible(bp, hero_element) {
        return Err(SkillForgeError::IncompatibleElement {
            card_id: card_id.to_string(),
            hero_element: hero_element.to_string(),
        });
    }

    let (max_dmg, min_cd, max_cd, min_mana, max_mana, max_range, max_cc) = slot.stat_bounds();
    let budget = slot.power_budget();

    // Scale base damage proportionally to slot tier before balance-guard clamping
    let slot_scale = match slot {
        SkillSlot::Q => 0.85,
        SkillSlot::W => 0.80,
        SkillSlot::E => 0.90,
        SkillSlot::R => 1.65,
    };

    let mut damage = (bp.raw_base_damage * slot_scale).clamp(25.0, max_dmg);
    let mut cooldown = (bp.raw_cooldown * if slot == SkillSlot::R { 4.2 } else { 1.0 }).clamp(min_cd, max_cd);
    let mana_cost = bp.raw_mana_cost.clamp(min_mana, max_mana);
    let range = bp.raw_range.clamp(220.0, max_range);
    let mut cc_secs = bp.raw_cc_secs.clamp(0.0, max_cc);

    let (mut shield, mut heal) = match &card.effect {
        CardEffect::CleanseAndHeal { heal, shield } => (*shield as f32, *heal as f32),
        CardEffect::FieldAura { shield_per_turn, .. } => ((*shield_per_turn as f32) * 1.5, 0.0),
        _ => (0.0, 0.0),
    };
    if slot != SkillSlot::R {
        shield = shield.min(110.0);
        heal = heal.min(95.0);
    } else {
        shield = shield.min(220.0);
        heal = heal.min(180.0);
    }

    let primitives = bp.primitives.to_vec();

    // Balance Guard normalization loop: guarantees computed_power_budget <= slot.power_budget()
    let mut power = compute_skill_power_score(damage, cooldown, range, cc_secs, shield, heal, &primitives);
    for _ in 0..8 {
        if power <= budget {
            break;
        }
        let ratio = (budget as f32) / (power as f32).max(1.0);
        damage = (damage * ratio * 0.95).max(15.0);
        cc_secs *= ratio * 0.92;
        shield *= ratio * 0.92;
        heal *= ratio * 0.92;
        cooldown = (cooldown / ratio.clamp(0.65, 1.0)).min(max_cd);
        power = compute_skill_power_score(damage, cooldown, range, cc_secs, shield, heal, &primitives);
    }
    // Hard final cap if high-weight primitives push 1-2 points over
    if power > budget {
        damage = (damage * 0.5).max(10.0);
        cc_secs = 0.0;
        shield = 0.0;
        heal = 0.0;
        cooldown = max_cd;
        power = compute_skill_power_score(damage, cooldown, range, cc_secs, shield, heal, &primitives)
            .min(budget);
    }

    let scaling_ratio = match slot {
        SkillSlot::Q => 0.55,
        SkillSlot::W => 0.50,
        SkillSlot::E => 0.60,
        SkillSlot::R => 0.85,
    };

    Ok(CompiledMobaSkill {
        card_id: bp.card_id.clone(),
        slot,
        name_vi: bp.name_vi.clone(),
        formula: bp.formula.clone(),
        chemical_tag: bp.chemical_tag.clone(),
        delivery: bp.delivery,
        primitives,
        damage: (damage * 10.0).round() / 10.0,
        scaling_ratio,
        cooldown_secs: (cooldown * 10.0).round() / 10.0,
        mana_cost: mana_cost.round(),
        range: range.round(),
        cc_duration_secs: (cc_secs * 100.0).round() / 100.0,
        shield_amount: shield.round(),
        heal_amount: heal.round(),
        computed_power_budget: power,
        max_slot_budget: budget,
    })
}

/// Strictly validate a full Hero Skill Loadout (ownership, chemical compatibility,
/// no duplicate cards across slots, and strict Balance Guard compliance per slot).
pub fn validate_skill_loadout(
    hero_id: &str,
    loadout: &CompiledSkillLoadout,
    owned_cards: &[String],
) -> Result<(), SkillForgeError> {
    let hero_symbol = moba_heroes_catalog()
        .iter()
        .find(|h| h.id == hero_id)
        .map(|h| h.symbol)
        .or_else(|| {
            hero_id
                .strip_prefix("hero_elem_")
                .and_then(|sym| element_by_symbol(sym).map(|e| e.symbol))
        })
        .ok_or_else(|| SkillForgeError::UnknownHeroOrElement(hero_id.to_string()))?;

    let mut seen_cards = HashSet::new();
    for slot in [SkillSlot::Q, SkillSlot::W, SkillSlot::E, SkillSlot::R] {
        let Some(skill) = loadout.slot_skill(slot) else {
            continue;
        };
        if !seen_cards.insert(skill.card_id.as_str()) {
            return Err(SkillForgeError::DuplicateCardInLoadout(
                skill.card_id.clone(),
            ));
        }
        // Re-verify ownership & chemical compatibility via compiler
        let canonical = compile_card_to_moba_skill(hero_symbol, slot, &skill.card_id, owned_cards)?;
        let budget = slot.power_budget();
        let actual_power = compute_skill_power_score(
            skill.damage,
            skill.cooldown_secs,
            skill.range,
            skill.cc_duration_secs,
            skill.shield_amount,
            skill.heal_amount,
            &skill.primitives,
        );
        if skill.slot != slot
            || actual_power > budget
            || skill.damage > canonical.damage + 1.0
            || skill.cooldown_secs + 0.05 < canonical.cooldown_secs
        {
            return Err(SkillForgeError::PowerBudgetExceeded {
                card_id: skill.card_id.clone(),
                slot,
                actual: actual_power.max(budget + 1),
                budget,
            });
        }
    }

    Ok(())
}

/// Validate a Hero's collection of saved loadouts (max 3 per hero).
pub fn validate_saved_loadouts(
    saved: &HeroSavedLoadouts,
    owned_cards: &[String],
) -> Result<(), SkillForgeError> {
    if saved.loadouts.len() > MAX_SAVED_LOADOUTS_PER_HERO {
        return Err(SkillForgeError::TooManySavedLoadouts);
    }
    for loadout in &saved.loadouts {
        validate_skill_loadout(&saved.hero_id, loadout, owned_cards)?;
    }
    Ok(())
}
