//! Complete Normalized TCG Card Catalog (>= 235 cards):
//! - 118 Element Unit cards (Z = 1..=118) with Rarity, Electron Cost (1..=10), ATK, HP,
//!   Family/Tribe (with 2/4/6 Synergy bonuses), chemical passive, and educational note.
//! - 64 Spell & Compound cards (`H2O`, `H2SO4`, `HNO3`, `NaOH`, `Pt Catalyst`, `Heat Δt°`,
//!   `Electrolysis`, `Electric Spark`, `Neutralization`, `Electrochemical Corrosion`,
//!   `Ozonation`, `Cryo Condensation`, etc.).
//! - 28 Field & Trap cards (`Sulfuric Acid Vat`, `Vacuum Chamber`, `Nuclear Reactor`,
//!   `Extreme Pressure`, `Precipitation Trap`, etc.).
//! - 25 Fusion Boss cards (Chemical Synthesis on board: `2H + O -> H2O Spirit`,
//!   `Fe + C + Cr -> Stainless Steel Alloy`, `C -> Diamond Fortress`,
//!   `U-235 + n -> Chain Reaction`, `Na + Cl -> Halite Titan`, `2Al + Fe2O3 -> Thermite Colossus`, etc.).
//! - 4 Preset Starter Decks (30 cards each) + Atom Dust Craft/Disenchant economy table.

use crate::elements::{periodic_table, Element, ElementFamily};
use serde::{Deserialize, Serialize};
use std::sync::OnceLock;

/// TCG card rarity tiers (aligned with Booster Pack drop rates & Atom Dust crafting).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, PartialOrd, Ord, Serialize, Deserialize)]
pub enum CardRarity {
    Common,
    Rare,
    Epic,
    Legendary,
    MythicIsotope,
}

impl CardRarity {
    /// Atom Dust required to craft a card of this rarity.
    pub fn craft_dust_cost(self) -> u32 {
        match self {
            Self::Common => 40,
            Self::Rare => 100,
            Self::Epic => 400,
            Self::Legendary => 1600,
            Self::MythicIsotope => 3200,
        }
    }

    /// Atom Dust refunded when disenchanting a duplicate card of this rarity.
    pub fn disenchant_dust_yield(self) -> u32 {
        match self {
            Self::Common => 10,
            Self::Rare => 25,
            Self::Epic => 100,
            Self::Legendary => 400,
            Self::MythicIsotope => 800,
        }
    }
}

/// Primary TCG card category.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum CardKind {
    ElementUnit,
    SpellCompound,
    FieldEnvironment,
    TrapCounter,
    FusionBoss,
}

/// Mechanical effect carried by a Spell, Compound, Field, or Trap card.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub enum CardEffect {
    /// Apply elemental status tag (e.g. `"H2O"`, `"HCl"`, `"NaOH"`, `"O2"`, `"Heat"`) and optional damage.
    ApplyStatusAndDamage {
        status_tag: String,
        damage: i32,
        aoe: bool,
    },
    /// Heal friendly unit or player and cleanse negative statuses.
    CleanseAndHeal { heal: i32, shield: i32 },
    /// Boost all allied units' ATK/HP or next reaction damage.
    CatalystBuff {
        atk_bonus: i32,
        hp_bonus: i32,
        reaction_boost_pct: u16,
    },
    /// Draw cards and/or gain electron energy.
    DrawAndEnergy { draw: u8, electron_gain: u8 },
    /// Field aura modifying all combat/reactions while active.
    FieldAura {
        condition_tag: String,
        atk_mod: i32,
        turn_burn: i32,
        shield_per_turn: i32,
    },
    /// Trap triggering on enemy attack or spell cast.
    TrapEffect {
        trigger_tag: String,
        counter_damage: i32,
        stun_turns: u8,
        negate_attack: bool,
    },
    /// Passive / on-summon aura for Element Units and Fusion Bosses.
    UnitPassive {
        passive_name: String,
        reaction_tag: String,
        shield: i32,
        true_damage_on_hit: i32,
    },
}

/// Tribe synergy tier bonus when controlling 2, 4, or 6 units of the same `ElementFamily`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct TribeSynergyBonus {
    pub family: ElementFamily,
    pub threshold: u8,
    pub atk_bonus: i32,
    pub hp_bonus: i32,
    pub shield_bonus: i32,
    pub reaction_bonus_pct: u16,
    pub summary_vi: &'static str,
}

/// Normalized TCG Card definition.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct TcgCard {
    pub id: String,
    pub name_vi: String,
    pub name_en: String,
    pub symbol_or_formula: String,
    pub kind: CardKind,
    pub rarity: CardRarity,
    /// Electron energy cost in `[1..=10]`.
    pub electron_cost: u8,
    pub atk: i32,
    pub hp: i32,
    pub atomic_number: Option<u8>,
    pub family: Option<ElementFamily>,
    /// For FusionBoss cards: required element symbols or tags on board to synthesize.
    pub fusion_materials: Vec<String>,
    /// Chemical reaction actor tag emitted on play or attack (`"Na"`, `"H2O"`, `"HCl"`, `"Pt"`, ...).
    pub chemical_tag: String,
    pub effect: CardEffect,
    pub passive_vi: String,
    pub educational_note_vi: String,
}

/// Starter / Preset 30-card deck template.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct PresetDeck {
    pub id: &'static str,
    pub name_vi: &'static str,
    pub name_en: &'static str,
    pub archetype: &'static str,
    pub description_vi: &'static str,
    pub card_ids: Vec<String>,
}

/// Atom Dust craft/disenchant rate entry.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub struct DustRate {
    pub rarity: CardRarity,
    pub craft_cost: u32,
    pub disenchant_yield: u32,
}

/// Return the complete Atom Dust craft/disenchant table across all 5 rarities.
pub fn atom_dust_table() -> [DustRate; 5] {
    [
        CardRarity::Common,
        CardRarity::Rare,
        CardRarity::Epic,
        CardRarity::Legendary,
        CardRarity::MythicIsotope,
    ]
    .map(|r| DustRate {
        rarity: r,
        craft_cost: r.craft_dust_cost(),
        disenchant_yield: r.disenchant_dust_yield(),
    })
}

/// Compute active tribe synergy bonus for a given family and board count (2 / 4 / 6 tiers).
pub fn tribe_synergy_for_count(family: ElementFamily, count: u8) -> Option<TribeSynergyBonus> {
    let tier = if count >= 6 {
        6
    } else if count >= 4 {
        4
    } else if count >= 2 {
        2
    } else {
        return None;
    };

    let mult = i32::from(tier / 2); // 1, 2, or 3
    let (atk, hp, shield, rx_pct, summary) = match family {
        ElementFamily::AlkaliMetal => (
            15 * mult,
            5 * mult,
            0,
            20 * u16::from(tier / 2),
            "Bùng nổ Kiềm: Tăng ATK và sát thương phản ứng với Nước.",
        ),
        ElementFamily::AlkalineEarth => (
            10 * mult,
            20 * mult,
            10 * mult,
            10 * u16::from(tier / 2),
            "Đất Kiềm Vững Chắc: Tăng HP, giáp kết tủa và sát thương vôi tôi.",
        ),
        ElementFamily::TransitionMetal => (
            10 * mult,
            25 * mult,
            20 * mult,
            10 * u16::from(tier / 2),
            "Pháo Đài Hợp Kim: Tăng mạnh HP và Khiên chống ăn mòn.",
        ),
        ElementFamily::PostTransition => (
            12 * mult,
            15 * mult,
            10 * mult,
            15 * u16::from(tier / 2),
            "Lưỡng Tính Linh Hoạt: Cân bằng công thủ và khuếch đại Nhiệt Nhôm.",
        ),
        ElementFamily::Metalloid => (
            10 * mult,
            10 * mult,
            15 * mult,
            20 * u16::from(tier / 2),
            "Bán Dẫn Lượng Tử: Khuếch đại hiệu ứng phép thuật và phản ứng.",
        ),
        ElementFamily::Nonmetal => (
            14 * mult,
            8 * mult,
            0,
            20 * u16::from(tier / 2),
            "Mạng Cộng Hóa Trị: Tăng tốc kích hoạt chuỗi cháy nổ và hữu cơ.",
        ),
        ElementFamily::Halogen => (
            18 * mult,
            0,
            0,
            25 * u16::from(tier / 2),
            "Ái Lực Electron: Đòn đánh gây ăn mòn sâu và đẩy halogen.",
        ),
        ElementFamily::NobleGas => (
            0,
            20 * mult,
            35 * mult,
            10 * u16::from(tier / 2),
            "Vỏ Bát Tử Bất Hoại: Tạo khiên trơ miễn nhiễm khống chế.",
        ),
        ElementFamily::Lanthanide => (
            14 * mult,
            16 * mult,
            10 * mult,
            15 * u16::from(tier / 2),
            "Từ Trường Đất Hiếm: Khuếch đại chỉ số toàn đội hình.",
        ),
        ElementFamily::Actinide => (
            22 * mult,
            10 * mult,
            0,
            30 * u16::from(tier / 2),
            "Phân Hạch Dây Chuyền: Bổ sung sát thương chuẩn xuyên giáp.",
        ),
    };

    Some(TribeSynergyBonus {
        family,
        threshold: tier,
        atk_bonus: atk,
        hp_bonus: hp,
        shield_bonus: shield,
        reaction_bonus_pct: rx_pct,
        summary_vi: summary,
    })
}

fn rarity_for_element(e: &Element) -> CardRarity {
    match e.atomic_number {
        92 | 94 | 98 | 118 => CardRarity::MythicIsotope,
        2 | 6 | 8 | 9 | 11 | 19 | 26 | 47 | 55 | 74 | 78 | 79 | 87 | 88 => CardRarity::Legendary,
        13 | 17 | 20 | 22 | 24 | 25 | 28 | 29 | 35 | 46 | 53 | 54 | 56 | 60 | 76 | 77 | 80 | 84
        | 86 | 90 | 95 | 104..=117 => CardRarity::Epic,
        1 | 3 | 7 | 10 | 12 | 14 | 15 | 16 | 18 | 30 | 36 | 37 | 38 | 42 | 43 | 45 | 50 | 57..=71
        | 82 | 83 | 85 | 89 | 91 | 93 | 96 | 97 | 99..=103 => CardRarity::Rare,
        _ => CardRarity::Common,
    }
}

fn build_element_unit_card(e: &Element) -> TcgCard {
    let rarity = rarity_for_element(e);
    let base_cost = match e.period {
        1 => 1,
        2 => 2,
        3 => 3,
        4 => 4,
        5 => 5,
        6 => 6,
        _ => 7,
    };
    let rarity_bump: u8 = match rarity {
        CardRarity::Common => 0,
        CardRarity::Rare => 0,
        CardRarity::Epic => 1,
        CardRarity::Legendary => 1,
        CardRarity::MythicIsotope => 2,
    };
    let electron_cost = (base_cost + rarity_bump).clamp(1, 10);

    let (atk_bias, hp_bias, shield, true_dmg, passive_vi) = match e.family {
        ElementFamily::AlkaliMetal => (
            35,
            15,
            0,
            0,
            "Gặp H2O kích nổ AOE + sinh token H2 khí.",
        ),
        ElementFamily::AlkalineEarth => (
            20,
            35,
            15,
            0,
            "Tăng giáp khoáng và kích hoạt kết tủa khóa mục tiêu.",
        ),
        ElementFamily::TransitionMetal => (
            20,
            45,
            25,
            0,
            "Đa hóa trị bền bỉ, cộng hưởng Pháo Đài Hợp Kim.",
        ),
        ElementFamily::PostTransition => (
            25,
            30,
            10,
            0,
            "Lưỡng tính linh hoạt, phản ứng mạnh với acid & kiềm.",
        ),
        ElementFamily::Metalloid => (
            22,
            28,
            15,
            0,
            "Bán dẫn điều tiết năng lượng Electron +10% phản ứng.",
        ),
        ElementFamily::Nonmetal => (
            30,
            20,
            0,
            0,
            "Dễ tạo liên kết cộng hóa trị và kích hoạt cháy nổ.",
        ),
        ElementFamily::Halogen => (
            40,
            12,
            0,
            5,
            "Độ âm điện cực cao, ăn mòn giáp và đẩy halogen yếu hơn.",
        ),
        ElementFamily::NobleGas => (
            10,
            40,
            45,
            0,
            "Vỏ electron bão hòa tạo Khiên Trơ miễn khống chế.",
        ),
        ElementFamily::Lanthanide => (
            30,
            32,
            15,
            5,
            "Từ tính đất hiếm cường hóa đồng minh kế cận.",
        ),
        ElementFamily::Actinide => (
            42,
            25,
            0,
            20,
            "Phóng xạ gây Sát Thương Chuẩn bỏ qua giáp (tốn chu kỳ bán rã).",
        ),
    };

    let en_bonus = (e.electronegativity.unwrap_or(1.5) * 10.0) as i32;
    let cost_scale = i32::from(electron_cost);
    let atk = (25 + cost_scale * 14 + atk_bias + en_bonus / 2).clamp(20, 260);
    let hp = (45 + cost_scale * 18 + hp_bias).clamp(40, 320);

    TcgCard {
        id: format!("elem_{:03}_{}", e.atomic_number, e.symbol.to_ascii_lowercase()),
        name_vi: format!("{} ({})", e.name_vi, e.symbol),
        name_en: format!("{} ({})", e.name_en, e.symbol),
        symbol_or_formula: e.symbol.to_string(),
        kind: CardKind::ElementUnit,
        rarity,
        electron_cost,
        atk,
        hp,
        atomic_number: Some(e.atomic_number),
        family: Some(e.family),
        fusion_materials: Vec::new(),
        chemical_tag: e.symbol.to_string(),
        effect: CardEffect::UnitPassive {
            passive_name: format!("Hóa tính {}", e.symbol),
            reaction_tag: e.symbol.to_string(),
            shield,
            true_damage_on_hit: true_dmg,
        },
        passive_vi: passive_vi.to_string(),
        educational_note_vi: format!(
            "Z={}, nguyên tử khối {:.2}, cấu hình {}, họ {}.",
            e.atomic_number,
            e.atomic_mass,
            e.outer_electron_config,
            e.family.name_vi()
        ),
    }
}

struct SpellSpec {
    id: &'static str,
    name_vi: &'static str,
    name_en: &'static str,
    formula: &'static str,
    rarity: CardRarity,
    cost: u8,
    tag: &'static str,
    mode: SpellMode,
    v1: i32,
    v2: i32,
    aoe: bool,
    note_vi: &'static str,
}

#[derive(Clone, Copy)]
enum SpellMode {
    StatusDmg,
    CleanseHeal,
    Catalyst,
    DrawEnergy,
}

const SPELL_SPECS: &[SpellSpec] = &[
    // Core solvents, acids, bases & triggers (20)
    SpellSpec { id: "spell_h2o", name_vi: "Nước Tinh Khiết", name_en: "Pure Water Solvent", formula: "H2O", rarity: CardRarity::Common, cost: 1, tag: "H2O", mode: SpellMode::StatusDmg, v1: 20, v2: 0, aoe: false, note_vi: "Gắn ấn Ẩm ướt (H2O), kích nổ tức thì các nguyên tố nhóm IA/IIA." },
    SpellSpec { id: "spell_heavy_rain_h2o", name_vi: "Mưa Dung Môi H2O", name_en: "Aqueous Deluge", formula: "H2O(l)", rarity: CardRarity::Rare, cost: 3, tag: "H2O", mode: SpellMode::StatusDmg, v1: 25, v2: 0, aoe: true, note_vi: "Gắn ấn H2O lên toàn bộ đơn vị đối thủ để kích hoạt chuỗi nổ." },
    SpellSpec { id: "spell_hcl", name_vi: "Acid Clohiđric", name_en: "Hydrochloric Acid", formula: "HCl", rarity: CardRarity::Common, cost: 2, tag: "HCl", mode: SpellMode::StatusDmg, v1: 40, v2: 0, aoe: false, note_vi: "Ăn mòn kim loại trước H và trung hòa khi gặp NaOH." },
    SpellSpec { id: "spell_h2so4", name_vi: "Acid Sulfuric Đặc", name_en: "Concentrated Sulfuric Acid", formula: "H2SO4", rarity: CardRarity::Epic, cost: 4, tag: "H2SO4", mode: SpellMode::StatusDmg, v1: 75, v2: 0, aoe: false, note_vi: "Háo nước hóa than cực mạnh, oxi hóa cả Đồng nóng." },
    SpellSpec { id: "spell_hno3", name_vi: "Acid Nitric Đậm Đặc", name_en: "Concentrated Nitric Acid", formula: "HNO3", rarity: CardRarity::Epic, cost: 4, tag: "HNO3", mode: SpellMode::StatusDmg, v1: 80, v2: 0, aoe: false, note_vi: "Hòa tan hầu hết kim loại kể cả Bạc và sinh khói nâu NO2." },
    SpellSpec { id: "spell_aqua_regia", name_vi: "Nước Cường Toan", name_en: "Aqua Regia", formula: "HNO3+3HCl", rarity: CardRarity::Legendary, cost: 6, tag: "HNO3", mode: SpellMode::StatusDmg, v1: 115, v2: 0, aoe: false, note_vi: "Hòa tan cả Vàng (Au) và Bạch kim (Pt), xuyên giáp tuyệt đối." },
    SpellSpec { id: "spell_hf_etch", name_vi: "Acid Ăn Mòn Thủy Tinh", name_en: "Hydrofluoric Etch", formula: "HF", rarity: CardRarity::Rare, cost: 3, tag: "HF", mode: SpellMode::StatusDmg, v1: 55, v2: 0, aoe: false, note_vi: "Phá hủy khiên Silic SiO2 và gây sát thương xuyên giáp." },
    SpellSpec { id: "spell_naoh", name_vi: "Xút Ăn Da", name_en: "Caustic Soda", formula: "NaOH", rarity: CardRarity::Common, cost: 2, tag: "NaOH", mode: SpellMode::StatusDmg, v1: 35, v2: 0, aoe: false, note_vi: "Tạo kết tủa với ion kim loại và trung hòa acid để thanh tẩy." },
    SpellSpec { id: "spell_koh", name_vi: "Kali Hiđroxit", name_en: "Caustic Potash", formula: "KOH", rarity: CardRarity::Common, cost: 2, tag: "KOH", mode: SpellMode::StatusDmg, v1: 38, v2: 0, aoe: false, note_vi: "Kiềm mạnh hòa tan hydroxide lưỡng tính và làm mềm giáp." },
    SpellSpec { id: "spell_caoh2", name_vi: "Nước Vôi Trong", name_en: "Limewater", formula: "Ca(OH)2", rarity: CardRarity::Common, cost: 2, tag: "Ca(OH)2", mode: SpellMode::CleanseHeal, v1: 45, v2: 20, aoe: false, note_vi: "Hấp thụ CO2 tạo đá vôi CaCO3 và trung hòa acid loãng." },
    SpellSpec { id: "spell_nh3", name_vi: "Khí Amoniac", name_en: "Ammonia Surge", formula: "NH3", rarity: CardRarity::Common, cost: 2, tag: "NH3", mode: SpellMode::StatusDmg, v1: 32, v2: 0, aoe: false, note_vi: "Tạo phức tan với đồng và khói trắng với HCl." },
    SpellSpec { id: "spell_pt_catalyst", name_vi: "Xúc Tác Bạch Kim Pt", name_en: "Platinum Catalyst", formula: "Pt", rarity: CardRarity::Epic, cost: 3, tag: "Pt", mode: SpellMode::Catalyst, v1: 25, v2: 15, aoe: true, note_vi: "Hạ năng lượng hoạt hóa Ea, tăng +50% sát thương phản ứng." },
    SpellSpec { id: "spell_heat_delta", name_vi: "Gia Nhiệt Δt°", name_en: "Thermal Activation Δt°", formula: "Δt°", rarity: CardRarity::Common, cost: 1, tag: "Heat", mode: SpellMode::StatusDmg, v1: 30, v2: 0, aoe: false, note_vi: "Cung cấp năng lượng hoạt hóa kích hoạt Nhiệt Nhôm và phản ứng cháy." },
    SpellSpec { id: "spell_electrolysis", name_vi: "Dòng Điện Phân", name_en: "Electrolysis Arc", formula: "e- (DC)", rarity: CardRarity::Rare, cost: 3, tag: "Electrolysis", mode: SpellMode::StatusDmg, v1: 55, v2: 0, aoe: false, note_vi: "Tách hợp chất bền thành nguyên tố tinh khiết kèm làm choáng." },
    SpellSpec { id: "spell_electric_spark", name_vi: "Tia Lửa Điện", name_en: "Electric Spark", formula: "Spark", rarity: CardRarity::Common, cost: 1, tag: "Spark", mode: SpellMode::StatusDmg, v1: 32, v2: 0, aoe: false, note_vi: "Kích nổ tức thì hỗn hợp khí H2 + O2 hoặc CH4 + O2." },
    SpellSpec { id: "spell_neutralization", name_vi: "Trung Hòa pH = 7", name_en: "pH Neutralization", formula: "H+ + OH-", rarity: CardRarity::Rare, cost: 2, tag: "NaOH", mode: SpellMode::CleanseHeal, v1: 70, v2: 30, aoe: false, note_vi: "Giải trừ mọi hiệu ứng ăn mòn/cháy và hồi phục mạnh mẽ." },
    SpellSpec { id: "spell_corrosion", name_vi: "Ăn Mòn Điện Hóa", name_en: "Electrochemical Corrosion", formula: "O2+H2O", rarity: CardRarity::Rare, cost: 3, tag: "O2", mode: SpellMode::StatusDmg, v1: 50, v2: 0, aoe: true, note_vi: "Làm rỗ lớp giáp kim loại chuyển tiếp toàn sân địch." },
    SpellSpec { id: "spell_ozonation", name_vi: "Ozon Hóa Cường Lực", name_en: "Ozonation Blast", formula: "O3", rarity: CardRarity::Epic, cost: 4, tag: "O3", mode: SpellMode::StatusDmg, v1: 72, v2: 0, aoe: true, note_vi: "Thế oxi hóa +2.07V thiêu đốt toàn bộ đội hình địch." },
    SpellSpec { id: "spell_cryo_condense", name_vi: "Ngưng Tụ Siêu Hàn", name_en: "Cryo Condensation", formula: "N2(l)", rarity: CardRarity::Rare, cost: 3, tag: "Cryo", mode: SpellMode::CleanseHeal, v1: 40, v2: 65, aoe: false, note_vi: "Nitơ lỏng -196°C tạo lớp khiên đóng băng chống bùng nổ nhiệt." },
    SpellSpec { id: "spell_uv_photon", name_vi: "Bức Xạ Tử Ngoại hν", name_en: "UV Photolysis", formula: "UV", rarity: CardRarity::Common, cost: 2, tag: "UV", mode: SpellMode::StatusDmg, v1: 35, v2: 0, aoe: false, note_vi: "Khơi mào nổ dây chuyền H2 + Cl2 và thế gốc tự do." },

    // Analytical reagents, salts & redox agents (22)
    SpellSpec { id: "spell_agno3", name_vi: "Thuốc Thử Bạc Nitrat", name_en: "Silver Nitrate Reagent", formula: "AgNO3", rarity: CardRarity::Rare, cost: 2, tag: "AgNO3", mode: SpellMode::StatusDmg, v1: 40, v2: 0, aoe: false, note_vi: "Kết tủa trắng AgCl↓ khóa chặt mục tiêu mang ấn Clo." },
    SpellSpec { id: "spell_bacl2", name_vi: "Thuốc Thử Bari Clorua", name_en: "Barium Chloride Reagent", formula: "BaCl2", rarity: CardRarity::Rare, cost: 2, tag: "BaCl2", mode: SpellMode::StatusDmg, v1: 42, v2: 0, aoe: false, note_vi: "Kết tủa BaSO4↓ bất tan khi gặp Sunfat/Lưu huỳnh." },
    SpellSpec { id: "spell_kmno4", name_vi: "Thuốc Tím Oxi Hóa", name_en: "Potassium Permanganate", formula: "KMnO4", rarity: CardRarity::Epic, cost: 4, tag: "KMnO4", mode: SpellMode::StatusDmg, v1: 78, v2: 0, aoe: false, note_vi: "Mn(+7) oxi hóa mạnh mẽ, sinh khí Cl2 khi gặp HCl." },
    SpellSpec { id: "spell_k2cr2o7", name_vi: "Kali Dicromat Da Cam", name_en: "Potassium Dichromate", formula: "K2Cr2O7", rarity: CardRarity::Epic, cost: 4, tag: "K2Cr2O7", mode: SpellMode::StatusDmg, v1: 74, v2: 0, aoe: false, note_vi: "Chuyển từ da cam sang xanh lục khi oxi hóa chất khử." },
    SpellSpec { id: "spell_h2o2", name_vi: "Oxi Già Đậm Đặc", name_en: "Hydrogen Peroxide 30%", formula: "H2O2", rarity: CardRarity::Common, cost: 2, tag: "H2O2", mode: SpellMode::CleanseHeal, v1: 55, v2: 15, aoe: false, note_vi: "Sát khuẩn hồi máu hoặc bùng nổ khí O2 khi gặp MnO2." },
    SpellSpec { id: "spell_fe2o3_powder", name_vi: "Bột Quặng Hematit", name_en: "Ferric Oxide Powder", formula: "Fe2O3", rarity: CardRarity::Common, cost: 2, tag: "Fe2O3", mode: SpellMode::StatusDmg, v1: 35, v2: 0, aoe: false, note_vi: "Nguyên liệu kích hoạt phản ứng Nhiệt Nhôm khi kết hợp với Al." },
    SpellSpec { id: "spell_cuso4_sol", name_vi: "Dung Dịch Đồng Sunfat", name_en: "Copper Sulfate Solution", formula: "CuSO4", rarity: CardRarity::Common, cost: 2, tag: "CuSO4", mode: SpellMode::StatusDmg, v1: 38, v2: 0, aoe: false, note_vi: "Tạo kết tủa xanh lam với NaOH và phản ứng pin Daniell với Zn." },
    SpellSpec { id: "spell_fecl3_etch", name_vi: "Dung Dịch Khắc Mạch FeCl3", name_en: "Ferric Chloride Etchant", formula: "FeCl3", rarity: CardRarity::Rare, cost: 3, tag: "FeCl3", mode: SpellMode::StatusDmg, v1: 54, v2: 0, aoe: false, note_vi: "Oxi hóa ăn mòn Đồng và Sắt cực nhanh." },
    SpellSpec { id: "spell_ki_sol", name_vi: "Dung Dịch Kali Iodide", name_en: "Potassium Iodide", formula: "KI", rarity: CardRarity::Common, cost: 1, tag: "KI", mode: SpellMode::StatusDmg, v1: 24, v2: 0, aoe: false, note_vi: "Tạo Mưa Vàng PbI2↓ với Chì và giải phóng I2 với Clo." },
    SpellSpec { id: "spell_pbno3", name_vi: "Dung Dịch Chì Nitrat", name_en: "Lead Nitrate", formula: "Pb(NO3)2", rarity: CardRarity::Rare, cost: 3, tag: "Pb(NO3)2", mode: SpellMode::StatusDmg, v1: 50, v2: 0, aoe: false, note_vi: "Tạo kết tủa vàng rực PbI2 hoặc đen PbS." },
    SpellSpec { id: "spell_nahco3", name_vi: "Bột Dập Acid NaHCO3", name_en: "Baking Soda Buffer", formula: "NaHCO3", rarity: CardRarity::Common, cost: 1, tag: "NaHCO3", mode: SpellMode::CleanseHeal, v1: 40, v2: 20, aoe: false, note_vi: "Lưỡng tính dịu nhẹ trung hòa tràn acid an toàn." },
    SpellSpec { id: "spell_na2co3", name_vi: "Soda Công Nghiệp", name_en: "Soda Ash", formula: "Na2CO3", rarity: CardRarity::Common, cost: 2, tag: "Na2CO3", mode: SpellMode::CleanseHeal, v1: 48, v2: 25, aoe: false, note_vi: "Làm mềm nước cứng và kết tủa ion Ba2+/Ca2+." },
    SpellSpec { id: "spell_o2_tank", name_vi: "Bình Khí Oxi Tinh Khiết", name_en: "Pure Oxygen Cylinder", formula: "O2", rarity: CardRarity::Common, cost: 1, tag: "O2", mode: SpellMode::StatusDmg, v1: 28, v2: 0, aoe: false, note_vi: "Duy trì và khuếch đại mọi phản ứng cháy trên chiến trường." },
    SpellSpec { id: "spell_h2_cylinder", name_vi: "Bình Khí Hiđro Xanh", name_en: "Green Hydrogen Fuel", formula: "H2", rarity: CardRarity::Common, cost: 1, tag: "H2", mode: SpellMode::DrawEnergy, v1: 1, v2: 2, aoe: false, note_vi: "Bổ sung năng lượng Electron và rút thêm bài nhiên liệu." },
    SpellSpec { id: "spell_cl2_cloud", name_vi: "Đám Mây Khí Clo", name_en: "Chlorine Gas Cloud", formula: "Cl2", rarity: CardRarity::Rare, cost: 3, tag: "Cl2", mode: SpellMode::StatusDmg, v1: 45, v2: 0, aoe: true, note_vi: "Khí vàng lục ăn mòn toàn sân và đẩy Br-/I-." },
    SpellSpec { id: "spell_f2_beam", name_vi: "Luồng Khí Flo Siêu Oxi Hóa", name_en: "Fluorine Oxidizer Beam", formula: "F2", rarity: CardRarity::Legendary, cost: 5, tag: "F2", mode: SpellMode::StatusDmg, v1: 105, v2: 0, aoe: false, note_vi: "Đốt cháy cả nước và xuyên phá lá chắn khí hiếm." },
    SpellSpec { id: "spell_h2s_fume", name_vi: "Khí Trứng Thối H2S", name_en: "Hydrogen Sulfide Fume", formula: "H2S", rarity: CardRarity::Common, cost: 2, tag: "H2S", mode: SpellMode::StatusDmg, v1: 38, v2: 0, aoe: false, note_vi: "Làm xỉn đen Bạc và kết tủa đen CuS/PbS." },
    SpellSpec { id: "spell_so2_smog", name_vi: "Khói Mù Lưu Huỳnh Đioxit", name_en: "Sulfur Dioxide Smog", formula: "SO2", rarity: CardRarity::Common, cost: 2, tag: "SO2", mode: SpellMode::StatusDmg, v1: 35, v2: 0, aoe: true, note_vi: "Tiền chất mưa acid và phản ứng quy trình tiếp xúc." },
    SpellSpec { id: "spell_co2_extinguish", name_vi: "Bình Chữa Cháy CO2", name_en: "CO2 Fire Extinguisher", formula: "CO2", rarity: CardRarity::Common, cost: 2, tag: "CO2", mode: SpellMode::CleanseHeal, v1: 35, v2: 45, aoe: false, note_vi: "Dập tắt hiệu ứng cháy và tạo vỏ bảo vệ." },
    SpellSpec { id: "spell_javel", name_vi: "Nước Tẩy Javel", name_en: "Javel Bleach", formula: "NaClO", rarity: CardRarity::Common, cost: 2, tag: "NaClO", mode: SpellMode::CleanseHeal, v1: 50, v2: 20, aoe: false, note_vi: "Thanh tẩy độc tố hữu cơ và hồi phục đồng minh." },
    SpellSpec { id: "spell_h3po4_buffer", name_vi: "Đệm Photphat Sinh Học", name_en: "Phosphate Buffer", formula: "H3PO4", rarity: CardRarity::Rare, cost: 3, tag: "H3PO4", mode: SpellMode::CleanseHeal, v1: 65, v2: 40, aoe: false, note_vi: "Ổn định pH toàn đội hình và phục hồi HP." },
    SpellSpec { id: "spell_oleum", name_vi: "Oleum H2SO4·nSO3", name_en: "Fuming Oleum", formula: "H2S2O7", rarity: CardRarity::Epic, cost: 5, tag: "H2SO4", mode: SpellMode::StatusDmg, v1: 92, v2: 0, aoe: true, note_vi: "Siêu acid bốc khói thiêu rụi toàn bộ hàng trước." },

    // Catalysts, Organic, Nuclear & Energy draw spells (22)
    SpellSpec { id: "spell_mno2_cat", name_vi: "Xúc Tác Mangan Đioxit", name_en: "Manganese Dioxide Catalyst", formula: "MnO2", rarity: CardRarity::Rare, cost: 2, tag: "MnO2", mode: SpellMode::Catalyst, v1: 18, v2: 12, aoe: true, note_vi: "Gia tốc phân hủy H2O2 và KClO3." },
    SpellSpec { id: "spell_v2o5_cat", name_vi: "Xúc Tác Vanadi V2O5", name_en: "Vanadia Catalyst", formula: "V2O5", rarity: CardRarity::Rare, cost: 2, tag: "V2O5", mode: SpellMode::Catalyst, v1: 20, v2: 15, aoe: true, note_vi: "Tối ưu hóa hiệu suất oxi hóa công nghiệp." },
    SpellSpec { id: "spell_pd_cat", name_vi: "Màng Xúc Tác Paladi", name_en: "Palladium Membrane", formula: "Pd", rarity: CardRarity::Epic, cost: 3, tag: "Pd", mode: SpellMode::Catalyst, v1: 24, v2: 20, aoe: true, note_vi: "Hấp thụ gấp 900 lần thể tích H2 để cường hóa đồng minh." },
    SpellSpec { id: "spell_ni_raney", name_vi: "Niken Raney Hoạt Tính", name_en: "Raney Nickel", formula: "Ni", rarity: CardRarity::Rare, cost: 2, tag: "Ni", mode: SpellMode::Catalyst, v1: 18, v2: 18, aoe: true, note_vi: "Tăng cường phản ứng hydro hóa và độ bền hợp kim." },
    SpellSpec { id: "spell_zeolite", name_vi: "Rây Phân Tử Zeolit", name_en: "Zeolite Molecular Sieve", formula: "AlSiO", rarity: CardRarity::Rare, cost: 2, tag: "Catalyst", mode: SpellMode::DrawEnergy, v1: 2, v2: 1, aoe: false, note_vi: "Lọc chọn lọc xúc tác: rút 2 lá và hồi 1 Electron." },
    SpellSpec { id: "spell_electron_surge", name_vi: "Dòng Trào Electron", name_en: "Valence Electron Surge", formula: "2e-", rarity: CardRarity::Common, cost: 1, tag: "Electrolysis", mode: SpellMode::DrawEnergy, v1: 1, v2: 3, aoe: false, note_vi: "Bơm nhanh 3 Electron tức thời và rút 1 lá." },
    SpellSpec { id: "spell_le_chatelier", name_vi: "Chuyển Dịch Le Chatelier", name_en: "Le Chatelier Shift", formula: "K_eq", rarity: CardRarity::Epic, cost: 3, tag: "Equilibrium", mode: SpellMode::DrawEnergy, v1: 3, v2: 2, aoe: false, note_vi: "Tái cân bằng thế trận: rút 3 lá và phục hồi 2 Electron." },
    SpellSpec { id: "spell_titration", name_vi: "Chuẩn Độ Chính Xác", name_en: "Precision Titration", formula: "C1V1=C2V2", rarity: CardRarity::Common, cost: 2, tag: "Titration", mode: SpellMode::DrawEnergy, v1: 2, v2: 1, aoe: false, note_vi: "Tính toán chuẩn xác điểm tương đương để rút thêm tài nguyên." },
    SpellSpec { id: "spell_neutron_beam", name_vi: "Chùm Neutron Nhiệt", name_en: "Thermal Neutron Beam", formula: "n0", rarity: CardRarity::Epic, cost: 4, tag: "n", mode: SpellMode::StatusDmg, v1: 85, v2: 0, aoe: false, note_vi: "Kích hoạt phân hạch dây chuyền trên U-235 hoặc Pu-239." },
    SpellSpec { id: "spell_heavy_water", name_vi: "Nước Nặng Điều Chậm", name_en: "Heavy Water Moderator", formula: "D2O", rarity: CardRarity::Rare, cost: 2, tag: "H2O", mode: SpellMode::CleanseHeal, v1: 50, v2: 45, aoe: false, note_vi: "Làm chậm neutron và bảo vệ lõi phản ứng." },
    SpellSpec { id: "spell_control_rod", name_vi: "Thanh Điều Khiển Bo-Cadmi", name_en: "Boron-Cadmium Control Rod", formula: "B4C", rarity: CardRarity::Rare, cost: 3, tag: "Shield", mode: SpellMode::CleanseHeal, v1: 30, v2: 85, aoe: false, note_vi: "Hấp thụ bức xạ và dựng khiên dày chống sát thương nổ." },
    SpellSpec { id: "spell_methane", name_vi: "Khí Metan Dễ Cháy", name_en: "Methane Pocket", formula: "CH4", rarity: CardRarity::Common, cost: 2, tag: "CH4", mode: SpellMode::StatusDmg, v1: 42, v2: 0, aoe: false, note_vi: "Bùng cháy dữ dội khi gặp O2 hoặc tia lửa điện." },
    SpellSpec { id: "spell_acetylene", name_vi: "Đèn Xì Axetilen", name_en: "Oxy-Acetylene Jet", formula: "C2H2", rarity: CardRarity::Rare, cost: 3, tag: "C2H2", mode: SpellMode::StatusDmg, v1: 68, v2: 0, aoe: false, note_vi: "Ngọn lửa 3100°C cắt xuyên giáp sắt." },
    SpellSpec { id: "spell_ethanol", name_vi: "Cồn Tinh Khiết 96%", name_en: "Anhydrous Ethanol", formula: "C2H5OH", rarity: CardRarity::Common, cost: 1, tag: "C2H5OH", mode: SpellMode::CleanseHeal, v1: 35, v2: 15, aoe: false, note_vi: "Sát khuẩn hồi máu hoặc đốt lửa xanh khi cần." },
    SpellSpec { id: "spell_acetic", name_vi: "Acid Axetic Đậm Đặc", name_en: "Glacial Acetic Acid", formula: "CH3COOH", rarity: CardRarity::Common, cost: 2, tag: "CH3COOH", mode: SpellMode::StatusDmg, v1: 34, v2: 0, aoe: false, note_vi: "Phản ứng ester hóa hoặc làm tan đá vôi CaCO3." },
    SpellSpec { id: "spell_benzene_ring", name_vi: "Vòng Thơm Benzen Liên Hợp", name_en: "Aromatic Resonance", formula: "C6H6", rarity: CardRarity::Rare, cost: 3, tag: "C6H6", mode: SpellMode::Catalyst, v1: 22, v2: 22, aoe: true, note_vi: "Hệ pi giải tỏa siêu bền tăng công thủ toàn đội." },
    SpellSpec { id: "spell_glucose_atp", name_vi: "Năng Lượng Glucose ATP", name_en: "Bio-Glucose Surge", formula: "C6H12O6", rarity: CardRarity::Common, cost: 2, tag: "C6H12O6", mode: SpellMode::CleanseHeal, v1: 65, v2: 10, aoe: false, note_vi: "Cấp năng lượng sinh học tức thời hồi phục đồng minh." },
    SpellSpec { id: "spell_cac2_carbide", name_vi: "Đất Đèn Canxi Cacbua", name_en: "Calcium Carbide", formula: "CaC2", rarity: CardRarity::Common, cost: 2, tag: "CaC2", mode: SpellMode::StatusDmg, v1: 45, v2: 0, aoe: false, note_vi: "Gặp nước sinh khí C2H2 bốc cháy rực rỡ." },
    SpellSpec { id: "spell_kclo3_flash", name_vi: "Thuốc Nổ Kali Clorat", name_en: "Chlorate Flash Powder", formula: "KClO3", rarity: CardRarity::Epic, cost: 4, tag: "KClO3", mode: SpellMode::StatusDmg, v1: 82, v2: 0, aoe: true, note_vi: "Cung cấp lượng lớn oxi gây vụ nổ chói lòa diện rộng." },
    SpellSpec { id: "spell_superacid", name_vi: "Siêu Acid Fluoroantimonic", name_en: "Fluoroantimonic Superacid", formula: "HSbF6", rarity: CardRarity::MythicIsotope, cost: 7, tag: "H2SO4", mode: SpellMode::StatusDmg, v1: 145, v2: 0, aoe: false, note_vi: "Mạnh gấp 10^16 lần H2SO4 nguyên chất, proton hóa cả khí trơ." },
    SpellSpec { id: "spell_cryolite", name_vi: "Chất Trợ Chảy Criolit", name_en: "Cryolite Flux", formula: "Na3AlF6", rarity: CardRarity::Rare, cost: 2, tag: "Electrolysis", mode: SpellMode::DrawEnergy, v1: 2, v2: 2, aoe: false, note_vi: "Hạ điểm nóng chảy Al2O3 từ 2050°C xuống 960°C, tiết kiệm năng lượng." },
    SpellSpec { id: "spell_thermite_igniter", name_vi: "Ngòi Magie Nhiệt Nhôm", name_en: "Magnesium Thermite Fuse", formula: "Mg+Al", rarity: CardRarity::Epic, cost: 3, tag: "Heat", mode: SpellMode::Catalyst, v1: 35, v2: 0, aoe: true, note_vi: "Đạt 2200°C kích hoạt phản ứng Nhiệt Nhôm xuyên mọi lớp giáp." },
];

struct FieldTrapSpec {
    id: &'static str,
    name_vi: &'static str,
    name_en: &'static str,
    formula: &'static str,
    is_field: bool,
    rarity: CardRarity,
    cost: u8,
    tag: &'static str,
    a: i32,
    b: i32,
    c: i32,
    flag: bool,
    note_vi: &'static str,
}

const FIELD_TRAP_SPECS: &[FieldTrapSpec] = &[
    // 14 Environment Field cards
    FieldTrapSpec { id: "field_sulfuric_vat", name_vi: "Bể Acid Sulfuric", name_en: "Sulfuric Acid Vat", formula: "H2SO4(aq)", is_field: true, rarity: CardRarity::Epic, cost: 4, tag: "H2SO4", a: 10, b: 15, c: 0, flag: false, note_vi: "Mọi đơn vị không có khiên trơ chịu 15 sát thương ăn mòn mỗi lượt." },
    FieldTrapSpec { id: "field_vacuum_chamber", name_vi: "Buồng Chân Không Tuyệt Đối", name_en: "Vacuum Chamber", formula: "0 Pa", is_field: true, rarity: CardRarity::Rare, cost: 3, tag: "Vacuum", a: 0, b: 0, c: 25, flag: false, note_vi: "Loại bỏ O2 và hơi ẩm, tăng 25 Khiên mỗi lượt cho toàn sân." },
    FieldTrapSpec { id: "field_nuclear_reactor", name_vi: "Lò Phản Ứng Hạt Nhân", name_en: "Nuclear Reactor Core", formula: "U-235", is_field: true, rarity: CardRarity::Legendary, cost: 5, tag: "n", a: 30, b: 20, c: 0, flag: false, note_vi: "Tăng +30 ATK cho họ Actini và cung cấp nguồn Neutron liên tục." },
    FieldTrapSpec { id: "field_extreme_pressure", name_vi: "Áp Suất Cực Hạn 500 atm", name_en: "Extreme Pressure Chamber", formula: "500 atm", is_field: true, rarity: CardRarity::Epic, cost: 4, tag: "Pressure", a: 25, b: 0, c: 15, flag: false, note_vi: "Đẩy mạnh cân bằng Haber-Bosch và tổng hợp Kim Cương." },
    FieldTrapSpec { id: "field_monsoon_lab", name_vi: "Phòng Thí Nghiệm Độ Ẩm 100%", name_en: "Humid Aqueous Arena", formula: "H2O(g)", is_field: true, rarity: CardRarity::Rare, cost: 3, tag: "H2O", a: 15, b: 5, c: 0, flag: false, note_vi: "Duy trì trạng thái Ẩm ướt (H2O) toàn sân để kích nổ Kim loại Kiềm." },
    FieldTrapSpec { id: "field_blast_furnace", name_vi: "Lò Cao Luyện Kim 2000°C", name_en: "Blast Furnace Arena", formula: "2000°C", is_field: true, rarity: CardRarity::Epic, cost: 4, tag: "Heat", a: 25, b: 12, c: 0, flag: false, note_vi: "Tự động cung cấp điều kiện Nhiệt cho Nhiệt Nhôm và phản ứng cháy." },
    FieldTrapSpec { id: "field_electrolysis_bath", name_vi: "Bể Điện Phân Công Nghiệp", name_en: "Industrial Electrolytic Cell", formula: "DC 100kA", is_field: true, rarity: CardRarity::Rare, cost: 3, tag: "Electrolysis", a: 15, b: 8, c: 10, flag: false, note_vi: "Cung cấp dòng điện một chiều kích hoạt phản ứng tách ion." },
    FieldTrapSpec { id: "field_noble_sanctuary", name_vi: "Thánh Địa Khí Hiếm Argon", name_en: "Argon Inert Sanctuary", formula: "Ar(g)", is_field: true, rarity: CardRarity::Epic, cost: 4, tag: "Ar", a: 0, b: 0, c: 35, flag: false, note_vi: "Bao phủ khí Argon tinh khiết, cấp 35 Khiên miễn khống chế mỗi lượt." },
    FieldTrapSpec { id: "field_cryo_helium", name_vi: "Bể Siêu Dẫn Heli Lỏng 4K", name_en: "Superconducting Helium Bath", formula: "He(l)", is_field: true, rarity: CardRarity::Legendary, cost: 5, tag: "Cryo", a: 10, b: 0, c: 40, flag: false, note_vi: "Đưa điện trở về 0, tăng cường Khiên và sức mạnh Kim loại Chuyển tiếp." },
    FieldTrapSpec { id: "field_alkaline_sea", name_vi: "Biển Kiềm Đặc NaOH", name_en: "Caustic Alkaline Basin", formula: "pH 14", is_field: true, rarity: CardRarity::Rare, cost: 3, tag: "NaOH", a: 18, b: 10, c: 0, flag: false, note_vi: "Môi trường pH 14 tăng cường kết tủa hydroxide và ăn mòn nhôm." },
    FieldTrapSpec { id: "field_uv_photoreactor", name_vi: "Lò Quang Hóa Tử Ngoại", name_en: "UV Photoreactor", formula: "hν", is_field: true, rarity: CardRarity::Rare, cost: 3, tag: "UV", a: 20, b: 8, c: 0, flag: false, note_vi: "Kích hoạt phản ứng chuỗi gốc tự do cho Halogen." },
    FieldTrapSpec { id: "field_catalyst_bed", name_vi: "Tầng Xúc Tác Bạch Kim", name_en: "Platinum Catalyst Bed", formula: "Pt/Rh", is_field: true, rarity: CardRarity::Legendary, cost: 5, tag: "Pt", a: 25, b: 0, c: 20, flag: false, note_vi: "Mọi phản ứng hóa học trên bàn đấu đều được tăng cường sức mạnh." },
    FieldTrapSpec { id: "field_deep_ocean", name_vi: "Miệng Phun Thủy Nhiệt Đáy Biển", name_en: "Hydrothermal Vent", formula: "H2S+H2O", is_field: true, rarity: CardRarity::Rare, cost: 3, tag: "H2S", a: 16, b: 10, c: 5, flag: false, note_vi: "Phun trào khí H2S nóng và áp suất cao kết tủa kim loại nặng." },
    FieldTrapSpec { id: "field_tokamak_plasma", name_vi: "Lò Nhiệt Hạch Tokamak", name_en: "Tokamak Plasma Torus", formula: "100M K", is_field: true, rarity: CardRarity::MythicIsotope, cost: 6, tag: "Plasma", a: 40, b: 20, c: 15, flag: false, note_vi: "Từ trường giam giữ plasma kích hoạt phản ứng nhiệt hạch H + H -> He." },

    // 14 Trap Counter cards
    FieldTrapSpec { id: "trap_precipitation", name_vi: "Bẫy Kết Tủa AgCl↓", name_en: "Precipitation Trap", formula: "AgCl↓", is_field: false, rarity: CardRarity::Rare, cost: 2, tag: "AgNO3", a: 45, b: 2, c: 0, flag: true, note_vi: "Khi địch tấn công, đông cứng kẻ tấn công 2 lượt và vô hiệu hóa đòn đánh." },
    FieldTrapSpec { id: "trap_barium_lock", name_vi: "Bẫy Pháo Đài BaSO4↓", name_en: "Barium Sulfate Snare", formula: "BaSO4↓", is_field: false, rarity: CardRarity::Epic, cost: 3, tag: "BaCl2", a: 55, b: 2, c: 0, flag: true, note_vi: "Tạo khối kết tủa trắng bất tan chặn đứng đòn công phá mạnh nhất." },
    FieldTrapSpec { id: "trap_passivation_layer", name_vi: "Bẫy Thụ Động Hóa Al2O3", name_en: "Passivation Armor Trap", formula: "Al2O3", is_field: false, rarity: CardRarity::Common, cost: 2, tag: "Shield", a: 25, b: 0, c: 0, flag: true, note_vi: "Chặn hoàn toàn đòn đánh tiếp theo và phản lại 25 sát thương." },
    FieldTrapSpec { id: "trap_alkali_mine", name_vi: "Mìn Kiềm Giấu Nước", name_en: "Submerged Sodium Mine", formula: "Na+H2O", is_field: false, rarity: CardRarity::Rare, cost: 2, tag: "Na", a: 75, b: 0, c: 0, flag: false, note_vi: "Kích nổ 75 sát thương khi đối thủ ra bài hoặc tấn công." },
    FieldTrapSpec { id: "trap_acid_splash", name_vi: "Bẫy Hắt Acid H2SO4", name_en: "Sulfuric Counter-Splash", formula: "H2SO4", is_field: false, rarity: CardRarity::Rare, cost: 3, tag: "H2SO4", a: 65, b: 1, c: 0, flag: false, note_vi: "Gây 65 sát thương ăn mòn và làm choáng 1 lượt." },
    FieldTrapSpec { id: "trap_buffer_counter", name_vi: "Bẫy Dung Dịch Đệm", name_en: "Buffer Countermeasure", formula: "pH Lock", is_field: false, rarity: CardRarity::Common, cost: 2, tag: "NaOH", a: 20, b: 0, c: 0, flag: true, note_vi: "Triệt tiêu hoàn toàn đòn tấn công đầu tiên của đối thủ." },
    FieldTrapSpec { id: "trap_faraday_cage", name_vi: "Lồng Faraday Chống Điện Phân", name_en: "Faraday Cage Trap", formula: "Cu Mesh", is_field: false, rarity: CardRarity::Rare, cost: 2, tag: "Cu", a: 35, b: 1, c: 0, flag: true, note_vi: "Chặn đòn đánh điện hóa và giật phản lại kẻ tấn công." },
    FieldTrapSpec { id: "trap_le_chatelier_rebound", name_vi: "Phản Cân Bằng Le Chatelier", name_en: "Equilibrium Rebound", formula: "Q vs K", is_field: false, rarity: CardRarity::Epic, cost: 3, tag: "Equilibrium", a: 70, b: 1, c: 0, flag: true, note_vi: "Chống lại sự thay đổi trạng thái, đảo ngược lực tấn công." },
    FieldTrapSpec { id: "trap_golden_rain", name_vi: "Bẫy Mưa Vàng PbI2↓", name_en: "Golden Rain Trap", formula: "PbI2↓", is_field: false, rarity: CardRarity::Rare, cost: 2, tag: "KI", a: 50, b: 2, c: 0, flag: false, note_vi: "Kết tinh màn tinh thể vàng khóa cứng mục tiêu trong 2 lượt." },
    FieldTrapSpec { id: "trap_cryo_freeze", name_vi: "Bẫy Đóng Băng Nitơ Lỏng", name_en: "Liquid Nitrogen Snare", formula: "N2(l)", is_field: false, rarity: CardRarity::Rare, cost: 3, tag: "Cryo", a: 40, b: 2, c: 0, flag: true, note_vi: "Đóng băng mục tiêu tại -196°C, hủy đòn tấn công." },
    FieldTrapSpec { id: "trap_thermite_tripwire", name_vi: "Bẫy Dây Nhiệt Nhôm", name_en: "Thermite Tripwire", formula: "Al+Fe2O3", is_field: false, rarity: CardRarity::Epic, cost: 4, tag: "Al", a: 95, b: 0, c: 0, flag: false, note_vi: "Thiêu đốt 95 sát thương xuyên giáp vào kẻ tấn công." },
    FieldTrapSpec { id: "trap_lead_bunker", name_vi: "Hầm Chì Cản Phóng Xạ", name_en: "Lead Radiation Bunker", formula: "Pb Shield", is_field: false, rarity: CardRarity::Rare, cost: 2, tag: "Pb", a: 30, b: 0, c: 0, flag: true, note_vi: "Hấp thụ tia gamma và vô hiệu hóa hoàn toàn một đòn đánh." },
    FieldTrapSpec { id: "trap_noble_mirror", name_vi: "Gương Khí Hiếm Phản Xạ", name_en: "Noble Gas Mirror", formula: "He/Ar", is_field: false, rarity: CardRarity::Epic, cost: 3, tag: "He", a: 60, b: 0, c: 0, flag: true, note_vi: "Phản hồi 60 sát thương và vô hiệu hóa đòn công kích." },
    FieldTrapSpec { id: "trap_neutron_scram", name_vi: "Ngắt Khẩn Cấp SCRAM", name_en: "Emergency Neutron SCRAM", formula: "Cd/B", is_field: false, rarity: CardRarity::Legendary, cost: 4, tag: "B", a: 80, b: 2, c: 0, flag: true, note_vi: "Thả thanh điều khiển tức thì, khóa cứng 2 lượt và gây 80 sát thương." },
];

struct FusionSpec {
    id: &'static str,
    name_vi: &'static str,
    name_en: &'static str,
    formula: &'static str,
    rarity: CardRarity,
    cost: u8,
    atk: i32,
    hp: i32,
    family: ElementFamily,
    materials: &'static [&'static str],
    tag: &'static str,
    shield: i32,
    true_dmg: i32,
    note_vi: &'static str,
}

const FUSION_SPECS: &[FusionSpec] = &[
    FusionSpec { id: "fusion_h2o_spirit", name_vi: "Thủy Tinh Linh H2O", name_en: "H2O Spirit", formula: "2H + O -> H2O", rarity: CardRarity::Epic, cost: 4, atk: 125, hp: 170, family: ElementFamily::Nonmetal, materials: &["H", "O"], tag: "H2O", shield: 30, true_dmg: 0, note_vi: "Tổng hợp từ 2H + O: mang ấn H2O vĩnh viễn để kích nổ Kiềm." },
    FusionSpec { id: "fusion_stainless_steel", name_vi: "Hợp Kim Thép Không Gỉ Inox", name_en: "Stainless Steel Alloy", formula: "Fe + C + Cr", rarity: CardRarity::Legendary, cost: 6, atk: 165, hp: 280, family: ElementFamily::TransitionMetal, materials: &["Fe", "C", "Cr"], tag: "Fe", shield: 90, true_dmg: 0, note_vi: "Màng Cr2O3 tự phục hồi biến Inox thành tường thành bất khả xâm phạm." },
    FusionSpec { id: "fusion_diamond_fortress", name_vi: "Pháo Đài Kim Cương sp3", name_en: "Diamond Fortress", formula: "C(sp3) -> Diamond", rarity: CardRarity::Legendary, cost: 6, atk: 155, hp: 310, family: ElementFamily::Nonmetal, materials: &["C", "C"], tag: "C", shield: 110, true_dmg: 15, note_vi: "Mạng tứ diện cộng hóa trị đạt độ cứng Mohs 10 tuyệt đối." },
    FusionSpec { id: "fusion_u235_chain", name_vi: "Phản Ứng Dây Chuyền U-235", name_en: "U-235 Chain Reaction", formula: "U-235 + n", rarity: CardRarity::MythicIsotope, cost: 9, atk: 240, hp: 220, family: ElementFamily::Actinide, materials: &["U"], tag: "U", shield: 0, true_dmg: 80, note_vi: "Mỗi đòn đánh giải phóng 200 MeV Sát Thương Chuẩn bỏ qua mọi giáp." },
    FusionSpec { id: "fusion_halite_titan", name_vi: "Người Khổng Lồ Muối Mỏ NaCl", name_en: "Halite Titan", formula: "Na + Cl -> NaCl", rarity: CardRarity::Epic, cost: 5, atk: 150, hp: 220, family: ElementFamily::AlkaliMetal, materials: &["Na", "Cl"], tag: "NaCl", shield: 45, true_dmg: 0, note_vi: "Mạng tinh thể ion lập phương Na+ Cl- bền vững và tỏa nhiệt khi kết tinh." },
    FusionSpec { id: "fusion_thermite_colossus", name_vi: "Cự Thần Nhiệt Nhôm", name_en: "Thermite Colossus", formula: "2Al + Fe2O3", rarity: CardRarity::Legendary, cost: 7, atk: 220, hp: 210, family: ElementFamily::PostTransition, materials: &["Al", "Fe"], tag: "Al", shield: 20, true_dmg: 45, note_vi: "Nung chảy sắt ở 2500°C, xuyên phá mọi khiên chắn kim loại." },
    FusionSpec { id: "fusion_sulfuric_leviathan", name_vi: "Thủy Quái Acid Sulfuric", name_en: "Sulfuric Leviathan", formula: "H + S + O -> H2SO4", rarity: CardRarity::Legendary, cost: 7, atk: 195, hp: 230, family: ElementFamily::Nonmetal, materials: &["S", "O"], tag: "H2SO4", shield: 15, true_dmg: 30, note_vi: "Vua của các hóa chất công nghiệp với khả năng háo nước hủy diệt." },
    FusionSpec { id: "fusion_aqua_regia_emperor", name_vi: "Đế Vương Cường Toan", name_en: "Aqua Regia Sovereign", formula: "HNO3 + 3HCl", rarity: CardRarity::MythicIsotope, cost: 8, atk: 225, hp: 205, family: ElementFamily::Halogen, materials: &["N", "Cl"], tag: "HNO3", shield: 0, true_dmg: 65, note_vi: "Hòa tan cả những kim loại quý tộc trơ nhất như Au và Pt." },
    FusionSpec { id: "fusion_ammonia_phoenix", name_vi: "Phượng Hoàng Haber-Bosch", name_en: "Haber-Bosch Phoenix", formula: "N2 + 3H2 -> 2NH3", rarity: CardRarity::Epic, cost: 5, atk: 145, hp: 195, family: ElementFamily::Nonmetal, materials: &["N", "H"], tag: "NH3", shield: 35, true_dmg: 0, note_vi: "Biểu tượng tổng hợp công nghiệp hiện đại, hồi năng lượng liên tục." },
    FusionSpec { id: "fusion_graphene_aegis", name_vi: "Khiên Nano Graphene 2D", name_en: "Graphene Aegis", formula: "C(sp2) Sheet", rarity: CardRarity::Epic, cost: 5, atk: 140, hp: 250, family: ElementFamily::Nonmetal, materials: &["C"], tag: "C", shield: 95, true_dmg: 0, note_vi: "Bền gấp 200 lần thép trên cùng khối lượng và dẫn điện siêu tốc." },
    FusionSpec { id: "fusion_neodymium_magnet", name_vi: "Hải Đăng Từ Trường Nd2Fe14B", name_en: "Neodymium Magnet Core", formula: "Nd + Fe + B", rarity: CardRarity::Legendary, cost: 7, atk: 185, hp: 255, family: ElementFamily::Lanthanide, materials: &["Nd", "Fe"], tag: "Nd", shield: 65, true_dmg: 15, note_vi: "Nam châm vĩnh cửu mạnh nhất Trái Đất, hút lệch đòn địch." },
    FusionSpec { id: "fusion_ybco_superconductor", name_vi: "Siêu Dẫn Meissner YBCO", name_en: "YBCO Superconductor", formula: "Y + Ba + Cu + O", rarity: CardRarity::Legendary, cost: 7, atk: 170, hp: 260, family: ElementFamily::TransitionMetal, materials: &["Ba", "Cu"], tag: "Cu", shield: 90, true_dmg: 15, note_vi: "Đẩy từ trường hoàn hảo ở 77K, miễn nhiễm làm chậm." },
    FusionSpec { id: "fusion_titanium_carbide", name_vi: "Giáp Tên Lửa TiC", name_en: "Titanium Carbide Bastion", formula: "Ti + C -> TiC", rarity: CardRarity::Epic, cost: 6, atk: 160, hp: 265, family: ElementFamily::TransitionMetal, materials: &["Ti", "C"], tag: "Ti", shield: 80, true_dmg: 0, note_vi: "Gốm kim loại chịu nhiệt 3160°C dùng trong vỏ phi thuyền." },
    FusionSpec { id: "fusion_tungsten_carbide", name_vi: "Mũi Khoan Vonfram WC", name_en: "Tungsten Carbide Piercer", formula: "W + C -> WC", rarity: CardRarity::Legendary, cost: 7, atk: 215, hp: 220, family: ElementFamily::TransitionMetal, materials: &["W", "C"], tag: "W", shield: 40, true_dmg: 45, note_vi: "Độ cứng gần ngang kim cương, xuyên thủng mọi khiên." },
    FusionSpec { id: "fusion_platinum_cisplatin", name_vi: "Phức Chất Bạch Kim Cisplatin", name_en: "Platinum Cisplatin", formula: "Pt + Cl + N", rarity: CardRarity::Legendary, cost: 6, atk: 175, hp: 230, family: ElementFamily::TransitionMetal, materials: &["Pt", "Cl"], tag: "Pt", shield: 50, true_dmg: 35, note_vi: "Khóa liên kết chéo đối thủ, vô hiệu hóa hồi phục." },
    FusionSpec { id: "fusion_barium_bastion", name_vi: "Thành Trì Kết Tủa BaSO4", name_en: "Barium Sulfate Bastion", formula: "Ba + S + O", rarity: CardRarity::Epic, cost: 5, atk: 120, hp: 280, family: ElementFamily::AlkalineEarth, materials: &["Ba", "S"], tag: "BaSO4", shield: 100, true_dmg: 0, note_vi: "Không hòa tan trong mọi acid mạnh, chặn bức xạ tia X." },
    FusionSpec { id: "fusion_silver_halide_warden", name_vi: "Hộ Vệ Quang Học AgCl", name_en: "Silver Halide Warden", formula: "Ag + Cl -> AgCl", rarity: CardRarity::Epic, cost: 5, atk: 145, hp: 215, family: ElementFamily::TransitionMetal, materials: &["Ag", "Cl"], tag: "AgCl", shield: 55, true_dmg: 0, note_vi: "Kết tủa tức thời gây hóa đá đối phương." },
    FusionSpec { id: "fusion_xenon_hexafluoride", name_vi: "Tinh Thể Khí Hiếm XeF6", name_en: "Xenon Hexafluoride Avatar", formula: "Xe + 3F2 -> XeF6", rarity: CardRarity::MythicIsotope, cost: 8, atk: 205, hp: 255, family: ElementFamily::NobleGas, materials: &["Xe", "F"], tag: "Xe", shield: 120, true_dmg: 35, note_vi: "Phá vỡ quy tắc khí trơ để kết hợp công phá Flo với khiên Xenon." },
    FusionSpec { id: "fusion_pu239_rtg", name_vi: "Lõi Phóng Xạ Vũ Trụ Pu-239", name_en: "Plutonium-239 Core", formula: "Pu-239 + n", rarity: CardRarity::MythicIsotope, cost: 9, atk: 245, hp: 230, family: ElementFamily::Actinide, materials: &["Pu"], tag: "Pu", shield: 0, true_dmg: 85, note_vi: "Nguồn năng lượng tàu Voyager, gây sát thương chuẩn hủy diệt." },
    FusionSpec { id: "fusion_solar_helium", name_vi: "Mặt Trời Nhiệt Hạch He-4", name_en: "Solar Fusion Core", formula: "2H + 2H -> He", rarity: CardRarity::MythicIsotope, cost: 8, atk: 210, hp: 260, family: ElementFamily::NobleGas, materials: &["H", "H"], tag: "He", shield: 110, true_dmg: 50, note_vi: "Tổng hợp hạt nhân từ Hiđro tạo Khiên Trơ Heli và tia năng lượng thuần." },
    FusionSpec { id: "fusion_brass_vanguard", name_vi: "Chiến Binh Đồng Thau Cu-Zn", name_en: "Brass Galvanic Vanguard", formula: "Cu + Zn", rarity: CardRarity::Rare, cost: 4, atk: 135, hp: 195, family: ElementFamily::TransitionMetal, materials: &["Cu", "Zn"], tag: "Cu", shield: 40, true_dmg: 0, note_vi: "Hợp kim đồng-kẽm bền dẻo, tăng cường điện thế pin Daniell." },
    FusionSpec { id: "fusion_silicate_golem", name_vi: "Người Đá Thạch Anh SiO2", name_en: "Quartz Silicate Golem", formula: "Si + O2 -> SiO2", rarity: CardRarity::Rare, cost: 4, atk: 115, hp: 235, family: ElementFamily::Metalloid, materials: &["Si", "O"], tag: "SiO2", shield: 75, true_dmg: 0, note_vi: "Mạng cộng hóa trị bền bỉ chịu nhiệt 1710°C." },
    FusionSpec { id: "fusion_potash_detonator", name_vi: "Lôi Thần Kali-Nước", name_en: "Potassium Hydro-Titan", formula: "2K + 2H2O", rarity: CardRarity::Epic, cost: 6, atk: 195, hp: 180, family: ElementFamily::AlkaliMetal, materials: &["K", "H"], tag: "K", shield: 10, true_dmg: 25, note_vi: "Bùng cháy ngọn lửa tím hoa cà thiêu đốt cả đội hình địch." },
    FusionSpec { id: "fusion_caesium_singularity", name_vi: "Kỳ Dị Đồng Hồ Xesi-133", name_en: "Caesium-133 Singularity", formula: "Cs + F -> CsF", rarity: CardRarity::Legendary, cost: 7, atk: 215, hp: 195, family: ElementFamily::AlkaliMetal, materials: &["Cs", "F"], tag: "Cs", shield: 20, true_dmg: 40, note_vi: "Liên kết ion mạnh nhất giữa nguyên tố ít âm điện nhất và âm điện nhất." },
    FusionSpec { id: "fusion_magnesia_flare", name_vi: "Thiên Thần Pháo Sáng MgO", name_en: "Magnesia Solar Flare", formula: "2Mg + O2 -> 2MgO", rarity: CardRarity::Rare, cost: 4, atk: 145, hp: 185, family: ElementFamily::AlkalineEarth, materials: &["Mg", "O"], tag: "Mg", shield: 30, true_dmg: 0, note_vi: "Ánh sáng trắng giàu tia UV làm chói mắt và đốt cháy mục tiêu." },
];

static CARD_CATALOG: OnceLock<Vec<TcgCard>> = OnceLock::new();

/// Return the complete normalized TCG card catalog (>= 235 cards: 118 elements + 64 spells + 28 fields/traps + 25 fusions).
pub fn card_catalog() -> &'static [TcgCard] {
    CARD_CATALOG.get_or_init(|| {
        let mut cards = Vec::with_capacity(240);

        // 1. All 118 Element Unit cards
        for elem in periodic_table() {
            cards.push(build_element_unit_card(elem));
        }

        // 2. 64 Spell & Compound cards
        for s in SPELL_SPECS {
            let effect = match s.mode {
                SpellMode::StatusDmg => CardEffect::ApplyStatusAndDamage {
                    status_tag: s.tag.to_string(),
                    damage: s.v1,
                    aoe: s.aoe,
                },
                SpellMode::CleanseHeal => CardEffect::CleanseAndHeal {
                    heal: s.v1,
                    shield: s.v2,
                },
                SpellMode::Catalyst => CardEffect::CatalystBuff {
                    atk_bonus: s.v1,
                    hp_bonus: s.v2,
                    reaction_boost_pct: 150,
                },
                SpellMode::DrawEnergy => CardEffect::DrawAndEnergy {
                    draw: s.v1.max(0) as u8,
                    electron_gain: s.v2.max(0) as u8,
                },
            };
            cards.push(TcgCard {
                id: s.id.to_string(),
                name_vi: s.name_vi.to_string(),
                name_en: s.name_en.to_string(),
                symbol_or_formula: s.formula.to_string(),
                kind: CardKind::SpellCompound,
                rarity: s.rarity,
                electron_cost: s.cost.clamp(1, 10),
                atk: 0,
                hp: 0,
                atomic_number: None,
                family: None,
                fusion_materials: Vec::new(),
                chemical_tag: s.tag.to_string(),
                effect,
                passive_vi: s.note_vi.to_string(),
                educational_note_vi: s.note_vi.to_string(),
            });
        }

        // 3. 28 Field & Trap cards
        for ft in FIELD_TRAP_SPECS {
            let (kind, effect) = if ft.is_field {
                (
                    CardKind::FieldEnvironment,
                    CardEffect::FieldAura {
                        condition_tag: ft.tag.to_string(),
                        atk_mod: ft.a,
                        turn_burn: ft.b,
                        shield_per_turn: ft.c,
                    },
                )
            } else {
                (
                    CardKind::TrapCounter,
                    CardEffect::TrapEffect {
                        trigger_tag: ft.tag.to_string(),
                        counter_damage: ft.a,
                        stun_turns: ft.b.max(0) as u8,
                        negate_attack: ft.flag,
                    },
                )
            };
            cards.push(TcgCard {
                id: ft.id.to_string(),
                name_vi: ft.name_vi.to_string(),
                name_en: ft.name_en.to_string(),
                symbol_or_formula: ft.formula.to_string(),
                kind,
                rarity: ft.rarity,
                electron_cost: ft.cost.clamp(1, 10),
                atk: 0,
                hp: 0,
                atomic_number: None,
                family: None,
                fusion_materials: Vec::new(),
                chemical_tag: ft.tag.to_string(),
                effect,
                passive_vi: ft.note_vi.to_string(),
                educational_note_vi: ft.note_vi.to_string(),
            });
        }

        // 4. 25 Fusion Boss cards
        for f in FUSION_SPECS {
            cards.push(TcgCard {
                id: f.id.to_string(),
                name_vi: f.name_vi.to_string(),
                name_en: f.name_en.to_string(),
                symbol_or_formula: f.formula.to_string(),
                kind: CardKind::FusionBoss,
                rarity: f.rarity,
                electron_cost: f.cost.clamp(1, 10),
                atk: f.atk,
                hp: f.hp,
                atomic_number: None,
                family: Some(f.family),
                fusion_materials: f.materials.iter().map(|m| (*m).to_string()).collect(),
                chemical_tag: f.tag.to_string(),
                effect: CardEffect::UnitPassive {
                    passive_name: f.name_vi.to_string(),
                    reaction_tag: f.tag.to_string(),
                    shield: f.shield,
                    true_damage_on_hit: f.true_dmg,
                },
                passive_vi: f.note_vi.to_string(),
                educational_note_vi: f.note_vi.to_string(),
            });
        }

        cards
    })
}

/// Look up any TCG card by exact ID.
pub fn card_by_id(id: &str) -> Option<&'static TcgCard> {
    card_catalog().iter().find(|c| c.id == id)
}

/// Return all cards of a specific `CardKind`.
pub fn cards_by_kind(kind: CardKind) -> Vec<&'static TcgCard> {
    card_catalog().iter().filter(|c| c.kind == kind).collect()
}

/// Return all cards of a specific `CardRarity`.
pub fn cards_by_rarity(rarity: CardRarity) -> Vec<&'static TcgCard> {
    card_catalog()
        .iter()
        .filter(|c| c.rarity == rarity)
        .collect()
}

/// Return the 4 curated 30-card Starter/Preset Decks:
/// 1. Alkali-Water Burst
/// 2. Nuclear Radioactive
/// 3. Transition Metal Fortress
/// 4. Noble Gas Control
pub fn preset_decks() -> Vec<PresetDeck> {
    let deck_ids = |entries: &[(&str, usize)]| -> Vec<String> {
        let mut out = Vec::with_capacity(30);
        for (id, count) in entries {
            for _ in 0..*count {
                out.push((*id).to_string());
            }
        }
        out
    };

    vec![
        PresetDeck {
            id: "deck_alkali_water_burst",
            name_vi: "Bùng Nổ Kiềm - Nước",
            name_en: "Alkali-Water Burst",
            archetype: "Aggro / Reaction Burst",
            description_vi: "Dùng H2O gắn ấn ẩm rồi kích nổ dồn sát thương AOE bằng Li, Na, K, Rb, Cs.",
            card_ids: deck_ids(&[
                ("elem_003_li", 2),
                ("elem_011_na", 3),
                ("elem_019_k", 3),
                ("elem_037_rb", 2),
                ("elem_055_cs", 1),
                ("elem_001_h", 2),
                ("elem_008_o", 2),
                ("elem_017_cl", 2),
                ("spell_h2o", 3),
                ("spell_heavy_rain_h2o", 2),
                ("spell_electric_spark", 2),
                ("spell_electron_surge", 2),
                ("field_monsoon_lab", 1),
                ("trap_alkali_mine", 1),
                ("fusion_h2o_spirit", 1),
                ("fusion_halite_titan", 1),
            ]),
        },
        PresetDeck {
            id: "deck_nuclear_radioactive",
            name_vi: "Lõi Hạt Nhân Phóng Xạ",
            name_en: "Nuclear Radioactive",
            archetype: "True Damage / Ramp",
            description_vi: "Tăng tốc năng lượng Electron và triệu hồi Actini gây Sát Thương Chuẩn bỏ qua giáp.",
            card_ids: deck_ids(&[
                ("elem_090_th", 2),
                ("elem_092_u", 2),
                ("elem_094_pu", 2),
                ("elem_088_ra", 2),
                ("elem_084_po", 2),
                ("elem_089_ac", 2),
                ("elem_095_am", 2),
                ("elem_082_pb", 2),
                ("spell_neutron_beam", 3),
                ("spell_heavy_water", 2),
                ("spell_control_rod", 2),
                ("spell_electron_surge", 2),
                ("field_nuclear_reactor", 1),
                ("trap_lead_bunker", 1),
                ("trap_neutron_scram", 1),
                ("fusion_u235_chain", 1),
                ("fusion_pu239_rtg", 1),
            ]),
        },
        PresetDeck {
            id: "deck_transition_fortress",
            name_vi: "Pháo Đài Kim Loại Chuyển Tiếp",
            name_en: "Transition Metal Fortress",
            archetype: "Midrange / Alloy & Thermite",
            description_vi: "Xây dựng cộng hưởng 4/6 Kim loại Chuyển tiếp và kết liễu bằng Nhiệt Nhôm / Inox.",
            card_ids: deck_ids(&[
                ("elem_026_fe", 3),
                ("elem_024_cr", 2),
                ("elem_022_ti", 2),
                ("elem_029_cu", 2),
                ("elem_030_zn", 2),
                ("elem_013_al", 2),
                ("elem_006_c", 2),
                ("elem_078_pt", 1),
                ("spell_fe2o3_powder", 2),
                ("spell_heat_delta", 2),
                ("spell_pt_catalyst", 2),
                ("spell_thermite_igniter", 2),
                ("field_blast_furnace", 1),
                ("trap_passivation_layer", 2),
                ("trap_thermite_tripwire", 1),
                ("fusion_stainless_steel", 1),
                ("fusion_thermite_colossus", 1),
            ]),
        },
        PresetDeck {
            id: "deck_noble_gas_control",
            name_vi: "Kiểm Soát Khí Hiếm & Kết Tủa",
            name_en: "Noble Gas Control",
            archetype: "Control / Shield & Freeze",
            description_vi: "Bảo vệ toàn sân bằng Khiên Trơ khí hiếm, hóa đá đối thủ bằng kết tủa AgCl/BaSO4.",
            card_ids: deck_ids(&[
                ("elem_002_he", 3),
                ("elem_010_ne", 2),
                ("elem_018_ar", 3),
                ("elem_036_kr", 2),
                ("elem_054_xe", 2),
                ("elem_047_ag", 2),
                ("elem_056_ba", 2),
                ("elem_009_f", 2),
                ("spell_agno3", 2),
                ("spell_bacl2", 2),
                ("spell_neutralization", 2),
                ("spell_cryo_condense", 2),
                ("field_noble_sanctuary", 1),
                ("trap_precipitation", 1),
                ("trap_noble_mirror", 1),
                ("fusion_xenon_hexafluoride", 1),
            ]),
        },
    ]
}
