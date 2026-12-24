//! Unified Element Vault & Shared Mastery Lv.1–10 Progression across TCG and MOBA.
//!
//! Bidirectional Cross-Mode Synergy:
//! - TCG -> MOBA:
//!   * Owning >= 1 copy of an Element card unlocks the matching MOBA Hero.
//!   * Upgrading / owning >= 2 copies unlocks the matching MOBA Elemental Passive.
//!   * Owning >= 3 copies (max playset) unlocks the matching MOBA Signature Skin.
//! - MOBA -> TCG:
//!   * Reaching MOBA Hero Mastery milestones (Lv.3, Lv.5, Lv.7, Lv.10) awards Rare/Epic/Legendary
//!     TCG cards, Duel Foil tiers, Signature FX, ELC, and Atom Dust.

use crate::cards::{card_by_id, CardKind};
use crate::elements::{element_by_symbol, element_by_z, ElementFamily};
use crate::moba::moba_heroes_catalog;
use serde::{Deserialize, Serialize};
use std::collections::{BTreeSet, HashMap};

/// Maximum shared mastery level per Element across TCG and MOBA.
pub const MASTERY_MAX_LEVEL: u8 = 10;

/// Duel card foil cosmetic tier unlocked through Shared Mastery.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
pub enum DuelFoilTier {
    Standard,
    SilverGloss,
    PrismaticIon,
    StarlightPlasma,
    QuantumHologram,
}

/// Reward granted at each Shared Mastery milestone (Lv.1..=10).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct MasteryLevelReward {
    pub level: u8,
    pub cumulative_xp: u32,
    pub duel_foil_tier: DuelFoilTier,
    pub moba_emblem_vi: &'static str,
    pub moba_recall_vfx: Option<&'static str>,
    pub signature_fx_suffix: Option<&'static str>,
    pub grants_rare_tcg_card: bool,
    pub bonus_atoms: u32,
    pub bonus_dust: u32,
}

/// Concrete cross-mode reward unlocked for a specific element symbol at a milestone level.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct MasterySymbolUnlock {
    pub symbol: String,
    pub level: u8,
    pub milestone_key: String,
    pub rare_tcg_card_id: Option<String>,
    pub signature_fx_id: Option<String>,
    pub bonus_elc: i64,
    pub bonus_dust: i64,
}

/// Resolve the canonical MOBA Hero ID for an element symbol (case-insensitive).
/// Core 12 MOBA champions resolve to their exact catalog IDs (`hero_na_brawler`, etc.);
/// all other 106 elements resolve deterministically to `hero_elem_<symbol_lower>`.
pub fn hero_id_for_element_symbol(symbol: &str) -> Option<String> {
    let elem = element_by_symbol(symbol)?;
    if let Some(core_hero) = moba_heroes_catalog()
        .iter()
        .find(|h| h.symbol.eq_ignore_ascii_case(elem.symbol))
    {
        return Some(core_hero.id.to_string());
    }
    Some(format!("hero_elem_{}", elem.symbol.to_ascii_lowercase()))
}

/// Resolve the canonical MOBA Elemental Passive ID unlocked by upgrading an Element card (>=2 copies).
pub fn passive_id_for_element_symbol(symbol: &str) -> Option<String> {
    let elem = element_by_symbol(symbol)?;
    Some(format!("passive_elem_{}", elem.symbol.to_ascii_lowercase()))
}

/// Resolve the canonical MOBA Elemental Signature Skin ID unlocked at max Element card copies (>=3).
pub fn skin_id_for_element_symbol(symbol: &str) -> Option<String> {
    let elem = element_by_symbol(symbol)?;
    match elem.symbol {
        "Na" => Some("skin_na_molten_knight".to_string()),
        "Fe" => Some("skin_fe_cyber_steel".to_string()),
        _ => Some(format!("skin_synergy_{}", elem.symbol.to_ascii_lowercase())),
    }
}

/// Unified Element Vault lookup: obtaining any Element Unit card (`elem_001_h` .. `elem_118_og`)
/// automatically unlocks its matching MOBA Hero! Non-element cards return `None`.
pub fn card_unlocks_hero(card_id: &str) -> Option<String> {
    let card = card_by_id(card_id)?;
    if card.kind != CardKind::ElementUnit {
        return None;
    }
    let z = card.atomic_number?;
    let elem = element_by_z(z)?;
    hero_id_for_element_symbol(elem.symbol)
}

/// Derive the sorted, deduplicated list of MOBA Hero IDs unlocked from a player's owned card collection.
pub fn unlocked_heroes_from_cards(owned_cards: &[String]) -> Vec<String> {
    let mut unlocked = BTreeSet::new();
    for cid in owned_cards {
        if let Some(hero_id) = card_unlocks_hero(cid) {
            unlocked.insert(hero_id);
        }
    }
    unlocked.into_iter().collect()
}

/// Derive sorted MOBA Elemental Passives unlocked by owning >= 2 copies of Element Unit cards.
pub fn unlocked_passives_from_card_counts(owned_cards: &HashMap<String, u32>) -> Vec<String> {
    let mut unlocked = BTreeSet::new();
    for (cid, &qty) in owned_cards {
        if qty < 2 {
            continue;
        }
        let Some(card) = card_by_id(cid) else {
            continue;
        };
        if card.kind != CardKind::ElementUnit {
            continue;
        }
        if let Some(z) = card.atomic_number {
            if let Some(elem) = element_by_z(z) {
                if let Some(pid) = passive_id_for_element_symbol(elem.symbol) {
                    unlocked.insert(pid);
                }
            }
        }
    }
    unlocked.into_iter().collect()
}

/// Derive sorted MOBA Elemental Skins unlocked by owning >= 3 copies of Element Unit cards.
pub fn unlocked_skins_from_card_counts(owned_cards: &HashMap<String, u32>) -> Vec<String> {
    let mut unlocked = BTreeSet::new();
    for (cid, &qty) in owned_cards {
        if qty < 3 {
            continue;
        }
        let Some(card) = card_by_id(cid) else {
            continue;
        };
        if card.kind != CardKind::ElementUnit {
            continue;
        }
        if let Some(z) = card.atomic_number {
            if let Some(elem) = element_by_z(z) {
                if let Some(sid) = skin_id_for_element_symbol(elem.symbol) {
                    unlocked.insert(sid);
                }
            }
        }
    }
    unlocked.into_iter().collect()
}

/// Select a thematic Rare/Epic/Legendary TCG card awarded when reaching MOBA Hero Mastery milestones.
fn mastery_tcg_card_for_family(family: ElementFamily, level: u8) -> &'static str {
    match (family, level) {
        (ElementFamily::AlkaliMetal, 5) => "spell_h2o",
        (ElementFamily::AlkaliMetal, 7) => "fusion_naoh_alkali",
        (ElementFamily::AlkaliMetal, 10) => "fusion_thermite_golem",
        (ElementFamily::Halogen, 5) => "spell_hcl",
        (ElementFamily::Halogen, 7) => "trap_agcl_precip",
        (ElementFamily::Halogen, 10) => "fusion_aqua_regia",
        (ElementFamily::NobleGas, 5) => "field_cryo_chamber",
        (ElementFamily::NobleGas, 7) => "trap_noble_barrier",
        (ElementFamily::NobleGas, 10) => "elem_118_og",
        (ElementFamily::TransitionMetal, 5) => "spell_fe2o3",
        (ElementFamily::TransitionMetal, 7) => "fusion_steel_colossus",
        (ElementFamily::TransitionMetal, 10) => "elem_079_au",
        (ElementFamily::Actinide | ElementFamily::Lanthanide, 5) => "field_nuclear_core",
        (ElementFamily::Actinide | ElementFamily::Lanthanide, 7) => "elem_092_u",
        (ElementFamily::Actinide | ElementFamily::Lanthanide, 10) => "elem_094_pu",
        (_, 5) => "spell_h2so4",
        (_, 7) => "spell_naoh",
        _ => "elem_078_pt",
    }
}

/// Resolve concrete MOBA -> TCG Mastery rewards for a given element symbol and unlocked milestone level.
pub fn mastery_milestone_rewards_for_symbol(
    symbol: &str,
    level: u8,
) -> Option<MasterySymbolUnlock> {
    let elem = element_by_symbol(symbol)?;
    let reward = MASTERY_REWARDS.iter().find(|r| r.level == level)?;
    if level < 2 {
        return None;
    }

    let rare_tcg_card_id = if reward.grants_rare_tcg_card {
        let candidate = mastery_tcg_card_for_family(elem.family, level);
        if card_by_id(candidate).is_some() {
            Some(candidate.to_string())
        } else {
            Some(format!(
                "elem_{:03}_{}",
                elem.atomic_number,
                elem.symbol.to_ascii_lowercase()
            ))
        }
    } else {
        None
    };

    let signature_fx_id = reward.signature_fx_suffix.map(|suffix| {
        format!(
            "fx_mastery_{}_{}",
            elem.symbol.to_ascii_lowercase(),
            suffix
        )
    });

    Some(MasterySymbolUnlock {
        symbol: elem.symbol.to_string(),
        level,
        milestone_key: format!("{}:{level}", elem.symbol),
        rare_tcg_card_id,
        signature_fx_id,
        bonus_elc: i64::from(reward.bonus_atoms),
        bonus_dust: i64::from(reward.bonus_dust),
    })
}

/// Cumulative mastery XP required to reach `level` (`1..=10`). Level 1 starts at 0 XP.
pub fn mastery_xp_required(level: u8) -> u32 {
    match level.clamp(1, MASTERY_MAX_LEVEL) {
        1 => 0,
        2 => 150,
        3 => 400,
        4 => 800,
        5 => 1400,
        6 => 2200,
        7 => 3300,
        8 => 4700,
        9 => 6500,
        _ => 9000,
    }
}

/// Compute the current Mastery Level (`1..=10`) for a given cumulative XP value.
pub fn mastery_level_for_xp(xp: u32) -> u8 {
    for lvl in (1..=MASTERY_MAX_LEVEL).rev() {
        if xp >= mastery_xp_required(lvl) {
            return lvl;
        }
    }
    1
}

const MASTERY_REWARDS: [MasteryLevelReward; 10] = [
    MasteryLevelReward { level: 1, cumulative_xp: 0, duel_foil_tier: DuelFoilTier::Standard, moba_emblem_vi: "Huy Hiệu Tân Binh Nguyên Tố", moba_recall_vfx: None, signature_fx_suffix: None, grants_rare_tcg_card: false, bonus_atoms: 0, bonus_dust: 0 },
    MasteryLevelReward { level: 2, cumulative_xp: 150, duel_foil_tier: DuelFoilTier::Standard, moba_emblem_vi: "Huy Hiệu Hóa Trị I", moba_recall_vfx: None, signature_fx_suffix: None, grants_rare_tcg_card: false, bonus_atoms: 50, bonus_dust: 20 },
    MasteryLevelReward { level: 3, cumulative_xp: 400, duel_foil_tier: DuelFoilTier::SilverGloss, moba_emblem_vi: "Huy Hiệu Phản Ứng Bạc", moba_recall_vfx: None, signature_fx_suffix: Some("silver_spark"), grants_rare_tcg_card: false, bonus_atoms: 80, bonus_dust: 35 },
    MasteryLevelReward { level: 4, cumulative_xp: 800, duel_foil_tier: DuelFoilTier::SilverGloss, moba_emblem_vi: "Huy Hiệu Xúc Tác Sơ Cấp", moba_recall_vfx: Some("recall_ionic_ring"), signature_fx_suffix: None, grants_rare_tcg_card: false, bonus_atoms: 110, bonus_dust: 50 },
    MasteryLevelReward { level: 5, cumulative_xp: 1400, duel_foil_tier: DuelFoilTier::PrismaticIon, moba_emblem_vi: "Huy Hiệu Lăng Kính Ion", moba_recall_vfx: Some("recall_ionic_ring"), signature_fx_suffix: Some("prismatic_ion"), grants_rare_tcg_card: true, bonus_atoms: 150, bonus_dust: 75 },
    MasteryLevelReward { level: 6, cumulative_xp: 2200, duel_foil_tier: DuelFoilTier::PrismaticIon, moba_emblem_vi: "Huy Hiệu Tinh Thể Bền", moba_recall_vfx: Some("recall_crystal_spire"), signature_fx_suffix: None, grants_rare_tcg_card: false, bonus_atoms: 200, bonus_dust: 100 },
    MasteryLevelReward { level: 7, cumulative_xp: 3300, duel_foil_tier: DuelFoilTier::StarlightPlasma, moba_emblem_vi: "Huy Hiệu Ánh Sao Plasma", moba_recall_vfx: Some("recall_crystal_spire"), signature_fx_suffix: Some("starlight_plasma"), grants_rare_tcg_card: true, bonus_atoms: 260, bonus_dust: 140 },
    MasteryLevelReward { level: 8, cumulative_xp: 4700, duel_foil_tier: DuelFoilTier::StarlightPlasma, moba_emblem_vi: "Huy Hiệu Bậc Thầy Đồng Vị", moba_recall_vfx: Some("recall_orbital_vortex"), signature_fx_suffix: None, grants_rare_tcg_card: false, bonus_atoms: 340, bonus_dust: 200 },
    MasteryLevelReward { level: 9, cumulative_xp: 6500, duel_foil_tier: DuelFoilTier::QuantumHologram, moba_emblem_vi: "Huy Hiệu Viện Sĩ Mendeleev", moba_recall_vfx: Some("recall_orbital_vortex"), signature_fx_suffix: Some("quantum_aura"), grants_rare_tcg_card: false, bonus_atoms: 450, bonus_dust: 280 },
    MasteryLevelReward { level: 10, cumulative_xp: 9000, duel_foil_tier: DuelFoilTier::QuantumHologram, moba_emblem_vi: "Huy Hiệu Nguyên Tố Huyền Thoại", moba_recall_vfx: Some("recall_supernova_ascension"), signature_fx_suffix: Some("supernova_signature"), grants_rare_tcg_card: true, bonus_atoms: 700, bonus_dust: 450 },
];

/// Return the complete Shared Mastery Lv.1–10 cross-mode unlock table.
pub fn mastery_rewards_table() -> &'static [MasteryLevelReward] {
    &MASTERY_REWARDS
}
