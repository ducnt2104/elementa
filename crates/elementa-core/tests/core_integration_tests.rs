use elementa_core::ai::{
    choose_tcg_ai_action, enumerate_legal_actions, find_path_astar, AiDifficulty, GridPos, NavGrid,
};
use elementa_core::cards::{
    atom_dust_table, card_by_id, card_catalog, cards_by_kind, preset_decks,
    tribe_synergy_for_count, CardKind, CardRarity,
};
use elementa_core::catalog_summary;
use elementa_core::economy::{
    checkin_30_day_table, checkin_7_day_table, daily_lucky_spin_wheel, flash_lab_quiz_bank,
    open_booster_pack, periodic_dex_milestones, quest_templates, rank_for_elo, rank_tiers,
    roll_daily_lucky_spin, sample_flash_lab_session, shop_catalog, BoosterDropRates, RankTier,
    ShopCategory, LEGENDARY_PITY_THRESHOLD,
};
use elementa_core::elements::{
    element_by_symbol, element_by_z, elements_by_family, elements_by_group, elements_by_period,
    elements_with_tag, periodic_table, radioactive_elements, ElementFamily, StandardState,
};
use elementa_core::moba::{
    calculate_moba_reaction, circles_collide, compute_moba_damage, evaluate_moba_collisions,
    evaluate_moba_skill_range, moba_heroes_catalog, moba_items_catalog, DamageKind,
    MobaCollisionBatchInput, MobaCollisionEntity, MobaMatchState, MobaMode, MobaReactionCalcInput,
    MobaSkillRangeInput, MobaSkillRangeTarget, ProjectileSpec, SkillShape, Team, Vec2,
};
use elementa_core::reactions::{
    find_reactions_for_inputs, reaction_by_id, reactions_by_category, reactions_catalog,
    resolve_reaction_trigger, verify_stoichiometry, ReactionCategory,
};
use elementa_core::rng::DeterministicRng;
use elementa_core::search::{fuzzy_search, warm_search_index, SearchDomain};
use elementa_core::tcg::{
    tower_floor_boss, tower_floors, LabTowerRun, TcgAction, TcgError, TcgEvent, TcgMatchState,
    TcgMode, OVERCHARGE_MAX, TOWER_MAX_FLOOR,
};
use std::collections::HashSet;
use std::time::Instant;

// ============================================================================
// 1. ALL 118 ELEMENTS INVARIANTS
// ============================================================================

#[test]
fn test_all_118_elements_complete_and_unique() {
    let table = periodic_table();
    assert_eq!(table.len(), 118, "Periodic table must contain exactly 118 elements");

    let mut symbols = HashSet::new();
    for (idx, elem) in table.iter().enumerate() {
        let expected_z = (idx + 1) as u8;
        assert_eq!(elem.atomic_number, expected_z);
        assert!(symbols.insert(elem.symbol), "Duplicate symbol {}", elem.symbol);
        assert!(!elem.name_vi.is_empty());
        assert!(!elem.name_en.is_empty());
        assert!(elem.atomic_mass > 0.0);
        assert!((1..=7).contains(&elem.period));
        assert!(!elem.oxidation_states.is_empty());
        assert!(!elem.outer_electron_config.is_empty());
        assert!(!elem.reaction_tags.is_empty());

        if matches!(elem.family, ElementFamily::Lanthanide | ElementFamily::Actinide) {
            assert_eq!(elem.group, None, "f-block Z={} should have group=None", elem.atomic_number);
        } else {
            assert!(
                elem.group.is_some_and(|g| (1..=18).contains(&g)),
                "Main/d-block Z={} must have valid group 1..=18",
                elem.atomic_number
            );
        }
    }

    // Boundary & landmark elements
    let h = element_by_z(1).expect("Z=1 H");
    assert_eq!(h.symbol, "H");
    assert_eq!(h.name_vi, "Hiđro");
    assert_eq!(h.standard_state, StandardState::Gas);

    let na = element_by_symbol("na").expect("case-insensitive Na");
    assert_eq!(na.atomic_number, 11);
    assert_eq!(na.name_vi, "Natri");
    assert_eq!(na.family, ElementFamily::AlkaliMetal);

    let br = element_by_symbol("Br").expect("Br");
    let hg = element_by_symbol("Hg").expect("Hg");
    assert_eq!(br.standard_state, StandardState::Liquid);
    assert_eq!(hg.standard_state, StandardState::Liquid);

    let og = element_by_z(118).expect("Z=118 Og");
    assert_eq!(og.symbol, "Og");
    assert_eq!(og.family, ElementFamily::NobleGas);
    assert!(og.radioactive);

    // Invalid lookups safely return None without panic
    assert!(element_by_z(0).is_none());
    assert!(element_by_z(119).is_none());
    assert!(element_by_symbol("Xx").is_none());
}

#[test]
fn test_element_family_and_group_counts() {
    assert_eq!(elements_by_family(ElementFamily::Lanthanide).len(), 15);
    assert_eq!(elements_by_family(ElementFamily::Actinide).len(), 15);
    assert_eq!(elements_by_family(ElementFamily::AlkaliMetal).len(), 6);
    assert_eq!(elements_by_family(ElementFamily::AlkalineEarth).len(), 6);
    assert_eq!(elements_by_family(ElementFamily::NobleGas).len(), 7);
    assert_eq!(elements_by_group(18).len(), 7);
    assert_eq!(elements_by_period(1).len(), 2);
    assert_eq!(elements_by_period(2).len(), 8);
    assert_eq!(elements_by_period(7).len(), 32);
    assert!(radioactive_elements().len() >= 36);
    assert!(!elements_with_tag("explosive_water").is_empty());
}

// ============================================================================
// 2. >= 160 REACTIONS & STOICHIOMETRY / EFFECT CORRECTNESS
// ============================================================================

#[test]
fn test_reactions_catalog_count_and_stoichiometry() {
    let catalog = reactions_catalog();
    assert!(
        catalog.len() >= 160,
        "Expected >= 160 reactions, got {}",
        catalog.len()
    );

    let mut ids = HashSet::new();
    for rx in catalog {
        assert!(ids.insert(rx.id), "Duplicate reaction id {}", rx.id);
        assert!(!rx.name_vi.is_empty());
        assert!(!rx.reactants.is_empty());
        assert!(!rx.products.is_empty());
        assert!(!rx.effect.vfx_tag.is_empty());

        // Every non-nuclear chemical equation must strictly conserve every element's atom count!
        if rx.category != ReactionCategory::NuclearRadioactive {
            let balanced = verify_stoichiometry(rx.balanced_equation)
                .unwrap_or_else(|e| panic!("Parse error on {} ({}): {e}", rx.id, rx.balanced_equation));
            assert!(
                balanced,
                "Equation NOT stoichiometrically balanced for {}: {}",
                rx.id, rx.balanced_equation
            );
        }
    }

    // Verify all 12 categories are populated
    for cat in [
        ReactionCategory::AlkaliWaterExplosion,
        ReactionCategory::AcidBaseNeutralization,
        ReactionCategory::PrecipitationCrowdControl,
        ReactionCategory::ThermiteRedox,
        ReactionCategory::HalogenDisplacement,
        ReactionCategory::OrganicIndustrial,
        ReactionCategory::NuclearRadioactive,
        ReactionCategory::NobleGasShield,
        ReactionCategory::Combustion,
        ReactionCategory::Electrolysis,
        ReactionCategory::CatalystBoost,
        ReactionCategory::MetalAcidCorrosion,
    ] {
        assert!(
            !reactions_by_category(cat).is_empty(),
            "Category {cat:?} must not be empty"
        );
    }
}

#[test]
fn test_iconic_reaction_lookups_and_effects() {
    // 2Na + 2H2O -> 2NaOH + H2
    let na_water = resolve_reaction_trigger("Na", "H2O", None).expect("Na + H2O reaction");
    assert_eq!(na_water.id, "rx_na_h2o");
    assert_eq!(na_water.balanced_equation, "2Na + 2H2O -> 2NaOH + H2");
    assert!(na_water.effect.aoe_damage >= 80);
    assert!(na_water.effect.knockback > 0);
    assert_eq!(na_water.effect.spawn_h2_tokens, 1);

    // Acid-Base neutralization
    let neut = resolve_reaction_trigger("HCl", "NaOH", None).expect("HCl + NaOH");
    assert_eq!(neut.balanced_equation, "HCl + NaOH -> NaCl + H2O");
    assert!(neut.effect.cleanse_and_heal > 0);

    // Precipitation CC
    let agcl = reaction_by_id("rx_ag_cl_precip").expect("AgCl");
    assert!(agcl.effect.stun_petrify_turns >= 1);
    let baso4 = reaction_by_id("rx_ba_so4_precip").expect("BaSO4");
    assert!(baso4.effect.stun_petrify_turns >= 2);

    // Thermite armor pierce + burn
    let thermite = resolve_reaction_trigger("Al", "Fe2O3", Some("Heat")).expect("Thermite");
    assert_eq!(thermite.balanced_equation, "2Al + Fe2O3 -> Al2O3 + 2Fe");
    assert!(thermite.effect.armor_pierce_burn > 0);

    // Nuclear True Damage + half-life self cost
    let u235 = resolve_reaction_trigger("U", "n", None).expect("U-235 fission");
    assert!(u235.effect.true_damage >= 100);
    assert!(u235.effect.half_life_self_cost > 0);

    // Noble Gas CC-immune shield
    let ar = reaction_by_id("rx_ar_blanket").expect("Argon shield");
    assert!(ar.effect.cc_immune_shield > 0);

    // Status alias matching ("WET" == "H2O")
    let matches = find_reactions_for_inputs(&["K", "WET"]);
    assert!(matches.iter().any(|r| r.id == "rx_k_h2o"));
}

// ============================================================================
// 3. >= 230 TCG CARDS, PRESET DECKS, SYNERGIES & ATOM DUST
// ============================================================================

#[test]
fn test_card_catalog_counts_and_invariants() {
    let summary = catalog_summary();
    assert_eq!(summary.elements_count, 118);
    assert_eq!(summary.element_cards_count, 118);
    assert!(summary.spell_cards_count >= 60, "Got {} spells", summary.spell_cards_count);
    assert!(
        summary.field_trap_cards_count >= 25,
        "Got {} field+trap cards",
        summary.field_trap_cards_count
    );
    assert!(
        summary.fusion_cards_count >= 22,
        "Got {} fusion boss cards",
        summary.fusion_cards_count
    );
    assert!(summary.cards_count >= 230, "Got {} total cards", summary.cards_count);

    let mut ids = HashSet::new();
    for card in card_catalog() {
        assert!(ids.insert(card.id.as_str()), "Duplicate card id {}", card.id);
        assert!((1..=10).contains(&card.electron_cost), "Invalid e- cost on {}", card.id);
        if matches!(card.kind, CardKind::ElementUnit | CardKind::FusionBoss) {
            assert!(card.atk > 0 && card.hp > 0);
        }
    }

    // Verify 4 preset decks are 30 valid cards each
    let decks = preset_decks();
    assert_eq!(decks.len(), 4);
    for deck in &decks {
        assert_eq!(deck.card_ids.len(), 30, "Preset deck {} must have 30 cards", deck.id);
        for cid in &deck.card_ids {
            assert!(card_by_id(cid).is_some(), "Missing card {cid} in {}", deck.id);
        }
    }

    // Tribe synergies 2/4/6
    assert!(tribe_synergy_for_count(ElementFamily::AlkaliMetal, 1).is_none());
    let s2 = tribe_synergy_for_count(ElementFamily::AlkaliMetal, 2).expect("2-piece");
    let s4 = tribe_synergy_for_count(ElementFamily::AlkaliMetal, 4).expect("4-piece");
    let s6 = tribe_synergy_for_count(ElementFamily::AlkaliMetal, 6).expect("6-piece");
    assert!(s2.atk_bonus < s4.atk_bonus && s4.atk_bonus < s6.atk_bonus);

    // Atom Dust craft/disenchant table (4:1 ratio)
    let dust = atom_dust_table();
    assert_eq!(dust.len(), 5);
    for row in dust {
        assert_eq!(row.craft_cost, row.disenchant_yield * 4);
    }

    assert_eq!(cards_by_kind(CardKind::ElementUnit).len(), 118);
}

// ============================================================================
// 4. TCG FULL MATCH: REACTION CHAIN (H2O + Na), VALENCE BOOST, FUSION,
//    BLITZ, 15-FLOOR TOWER, AND ANTI-CHEAT REJECTIONS
// ============================================================================

#[test]
fn test_tcg_reaction_chain_h2o_plus_na_and_valence_boost_and_overcharge() {
    let deck = preset_decks()[0].card_ids.clone();
    let mut state = TcgMatchState::new(
        101,
        TcgMode::Custom,
        42,
        "Chemist A",
        deck.clone(),
        "Chemist B",
        deck,
    )
    .expect("create match");

    // Set deterministic hand/energy for testing H2O + Na Reaction Chain
    state.players[0].electrons = 10;
    state.players[0].max_electrons = 5;
    state.players[0].hand = vec![
        "elem_011_na".to_string(),
        "spell_h2o".to_string(),
        "elem_019_k".to_string(),
        "elem_003_li".to_string(),
    ];
    state.players[1].electrons = 10;
    state.players[1].hand = vec!["elem_026_fe".to_string()];

    // Player 0 uses Valence Boost sacrificing Li -> +1 max e- and +25 Overcharge
    let vb = state
        .apply_action(
            0,
            TcgAction::ValenceBoost {
                sacrifice_card_id: "elem_003_li".to_string(),
            },
        )
        .expect("valence boost");
    assert_eq!(state.players[0].max_electrons, 6);
    assert_eq!(state.players[0].overcharge, 25);
    assert!(vb
        .events
        .iter()
        .any(|e| matches!(e, TcgEvent::ValenceBoosted { .. })));

    // Second Valence Boost in same turn must be rejected
    assert_eq!(
        state.apply_action(
            0,
            TcgAction::ValenceBoost {
                sacrifice_card_id: "elem_019_k".to_string(),
            }
        ),
        Err(TcgError::ValenceBoostUsedThisTurn)
    );

    // Player 0 plays Na to slot 0
    state
        .apply_action(
            0,
            TcgAction::PlayUnit {
                card_id: "elem_011_na".to_string(),
                slot: 0,
            },
        )
        .expect("play Na");

    // End turn -> Player 1 summons Fe to slot 0
    state.apply_action(0, TcgAction::EndTurn).expect("p0 end");
    state.players[1].electrons = 10;
    state
        .apply_action(
            1,
            TcgAction::PlayUnit {
                card_id: "elem_026_fe".to_string(),
                slot: 0,
            },
        )
        .expect("p1 play Fe");
    state.apply_action(1, TcgAction::EndTurn).expect("p1 end");

    // Player 0 casts H2O onto enemy Fe (primes H2O status), then attacks with Na!
    state.players[0].electrons = 10;
    state
        .apply_action(
            0,
            TcgAction::PlaySpell {
                card_id: "spell_h2o".to_string(),
                target_slot: Some(0),
                target_friendly: false,
            },
        )
        .expect("cast H2O on enemy Fe");

    let attack_out = state
        .apply_action(
            0,
            TcgAction::AttackUnit {
                attacker_slot: 0,
                defender_slot: 0,
            },
        )
        .expect("Na attacks H2O-soaked Fe");

    assert!(
        attack_out
            .reactions_triggered
            .iter()
            .any(|r| r.reaction_id == "rx_na_h2o"
                && r.balanced_equation == "2Na + 2H2O -> 2NaOH + H2"
                && r.bonus_damage > 0
                && r.h2_tokens_spawned == 1),
        "Expected Na + H2O reaction chain! Got {:?}",
        attack_out.reactions_triggered
    );

    // Spawned H2 gas token should occupy Player 0's slot 1
    assert!(
        state.players[0].board[1]
            .as_ref()
            .is_some_and(|u| u.symbol_or_formula == "H"),
        "Expected H2 token spawned onto board slot 1"
    );

    // Trigger Overcharge once gauge reaches 100
    state.players[0].overcharge = OVERCHARGE_MAX;
    let oc = state
        .apply_action(0, TcgAction::TriggerOvercharge)
        .expect("overcharge");
    assert_eq!(state.players[0].overcharge, 0);
    assert!(oc
        .events
        .iter()
        .any(|e| matches!(e, TcgEvent::OverchargeUnleashed { .. })));
}

#[test]
fn test_tcg_fusion_synthesis_on_board() {
    let deck = preset_decks()[2].card_ids.clone();
    let mut state =
        TcgMatchState::new(202, TcgMode::Standard, 7, "Forge A", deck.clone(), "Forge B", deck)
            .expect("match");

    state.players[0].electrons = 10;
    state.players[0].hand = vec![
        "elem_013_al".to_string(),
        "elem_026_fe".to_string(),
        "fusion_thermite_colossus".to_string(),
    ];

    state
        .apply_action(
            0,
            TcgAction::PlayUnit {
                card_id: "elem_013_al".to_string(),
                slot: 0,
            },
        )
        .expect("play Al");
    state
        .apply_action(
            0,
            TcgAction::PlayUnit {
                card_id: "elem_026_fe".to_string(),
                slot: 1,
            },
        )
        .expect("play Fe");

    state.players[0].electrons = 10;
    let fusion_out = state
        .apply_action(
            0,
            TcgAction::SynthesizeFusion {
                boss_card_id: "fusion_thermite_colossus".to_string(),
                material_slots: vec![0, 1],
                target_slot: 0,
            },
        )
        .expect("synthesize Thermite Colossus");

    assert!(fusion_out
        .events
        .iter()
        .any(|e| matches!(e, TcgEvent::FusionSynthesized { .. })));
    let boss = state.players[0].board[0].as_ref().expect("boss on slot 0");
    assert_eq!(boss.card_id, "fusion_thermite_colossus");
    assert!(!boss.summoning_sick, "Synthesized Fusion Boss has rush");
    assert!(state.players[0].board[1].is_none(), "Material slot 1 consumed");
}

#[test]
fn test_tcg_blitz_mode_and_15_floor_lab_tower() {
    let deck = preset_decks()[0].card_ids.clone();
    let mut blitz =
        TcgMatchState::new(303, TcgMode::Blitz, 99, "Blitz P0", deck.clone(), "Blitz P1", deck.clone())
            .expect("blitz");
    assert_eq!(blitz.players[0].electrons, 5);
    assert_eq!(blitz.players[0].max_electrons, 5);
    let p1_hand_before = blitz.players[1].hand.len();
    blitz.apply_action(0, TcgAction::EndTurn).expect("end turn");
    assert_eq!(blitz.players[1].hand.len(), p1_hand_before + 2, "Blitz draws 2/turn");
    assert_eq!(blitz.players[1].electrons, 6);

    // 15-floor Roguelike Lab Tower progression & 1-of-3 relic/card draft
    assert_eq!(tower_floors().len(), 15);
    assert!(tower_floor_boss(0).is_err());
    assert!(tower_floor_boss(16).is_err());

    let mut run = LabTowerRun::start(2026, deck).expect("start tower");
    for expected_floor in 1..=TOWER_MAX_FLOOR {
        assert_eq!(run.current_floor, expected_floor);
        let floor_match = run.start_floor_match("Challenger").expect("floor match");
        assert!(floor_match.players[1].hp >= 600);
        let draft = run.record_floor_victory().expect("record victory");
        if expected_floor < TOWER_MAX_FLOOR {
            let options = draft.expect("1-of-3 draft");
            assert_eq!(options.len(), 3);
            // Alternate picking relic 0, relic 1, card 2
            let choice = (expected_floor as usize) % 3;
            let next = run.pick_draft_option(choice).expect("pick draft");
            assert_eq!(next, expected_floor + 1);
        } else {
            assert!(draft.is_none());
            assert!(run.completed);
        }
    }
    assert_eq!(run.cleared_floors, 15);
    assert!(run.bonus_hp > 0);
}

#[test]
fn test_tcg_anti_cheat_rejections() {
    let deck = preset_decks()[0].card_ids.clone();
    let mut state =
        TcgMatchState::new(404, TcgMode::Ranked, 123, "A", deck.clone(), "B", deck).expect("match");

    // Wrong turn
    assert_eq!(
        state.apply_action(1, TcgAction::EndTurn),
        Err(TcgError::NotYourTurn(1))
    );

    // Invalid player index
    assert_eq!(
        state.apply_action(9, TcgAction::EndTurn),
        Err(TcgError::InvalidPlayer(9))
    );

    // Missing card in hand
    assert_eq!(
        state.apply_action(
            0,
            TcgAction::PlayUnit {
                card_id: "elem_092_u".to_string(),
                slot: 0
            }
        ),
        Err(TcgError::CardNotInHand("elem_092_u".to_string()))
    );

    // Insufficient electrons
    state.players[0].hand.push("elem_092_u".to_string());
    state.players[0].electrons = 1;
    assert!(matches!(
        state.apply_action(
            0,
            TcgAction::PlayUnit {
                card_id: "elem_092_u".to_string(),
                slot: 0
            }
        ),
        Err(TcgError::InsufficientElectrons { .. })
    ));

    // Invalid slot
    assert_eq!(
        state.apply_action(
            0,
            TcgAction::PlayUnit {
                card_id: "elem_092_u".to_string(),
                slot: 99
            }
        ),
        Err(TcgError::InvalidSlot(99))
    );

    // Summoning sickness prevents immediate attack
    state.players[0].electrons = 10;
    state
        .apply_action(
            0,
            TcgAction::PlayUnit {
                card_id: "elem_092_u".to_string(),
                slot: 0,
            },
        )
        .expect("summon U");
    assert_eq!(
        state.apply_action(0, TcgAction::AttackPlayer { attacker_slot: 0 }),
        Err(TcgError::UnitCannotAttack(0))
    );

    // Overcharge not full
    assert!(matches!(
        state.apply_action(0, TcgAction::TriggerOvercharge),
        Err(TcgError::OverchargeNotReady { .. })
    ));

    // Surrender ends match and blocks further actions
    let sur = state.apply_action(0, TcgAction::Surrender).expect("surrender");
    assert_eq!(sur.winner, Some(1));
    assert_eq!(
        state.apply_action(1, TcgAction::EndTurn),
        Err(TcgError::MatchEnded)
    );
}

// ============================================================================
// 5. TCG AI BOT (3 DIFFICULTIES) & MOBA A* PATHFINDING
// ============================================================================

#[test]
fn test_tcg_ai_all_three_difficulties_play_valid_actions() {
    let presets = preset_decks();
    for (idx, diff) in [
        AiDifficulty::Novice,
        AiDifficulty::Chemist,
        AiDifficulty::Professor,
    ]
    .into_iter()
    .enumerate()
    {
        let mut state = TcgMatchState::new(
            500 + idx as u64,
            TcgMode::Blitz,
            777 + idx as u64,
            "AI_0",
            presets[0].card_ids.clone(),
            "AI_1",
            presets[2].card_ids.clone(),
        )
        .expect("ai match");

        for step in 0..16 {
            if state.winner.is_some() {
                break;
            }
            let actor = state.active_player;
            let legal = enumerate_legal_actions(&state, actor);
            assert!(!legal.is_empty());
            let action = choose_tcg_ai_action(&state, actor, diff, 1000 + step);
            state
                .apply_action(actor, action)
                .expect("AI must always choose a legal action");
        }
    }
}

#[test]
fn test_moba_astar_pathfinding_around_obstacles() {
    let mut grid = NavGrid::new(20, 20);
    // Vertical wall at x=10 from y=0..15 with opening at y=16..19
    for y in 0..=15 {
        grid.set_blocked(GridPos::new(10, y), true);
    }

    let start = GridPos::new(2, 2);
    let goal = GridPos::new(18, 2);
    let path = find_path_astar(&grid, start, goal).expect("reachable path");

    assert_eq!(path.first().copied(), Some(start));
    assert_eq!(path.last().copied(), Some(goal));
    for pos in &path {
        assert!(grid.is_walkable(*pos), "Path stepped on blocked tile {pos:?}");
    }
    // Every consecutive step must be at most 1 cell away in x and y
    for win in path.windows(2) {
        assert!((win[0].x - win[1].x).abs() <= 1);
        assert!((win[0].y - win[1].y).abs() <= 1);
    }

    // Complete wall makes goal unreachable -> cleanly returns None
    for y in 16..20 {
        grid.set_blocked(GridPos::new(10, y), true);
    }
    assert!(find_path_astar(&grid, start, goal).is_none());
}

// ============================================================================
// 6. MOBA 2.5D SIMULATION, INTER-HERO REACTIONS & HERO FORGE VALIDATOR
// ============================================================================

#[test]
fn test_moba_simulation_3v3_5v5_items_and_inter_hero_reactions() {
    assert_eq!(moba_heroes_catalog().len(), 12);
    assert_eq!(moba_items_catalog().len(), 11);

    let mut m3 = MobaMatchState::new(
        MobaMode::ThreeVsThree,
        &["hero_na_brawler", "hero_fe_warden", "hero_cu_striker"],
        &["hero_cl_toxic", "hero_o_arsonist", "hero_ba_titan"],
    );
    assert_eq!(m3.heroes.len(), 6);
    m3.spawn_minion_wave();
    assert_eq!(m3.minions.len(), 12);

    let m5 = MobaMatchState::new(
        MobaMode::FiveVsFive,
        &["hero_na_brawler", "hero_fe_warden", "hero_cu_striker", "hero_al_vanguard", "hero_h_scout"],
        &["hero_cl_toxic", "hero_o_arsonist", "hero_ba_titan", "hero_c_mage", "hero_s_assassin"],
    );
    assert_eq!(m5.heroes.len(), 10);
    assert_eq!(m5.towers.len(), 8); // 2 Nexuses + 6 Lane towers

    // Armor & True Damage math
    let phys = compute_moba_damage(100.0, DamageKind::Physical, 100.0, 50.0, 0.0);
    assert!((phys - 50.0).abs() < 0.01);
    let true_d = compute_moba_damage(100.0, DamageKind::True, 500.0, 500.0, 0.0);
    assert!((true_d - 100.0).abs() < 0.01);
    assert!(circles_collide(Vec2::new(0.0, 0.0), 30.0, Vec2::new(40.0, 0.0), 20.0));
    assert!(!circles_collide(Vec2::new(0.0, 0.0), 10.0, Vec2::new(40.0, 0.0), 10.0));

    // Buy item updates stats
    let blue_na_id = m3.heroes[0].id.clone();
    m3.heroes[0].gold = 3000;
    m3.buy_item(&blue_na_id, "item_thermite_blade")
        .expect("buy thermite blade");
    assert!(m3.heroes[0].armor_pen_pct >= 0.25);

    // Position Na next to Red Cl hero primed with H2O -> projectile triggers Na + H2O reaction!
    m3.heroes[0].pos = Vec2::new(1000.0, 1000.0);
    m3.heroes[3].pos = Vec2::new(1060.0, 1000.0);
    m3.heroes[3].elemental_status = Some("H2O".to_string());
    let hp_before = m3.heroes[3].hp;

    m3.fire_projectile(ProjectileSpec {
        owner_id: blue_na_id,
        target_pos: Vec2::new(1200.0, 1000.0),
        speed: 900.0,
        range: 500.0,
        radius: 35.0,
        damage: 80.0,
        damage_kind: DamageKind::ChemicalMagic,
        chemical_tag: "Na".to_string(),
    })
    .expect("fire Na projectile");

    let reactions = m3.tick(0.1);
    assert!(
        reactions
            .iter()
            .any(|r| r.reaction_id == "rx_na_h2o" && r.bonus_damage > 0.0),
        "Expected MOBA inter-hero Na + H2O reaction! Got {reactions:?}"
    );
    assert!(m3.heroes[3].hp < hp_before);
}

#[test]
fn test_moba_collision_skill_range_reaction_calculators_and_4level_ai() {
    // 1. Batch circle & swept segment collision check
    let batch = evaluate_moba_collisions(&MobaCollisionBatchInput {
        sources: vec![MobaCollisionEntity {
            id: "proj_na".to_string(),
            team: "Blue".to_string(),
            pos: Vec2::new(500.0, 500.0),
            radius: 25.0,
            prev_pos: Some(Vec2::new(300.0, 500.0)),
        }],
        targets: vec![
            MobaCollisionEntity {
                id: "enemy_cl".to_string(),
                team: "Red".to_string(),
                pos: Vec2::new(400.0, 510.0),
                radius: 30.0,
                prev_pos: None,
            },
            MobaCollisionEntity {
                id: "ally_fe".to_string(),
                team: "Blue".to_string(),
                pos: Vec2::new(400.0, 500.0),
                radius: 30.0,
                prev_pos: None,
            },
        ],
        ignore_same_team: true,
    });
    assert_eq!(batch.hits.len(), 1);
    assert_eq!(batch.hits[0].target_id, "enemy_cl");

    // 2. Skill range + AoE cone/circle check
    let range_res = evaluate_moba_skill_range(&MobaSkillRangeInput {
        caster_pos: Vec2::new(100.0, 100.0),
        caster_team: "Blue".to_string(),
        aim_pos: Vec2::new(300.0, 100.0),
        shape: SkillShape::Circle,
        range: 400.0,
        radius_or_width: 120.0,
        cone_angle_deg: 60.0,
        base_damage: 150.0,
        damage_kind: DamageKind::ChemicalMagic,
        armor_pen_pct: 0.0,
        targets: vec![MobaSkillRangeTarget {
            id: "enemy_1".to_string(),
            team: "Red".to_string(),
            pos: Vec2::new(340.0, 100.0),
            radius: 30.0,
            armor: 30.0,
            magic_resist: 25.0,
            elemental_status: Some("H2O".to_string()),
        }],
    });
    assert!(range_res.in_range);
    assert_eq!(range_res.hit_targets.len(), 1);
    assert!(range_res.hit_targets[0].predicted_damage > 100.0);

    // 3. Inter-hero reaction calculator
    let rx = calculate_moba_reaction(&MobaReactionCalcInput {
        actor_element: "Na".to_string(),
        target_element_or_status: "H2O".to_string(),
        field_condition: None,
        caster_ap: 120.0,
    });
    assert!(rx.triggered);
    assert_eq!(rx.reaction_id.as_deref(), Some("rx_na_h2o"));
    assert!(rx.bonus_aoe_damage > 80.0);

    // 4. 4-Level AI Difficulty parsing & Master level selection
    assert_eq!(AiDifficulty::parse_str("easy").unwrap(), AiDifficulty::EASY);
    assert_eq!(AiDifficulty::parse_str("medium").unwrap(), AiDifficulty::MEDIUM);
    assert_eq!(AiDifficulty::parse_str("hard").unwrap(), AiDifficulty::HARD);
    assert_eq!(AiDifficulty::parse_str("master").unwrap(), AiDifficulty::MASTER);
    assert_eq!(AiDifficulty::Master.level(), 4);

    let deck = preset_decks()[0].card_ids.clone();
    let state = TcgMatchState::new(
        777,
        TcgMode::Standard,
        99,
        "Human",
        deck.clone(),
        "MasterBot",
        deck,
    )
    .expect("create match");
    let master_move = choose_tcg_ai_action(&state, 0, AiDifficulty::Master, 99);
    assert!(enumerate_legal_actions(&state, 0).contains(&master_move));
}

// ============================================================================
// 7. ECONOMY, BOOSTER 10-PACK PITY, SHOP, QUIZZES & FUZZY SEARCH (<5ms)
// ============================================================================

#[test]
fn test_economy_booster_pity_guarantee_and_catalogs() {
    assert_eq!(BoosterDropRates::STANDARD.total_bps(), 10_000);
    assert_eq!(BoosterDropRates::NONMETAL_REACTIONS.total_bps(), 10_000);
    assert_eq!(BoosterDropRates::QUANTUM_PREMIUM.total_bps(), 10_000);
    assert_eq!(
        BoosterDropRates::for_pack_id("pack_nonmetal_reactions"),
        BoosterDropRates::NONMETAL_REACTIONS
    );
    assert_eq!(
        BoosterDropRates::for_pack_id("pack_quantum_premium"),
        BoosterDropRates::QUANTUM_PREMIUM
    );

    // Nonmetal & Reactions themed pack opens 5 valid cards with its disclosed drop rates & pity
    let nm_pack = open_booster_pack(
        "pack_nonmetal_reactions",
        BoosterDropRates::NONMETAL_REACTIONS,
        LEGENDARY_PITY_THRESHOLD - 1,
        2026,
    );
    assert_eq!(nm_pack.cards.len(), 5);
    assert!(nm_pack.pity_triggered);
    assert!(nm_pack
        .rarities
        .iter()
        .any(|r| matches!(r, CardRarity::Legendary | CardRarity::MythicIsotope)));

    // Verify 10-pack Legendary Pity triggers deterministically when pity_counter == 9
    for seed in 1..=25u64 {
        let res = open_booster_pack(
            "pack_periodic_standard",
            BoosterDropRates::STANDARD,
            LEGENDARY_PITY_THRESHOLD - 1,
            seed,
        );
        assert_eq!(res.cards.len(), 5);
        assert!(res.pity_triggered);
        assert_eq!(res.new_pity_counter, 0);
        assert!(
            res.rarities
                .iter()
                .any(|r| matches!(r, CardRarity::Legendary | CardRarity::MythicIsotope)),
            "10th pack MUST guarantee >=1 Legendary/Mythic card (seed={seed})"
        );
    }

    // Shop catalog covers all 11 categories (Booster + 10 Cosmetics)
    let shop = shop_catalog();
    for cat in [
        ShopCategory::BoosterPack,
        ShopCategory::UiTheme,
        ShopCategory::InteractivePlaymat,
        ShopCategory::AnimatedCardBack,
        ShopCategory::MobaSkin,
        ShopCategory::RecallKillFx,
        ShopCategory::LivingAvatarFrame,
        ShopCategory::Title,
        ShopCategory::Banner,
        ShopCategory::Emote,
        ShopCategory::AudioPack,
    ] {
        assert!(
            shop.iter().any(|item| item.category == cat),
            "Shop missing category {cat:?}"
        );
    }

    // Shop includes all 4 booster packs and all 5 paid UI themes (matching frontend themeRegistry)
    assert!(shop.iter().any(|i| i.id == "pack_nonmetal_reactions"));
    assert!(shop.iter().any(|i| i.id == "theme_cryo_crystal"));
    assert!(shop.iter().any(|i| i.id == "theme_oled_minimal"));

    // Living Avatar Frames include Dragon Spine, Electron Orbit, Black Hole
    assert!(shop.iter().any(|i| i.id == "frame_dragon_spine"));
    assert!(shop.iter().any(|i| i.id == "frame_electron_orbit"));
    assert!(shop.iter().any(|i| i.id == "frame_black_hole"));

    // Dex milestones sum to 118 elements
    let milestones = periodic_dex_milestones();
    assert_eq!(milestones.len(), 10);
    let total_elems: usize = milestones.iter().map(|m| m.required_count).sum();
    assert_eq!(total_elems, 118);

    // Quests, Check-in 7/30, Lucky Spin, Rank Tiers, Flash Lab Quiz >= 40
    assert!(quest_templates().len() >= 8);
    assert_eq!(checkin_7_day_table().len(), 7);
    assert_eq!(checkin_30_day_table().len(), 30);
    let wheel_sum: u32 = daily_lucky_spin_wheel().iter().map(|s| s.weight).sum();
    assert_eq!(wheel_sum, 1000);
    let spin = roll_daily_lucky_spin(2026);
    assert!(!spin.id.is_empty());

    assert_eq!(rank_tiers().len(), 8);
    assert_eq!(rank_for_elo(0).tier, RankTier::Bronze);
    assert_eq!(rank_for_elo(2650).tier, RankTier::LegendaryIsotope);

    let bank = flash_lab_quiz_bank();
    assert!(bank.len() >= 40, "Expected >= 40 quiz questions, got {}", bank.len());
    for q in bank {
        assert!(q.correct_index < 4);
    }
    assert_eq!(sample_flash_lab_session(77, 10).len(), 10);
}

#[test]
fn test_deterministic_rng_reproducibility_and_fuzzy_search_speed() {
    let mut r1 = DeterministicRng::from_seed(0xC0FFEE);
    let mut r2 = DeterministicRng::from_seed(0xC0FFEE);
    for _ in 0..64 {
        assert_eq!(r1.next_u64(), r2.next_u64());
    }

    // Diacritic-insensitive Vietnamese & formula fuzzy search across all 3 domains
    let indexed = warm_search_index();
    assert!(indexed >= 510, "Expected >=510 indexed docs, got {indexed}");

    let t0 = Instant::now();
    let hits_natri = fuzzy_search("natri", None, 15);
    let hits_thermite = fuzzy_search("nhiet nhom", Some(SearchDomain::Reaction), 10);
    let hits_typo = fuzzy_search("uraniu", Some(SearchDomain::Element), 5);
    let hits_card = fuzzy_search("H2SO4", Some(SearchDomain::Card), 10);
    let per_query_ms = (t0.elapsed().as_secs_f64() * 1000.0) / 4.0;

    assert!(hits_natri.iter().any(|h| h.domain == SearchDomain::Element && h.id == "Z11"));
    assert!(hits_thermite.iter().any(|h| h.id == "rx_thermite_fe2o3"));
    assert!(hits_typo.iter().any(|h| h.id == "Z92"));
    assert!(hits_card.iter().any(|h| h.id == "spell_h2so4"));
    assert!(
        per_query_ms < 5.0,
        "Average fuzzy search took {per_query_ms:.2}ms (exceeds 5ms budget)"
    );
}

#[test]
fn test_tcg_trap_interception_tribe_synergy_and_serde_roundtrip() {
    let deck = preset_decks()[3].card_ids.clone();
    let mut state = TcgMatchState::new(
        606,
        TcgMode::Standard,
        2026,
        "Noble P0",
        deck.clone(),
        "Noble P1",
        deck,
    )
    .expect("match");

    // Deploy 2 Noble Gas units on P0 board -> triggers 2-piece Noble Gas synergy
    state.players[0].electrons = 10;
    state.players[0].hand = vec![
        "elem_002_he".to_string(),
        "elem_018_ar".to_string(),
        "trap_precipitation".to_string(),
    ];
    state
        .apply_action(
            0,
            TcgAction::PlayUnit {
                card_id: "elem_002_he".to_string(),
                slot: 0,
            },
        )
        .expect("He");
    state
        .apply_action(
            0,
            TcgAction::PlayUnit {
                card_id: "elem_018_ar".to_string(),
                slot: 1,
            },
        )
        .expect("Ar");
    assert!(state.players[0]
        .active_synergies()
        .iter()
        .any(|s| s.family == ElementFamily::NobleGas && s.threshold == 2));

    // Set Precipitation Trap on P0, then end turn
    state
        .apply_action(
            0,
            TcgAction::PlayFieldOrTrap {
                card_id: "trap_precipitation".to_string(),
            },
        )
        .expect("set trap");
    state.apply_action(0, TcgAction::EndTurn).expect("p0 end");

    // P1 summons a unit, waits a turn, then attacks P0 -> Precipitation Trap negates & stuns!
    state.players[1].electrons = 10;
    state.players[1].hand = vec!["elem_011_na".to_string()];
    state
        .apply_action(
            1,
            TcgAction::PlayUnit {
                card_id: "elem_011_na".to_string(),
                slot: 0,
            },
        )
        .expect("p1 Na");
    state.apply_action(1, TcgAction::EndTurn).expect("p1 end");
    state.apply_action(0, TcgAction::EndTurn).expect("p0 end 2");

    let trap_out = state
        .apply_action(
            1,
            TcgAction::AttackUnit {
                attacker_slot: 0,
                defender_slot: 0,
            },
        )
        .expect("attack into trap");
    assert!(trap_out
        .events
        .iter()
        .any(|e| matches!(e, TcgEvent::TrapTriggered { negated: true, .. })));
    let p1_unit = state.players[1].board[0].as_ref().expect("Na still alive");
    assert!(p1_unit.stunned_turns >= 2, "Precipitation trap must stun attacker");

    // Verify full JSON serde round-trip for client-server & WASM interop
    let json = serde_json::to_string(&state).expect("serialize match");
    let decoded: TcgMatchState = serde_json::from_str(&json).expect("deserialize match");
    assert_eq!(state, decoded);
}

#[test]
fn test_moba_nexus_victory_and_serde_roundtrip() {
    let mut match_state = MobaMatchState::new(
        MobaMode::ThreeVsThree,
        &["hero_na_brawler", "hero_fe_warden", "hero_cu_striker"],
        &["hero_cl_toxic", "hero_o_arsonist", "hero_ba_titan"],
    );
    // Destroy Red Nexus -> Blue wins on next tick
    for tower in &mut match_state.towers {
        if tower.is_nexus && tower.team == Team::Red {
            tower.hp = 0.0;
        }
    }
    match_state.tick(0.05);
    assert_eq!(match_state.winner, Some(Team::Blue));

    let json = serde_json::to_string(&match_state).expect("serialize moba");
    let decoded: MobaMatchState = serde_json::from_str(&json).expect("deserialize moba");
    assert_eq!(match_state.winner, decoded.winner);
    assert_eq!(match_state.heroes.len(), decoded.heroes.len());
}
