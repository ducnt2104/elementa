//! Full Yu-Gi-Oh! Official-Logic Chemistry Duel Engine (ELEMENTA v4.5):
//! - `Standard` (8000 LP, 5M/5ST/1F, 40–60 Main, <=15 Extra) & `SpeedDuel` (4000 LP, 3M/3ST/1F, 20–30 Main, <=15 Extra)
//! - 6-Phase FSM (`Draw -> Standby -> Main1 -> Battle -> Main2 -> End`) with Turn 1 rules & `auto_skip_empty_phases`
//! - Stances (`FaceUpAttack`, `FaceUpDefense`, `FaceDownDefense`), Flip Effects, Tribute Summon (1–4 / 5–6 / 7–12)
//! - Extra Deck Special Summons: **Fusion**, **Synchro (Tuner + non-Tuner)**, **Xyz (Overlay Units + Detach)**
//! - Spell Speed `SS1`/`SS2`/`SS3` (Counter Trap), Same-Turn Set Rule, **LIFO Chain Resolver**, Smart Chain UX
//! - Battle Step / Damage Step + Automatic Chemistry Clash via `reactions.rs`
//! - Legal Action Highlighting (`SummonBlue`, `ActivateGold`, `AttackRed`) & 3-Difficulty Yu-Gi-Oh! AI Bot

pub mod ai;
pub mod engine;
pub mod state;

pub use ai::choose_duel_ai_action;
pub use state::{
    ActionHighlightColor, ActiveDuelField, ChainLink, ChainResolutionEvent, ChemistryClashEvent,
    DuelAction, DuelActionOutcome, DuelCardProfile, DuelCardSubtype, DuelEffectKind, DuelError,
    DuelEvent, DuelMode, DuelMonster, DuelPhase, DuelPlayerState, DuelState, FlipEffectKind,
    LegalActionHint, MonsterPosition, SetSpellTrap, SpellSpeed, MAX_CHAIN_LINKS,
};

use crate::cards::{card_by_id, CardEffect, CardKind};
use crate::elements::ElementFamily;
use serde::{Deserialize, Serialize};
use std::sync::OnceLock;

/// Ready-to-play Yu-Gi-Oh! starter deck pairing a 40-card Main Deck with a 10-card Extra Deck
/// (containing Fusion, Synchro, and Xyz monsters!).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct DuelStarterDeck {
    pub id: &'static str,
    pub name_vi: &'static str,
    pub name_en: &'static str,
    pub mode: DuelMode,
    pub main_deck: Vec<String>,
    pub extra_deck: Vec<String>,
}

static SPECIAL_DUEL_CARDS: OnceLock<Vec<DuelCardProfile>> = OnceLock::new();

/// Dedicated Yu-Gi-Oh! Synchro, Xyz, Counter Trap, and Synthesis Spell profiles
/// complementing all 235 cards from `cards.rs`.
pub fn special_duel_card_profiles() -> &'static [DuelCardProfile] {
    SPECIAL_DUEL_CARDS.get_or_init(|| {
        vec![
            // ==================== SYNCHRO MONSTERS (Xúc Tác Đồng Bộ) ====================
            DuelCardProfile {
                card_id: "synchro_haber_catalyst".into(),
                name_vi: "Rồng Xúc Tác Haber-Bosch (Synchro)".into(),
                symbol_or_formula: "N2 + 3H2 [Fe]".into(),
                subtype: DuelCardSubtype::SynchroMonster,
                stars: 5,
                atk: 2450,
                def: 2000,
                family: Some(ElementFamily::Nonmetal),
                chemical_tag: "NH3".into(),
                piercing: false,
                flip_effect: FlipEffectKind::None,
                effect: DuelEffectKind::DrawCards(1),
                fusion_materials: Vec::new(),
                xyz_material_count: 0,
            },
            DuelCardProfile {
                card_id: "synchro_contact_v2o5".into(),
                name_vi: "Thần Xúc Tác Vanadi V2O5 (Synchro)".into(),
                symbol_or_formula: "2SO2 + O2 [V2O5]".into(),
                subtype: DuelCardSubtype::SynchroMonster,
                stars: 6,
                atk: 2650,
                def: 2150,
                family: Some(ElementFamily::TransitionMetal),
                chemical_tag: "H2SO4".into(),
                piercing: true,
                flip_effect: FlipEffectKind::None,
                effect: DuelEffectKind::BurnOpponentLp(600),
                fusion_materials: Vec::new(),
                xyz_material_count: 0,
            },
            DuelCardProfile {
                card_id: "synchro_ostwald_platinum".into(),
                name_vi: "Phượng Hoàng Bạch Kim Ostwald (Synchro)".into(),
                symbol_or_formula: "4NH3 + 5O2 [Pt]".into(),
                subtype: DuelCardSubtype::SynchroMonster,
                stars: 7,
                atk: 2850,
                def: 2400,
                family: Some(ElementFamily::TransitionMetal),
                chemical_tag: "Pt".into(),
                piercing: true,
                flip_effect: FlipEffectKind::None,
                effect: DuelEffectKind::DestroyEnemyMonster,
                fusion_materials: Vec::new(),
                xyz_material_count: 0,
            },
            DuelCardProfile {
                card_id: "synchro_sabatier_plasma".into(),
                name_vi: "Lõi Sabatier Niken Sao Hỏa (Synchro)".into(),
                symbol_or_formula: "CO2 + 4H2 [Ni]".into(),
                subtype: DuelCardSubtype::SynchroMonster,
                stars: 8,
                atk: 3000,
                def: 2500,
                family: Some(ElementFamily::TransitionMetal),
                chemical_tag: "Ni".into(),
                piercing: true,
                flip_effect: FlipEffectKind::None,
                effect: DuelEffectKind::BurnOpponentLp(800),
                fusion_materials: Vec::new(),
                xyz_material_count: 0,
            },
            // ==================== XYZ MONSTERS (Phức Chất Chồng Lớp) ====================
            DuelCardProfile {
                card_id: "xyz_ferrocene_sandwich".into(),
                name_vi: "Phức Chất Kẹp Ferrocene (Xyz Rank 3)".into(),
                symbol_or_formula: "Fe(C5H5)2".into(),
                subtype: DuelCardSubtype::XyzMonster,
                stars: 3,
                atk: 2300,
                def: 2100,
                family: Some(ElementFamily::TransitionMetal),
                chemical_tag: "Fe".into(),
                piercing: false,
                flip_effect: FlipEffectKind::None,
                effect: DuelEffectKind::BuffMonster { atk: 500, def: 400 },
                fusion_materials: Vec::new(),
                xyz_material_count: 2,
            },
            DuelCardProfile {
                card_id: "xyz_chelate_edta".into(),
                name_vi: "Phức Chất Càng Cua EDTA (Xyz Rank 4)".into(),
                symbol_or_formula: "[M(EDTA)]2-".into(),
                subtype: DuelCardSubtype::XyzMonster,
                stars: 4,
                atk: 2550,
                def: 2200,
                family: Some(ElementFamily::TransitionMetal),
                chemical_tag: "Cu".into(),
                piercing: false,
                flip_effect: FlipEffectKind::None,
                effect: DuelEffectKind::DestroyEnemyMonster,
                fusion_materials: Vec::new(),
                xyz_material_count: 2,
            },
            DuelCardProfile {
                card_id: "xyz_coordination_pt".into(),
                name_vi: "Phức Bạch Kim Cisplatin (Xyz Rank 4)".into(),
                symbol_or_formula: "[Pt(NH3)2Cl2]".into(),
                subtype: DuelCardSubtype::XyzMonster,
                stars: 4,
                atk: 2650,
                def: 2050,
                family: Some(ElementFamily::TransitionMetal),
                chemical_tag: "Pt".into(),
                piercing: true,
                flip_effect: FlipEffectKind::None,
                effect: DuelEffectKind::BanishEnemyMonster,
                fusion_materials: Vec::new(),
                xyz_material_count: 2,
            },
            // ==================== SYNTHESIS POLYMERIZATION & COUNTER TRAPS ====================
            DuelCardProfile {
                card_id: "spell_chemical_synthesis".into(),
                name_vi: "Dung Hợp Hóa Học (Polymerization)".into(),
                symbol_or_formula: "A + B -> AB".into(),
                subtype: DuelCardSubtype::NormalSpell,
                stars: 0,
                atk: 0,
                def: 0,
                family: None,
                chemical_tag: "Catalyst".into(),
                piercing: false,
                flip_effect: FlipEffectKind::None,
                effect: DuelEffectKind::FusionSynthesisSpell,
                fusion_materials: Vec::new(),
                xyz_material_count: 0,
            },
            DuelCardProfile {
                card_id: "counter_le_chatelier_veto".into(),
                name_vi: "Phản Bẫy: Phủ Quyết Le Chatelier (SS3)".into(),
                symbol_or_formula: "Q = K (SS3)".into(),
                subtype: DuelCardSubtype::CounterTrap,
                stars: 0,
                atk: 0,
                def: 0,
                family: None,
                chemical_tag: "Equilibrium".into(),
                piercing: false,
                flip_effect: FlipEffectKind::None,
                effect: DuelEffectKind::NegatePreviousChainLink { burn: 400 },
                fusion_materials: Vec::new(),
                xyz_material_count: 0,
            },
            DuelCardProfile {
                card_id: "counter_noble_shield_veto".into(),
                name_vi: "Phản Bẫy: Bức Tường Bát Tử (SS3)".into(),
                symbol_or_formula: "ns2np6 (SS3)".into(),
                subtype: DuelCardSubtype::CounterTrap,
                stars: 0,
                atk: 0,
                def: 0,
                family: None,
                chemical_tag: "He".into(),
                piercing: false,
                flip_effect: FlipEffectKind::None,
                effect: DuelEffectKind::NegatePreviousChainLink { burn: 0 },
                fusion_materials: Vec::new(),
                xyz_material_count: 0,
            },
        ]
    })
}

/// Derive the Yu-Gi-Oh! Official-Logic `DuelCardProfile` for ANY card ID
/// (supports all 235 cards in `cards.rs` PLUS all dedicated Synchro/Xyz/CounterTrap cards).
pub fn duel_card_profile(card_id: &str) -> Option<DuelCardProfile> {
    if let Some(special) = special_duel_card_profiles()
        .iter()
        .find(|p| p.card_id == card_id)
    {
        return Some(special.clone());
    }

    let card = card_by_id(card_id)?;

    match card.kind {
        CardKind::ElementUnit => {
            let z = card.atomic_number.unwrap_or(1);
            // Map period/rarity cleanly onto Yu-Gi-Oh! Stars (1..=12):
            // 1..=4 (no tribute), 5..=6 (1 tribute), 7..=10 (2 tributes)
            let stars: u8 = match card.electron_cost {
                1 => 2,
                2 => 3,
                3 => 3,
                4 => 4,
                5 => 4,
                6 => 5,
                7 => 6,
                8 => 7,
                9 => 8,
                _ => 9,
            };

            // Designate key light/catalyst elements as Tuners for Synchro Summoning!
            let is_tuner = matches!(
                card.symbol_or_formula.as_str(),
                "H" | "Li" | "C" | "N" | "O" | "V" | "Ni" | "Pd" | "Pt" | "Mn"
            );
            // Designate reactive trap-like / noble / precipitate elements as Flip Monsters!
            let is_flip = !is_tuner
                && matches!(
                    card.symbol_or_formula.as_str(),
                    "He" | "Ar" | "Ag" | "Ba" | "P" | "Si" | "I"
                );

            let subtype = if is_tuner {
                DuelCardSubtype::TunerMonster
            } else if is_flip {
                DuelCardSubtype::FlipMonster
            } else {
                DuelCardSubtype::EffectMonster
            };

            let atk = (card.atk * 14).clamp(600, 3200);
            let def = (card.hp * 11).clamp(500, 3100);
            let piercing = matches!(
                card.family,
                Some(ElementFamily::Actinide | ElementFamily::Halogen)
            ) || matches!(z, 13 | 74); // Al (Thermite) & W (Tungsten Piercer)

            let flip_effect = if is_flip {
                match card.symbol_or_formula.as_str() {
                    "He" | "Ar" => FlipEffectKind::HealLp(600),
                    "Ag" | "Ba" => FlipEffectKind::WeakenAttacker(700),
                    "Si" => FlipEffectKind::DrawOne,
                    "P" | "I" => FlipEffectKind::BurnLp(600),
                    _ => FlipEffectKind::BoostAllies(300),
                }
            } else {
                FlipEffectKind::None
            };

            Some(DuelCardProfile {
                card_id: card.id.clone(),
                name_vi: card.name_vi.clone(),
                symbol_or_formula: card.symbol_or_formula.clone(),
                subtype,
                stars,
                atk,
                def,
                family: card.family,
                chemical_tag: card.chemical_tag.clone(),
                piercing,
                flip_effect,
                effect: DuelEffectKind::None,
                fusion_materials: Vec::new(),
                xyz_material_count: 0,
            })
        }
        CardKind::FusionBoss => {
            let stars = (card.electron_cost + 2).clamp(6, 12);
            let atk = (card.atk * 14).clamp(2100, 4000);
            let def = (card.hp * 10).clamp(1800, 3800);
            let piercing = matches!(
                card.id.as_str(),
                "fusion_thermite_colossus"
                    | "fusion_u235_chain"
                    | "fusion_tungsten_carbide"
                    | "fusion_aqua_regia_emperor"
            );
            Some(DuelCardProfile {
                card_id: card.id.clone(),
                name_vi: card.name_vi.clone(),
                symbol_or_formula: card.symbol_or_formula.clone(),
                subtype: DuelCardSubtype::FusionMonster,
                stars,
                atk,
                def,
                family: card.family,
                chemical_tag: card.chemical_tag.clone(),
                piercing,
                flip_effect: FlipEffectKind::None,
                effect: DuelEffectKind::None,
                fusion_materials: card.fusion_materials.clone(),
                xyz_material_count: 0,
            })
        }
        CardKind::SpellCompound => {
            let (subtype, effect) = match card.id.as_str() {
                "spell_h2o" | "spell_electric_spark" | "spell_heat_delta" | "spell_neutralization"
                | "spell_cryo_condense" | "spell_uv_photon" | "spell_agno3" | "spell_bacl2" => {
                    let eff = match &card.effect {
                        CardEffect::CleanseAndHeal { heal, .. } => {
                            DuelEffectKind::HealControllerLp(heal * 12)
                        }
                        CardEffect::ApplyStatusAndDamage { damage, .. } => {
                            DuelEffectKind::BurnOpponentLp(damage * 10)
                        }
                        _ => DuelEffectKind::BuffMonster { atk: 400, def: 200 },
                    };
                    (DuelCardSubtype::QuickPlaySpell, eff)
                }
                "spell_pt_catalyst" | "spell_mno2_cat" | "spell_v2o5_cat" | "spell_pd_cat"
                | "spell_ni_raney" | "spell_thermite_igniter" => (
                    DuelCardSubtype::EquipSpell,
                    DuelEffectKind::BuffMonster { atk: 600, def: 400 },
                ),
                "spell_le_chatelier" | "spell_zeolite" | "spell_titration" | "spell_electron_surge" => (
                    DuelCardSubtype::NormalSpell,
                    DuelEffectKind::DrawCards(2),
                ),
                "spell_aqua_regia" | "spell_superacid" | "spell_f2_beam" => (
                    DuelCardSubtype::NormalSpell,
                    DuelEffectKind::DestroyEnemyMonster,
                ),
                _ => match &card.effect {
                    CardEffect::ApplyStatusAndDamage { damage, .. } => (
                        DuelCardSubtype::NormalSpell,
                        DuelEffectKind::BurnOpponentLp((*damage * 10).max(300)),
                    ),
                    CardEffect::CleanseAndHeal { heal, .. } => (
                        DuelCardSubtype::NormalSpell,
                        DuelEffectKind::HealControllerLp((*heal * 12).max(400)),
                    ),
                    CardEffect::CatalystBuff { atk_bonus, hp_bonus, .. } => (
                        DuelCardSubtype::ContinuousSpell,
                        DuelEffectKind::BuffMonster {
                            atk: atk_bonus * 15,
                            def: hp_bonus * 12,
                        },
                    ),
                    CardEffect::DrawAndEnergy { draw, .. } => (
                        DuelCardSubtype::NormalSpell,
                        DuelEffectKind::DrawCards((*draw).max(1)),
                    ),
                    _ => (DuelCardSubtype::NormalSpell, DuelEffectKind::BurnOpponentLp(400)),
                },
            };

            Some(DuelCardProfile {
                card_id: card.id.clone(),
                name_vi: card.name_vi.clone(),
                symbol_or_formula: card.symbol_or_formula.clone(),
                subtype,
                stars: 0,
                atk: 0,
                def: 0,
                family: None,
                chemical_tag: card.chemical_tag.clone(),
                piercing: false,
                flip_effect: FlipEffectKind::None,
                effect,
                fusion_materials: Vec::new(),
                xyz_material_count: 0,
            })
        }
        CardKind::FieldEnvironment => {
            let (cond, atk_b, def_b) = match &card.effect {
                CardEffect::FieldAura {
                    condition_tag,
                    atk_mod,
                    shield_per_turn,
                    ..
                } => (condition_tag.clone(), *atk_mod * 15, *shield_per_turn * 12),
                _ => (card.chemical_tag.clone(), 300, 300),
            };
            Some(DuelCardProfile {
                card_id: card.id.clone(),
                name_vi: card.name_vi.clone(),
                symbol_or_formula: card.symbol_or_formula.clone(),
                subtype: DuelCardSubtype::FieldSpell,
                stars: 0,
                atk: 0,
                def: 0,
                family: None,
                chemical_tag: card.chemical_tag.clone(),
                piercing: false,
                flip_effect: FlipEffectKind::None,
                effect: DuelEffectKind::FieldEnvironmentAura {
                    condition_tag: cond,
                    atk_bonus: atk_b,
                    def_bonus: def_b,
                },
                fusion_materials: Vec::new(),
                xyz_material_count: 0,
            })
        }
        CardKind::TrapCounter => {
            let (subtype, effect) = match card.id.as_str() {
                "trap_le_chatelier_rebound" | "trap_neutron_scram" | "trap_noble_mirror" => (
                    DuelCardSubtype::CounterTrap,
                    DuelEffectKind::NegatePreviousChainLink { burn: 500 },
                ),
                "trap_precipitation" | "trap_barium_lock" | "trap_thermite_tripwire" => (
                    DuelCardSubtype::NormalTrap,
                    DuelEffectKind::DestroyEnemyMonster,
                ),
                "trap_passivation_layer" | "trap_lead_bunker" => (
                    DuelCardSubtype::ContinuousTrap,
                    DuelEffectKind::BuffMonster { atk: 300, def: 600 },
                ),
                _ => (
                    DuelCardSubtype::NormalTrap,
                    DuelEffectKind::DebuffEnemyMonster { atk: 700, def: 500 },
                ),
            };
            Some(DuelCardProfile {
                card_id: card.id.clone(),
                name_vi: card.name_vi.clone(),
                symbol_or_formula: card.symbol_or_formula.clone(),
                subtype,
                stars: 0,
                atk: 0,
                def: 0,
                family: None,
                chemical_tag: card.chemical_tag.clone(),
                piercing: false,
                flip_effect: FlipEffectKind::None,
                effect,
                fusion_materials: Vec::new(),
                xyz_material_count: 0,
            })
        }
    }
}

/// Return ready-to-play Starter Yu-Gi-Oh! Decks (40-card Main + 10-card Extra with Fusion/Synchro/Xyz)
/// plus a Speed Duel (20-card Main + 6-card Extra) preset deck.
pub fn duel_starter_decks() -> Vec<DuelStarterDeck> {
    let repeat = |pairs: &[(&str, usize)]| -> Vec<String> {
        let mut out = Vec::new();
        for (id, n) in pairs {
            for _ in 0..*n {
                out.push((*id).to_string());
            }
        }
        out
    };

    vec![
        DuelStarterDeck {
            id: "duel_starter_alkali_fusion",
            name_vi: "Bộ Bài Chuẩn: Kiềm-Nước Dung Hợp (40+10)",
            name_en: "Alkali-Water Synthesis Standard Deck",
            mode: DuelMode::Standard,
            main_deck: repeat(&[
                ("elem_001_h", 3),   // Star 2 Tuner
                ("elem_008_o", 3),   // Star 3 Tuner
                ("elem_003_li", 3),  // Star 2 Tuner
                ("elem_011_na", 3),  // Star 4
                ("elem_017_cl", 3),  // Star 4
                ("elem_019_k", 3),   // Star 4
                ("elem_013_al", 3),  // Star 4 Piercing
                ("elem_026_fe", 3),  // Star 4
                ("elem_006_c", 2),   // Star 3 Tuner
                ("elem_047_ag", 2),  // Star 5 Flip (1 Tribute)
                ("spell_chemical_synthesis", 3),
                ("spell_h2o", 2),
                ("spell_pt_catalyst", 2),
                ("field_monsoon_lab", 1),
                ("trap_precipitation", 2),
                ("counter_le_chatelier_veto", 2),
            ]),
            extra_deck: repeat(&[
                ("fusion_h2o_spirit", 2),
                ("fusion_halite_titan", 2),
                ("fusion_thermite_colossus", 1),
                ("fusion_stainless_steel", 1),
                ("synchro_haber_catalyst", 1),
                ("synchro_contact_v2o5", 1),
                ("xyz_chelate_edta", 1),
                ("xyz_coordination_pt", 1),
            ]),
        },
        DuelStarterDeck {
            id: "duel_starter_catalyst_control",
            name_vi: "Bộ Bài Chuẩn: Xúc Tác Đồng Bộ & Khí Hiếm (40+10)",
            name_en: "Catalyst Synchro & Noble Control Deck",
            mode: DuelMode::Standard,
            main_deck: repeat(&[
                ("elem_007_n", 3),   // Star 2 Tuner
                ("elem_001_h", 3),   // Star 2 Tuner
                ("elem_002_he", 3),  // Star 2 Flip
                ("elem_018_ar", 3),  // Star 3 Flip
                ("elem_026_fe", 3),  // Star 4
                ("elem_024_cr", 3),  // Star 4
                ("elem_029_cu", 3),  // Star 4
                ("elem_056_ba", 3),  // Star 6 (1 Tribute)
                ("elem_078_pt", 2),  // Star 6 Tuner
                ("elem_092_u", 2),   // Star 8 Piercing (2 Tributes)
                ("spell_chemical_synthesis", 2),
                ("spell_neutralization", 2),
                ("spell_le_chatelier", 2),
                ("field_noble_sanctuary", 1),
                ("trap_barium_lock", 2),
                ("counter_noble_shield_veto", 3),
            ]),
            extra_deck: repeat(&[
                ("fusion_stainless_steel", 2),
                ("fusion_diamond_fortress", 1),
                ("fusion_barium_bastion", 1),
                ("synchro_haber_catalyst", 2),
                ("synchro_ostwald_platinum", 1),
                ("synchro_sabatier_plasma", 1),
                ("xyz_ferrocene_sandwich", 1),
                ("xyz_chelate_edta", 1),
            ]),
        },
        DuelStarterDeck {
            id: "duel_speed_blitz_20",
            name_vi: "Bộ Bài Tốc Chiến: Phản Ứng Siêu Tốc (20+6)",
            name_en: "Speed Duel Hydro-Thermite Deck",
            mode: DuelMode::SpeedDuel,
            main_deck: repeat(&[
                ("elem_001_h", 2),
                ("elem_008_o", 2),
                ("elem_011_na", 3),
                ("elem_017_cl", 2),
                ("elem_013_al", 2),
                ("elem_026_fe", 2),
                ("spell_chemical_synthesis", 2),
                ("spell_h2o", 2),
                ("trap_precipitation", 2),
                ("counter_le_chatelier_veto", 1),
            ]),
            extra_deck: repeat(&[
                ("fusion_h2o_spirit", 2),
                ("fusion_halite_titan", 1),
                ("fusion_thermite_colossus", 1),
                ("synchro_haber_catalyst", 1),
                ("xyz_chelate_edta", 1),
            ]),
        },
    ]
}
