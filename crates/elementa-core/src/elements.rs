//! Complete IUPAC Periodic Table of all 118 Elements (Z = 1..=118: H through Og)
//! with accurate Vietnamese names (`name_vi`), IUPAC English names (`name_en`),
//! atomic mass, Pauling electronegativity, oxidation states, group/period,
//! chemical family/tribe, outer electron configuration, standard state,
//! radioactivity flag, and characteristic reaction tags.

use serde::{Deserialize, Serialize};
use std::sync::OnceLock;

/// Chemical family / TCG Tribe classification for all 118 elements.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum ElementFamily {
    AlkaliMetal,
    AlkalineEarth,
    TransitionMetal,
    PostTransition,
    Metalloid,
    Nonmetal,
    Halogen,
    NobleGas,
    Lanthanide,
    Actinide,
}

impl ElementFamily {
    /// Vietnamese display name for the tribe/family.
    pub fn name_vi(self) -> &'static str {
        match self {
            Self::AlkaliMetal => "Kim loại kiềm (Nhóm IA)",
            Self::AlkalineEarth => "Kim loại kiềm thổ (Nhóm IIA)",
            Self::TransitionMetal => "Kim loại chuyển tiếp (Khối d)",
            Self::PostTransition => "Kim loại sau chuyển tiếp",
            Self::Metalloid => "Á kim (Bán kim loại)",
            Self::Nonmetal => "Phi kim",
            Self::Halogen => "Halogen (Nhóm VIIA)",
            Self::NobleGas => "Khí hiếm (Nhóm VIIIA)",
            Self::Lanthanide => "Họ Lantan (Đất hiếm)",
            Self::Actinide => "Họ Actini (Phóng xạ)",
        }
    }

    /// All 10 families in canonical order.
    pub const ALL: [Self; 10] = [
        Self::AlkaliMetal,
        Self::AlkalineEarth,
        Self::TransitionMetal,
        Self::PostTransition,
        Self::Metalloid,
        Self::Nonmetal,
        Self::Halogen,
        Self::NobleGas,
        Self::Lanthanide,
        Self::Actinide,
    ];
}

/// Physical state at standard ambient temperature and pressure (298.15 K, 1 bar).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum StandardState {
    Solid,
    Liquid,
    Gas,
}

/// Complete scientific and gameplay descriptor for a chemical element.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Element {
    pub atomic_number: u8,
    pub symbol: &'static str,
    pub name_vi: &'static str,
    pub name_en: &'static str,
    pub atomic_mass: f64,
    pub electronegativity: Option<f32>,
    pub oxidation_states: Vec<i8>,
    /// Periodic table group (1..=18), or `None` for f-block lanthanides/actinides.
    pub group: Option<u8>,
    pub period: u8,
    pub family: ElementFamily,
    pub outer_electron_config: &'static str,
    pub standard_state: StandardState,
    pub radioactive: bool,
    pub reaction_tags: Vec<&'static str>,
}

struct ElementSpec {
    z: u8,
    symbol: &'static str,
    name_vi: &'static str,
    name_en: &'static str,
    mass: f64,
    en: Option<f32>,
    ox: &'static [i8],
    group: Option<u8>,
    period: u8,
    family: ElementFamily,
    config: &'static str,
    state: StandardState,
    radioactive: bool,
    tags: &'static [&'static str],
}

use ElementFamily as F;
use StandardState as S;

const RAW_SPECS: &[ElementSpec] = &[
    // Period 1
    ElementSpec { z: 1, symbol: "H", name_vi: "Hiđro", name_en: "Hydrogen", mass: 1.008, en: Some(2.20), ox: &[-1, 1], group: Some(1), period: 1, family: F::Nonmetal, config: "1s1", state: S::Gas, radioactive: false, tags: &["flammable", "reducer", "proton", "water_forming", "acid_gas"] },
    ElementSpec { z: 2, symbol: "He", name_vi: "Heli", name_en: "Helium", mass: 4.0026, en: None, ox: &[0], group: Some(18), period: 1, family: F::NobleGas, config: "1s2", state: S::Gas, radioactive: false, tags: &["inert", "shield", "cryogenic", "noble"] },
    // Period 2
    ElementSpec { z: 3, symbol: "Li", name_vi: "Liti", name_en: "Lithium", mass: 6.94, en: Some(0.98), ox: &[1], group: Some(1), period: 2, family: F::AlkaliMetal, config: "2s1", state: S::Solid, radioactive: false, tags: &["alkali", "water_reactive", "reducer", "battery"] },
    ElementSpec { z: 4, symbol: "Be", name_vi: "Beri", name_en: "Beryllium", mass: 9.0122, en: Some(1.57), ox: &[2], group: Some(2), period: 2, family: F::AlkalineEarth, config: "2s2", state: S::Solid, radioactive: false, tags: &["alkaline_earth", "amphoteric", "light_metal"] },
    ElementSpec { z: 5, symbol: "B", name_vi: "Bo", name_en: "Boron", mass: 10.81, en: Some(2.04), ox: &[3], group: Some(13), period: 2, family: F::Metalloid, config: "2s2 2p1", state: S::Solid, radioactive: false, tags: &["metalloid", "neutron_absorber", "borosilicate"] },
    ElementSpec { z: 6, symbol: "C", name_vi: "Carbon", name_en: "Carbon", mass: 12.011, en: Some(2.55), ox: &[-4, 2, 4], group: Some(14), period: 2, family: F::Nonmetal, config: "2s2 2p2", state: S::Solid, radioactive: false, tags: &["organic", "allotrope", "reducer", "combustible", "alloy"] },
    ElementSpec { z: 7, symbol: "N", name_vi: "Nitơ", name_en: "Nitrogen", mass: 14.007, en: Some(3.04), ox: &[-3, 1, 2, 3, 4, 5], group: Some(15), period: 2, family: F::Nonmetal, config: "2s2 2p3", state: S::Gas, radioactive: false, tags: &["triple_bond", "ammonia", "nitrate", "cryogenic"] },
    ElementSpec { z: 8, symbol: "O", name_vi: "Oxi", name_en: "Oxygen", mass: 15.999, en: Some(3.44), ox: &[-2, -1], group: Some(16), period: 2, family: F::Nonmetal, config: "2s2 2p4", state: S::Gas, radioactive: false, tags: &["oxidizer", "combustion", "rusting", "water_forming"] },
    ElementSpec { z: 9, symbol: "F", name_vi: "Flo", name_en: "Fluorine", mass: 18.998, en: Some(3.98), ox: &[-1], group: Some(17), period: 2, family: F::Halogen, config: "2s2 2p5", state: S::Gas, radioactive: false, tags: &["halogen", "super_oxidizer", "corrosive", "displacement_top"] },
    ElementSpec { z: 10, symbol: "Ne", name_vi: "Neon", name_en: "Neon", mass: 20.180, en: None, ox: &[0], group: Some(18), period: 2, family: F::NobleGas, config: "2s2 2p6", state: S::Gas, radioactive: false, tags: &["inert", "shield", "plasma_glow", "noble"] },
    // Period 3
    ElementSpec { z: 11, symbol: "Na", name_vi: "Natri", name_en: "Sodium", mass: 22.990, en: Some(0.93), ox: &[1], group: Some(1), period: 3, family: F::AlkaliMetal, config: "3s1", state: S::Solid, radioactive: false, tags: &["alkali", "water_reactive", "explosive_water", "reducer", "salt_forming"] },
    ElementSpec { z: 12, symbol: "Mg", name_vi: "Magie", name_en: "Magnesium", mass: 24.305, en: Some(1.31), ox: &[2], group: Some(2), period: 3, family: F::AlkalineEarth, config: "3s2", state: S::Solid, radioactive: false, tags: &["alkaline_earth", "flash_combustion", "acid_reactive", "reducer"] },
    ElementSpec { z: 13, symbol: "Al", name_vi: "Nhôm", name_en: "Aluminium", mass: 26.982, en: Some(1.61), ox: &[3], group: Some(13), period: 3, family: F::PostTransition, config: "3s2 3p1", state: S::Solid, radioactive: false, tags: &["thermite", "amphoteric", "passivation", "reducer"] },
    ElementSpec { z: 14, symbol: "Si", name_vi: "Silic", name_en: "Silicon", mass: 28.085, en: Some(1.90), ox: &[-4, 2, 4], group: Some(14), period: 3, family: F::Metalloid, config: "3s2 3p2", state: S::Solid, radioactive: false, tags: &["metalloid", "semiconductor", "silicate", "shield"] },
    ElementSpec { z: 15, symbol: "P", name_vi: "Photpho", name_en: "Phosphorus", mass: 30.974, en: Some(2.19), ox: &[-3, 3, 5], group: Some(15), period: 3, family: F::Nonmetal, config: "3s2 3p3", state: S::Solid, radioactive: false, tags: &["pyrophoric", "combustible", "phosphate", "acid_forming"] },
    ElementSpec { z: 16, symbol: "S", name_vi: "Lưu huỳnh", name_en: "Sulfur", mass: 32.06, en: Some(2.58), ox: &[-2, 2, 4, 6], group: Some(16), period: 3, family: F::Nonmetal, config: "3s2 3p4", state: S::Solid, radioactive: false, tags: &["sulfide", "sulfuric", "combustible", "corrosive"] },
    ElementSpec { z: 17, symbol: "Cl", name_vi: "Clo", name_en: "Chlorine", mass: 35.45, en: Some(3.16), ox: &[-1, 1, 3, 5, 7], group: Some(17), period: 3, family: F::Halogen, config: "3s2 3p5", state: S::Gas, radioactive: false, tags: &["halogen", "oxidizer", "toxic_gas", "chloride_precip", "salt_forming"] },
    ElementSpec { z: 18, symbol: "Ar", name_vi: "Argon", name_en: "Argon", mass: 39.948, en: None, ox: &[0], group: Some(18), period: 3, family: F::NobleGas, config: "3s2 3p6", state: S::Gas, radioactive: false, tags: &["inert", "shield", "welding_blanket", "noble"] },
    // Period 4
    ElementSpec { z: 19, symbol: "K", name_vi: "Kali", name_en: "Potassium", mass: 39.098, en: Some(0.82), ox: &[1], group: Some(1), period: 4, family: F::AlkaliMetal, config: "4s1", state: S::Solid, radioactive: false, tags: &["alkali", "water_reactive", "explosive_water", "violet_flame", "reducer"] },
    ElementSpec { z: 20, symbol: "Ca", name_vi: "Canxi", name_en: "Calcium", mass: 40.078, en: Some(1.00), ox: &[2], group: Some(2), period: 4, family: F::AlkalineEarth, config: "4s2", state: S::Solid, radioactive: false, tags: &["alkaline_earth", "water_reactive", "carbonate", "lime"] },
    ElementSpec { z: 21, symbol: "Sc", name_vi: "Scandi", name_en: "Scandium", mass: 44.956, en: Some(1.36), ox: &[3], group: Some(3), period: 4, family: F::TransitionMetal, config: "3d1 4s2", state: S::Solid, radioactive: false, tags: &["transition", "alloy", "light_metal"] },
    ElementSpec { z: 22, symbol: "Ti", name_vi: "Titan", name_en: "Titanium", mass: 47.867, en: Some(1.54), ox: &[2, 3, 4], group: Some(4), period: 4, family: F::TransitionMetal, config: "3d2 4s2", state: S::Solid, radioactive: false, tags: &["transition", "armor", "passivation", "corrosion_resistant"] },
    ElementSpec { z: 23, symbol: "V", name_vi: "Vanadi", name_en: "Vanadium", mass: 50.942, en: Some(1.63), ox: &[2, 3, 4, 5], group: Some(5), period: 4, family: F::TransitionMetal, config: "3d3 4s2", state: S::Solid, radioactive: false, tags: &["transition", "catalyst", "multi_valence", "alloy"] },
    ElementSpec { z: 24, symbol: "Cr", name_vi: "Crom", name_en: "Chromium", mass: 51.996, en: Some(1.66), ox: &[2, 3, 6], group: Some(6), period: 4, family: F::TransitionMetal, config: "3d5 4s1", state: S::Solid, radioactive: false, tags: &["transition", "stainless_alloy", "passivation", "hard_metal"] },
    ElementSpec { z: 25, symbol: "Mn", name_vi: "Mangan", name_en: "Manganese", mass: 54.938, en: Some(1.55), ox: &[2, 3, 4, 6, 7], group: Some(7), period: 4, family: F::TransitionMetal, config: "3d5 4s2", state: S::Solid, radioactive: false, tags: &["transition", "permanganate", "catalyst", "multi_valence"] },
    ElementSpec { z: 26, symbol: "Fe", name_vi: "Sắt", name_en: "Iron", mass: 55.845, en: Some(1.83), ox: &[2, 3, 6], group: Some(8), period: 4, family: F::TransitionMetal, config: "3d6 4s2", state: S::Solid, radioactive: false, tags: &["transition", "magnetic", "rustable", "thermite_oxide", "steel_alloy", "catalyst"] },
    ElementSpec { z: 27, symbol: "Co", name_vi: "Coban", name_en: "Cobalt", mass: 58.933, en: Some(1.88), ox: &[2, 3], group: Some(9), period: 4, family: F::TransitionMetal, config: "3d7 4s2", state: S::Solid, radioactive: false, tags: &["transition", "magnetic", "alloy", "battery"] },
    ElementSpec { z: 28, symbol: "Ni", name_vi: "Niken", name_en: "Nickel", mass: 58.693, en: Some(1.91), ox: &[2, 3], group: Some(10), period: 4, family: F::TransitionMetal, config: "3d8 4s2", state: S::Solid, radioactive: false, tags: &["transition", "catalyst", "stainless_alloy", "hydrogenation"] },
    ElementSpec { z: 29, symbol: "Cu", name_vi: "Đồng", name_en: "Copper", mass: 63.546, en: Some(1.90), ox: &[1, 2], group: Some(11), period: 4, family: F::TransitionMetal, config: "3d10 4s1", state: S::Solid, radioactive: false, tags: &["transition", "conductor", "blue_precip", "displacement_target", "nitric_reactive"] },
    ElementSpec { z: 30, symbol: "Zn", name_vi: "Kẽm", name_en: "Zinc", mass: 65.38, en: Some(1.65), ox: &[2], group: Some(12), period: 4, family: F::TransitionMetal, config: "3d10 4s2", state: S::Solid, radioactive: false, tags: &["transition", "acid_reactive", "amphoteric", "galvanic_anode", "reducer"] },
    ElementSpec { z: 31, symbol: "Ga", name_vi: "Gali", name_en: "Gallium", mass: 69.723, en: Some(1.81), ox: &[3], group: Some(13), period: 4, family: F::PostTransition, config: "4s2 4p1", state: S::Solid, radioactive: false, tags: &["low_melt", "al_embrittlement", "semiconductor"] },
    ElementSpec { z: 32, symbol: "Ge", name_vi: "Gecmani", name_en: "Germanium", mass: 72.630, en: Some(2.01), ox: &[2, 4], group: Some(14), period: 4, family: F::Metalloid, config: "4s2 4p2", state: S::Solid, radioactive: false, tags: &["metalloid", "semiconductor", "infrared_optics"] },
    ElementSpec { z: 33, symbol: "As", name_vi: "Asen", name_en: "Arsenic", mass: 74.922, en: Some(2.18), ox: &[-3, 3, 5], group: Some(15), period: 4, family: F::Metalloid, config: "4s2 4p3", state: S::Solid, radioactive: false, tags: &["metalloid", "toxic", "poison_dot"] },
    ElementSpec { z: 34, symbol: "Se", name_vi: "Selen", name_en: "Selenium", mass: 78.971, en: Some(2.55), ox: &[-2, 4, 6], group: Some(16), period: 4, family: F::Nonmetal, config: "4s2 4p4", state: S::Solid, radioactive: false, tags: &["photoconductor", "chalcogen", "antioxidant"] },
    ElementSpec { z: 35, symbol: "Br", name_vi: "Brom", name_en: "Bromine", mass: 79.904, en: Some(2.96), ox: &[-1, 1, 3, 5], group: Some(17), period: 4, family: F::Halogen, config: "4s2 4p5", state: S::Liquid, radioactive: false, tags: &["halogen", "oxidizer", "liquid_nonmetal", "alkene_addition"] },
    ElementSpec { z: 36, symbol: "Kr", name_vi: "Kripton", name_en: "Krypton", mass: 83.798, en: Some(3.00), ox: &[0, 2], group: Some(18), period: 4, family: F::NobleGas, config: "4s2 4p6", state: S::Gas, radioactive: false, tags: &["inert", "shield", "excimer_laser", "noble"] },
    // Period 5
    ElementSpec { z: 37, symbol: "Rb", name_vi: "Rubidi", name_en: "Rubidium", mass: 85.468, en: Some(0.82), ox: &[1], group: Some(1), period: 5, family: F::AlkaliMetal, config: "5s1", state: S::Solid, radioactive: false, tags: &["alkali", "water_reactive", "explosive_water", "reducer"] },
    ElementSpec { z: 38, symbol: "Sr", name_vi: "Stronti", name_en: "Strontium", mass: 87.62, en: Some(0.95), ox: &[2], group: Some(2), period: 5, family: F::AlkalineEarth, config: "5s2", state: S::Solid, radioactive: false, tags: &["alkaline_earth", "crimson_flame", "water_reactive"] },
    ElementSpec { z: 39, symbol: "Y", name_vi: "Ytri", name_en: "Yttrium", mass: 88.906, en: Some(1.22), ox: &[3], group: Some(3), period: 5, family: F::TransitionMetal, config: "4d1 5s2", state: S::Solid, radioactive: false, tags: &["transition", "superconductor", "laser"] },
    ElementSpec { z: 40, symbol: "Zr", name_vi: "Zirconi", name_en: "Zirconium", mass: 91.224, en: Some(1.33), ox: &[4], group: Some(4), period: 5, family: F::TransitionMetal, config: "4d2 5s2", state: S::Solid, radioactive: false, tags: &["transition", "reactor_cladding", "corrosion_resistant"] },
    ElementSpec { z: 41, symbol: "Nb", name_vi: "Niobi", name_en: "Niobium", mass: 92.906, en: Some(1.60), ox: &[3, 5], group: Some(5), period: 5, family: F::TransitionMetal, config: "4d4 5s1", state: S::Solid, radioactive: false, tags: &["transition", "superconductor", "alloy"] },
    ElementSpec { z: 42, symbol: "Mo", name_vi: "Molipđen", name_en: "Molybdenum", mass: 95.95, en: Some(2.16), ox: &[4, 6], group: Some(6), period: 5, family: F::TransitionMetal, config: "4d5 5s1", state: S::Solid, radioactive: false, tags: &["transition", "high_melt", "alloy", "catalyst"] },
    ElementSpec { z: 43, symbol: "Tc", name_vi: "Tecneti", name_en: "Technetium", mass: 98.0, en: Some(1.90), ox: &[4, 7], group: Some(7), period: 5, family: F::TransitionMetal, config: "4d5 5s2", state: S::Solid, radioactive: true, tags: &["transition", "radioactive", "medical_isotope", "decay"] },
    ElementSpec { z: 44, symbol: "Ru", name_vi: "Ruteni", name_en: "Ruthenium", mass: 101.07, en: Some(2.20), ox: &[3, 4, 8], group: Some(8), period: 5, family: F::TransitionMetal, config: "4d7 5s1", state: S::Solid, radioactive: false, tags: &["transition", "catalyst", "platinum_group"] },
    ElementSpec { z: 45, symbol: "Rh", name_vi: "Rodi", name_en: "Rhodium", mass: 102.91, en: Some(2.28), ox: &[3], group: Some(9), period: 5, family: F::TransitionMetal, config: "4d8 5s1", state: S::Solid, radioactive: false, tags: &["transition", "catalyst", "precious_metal", "corrosion_resistant"] },
    ElementSpec { z: 46, symbol: "Pd", name_vi: "Paladi", name_en: "Palladium", mass: 106.42, en: Some(2.20), ox: &[2, 4], group: Some(10), period: 5, family: F::TransitionMetal, config: "4d10", state: S::Solid, radioactive: false, tags: &["transition", "catalyst", "hydrogen_sponge", "precious_metal"] },
    ElementSpec { z: 47, symbol: "Ag", name_vi: "Bạc", name_en: "Silver", mass: 107.87, en: Some(1.93), ox: &[1], group: Some(11), period: 5, family: F::TransitionMetal, config: "4d10 5s1", state: S::Solid, radioactive: false, tags: &["transition", "halide_precip", "conductor", "antimicrobial", "precious_metal"] },
    ElementSpec { z: 48, symbol: "Cd", name_vi: "Cadmi", name_en: "Cadmium", mass: 112.41, en: Some(1.69), ox: &[2], group: Some(12), period: 5, family: F::TransitionMetal, config: "4d10 5s2", state: S::Solid, radioactive: false, tags: &["transition", "neutron_absorber", "toxic", "sulfide_precip"] },
    ElementSpec { z: 49, symbol: "In", name_vi: "Indi", name_en: "Indium", mass: 114.82, en: Some(1.78), ox: &[3], group: Some(13), period: 5, family: F::PostTransition, config: "5s2 5p1", state: S::Solid, radioactive: false, tags: &["conductor", "transparent_oxide", "soft_metal"] },
    ElementSpec { z: 50, symbol: "Sn", name_vi: "Thiếc", name_en: "Tin", mass: 118.71, en: Some(1.96), ox: &[2, 4], group: Some(14), period: 5, family: F::PostTransition, config: "5s2 5p2", state: S::Solid, radioactive: false, tags: &["alloy", "solder", "amphoteric"] },
    ElementSpec { z: 51, symbol: "Sb", name_vi: "Antimon", name_en: "Antimony", mass: 121.76, en: Some(2.05), ox: &[-3, 3, 5], group: Some(15), period: 5, family: F::Metalloid, config: "5s2 5p3", state: S::Solid, radioactive: false, tags: &["metalloid", "superacid", "flame_retardant"] },
    ElementSpec { z: 52, symbol: "Te", name_vi: "Telu", name_en: "Tellurium", mass: 127.60, en: Some(2.10), ox: &[-2, 4, 6], group: Some(16), period: 5, family: F::Metalloid, config: "5s2 5p4", state: S::Solid, radioactive: false, tags: &["metalloid", "thermoelectric", "solar"] },
    ElementSpec { z: 53, symbol: "I", name_vi: "Iot", name_en: "Iodine", mass: 126.90, en: Some(2.66), ox: &[-1, 1, 5, 7], group: Some(17), period: 5, family: F::Halogen, config: "5s2 5p5", state: S::Solid, radioactive: false, tags: &["halogen", "sublimation", "starch_indicator", "oxidizer"] },
    ElementSpec { z: 54, symbol: "Xe", name_vi: "Xenon", name_en: "Xenon", mass: 131.29, en: Some(2.60), ox: &[0, 2, 4, 6], group: Some(18), period: 5, family: F::NobleGas, config: "5s2 5p6", state: S::Gas, radioactive: false, tags: &["inert", "shield", "ion_thruster", "noble", "fluoride_reactive"] },
    // Period 6 (Main + Lanthanides 57..=71)
    ElementSpec { z: 55, symbol: "Cs", name_vi: "Xesi", name_en: "Caesium", mass: 132.91, en: Some(0.79), ox: &[1], group: Some(1), period: 6, family: F::AlkaliMetal, config: "6s1", state: S::Solid, radioactive: false, tags: &["alkali", "water_reactive", "explosive_water", "atomic_clock", "reducer"] },
    ElementSpec { z: 56, symbol: "Ba", name_vi: "Bari", name_en: "Barium", mass: 137.33, en: Some(0.89), ox: &[2], group: Some(2), period: 6, family: F::AlkalineEarth, config: "6s2", state: S::Solid, radioactive: false, tags: &["alkaline_earth", "sulfate_precip", "water_reactive", "green_flame"] },
    ElementSpec { z: 57, symbol: "La", name_vi: "Lantan", name_en: "Lanthanum", mass: 138.91, en: Some(1.10), ox: &[3], group: None, period: 6, family: F::Lanthanide, config: "5d1 6s2", state: S::Solid, radioactive: false, tags: &["lanthanide", "rare_earth", "optics"] },
    ElementSpec { z: 58, symbol: "Ce", name_vi: "Xeri", name_en: "Cerium", mass: 140.12, en: Some(1.12), ox: &[3, 4], group: None, period: 6, family: F::Lanthanide, config: "4f1 5d1 6s2", state: S::Solid, radioactive: false, tags: &["lanthanide", "pyrophoric", "catalyst", "oxidizer"] },
    ElementSpec { z: 59, symbol: "Pr", name_vi: "Praseodym", name_en: "Praseodymium", mass: 140.91, en: Some(1.13), ox: &[3, 4], group: None, period: 6, family: F::Lanthanide, config: "4f3 6s2", state: S::Solid, radioactive: false, tags: &["lanthanide", "magnet", "rare_earth"] },
    ElementSpec { z: 60, symbol: "Nd", name_vi: "Neodym", name_en: "Neodymium", mass: 144.24, en: Some(1.14), ox: &[3], group: None, period: 6, family: F::Lanthanide, config: "4f4 6s2", state: S::Solid, radioactive: false, tags: &["lanthanide", "super_magnet", "laser"] },
    ElementSpec { z: 61, symbol: "Pm", name_vi: "Prometi", name_en: "Promethium", mass: 145.0, en: Some(1.13), ox: &[3], group: None, period: 6, family: F::Lanthanide, config: "4f5 6s2", state: S::Solid, radioactive: true, tags: &["lanthanide", "radioactive", "nuclear_battery"] },
    ElementSpec { z: 62, symbol: "Sm", name_vi: "Samari", name_en: "Samarium", mass: 150.36, en: Some(1.17), ox: &[2, 3], group: None, period: 6, family: F::Lanthanide, config: "4f6 6s2", state: S::Solid, radioactive: false, tags: &["lanthanide", "magnet", "neutron_absorber"] },
    ElementSpec { z: 63, symbol: "Eu", name_vi: "Europi", name_en: "Europium", mass: 151.96, en: Some(1.20), ox: &[2, 3], group: None, period: 6, family: F::Lanthanide, config: "4f7 6s2", state: S::Solid, radioactive: false, tags: &["lanthanide", "phosphor", "water_reactive"] },
    ElementSpec { z: 64, symbol: "Gd", name_vi: "Gadolini", name_en: "Gadolinium", mass: 157.25, en: Some(1.20), ox: &[3], group: None, period: 6, family: F::Lanthanide, config: "4f7 5d1 6s2", state: S::Solid, radioactive: false, tags: &["lanthanide", "neutron_absorber", "mri_contrast"] },
    ElementSpec { z: 65, symbol: "Tb", name_vi: "Terbi", name_en: "Terbium", mass: 158.93, en: Some(1.20), ox: &[3, 4], group: None, period: 6, family: F::Lanthanide, config: "4f9 6s2", state: S::Solid, radioactive: false, tags: &["lanthanide", "phosphor", "magnetostrictive"] },
    ElementSpec { z: 66, symbol: "Dy", name_vi: "Dysprosi", name_en: "Dysprosium", mass: 162.50, en: Some(1.22), ox: &[3], group: None, period: 6, family: F::Lanthanide, config: "4f10 6s2", state: S::Solid, radioactive: false, tags: &["lanthanide", "magnet", "neutron_absorber"] },
    ElementSpec { z: 67, symbol: "Ho", name_vi: "Holmi", name_en: "Holmium", mass: 164.93, en: Some(1.23), ox: &[3], group: None, period: 6, family: F::Lanthanide, config: "4f11 6s2", state: S::Solid, radioactive: false, tags: &["lanthanide", "super_magnet", "laser"] },
    ElementSpec { z: 68, symbol: "Er", name_vi: "Erbi", name_en: "Erbium", mass: 167.26, en: Some(1.24), ox: &[3], group: None, period: 6, family: F::Lanthanide, config: "4f12 6s2", state: S::Solid, radioactive: false, tags: &["lanthanide", "fiber_amplifier", "laser"] },
    ElementSpec { z: 69, symbol: "Tm", name_vi: "Thuli", name_en: "Thulium", mass: 168.93, en: Some(1.25), ox: &[2, 3], group: None, period: 6, family: F::Lanthanide, config: "4f13 6s2", state: S::Solid, radioactive: false, tags: &["lanthanide", "xray_source", "laser"] },
    ElementSpec { z: 70, symbol: "Yb", name_vi: "Ytecbi", name_en: "Ytterbium", mass: 173.05, en: Some(1.10), ox: &[2, 3], group: None, period: 6, family: F::Lanthanide, config: "4f14 6s2", state: S::Solid, radioactive: false, tags: &["lanthanide", "atomic_clock", "laser"] },
    ElementSpec { z: 71, symbol: "Lu", name_vi: "Luteti", name_en: "Lutetium", mass: 174.97, en: Some(1.27), ox: &[3], group: None, period: 6, family: F::Lanthanide, config: "4f14 5d1 6s2", state: S::Solid, radioactive: false, tags: &["lanthanide", "pet_scanner", "catalyst"] },
    // Period 6 d/p-block
    ElementSpec { z: 72, symbol: "Hf", name_vi: "Hafni", name_en: "Hafnium", mass: 178.49, en: Some(1.30), ox: &[4], group: Some(4), period: 6, family: F::TransitionMetal, config: "5d2 6s2", state: S::Solid, radioactive: false, tags: &["transition", "neutron_absorber", "high_melt"] },
    ElementSpec { z: 73, symbol: "Ta", name_vi: "Tantan", name_en: "Tantalum", mass: 180.95, en: Some(1.50), ox: &[5], group: Some(5), period: 6, family: F::TransitionMetal, config: "5d3 6s2", state: S::Solid, radioactive: false, tags: &["transition", "acid_immune", "capacitor"] },
    ElementSpec { z: 74, symbol: "W", name_vi: "Vonfram", name_en: "Tungsten", mass: 183.84, en: Some(2.36), ox: &[4, 6], group: Some(6), period: 6, family: F::TransitionMetal, config: "5d4 6s2", state: S::Solid, radioactive: false, tags: &["transition", "highest_melt", "armor_pierce", "dense"] },
    ElementSpec { z: 75, symbol: "Re", name_vi: "Reni", name_en: "Rhenium", mass: 186.21, en: Some(1.90), ox: &[4, 7], group: Some(7), period: 6, family: F::TransitionMetal, config: "5d5 6s2", state: S::Solid, radioactive: false, tags: &["transition", "superalloy", "catalyst"] },
    ElementSpec { z: 76, symbol: "Os", name_vi: "Osmi", name_en: "Osmium", mass: 190.23, en: Some(2.20), ox: &[4, 8], group: Some(8), period: 6, family: F::TransitionMetal, config: "5d6 6s2", state: S::Solid, radioactive: false, tags: &["transition", "densest", "platinum_group"] },
    ElementSpec { z: 77, symbol: "Ir", name_vi: "Iridi", name_en: "Iridium", mass: 192.22, en: Some(2.20), ox: &[3, 4], group: Some(9), period: 6, family: F::TransitionMetal, config: "5d7 6s2", state: S::Solid, radioactive: false, tags: &["transition", "corrosion_immune", "meteoric", "platinum_group"] },
    ElementSpec { z: 78, symbol: "Pt", name_vi: "Bạch kim", name_en: "Platinum", mass: 195.08, en: Some(2.28), ox: &[2, 4], group: Some(10), period: 6, family: F::TransitionMetal, config: "5d9 6s1", state: S::Solid, radioactive: false, tags: &["transition", "master_catalyst", "precious_metal", "corrosion_immune"] },
    ElementSpec { z: 79, symbol: "Au", name_vi: "Vàng", name_en: "Gold", mass: 196.97, en: Some(2.54), ox: &[1, 3], group: Some(11), period: 6, family: F::TransitionMetal, config: "5d10 6s1", state: S::Solid, radioactive: false, tags: &["transition", "precious_metal", "aqua_regia", "corrosion_immune"] },
    ElementSpec { z: 80, symbol: "Hg", name_vi: "Thủy ngân", name_en: "Mercury", mass: 200.59, en: Some(2.00), ox: &[1, 2], group: Some(12), period: 6, family: F::TransitionMetal, config: "5d10 6s2", state: S::Liquid, radioactive: false, tags: &["transition", "liquid_metal", "amalgam", "toxic"] },
    ElementSpec { z: 81, symbol: "Tl", name_vi: "Tali", name_en: "Thallium", mass: 204.38, en: Some(1.62), ox: &[1, 3], group: Some(13), period: 6, family: F::PostTransition, config: "6s2 6p1", state: S::Solid, radioactive: false, tags: &["toxic", "heavy_metal", "poison_dot"] },
    ElementSpec { z: 82, symbol: "Pb", name_vi: "Chì", name_en: "Lead", mass: 207.2, en: Some(2.33), ox: &[2, 4], group: Some(14), period: 6, family: F::PostTransition, config: "6s2 6p2", state: S::Solid, radioactive: false, tags: &["radiation_shield", "battery", "iodide_precip", "heavy_metal"] },
    ElementSpec { z: 83, symbol: "Bi", name_vi: "Bismut", name_en: "Bismuth", mass: 208.98, en: Some(2.02), ox: &[3, 5], group: Some(15), period: 6, family: F::PostTransition, config: "6s2 6p3", state: S::Solid, radioactive: true, tags: &["diamagnetic", "iridescent", "low_melt"] },
    ElementSpec { z: 84, symbol: "Po", name_vi: "Poloni", name_en: "Polonium", mass: 209.0, en: Some(2.00), ox: &[2, 4], group: Some(16), period: 6, family: F::PostTransition, config: "6s2 6p4", state: S::Solid, radioactive: true, tags: &["radioactive", "alpha_emitter", "true_damage", "decay"] },
    ElementSpec { z: 85, symbol: "At", name_vi: "Astatin", name_en: "Astatine", mass: 210.0, en: Some(2.20), ox: &[-1, 1], group: Some(17), period: 6, family: F::Halogen, config: "6s2 6p5", state: S::Solid, radioactive: true, tags: &["halogen", "radioactive", "alpha_emitter", "rare"] },
    ElementSpec { z: 86, symbol: "Rn", name_vi: "Radon", name_en: "Radon", mass: 222.0, en: Some(2.20), ox: &[0, 2], group: Some(18), period: 6, family: F::NobleGas, config: "6s2 6p6", state: S::Gas, radioactive: true, tags: &["noble", "radioactive", "alpha_emitter", "shield"] },
    // Period 7 (Main + Actinides 89..=103)
    ElementSpec { z: 87, symbol: "Fr", name_vi: "Franxi", name_en: "Francium", mass: 223.0, en: Some(0.70), ox: &[1], group: Some(1), period: 7, family: F::AlkaliMetal, config: "7s1", state: S::Solid, radioactive: true, tags: &["alkali", "radioactive", "explosive_water", "extreme_reducer"] },
    ElementSpec { z: 88, symbol: "Ra", name_vi: "Radi", name_en: "Radium", mass: 226.0, en: Some(0.90), ox: &[2], group: Some(2), period: 7, family: F::AlkalineEarth, config: "7s2", state: S::Solid, radioactive: true, tags: &["alkaline_earth", "radioactive", "radioluminescent", "alpha_emitter"] },
    ElementSpec { z: 89, symbol: "Ac", name_vi: "Actini", name_en: "Actinium", mass: 227.0, en: Some(1.10), ox: &[3], group: None, period: 7, family: F::Actinide, config: "6d1 7s2", state: S::Solid, radioactive: true, tags: &["actinide", "radioactive", "alpha_emitter", "true_damage"] },
    ElementSpec { z: 90, symbol: "Th", name_vi: "Thori", name_en: "Thorium", mass: 232.04, en: Some(1.30), ox: &[4], group: None, period: 7, family: F::Actinide, config: "6d2 7s2", state: S::Solid, radioactive: true, tags: &["actinide", "radioactive", "breeder_fuel", "nuclear"] },
    ElementSpec { z: 91, symbol: "Pa", name_vi: "Protactini", name_en: "Protactinium", mass: 231.04, en: Some(1.50), ox: &[4, 5], group: None, period: 7, family: F::Actinide, config: "5f2 6d1 7s2", state: S::Solid, radioactive: true, tags: &["actinide", "radioactive", "decay"] },
    ElementSpec { z: 92, symbol: "U", name_vi: "Urani", name_en: "Uranium", mass: 238.03, en: Some(1.38), ox: &[3, 4, 6], group: None, period: 7, family: F::Actinide, config: "5f3 6d1 7s2", state: S::Solid, radioactive: true, tags: &["actinide", "radioactive", "fissile", "chain_reaction", "true_damage"] },
    ElementSpec { z: 93, symbol: "Np", name_vi: "Neptuni", name_en: "Neptunium", mass: 237.0, en: Some(1.36), ox: &[3, 4, 5, 6], group: None, period: 7, family: F::Actinide, config: "5f4 6d1 7s2", state: S::Solid, radioactive: true, tags: &["actinide", "radioactive", "transuranic", "fissile"] },
    ElementSpec { z: 94, symbol: "Pu", name_vi: "Plutoni", name_en: "Plutonium", mass: 244.0, en: Some(1.28), ox: &[3, 4, 5, 6], group: None, period: 7, family: F::Actinide, config: "5f6 7s2", state: S::Solid, radioactive: true, tags: &["actinide", "radioactive", "fissile", "chain_reaction", "true_damage"] },
    ElementSpec { z: 95, symbol: "Am", name_vi: "Americi", name_en: "Americium", mass: 243.0, en: Some(1.13), ox: &[3, 4], group: None, period: 7, family: F::Actinide, config: "5f7 7s2", state: S::Solid, radioactive: true, tags: &["actinide", "radioactive", "alpha_emitter"] },
    ElementSpec { z: 96, symbol: "Cm", name_vi: "Curi", name_en: "Curium", mass: 247.0, en: Some(1.28), ox: &[3, 4], group: None, period: 7, family: F::Actinide, config: "5f7 6d1 7s2", state: S::Solid, radioactive: true, tags: &["actinide", "radioactive", "alpha_emitter", "thermal_source"] },
    ElementSpec { z: 97, symbol: "Bk", name_vi: "Berkelium", name_en: "Berkelium", mass: 247.0, en: Some(1.30), ox: &[3, 4], group: None, period: 7, family: F::Actinide, config: "5f9 7s2", state: S::Solid, radioactive: true, tags: &["actinide", "radioactive", "synthetic"] },
    ElementSpec { z: 98, symbol: "Cf", name_vi: "Californium", name_en: "Californium", mass: 251.0, en: Some(1.30), ox: &[3], group: None, period: 7, family: F::Actinide, config: "5f10 7s2", state: S::Solid, radioactive: true, tags: &["actinide", "radioactive", "neutron_emitter", "fissile"] },
    ElementSpec { z: 99, symbol: "Es", name_vi: "Einsteinium", name_en: "Einsteinium", mass: 252.0, en: Some(1.30), ox: &[3], group: None, period: 7, family: F::Actinide, config: "5f11 7s2", state: S::Solid, radioactive: true, tags: &["actinide", "radioactive", "synthetic"] },
    ElementSpec { z: 100, symbol: "Fm", name_vi: "Fermium", name_en: "Fermium", mass: 257.0, en: Some(1.30), ox: &[3], group: None, period: 7, family: F::Actinide, config: "5f12 7s2", state: S::Solid, radioactive: true, tags: &["actinide", "radioactive", "synthetic"] },
    ElementSpec { z: 101, symbol: "Md", name_vi: "Mendelevium", name_en: "Mendelevium", mass: 258.0, en: Some(1.30), ox: &[2, 3], group: None, period: 7, family: F::Actinide, config: "5f13 7s2", state: S::Solid, radioactive: true, tags: &["actinide", "radioactive", "synthetic"] },
    ElementSpec { z: 102, symbol: "No", name_vi: "Nobelium", name_en: "Nobelium", mass: 259.0, en: Some(1.30), ox: &[2, 3], group: None, period: 7, family: F::Actinide, config: "5f14 7s2", state: S::Solid, radioactive: true, tags: &["actinide", "radioactive", "synthetic"] },
    ElementSpec { z: 103, symbol: "Lr", name_vi: "Lawrencium", name_en: "Lawrencium", mass: 266.0, en: Some(1.30), ox: &[3], group: None, period: 7, family: F::Actinide, config: "5f14 7s2 7p1", state: S::Solid, radioactive: true, tags: &["actinide", "radioactive", "synthetic"] },
    // Period 7 Superheavy transactinides (104..=118)
    ElementSpec { z: 104, symbol: "Rf", name_vi: "Rutherfordium", name_en: "Rutherfordium", mass: 267.0, en: None, ox: &[4], group: Some(4), period: 7, family: F::TransitionMetal, config: "6d2 7s2", state: S::Solid, radioactive: true, tags: &["superheavy", "radioactive", "transition"] },
    ElementSpec { z: 105, symbol: "Db", name_vi: "Dubnium", name_en: "Dubnium", mass: 268.0, en: None, ox: &[5], group: Some(5), period: 7, family: F::TransitionMetal, config: "6d3 7s2", state: S::Solid, radioactive: true, tags: &["superheavy", "radioactive", "transition"] },
    ElementSpec { z: 106, symbol: "Sg", name_vi: "Seaborgium", name_en: "Seaborgium", mass: 269.0, en: None, ox: &[6], group: Some(6), period: 7, family: F::TransitionMetal, config: "6d4 7s2", state: S::Solid, radioactive: true, tags: &["superheavy", "radioactive", "transition"] },
    ElementSpec { z: 107, symbol: "Bh", name_vi: "Bohrium", name_en: "Bohrium", mass: 270.0, en: None, ox: &[7], group: Some(7), period: 7, family: F::TransitionMetal, config: "6d5 7s2", state: S::Solid, radioactive: true, tags: &["superheavy", "radioactive", "transition"] },
    ElementSpec { z: 108, symbol: "Hs", name_vi: "Hassium", name_en: "Hassium", mass: 269.0, en: None, ox: &[8], group: Some(8), period: 7, family: F::TransitionMetal, config: "6d6 7s2", state: S::Solid, radioactive: true, tags: &["superheavy", "radioactive", "transition"] },
    ElementSpec { z: 109, symbol: "Mt", name_vi: "Meitnerium", name_en: "Meitnerium", mass: 278.0, en: None, ox: &[3, 4], group: Some(9), period: 7, family: F::TransitionMetal, config: "6d7 7s2", state: S::Solid, radioactive: true, tags: &["superheavy", "radioactive", "transition"] },
    ElementSpec { z: 110, symbol: "Ds", name_vi: "Darmstadtium", name_en: "Darmstadtium", mass: 281.0, en: None, ox: &[2, 4], group: Some(10), period: 7, family: F::TransitionMetal, config: "6d8 7s2", state: S::Solid, radioactive: true, tags: &["superheavy", "radioactive", "transition"] },
    ElementSpec { z: 111, symbol: "Rg", name_vi: "Roentgenium", name_en: "Roentgenium", mass: 282.0, en: None, ox: &[3], group: Some(11), period: 7, family: F::TransitionMetal, config: "6d9 7s2", state: S::Solid, radioactive: true, tags: &["superheavy", "radioactive", "transition"] },
    ElementSpec { z: 112, symbol: "Cn", name_vi: "Copernicium", name_en: "Copernicium", mass: 285.0, en: None, ox: &[2], group: Some(12), period: 7, family: F::TransitionMetal, config: "6d10 7s2", state: S::Liquid, radioactive: true, tags: &["superheavy", "radioactive", "transition"] },
    ElementSpec { z: 113, symbol: "Nh", name_vi: "Nihonium", name_en: "Nihonium", mass: 286.0, en: None, ox: &[1, 3], group: Some(13), period: 7, family: F::PostTransition, config: "7s2 7p1", state: S::Solid, radioactive: true, tags: &["superheavy", "radioactive"] },
    ElementSpec { z: 114, symbol: "Fl", name_vi: "Flerovium", name_en: "Flerovium", mass: 289.0, en: None, ox: &[2, 4], group: Some(14), period: 7, family: F::PostTransition, config: "7s2 7p2", state: S::Solid, radioactive: true, tags: &["superheavy", "radioactive", "island_of_stability"] },
    ElementSpec { z: 115, symbol: "Mc", name_vi: "Moscovium", name_en: "Moscovium", mass: 290.0, en: None, ox: &[1, 3], group: Some(15), period: 7, family: F::PostTransition, config: "7s2 7p3", state: S::Solid, radioactive: true, tags: &["superheavy", "radioactive"] },
    ElementSpec { z: 116, symbol: "Lv", name_vi: "Livermorium", name_en: "Livermorium", mass: 293.0, en: None, ox: &[2, 4], group: Some(16), period: 7, family: F::PostTransition, config: "7s2 7p4", state: S::Solid, radioactive: true, tags: &["superheavy", "radioactive"] },
    ElementSpec { z: 117, symbol: "Ts", name_vi: "Tennessine", name_en: "Tennessine", mass: 294.0, en: None, ox: &[-1, 1, 3], group: Some(17), period: 7, family: F::Halogen, config: "7s2 7p5", state: S::Solid, radioactive: true, tags: &["superheavy", "halogen", "radioactive"] },
    ElementSpec { z: 118, symbol: "Og", name_vi: "Oganesson", name_en: "Oganesson", mass: 294.0, en: None, ox: &[0, 2, 4], group: Some(18), period: 7, family: F::NobleGas, config: "7s2 7p6", state: S::Solid, radioactive: true, tags: &["superheavy", "noble", "radioactive", "shield", "relativistic"] },
];

static PERIODIC_TABLE: OnceLock<Vec<Element>> = OnceLock::new();

/// Return a static slice containing all 118 IUPAC elements ordered by Z = 1..=118.
pub fn periodic_table() -> &'static [Element] {
    PERIODIC_TABLE.get_or_init(|| {
        RAW_SPECS
            .iter()
            .map(|s| Element {
                atomic_number: s.z,
                symbol: s.symbol,
                name_vi: s.name_vi,
                name_en: s.name_en,
                atomic_mass: s.mass,
                electronegativity: s.en,
                oxidation_states: s.ox.to_vec(),
                group: s.group,
                period: s.period,
                family: s.family,
                outer_electron_config: s.config,
                standard_state: s.state,
                radioactive: s.radioactive,
                reaction_tags: s.tags.to_vec(),
            })
            .collect()
    })
}

/// Look up an element by atomic number `Z` (1..=118).
pub fn element_by_z(z: u8) -> Option<&'static Element> {
    if (1..=118).contains(&z) {
        periodic_table().get((z - 1) as usize)
    } else {
        None
    }
}

/// Look up an element by chemical symbol (case-insensitive, e.g. `"Na"` or `"na"`).
pub fn element_by_symbol(symbol: &str) -> Option<&'static Element> {
    let trimmed = symbol.trim();
    periodic_table()
        .iter()
        .find(|e| e.symbol.eq_ignore_ascii_case(trimmed))
}

/// Return all elements belonging to a specific chemical family/tribe.
pub fn elements_by_family(family: ElementFamily) -> Vec<&'static Element> {
    periodic_table()
        .iter()
        .filter(|e| e.family == family)
        .collect()
}

/// Return all elements in a given periodic table group (1..=18).
pub fn elements_by_group(group: u8) -> Vec<&'static Element> {
    periodic_table()
        .iter()
        .filter(|e| e.group == Some(group))
        .collect()
}

/// Return all elements in a given period (1..=7).
pub fn elements_by_period(period: u8) -> Vec<&'static Element> {
    periodic_table()
        .iter()
        .filter(|e| e.period == period)
        .collect()
}

/// Return all radioactive elements.
pub fn radioactive_elements() -> Vec<&'static Element> {
    periodic_table().iter().filter(|e| e.radioactive).collect()
}

/// Return all elements carrying a specific reaction tag.
pub fn elements_with_tag(tag: &str) -> Vec<&'static Element> {
    let needle = tag.trim();
    periodic_table()
        .iter()
        .filter(|e| e.reaction_tags.iter().any(|t| t.eq_ignore_ascii_case(needle)))
        .collect()
}
