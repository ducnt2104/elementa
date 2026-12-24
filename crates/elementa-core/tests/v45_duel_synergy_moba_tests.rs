use elementa_core::ai::AiDifficulty;
use elementa_core::cards::{card_catalog, CardKind};
use elementa_core::duel::{
    choose_duel_ai_action, duel_card_profile, duel_starter_decks, ActionHighlightColor, DuelAction,
    DuelError, DuelEvent, DuelMode, DuelPhase, DuelState, MonsterPosition, SpellSpeed,
};
use elementa_core::moba::{
    branching_items_catalog, hero_xp_for_level, DamageKind, JungleBuffKind, MobaMatchState,
    MobaMode, SummonerSpell, Team, TowerAggroState, Vec2, MAX_HERO_LEVEL,
    MINION_WAVE_INTERVAL_SECS,
};
use elementa_core::synergy::{
    card_unlocks_hero, compile_card_to_moba_skill, hero_unique_kits, list_compatible_skill_cards,
    mastery_level_for_xp, mastery_rewards_table, mastery_xp_required, skill_blueprints_catalog,
    unlocked_heroes_from_cards, validate_saved_loadouts, validate_skill_loadout,
    CompiledSkillLoadout, HeroSavedLoadouts, SkillForgeError, SkillPrimitive, SkillSlot,
    MASTERY_MAX_LEVEL, MAX_SAVED_LOADOUTS_PER_HERO,
};
use std::collections::HashSet;

fn make_standard_duel(auto_skip: bool) -> DuelState {
    let starters = duel_starter_decks();
    DuelState::new(
        1,
        DuelMode::Standard,
        2026,
        auto_skip,
        "Duelist A",
        starters[0].main_deck.clone(),
        starters[0].extra_deck.clone(),
        "Duelist B",
        starters[1].main_deck.clone(),
        starters[1].extra_deck.clone(),
    )
    .expect("create standard duel")
}

// ============================================================================
// 1. YU-GI-OH! DUEL ENGINE: MODES, 6 PHASES, TURN 1 RULE, AUTO-SKIP
// ============================================================================

#[test]
fn test_duel_standard_speed_duel_6_phases_and_turn1_rules() {
    let starters = duel_starter_decks();
    assert_eq!(starters[0].main_deck.len(), 40);
    assert_eq!(starters[0].extra_deck.len(), 10);
    assert_eq!(starters[2].main_deck.len(), 20);

    // SpeedDuel: 4000 LP, 3 monster zones, 3 ST zones, 4 starting cards
    let speed = DuelState::new(
        2,
        DuelMode::SpeedDuel,
        42,
        false,
        "Speed A",
        starters[2].main_deck.clone(),
        starters[2].extra_deck.clone(),
        "Speed B",
        starters[2].main_deck.clone(),
        starters[2].extra_deck.clone(),
    )
    .expect("speed duel");
    assert_eq!(speed.players[0].lp, 4000);
    assert_eq!(speed.players[0].monster_zones.len(), 3);
    assert_eq!(speed.players[0].spell_trap_zones.len(), 3);
    assert_eq!(speed.players[0].hand.len(), 4);

    // Standard: 8000 LP, 5 zones, Turn 1 skips Draw AND skips BattlePhase!
    let mut state = make_standard_duel(false);
    assert_eq!(state.players[0].lp, 8000);
    assert_eq!(state.players[0].monster_zones.len(), 5);
    assert_eq!(state.phase, DuelPhase::DrawPhase);
    let hand_before = state.players[0].hand.len();

    // DrawPhase -> StandbyPhase (Turn 1 draw skipped!)
    let out1 = state
        .apply_action(0, DuelAction::AdvancePhase)
        .expect("draw->standby");
    assert_eq!(state.phase, DuelPhase::StandbyPhase);
    assert_eq!(state.players[0].hand.len(), hand_before);
    assert!(out1
        .events
        .iter()
        .any(|e| matches!(e, DuelEvent::Turn1DrawSkipped { player: 0 })));

    // StandbyPhase -> MainPhase1
    state
        .apply_action(0, DuelAction::AdvancePhase)
        .expect("standby->main1");
    assert_eq!(state.phase, DuelPhase::MainPhase1);

    // Attempting to attack on Turn 1 must fail with Turn1NoBattlePhase
    assert_eq!(
        state.apply_action(
            0,
            DuelAction::DeclareAttack {
                attacker_zone: 0,
                target_zone: None
            }
        ),
        Err(DuelError::Turn1NoBattlePhase)
    );

    // Advancing out of MainPhase1 on Turn 1 skips BattlePhase straight to EndPhase!
    state
        .apply_action(0, DuelAction::AdvancePhase)
        .expect("turn1 main1->end");
    assert_eq!(state.phase, DuelPhase::EndPhase);

    // EndPhase -> Turn 2 DrawPhase (Player 1)
    state
        .apply_action(0, DuelAction::AdvancePhase)
        .expect("end->turn2");
    assert_eq!(state.turn, 2);
    assert_eq!(state.active_player, 1);
    assert_eq!(state.phase, DuelPhase::DrawPhase);

    // Turn 2 Draw DOES draw 1 card and CAN enter BattlePhase -> MainPhase2 -> EndPhase
    let p1_hand = state.players[1].hand.len();
    state
        .apply_action(1, DuelAction::AdvancePhase)
        .expect("t2 draw");
    assert_eq!(state.players[1].hand.len(), p1_hand + 1);
    state
        .apply_action(1, DuelAction::AdvancePhase)
        .expect("t2 standby->main1");
    assert_eq!(state.phase, DuelPhase::MainPhase1);
    state
        .apply_action(1, DuelAction::AdvancePhase)
        .expect("t2 main1->battle");
    assert_eq!(state.phase, DuelPhase::BattlePhase);
    state
        .apply_action(1, DuelAction::AdvancePhase)
        .expect("t2 battle->main2");
    assert_eq!(state.phase, DuelPhase::MainPhase2);
    state
        .apply_action(1, DuelAction::AdvancePhase)
        .expect("t2 main2->end");
    assert_eq!(state.phase, DuelPhase::EndPhase);

    // Auto-skip toggle fast-forwards directly into MainPhase1 on start
    let auto_state = make_standard_duel(true);
    assert_eq!(auto_state.phase, DuelPhase::MainPhase1);
}

// ============================================================================
// 2. TRIBUTE SUMMON (1 & 2), POSITION CHANGE, EXTRA DECK (FUSION/SYNCHRO/XYZ)
// ============================================================================

#[test]
fn test_duel_tribute_1_and_2_fusion_synchro_and_xyz_detach() {
    let mut state = make_standard_duel(true);

    // Verify star levels & tribute requirements
    let na_prof = duel_card_profile("elem_011_na").expect("Na");
    let ag_prof = duel_card_profile("elem_047_ag").expect("Ag");
    let u_prof = duel_card_profile("elem_092_u").expect("U");
    assert!(na_prof.stars <= 4);
    assert!((5..=6).contains(&ag_prof.stars));
    assert!(u_prof.stars >= 7);

    // Test 1-Tribute Summon (Stars 5-6: Ag) & reject missing tribute
    state.players[0].hand = vec![
        "elem_011_na".into(),
        "elem_047_ag".into(),
        "elem_092_u".into(),
    ];
    // Attempting to summon Ag (Star 5) with 0 tributes must fail
    assert!(matches!(
        state.apply_action(
            0,
            DuelAction::NormalSummonOrSet {
                card_id: "elem_047_ag".into(),
                zone: 0,
                face_down_defense: false,
                tribute_zones: vec![],
            }
        ),
        Err(DuelError::InvalidTributeCount { required: 1, provided: 0, .. })
    ));

    // Summon Na (0 tributes), then reject 2nd normal summon same turn
    state
        .apply_action(
            0,
            DuelAction::NormalSummonOrSet {
                card_id: "elem_011_na".into(),
                zone: 0,
                face_down_defense: false,
                tribute_zones: vec![],
            },
        )
        .expect("summon Na");
    assert_eq!(
        state.apply_action(
            0,
            DuelAction::NormalSummonOrSet {
                card_id: "elem_047_ag".into(),
                zone: 0,
                face_down_defense: false,
                tribute_zones: vec![0],
            }
        ),
        Err(DuelError::NormalSummonAlreadyUsed)
    );
    // Position change forbidden on turn summoned
    assert_eq!(
        state.apply_action(0, DuelAction::ChangePosition { zone: 0 }),
        Err(DuelError::PositionChangeForbidden)
    );

    // Pass to Turn 3 -> 1-Tribute summon Ag using Na
    state.apply_action(0, DuelAction::AdvancePhase).expect("end t1");
    state.apply_action(0, DuelAction::AdvancePhase).expect("to t2");
    state.apply_action(1, DuelAction::AdvancePhase).expect("end t2");
    state.apply_action(1, DuelAction::AdvancePhase).expect("to t3");
    assert_eq!(state.active_player, 0);

    // Change Na position on Turn 3 works ONCE, then blocked 2nd time same turn
    state
        .apply_action(0, DuelAction::ChangePosition { zone: 0 })
        .expect("change Na to DEF");
    assert_eq!(
        state.players[0].monster_zones[0].as_ref().map(|m| m.position),
        Some(MonsterPosition::FaceUpDefense)
    );
    assert_eq!(
        state.apply_action(0, DuelAction::ChangePosition { zone: 0 }),
        Err(DuelError::PositionChangeForbidden)
    );

    // 1-Tribute summon Ag using zone 0
    state
        .apply_action(
            0,
            DuelAction::NormalSummonOrSet {
                card_id: "elem_047_ag".into(),
                zone: 0,
                face_down_defense: false,
                tribute_zones: vec![0],
            },
        )
        .expect("1-tribute Ag");
    assert!(state.players[0].graveyard.contains(&"elem_011_na".to_string()));

    // Test 2-Tribute Summon (Stars 7-12: Uranium U-92) on Turn 5
    state.players[0].normal_summon_used = false;
    state.players[0].hand.push("elem_017_cl".into());
    state
        .apply_action(
            0,
            DuelAction::NormalSummonOrSet {
                card_id: "elem_017_cl".into(),
                zone: 1,
                face_down_defense: false,
                tribute_zones: vec![],
            },
        )
        .expect("summon Cl");
    state.players[0].normal_summon_used = false;
    state
        .apply_action(
            0,
            DuelAction::NormalSummonOrSet {
                card_id: "elem_092_u".into(),
                zone: 0,
                face_down_defense: false,
                tribute_zones: vec![0, 1],
            },
        )
        .expect("2-tribute Uranium");
    assert_eq!(
        state.players[0].monster_zones[0].as_ref().map(|m| m.card_id.as_str()),
        Some("elem_092_u")
    );

    // ==================== FUSION SUMMON (2H + O -> H2O Spirit) ====================
    state.players[0].hand = vec![
        "spell_chemical_synthesis".into(),
        "elem_001_h".into(),
        "elem_008_o".into(),
    ];
    state
        .apply_action(
            0,
            DuelAction::FusionSummon {
                extra_card_id: "fusion_h2o_spirit".into(),
                synthesis_spell_id: "spell_chemical_synthesis".into(),
                field_material_zones: vec![],
                hand_material_ids: vec!["elem_001_h".into(), "elem_008_o".into()],
                target_zone: 1,
            },
        )
        .expect("fusion H2O Spirit");
    assert_eq!(
        state.players[0].monster_zones[1].as_ref().map(|m| m.card_id.as_str()),
        Some("fusion_h2o_spirit")
    );

    // ==================== SYNCHRO SUMMON (Tuner H Star 2 + Non-Tuner Na Star 4 = Star 6 V2O5) ====================
    let h_stars = duel_card_profile("elem_001_h").expect("H").stars;
    let na_stars = duel_card_profile("elem_011_na").expect("Na").stars;
    assert_eq!(h_stars + na_stars, 6, "H Tuner + Na must sum to Level 6");
    state.players[0].normal_summon_used = false;
    state.players[0].hand = vec!["elem_001_h".into(), "elem_011_na".into()];
    state
        .apply_action(
            0,
            DuelAction::NormalSummonOrSet {
                card_id: "elem_001_h".into(),
                zone: 2,
                face_down_defense: false,
                tribute_zones: vec![],
            },
        )
        .expect("summon Tuner H (Star 2)");
    state.players[0].normal_summon_used = false;
    state
        .apply_action(
            0,
            DuelAction::NormalSummonOrSet {
                card_id: "elem_011_na".into(),
                zone: 3,
                face_down_defense: false,
                tribute_zones: vec![],
            },
        )
        .expect("summon Non-Tuner Na (Star 4)");

    // Wrong star sum (2 + 4 = 6 != 5) must fail cleanly
    assert!(matches!(
        state.apply_action(
            0,
            DuelAction::SynchroSummon {
                extra_card_id: "synchro_haber_catalyst".into(),
                tuner_zone: 2,
                non_tuner_zones: vec![3],
                target_zone: 2,
            }
        ),
        Err(DuelError::SynchroRequirementFailed(_))
    ));

    // Exact star sum (2 + 4 = 6 -> synchro_contact_v2o5) succeeds!
    state
        .apply_action(
            0,
            DuelAction::SynchroSummon {
                extra_card_id: "synchro_contact_v2o5".into(),
                tuner_zone: 2,
                non_tuner_zones: vec![3],
                target_zone: 2,
            },
        )
        .expect("synchro V2O5");
    assert_eq!(
        state.players[0].monster_zones[2].as_ref().map(|m| m.card_id.as_str()),
        Some("synchro_contact_v2o5")
    );

    // ==================== XYZ SUMMON (2x Star 4 -> Rank 4 EDTA + Overlay Detach) ====================
    state.players[0].normal_summon_used = false;
    state.players[0].hand = vec!["elem_026_fe".into(), "elem_013_al".into()];
    state
        .apply_action(
            0,
            DuelAction::NormalSummonOrSet {
                card_id: "elem_026_fe".into(),
                zone: 3,
                face_down_defense: false,
                tribute_zones: vec![],
            },
        )
        .expect("summon Fe Star 4");
    state.players[0].normal_summon_used = false;
    state
        .apply_action(
            0,
            DuelAction::NormalSummonOrSet {
                card_id: "elem_013_al".into(),
                zone: 4,
                face_down_defense: false,
                tribute_zones: vec![],
            },
        )
        .expect("summon Al Star 4");

    state
        .apply_action(
            0,
            DuelAction::XyzSummon {
                extra_card_id: "xyz_chelate_edta".into(),
                material_zones: vec![3, 4],
                target_zone: 3,
            },
        )
        .expect("xyz overlay EDTA");

    let xyz_mon = state.players[0].monster_zones[3].as_ref().expect("xyz mon");
    assert_eq!(xyz_mon.overlay_units.len(), 2, "2 monsters attached as overlay units");

    // Place an enemy monster and detach 1 Xyz overlay unit to destroy it!
    state.players[1].monster_zones[0] = state.players[0].monster_zones[0].clone();
    let detach_out = state
        .apply_action(
            0,
            DuelAction::ActivateXyzEffect {
                zone: 3,
                target_zone: Some(0),
            },
        )
        .expect("detach xyz");
    assert!(detach_out
        .events
        .iter()
        .any(|e| matches!(e, DuelEvent::XyzMaterialDetached { .. })));
    assert_eq!(
        state.players[0].monster_zones[3]
            .as_ref()
            .map(|m| m.overlay_units.len()),
        Some(1)
    );
    // Resolve Chain -> enemy monster destroyed!
    let res = state.apply_action(1, DuelAction::PassChain).expect("resolve xyz");
    assert_eq!(res.chain_resolutions.len(), 1);
    assert!(state.players[1].monster_zones[0].is_none());
}

// ============================================================================
// 3. SAME-TURN SET RULE & LIFO CHAIN RESOLVER (CL1 SS1 -> CL2 SS2 -> CL3 SS3)
// ============================================================================

#[test]
fn test_duel_same_turn_set_rule_spell_speed_ss3_and_lifo_chain_3_2_1() {
    let mut state = make_standard_duel(true);

    // P0 sets Counter Trap (SS3) on Turn 1 -> cannot activate same turn!
    state.players[0].hand = vec![
        "counter_le_chatelier_veto".into(),
        "spell_hcl".into(),
        "spell_h2o".into(),
    ];
    state
        .apply_action(
            0,
            DuelAction::SetSpellTrap {
                card_id: "counter_le_chatelier_veto".into(),
                zone: 0,
            },
        )
        .expect("P0 set SS3 trap");
    assert_eq!(
        state.apply_action(
            0,
            DuelAction::ActivateSetSpellTrap {
                zone: 0,
                target_player: None,
                target_zone: None,
            }
        ),
        Err(DuelError::SameTurnSetRestriction)
    );

    // Advance to Turn 2 -> P1 sets Normal Trap (SS2) -> advance to Turn 3 so BOTH set traps are armed
    state.apply_action(0, DuelAction::AdvancePhase).expect("p0 end");
    state.apply_action(0, DuelAction::AdvancePhase).expect("to t2");
    state.players[1].hand = vec!["trap_precipitation".into(), "spell_h2o".into()];
    state
        .apply_action(
            1,
            DuelAction::SetSpellTrap {
                card_id: "trap_precipitation".into(),
                zone: 0,
            },
        )
        .expect("P1 set SS2 trap");
    state
        .apply_action(
            1,
            DuelAction::SetSpellTrap {
                card_id: "spell_h2o".into(),
                zone: 1,
            },
        )
        .expect("P1 set QuickPlay SS2");

    // Advance to Turn 3 (P0 active)
    state.apply_action(1, DuelAction::AdvancePhase).expect("p1 end");
    state.apply_action(1, DuelAction::AdvancePhase).expect("to t3");
    assert_eq!(state.active_player, 0);
    assert_eq!(state.turn, 3);

    // Smart Chain check: before Chain starts, legal chain responses empty
    assert!(state.compute_legal_chain_responses(1).is_empty());

    let p1_lp_start = state.players[1].lp;

    // CL1: P0 activates Normal Spell HCl (SS1 -> Burn 400 LP)
    state
        .apply_action(
            0,
            DuelAction::ActivateSpellFromHand {
                card_id: "spell_hcl".into(),
                target_player: Some(1),
                target_zone: None,
            },
        )
        .expect("CL1 HCl SS1");
    assert_eq!(state.chain_stack.len(), 1);
    assert_eq!(state.chain_priority_player, Some(1));
    assert!(!state.compute_legal_chain_responses(1).is_empty());

    // CL2: P1 chains Set QuickPlay H2O (SS2 -> Burn 200 LP to P0)
    state
        .apply_action(
            1,
            DuelAction::ActivateSetSpellTrap {
                zone: 1,
                target_player: Some(0),
                target_zone: None,
            },
        )
        .expect("CL2 H2O SS2");
    assert_eq!(state.chain_stack.len(), 2);
    assert_eq!(state.chain_priority_player, Some(0));

    // CL3: P0 chains Set Counter Trap Le Chatelier Veto (SS3 -> Negates CL2 + 400 burn!)
    state
        .apply_action(
            0,
            DuelAction::ActivateSetSpellTrap {
                zone: 0,
                target_player: None,
                target_zone: None,
            },
        )
        .expect("CL3 Counter Trap SS3");
    assert_eq!(state.chain_stack.len(), 3);
    assert_eq!(state.chain_priority_player, Some(1));

    // Official SS3 Rule: P1 CANNOT chain SS2 Normal Trap (zone 0) onto SS3 Counter Trap!
    assert_eq!(
        state.apply_action(
            1,
            DuelAction::ActivateSetSpellTrap {
                zone: 0,
                target_player: Some(0),
                target_zone: None,
            }
        ),
        Err(DuelError::InsufficientSpellSpeed {
            attempted: SpellSpeed::SS2,
            required: SpellSpeed::SS3,
        })
    );
    // Smart Chain UX reflects that P1 has 0 legal responses to SS3!
    assert!(state.compute_legal_chain_responses(1).is_empty());

    // P1 passes -> Chain resolves in STRICT LIFO ORDER: CL3 -> CL2 (negated!) -> CL1!
    let resolved = state.apply_action(1, DuelAction::PassChain).expect("resolve LIFO");
    let order: Vec<u8> = resolved
        .chain_resolutions
        .iter()
        .map(|r| r.link_number)
        .collect();
    assert_eq!(order, vec![3, 2, 1], "Chain MUST resolve strictly LIFO 3 -> 2 -> 1!");
    assert_eq!(resolved.chain_resolutions[0].negated_target_link, Some(2));
    assert!(resolved.chain_resolutions[1].negated, "CL2 must be negated by CL3!");
    assert!(!resolved.chain_resolutions[2].negated, "CL1 must still resolve!");

    // P0 took 0 burn (CL2 negated), P1 took 400 (CL3 burn) + 400 (CL1 HCl burn) = 800 LP!
    assert_eq!(state.players[0].lp, 8000);
    assert_eq!(state.players[1].lp, p1_lp_start - 800);
}

// ============================================================================
// 4. BATTLE STEP, FLIP, PIERCING, REFLECTION, DIRECT ATTACK & CHEMISTRY CLASH
// ============================================================================

#[test]
fn test_duel_battle_atk_def_flip_piercing_direct_and_chemistry_clash() {
    let mut state = make_standard_duel(false);
    // Advance to Turn 2 Main1 (P1 sets FaceDown Flip monster Ag), then Turn 3 BattlePhase (P0)
    state.phase = DuelPhase::MainPhase1;
    state.turn = 2;
    state.active_player = 1;
    state.players[1].hand = vec!["elem_002_he".into(), "elem_011_na".into()];
    // P1 sets He (Flip monster: Heal +600 LP) Face-Down Defense in zone 0
    state
        .apply_action(
            1,
            DuelAction::NormalSummonOrSet {
                card_id: "elem_002_he".into(),
                zone: 0,
                face_down_defense: true,
                tribute_zones: vec![],
            },
        )
        .expect("P1 set Flip He");

    // Switch to Turn 3 P0 Main1
    state.turn = 3;
    state.active_player = 0;
    state.phase = DuelPhase::MainPhase1;
    state.players[0].normal_summon_used = false;
    state.players[0].hand = vec!["elem_013_al".into()]; // Al has piercing = true!
    state
        .apply_action(
            0,
            DuelAction::NormalSummonOrSet {
                card_id: "elem_013_al".into(),
                zone: 0,
                face_down_defense: false,
                tribute_zones: vec![],
            },
        )
        .expect("P0 summon Piercing Al");
    // Boost Al ATK so ATK > He DEF
    state.players[0].monster_zones[0].as_mut().expect("Al").atk_mod = 1500;
    state.phase = DuelPhase::BattlePhase;

    // Direct Attack MUST be blocked while opponent has a monster
    assert_eq!(
        state.apply_action(
            0,
            DuelAction::DeclareAttack {
                attacker_zone: 0,
                target_zone: None
            }
        ),
        Err(DuelError::DirectAttackBlocked)
    );

    // Al (piercing) attacks Face-Down He -> flips He (triggers Heal +600 LP), destroys He, deals piercing LP!
    let battle_out = state
        .apply_action(
            0,
            DuelAction::DeclareAttack {
                attacker_zone: 0,
                target_zone: Some(0),
            },
        )
        .expect("Al attacks FaceDown He");
    assert!(battle_out
        .events
        .iter()
        .any(|e| matches!(e, DuelEvent::FlipEffectTriggered { card_id, .. } if card_id == "elem_002_he")));
    assert!(battle_out
        .events
        .iter()
        .any(|e| matches!(e, DuelEvent::BattleDamage { piercing: true, .. })));
    assert!(state.players[1].monster_zones[0].is_none());

    // Now test Chemistry Clash: P0 Na attacks P1 H2O Spirit -> triggers 2Na + 2H2O -> 2NaOH + H2!
    state.players[0].hand = vec!["elem_011_na".into()];
    state.players[0].normal_summon_used = false;
    state.phase = DuelPhase::MainPhase1;
    state
        .apply_action(
            0,
            DuelAction::NormalSummonOrSet {
                card_id: "elem_011_na".into(),
                zone: 1,
                face_down_defense: false,
                tribute_zones: vec![],
            },
        )
        .expect("P0 summon Na");
    // Place H2O Spirit on P1 zone 0 in FaceUpDefense with high DEF to also verify reflection/clash
    let h2o_prof = duel_card_profile("fusion_h2o_spirit").expect("h2o");
    state.players[1].monster_zones[0] = Some(elementa_core::duel::DuelMonster {
        instance_id: 999,
        card_id: h2o_prof.card_id,
        name_vi: h2o_prof.name_vi,
        symbol_or_formula: h2o_prof.symbol_or_formula,
        subtype: h2o_prof.subtype,
        stars: h2o_prof.stars,
        base_atk: h2o_prof.atk,
        base_def: 3500, // High DEF so Na (ATK < DEF) also takes reflected damage!
        atk_mod: 0,
        def_mod: 0,
        family: h2o_prof.family,
        chemical_tag: h2o_prof.chemical_tag,
        position: MonsterPosition::FaceUpDefense,
        piercing: false,
        summoned_turn: 2,
        position_changed_this_turn: false,
        attacked_this_turn: false,
        flip_triggered: true,
        stunned_turns: 0,
        overlay_units: vec![],
    });
    state.phase = DuelPhase::BattlePhase;

    let clash_out = state
        .apply_action(
            0,
            DuelAction::DeclareAttack {
                attacker_zone: 1,
                target_zone: Some(0),
            },
        )
        .expect("Na clashes H2O Spirit");
    assert!(
        clash_out
            .chemistry_clashes
            .iter()
            .any(|c| c.reaction_id == "rx_na_h2o"
                && c.balanced_equation == "2Na + 2H2O -> 2NaOH + H2"),
        "Expected Na + H2O Chemistry Clash! Got {:?}",
        clash_out.chemistry_clashes
    );
    assert!(clash_out
        .events
        .iter()
        .any(|e| matches!(e, DuelEvent::BattleDamage { reflected: true, .. })));
}

#[test]
fn test_duel_legal_action_highlights_and_3_difficulty_ai_bot() {
    for (idx, diff) in [
        AiDifficulty::Novice,
        AiDifficulty::Chemist,
        AiDifficulty::Professor,
    ]
    .into_iter()
    .enumerate()
    {
        let mut state = make_standard_duel(true);
        // Verify legal action highlight colors appear on Turn 1 Main1
        let hints = state.compute_legal_actions(0);
        assert!(hints
            .iter()
            .any(|h| h.highlight == ActionHighlightColor::SummonBlue));

        for step in 0..24 {
            if state.winner.is_some() {
                break;
            }
            let actor = state.chain_priority_player.unwrap_or(state.active_player);
            let action = choose_duel_ai_action(&state, actor, diff, 500 + (idx as u64) * 99 + step);
            state
                .apply_action(actor, action)
                .expect("Yu-Gi-Oh! AI bot must always choose a legal action");
        }
    }
}

// ============================================================================
// 5. CROSS-MODE SYNERGY VAULT, SKILL FORGE BALANCE GUARD & UNIQUE KIT TEST
// ============================================================================

#[test]
fn test_cross_mode_unified_vault_and_shared_mastery_lv1_to_10() {
    // Obtaining Element cards auto-unlocks matching MOBA Heroes!
    assert_eq!(
        card_unlocks_hero("elem_011_na").as_deref(),
        Some("hero_na_brawler")
    );
    assert_eq!(
        card_unlocks_hero("elem_026_fe").as_deref(),
        Some("hero_fe_warden")
    );
    assert_eq!(
        card_unlocks_hero("elem_092_u").as_deref(),
        Some("hero_elem_u")
    );
    assert_eq!(card_unlocks_hero("spell_h2o"), None);

    // Every single one of the 118 Element Unit cards unlocks a unique hero ID
    let mut hero_ids = HashSet::new();
    for card in card_catalog().iter().filter(|c| c.kind == CardKind::ElementUnit) {
        let hid = card_unlocks_hero(&card.id).expect("element unlocks hero");
        assert!(hero_ids.insert(hid));
    }
    assert_eq!(hero_ids.len(), 118);

    let unlocked = unlocked_heroes_from_cards(&[
        "elem_011_na".into(),
        "elem_011_na".into(),
        "spell_h2o".into(),
        "elem_001_h".into(),
    ]);
    assert_eq!(unlocked, vec!["hero_h_scout", "hero_na_brawler"]);

    // Shared Mastery Lv.1..=10 XP curve & dual-mode unlock table
    let rewards = mastery_rewards_table();
    assert_eq!(rewards.len(), usize::from(MASTERY_MAX_LEVEL));
    for lvl in 1..=MASTERY_MAX_LEVEL {
        let xp = mastery_xp_required(lvl);
        assert_eq!(mastery_level_for_xp(xp), lvl);
        if lvl > 1 {
            assert!(xp > mastery_xp_required(lvl - 1));
        }
    }
    assert_eq!(mastery_level_for_xp(999_999), 10);
}

#[test]
fn test_unique_kit_guarantee_zero_duplicate_heroes_or_card_blueprints() {
    // >= 45 Composable Skill Primitives
    assert!(
        SkillPrimitive::ALL.len() >= 45,
        "Expected >= 45 primitives, got {}",
        SkillPrimitive::ALL.len()
    );

    // 1. ZERO duplicate default MOBA Hero Kits across all 12 Champions
    let kits = hero_unique_kits();
    assert_eq!(kits.len(), 12);
    let mut hero_sigs = HashSet::new();
    let mut ability_ids = HashSet::new();
    for kit in kits {
        let sig = kit.kit_signature();
        assert!(
            hero_sigs.insert(sig),
            "Duplicate hero kit signature detected on {}!",
            kit.hero_id
        );
        for aid in [kit.passive.id, kit.q.id, kit.w.id, kit.e.id, kit.r.id] {
            assert!(ability_ids.insert(aid), "Duplicate ability id {aid}");
        }
    }

    // 2. EVERY Spell/Compound/Field/Trap/Fusion card in cards.rs has a STRICTLY UNIQUE MobaSkillBlueprint!
    let forgeable_count = card_catalog()
        .iter()
        .filter(|c| c.kind != CardKind::ElementUnit)
        .count();
    let blueprints = skill_blueprints_catalog();
    assert_eq!(
        blueprints.len(),
        forgeable_count,
        "Every non-element card must have a MobaSkillBlueprint"
    );
    let mut bp_sigs = HashSet::new();
    for bp in blueprints {
        assert!(
            bp_sigs.insert(bp.signature_key.as_str()),
            "Copy-pasted card skill signature '{}' detected on {}!",
            bp.signature_key,
            bp.card_id
        );
    }
}

#[test]
fn test_skill_forge_compiler_balance_guard_and_loadout_validation() {
    let owned = vec![
        "spell_h2o".to_string(),
        "spell_heavy_rain_h2o".to_string(),
        "spell_naoh".to_string(),
        "fusion_halite_titan".to_string(),
        "trap_alkali_mine".to_string(),
    ];

    let compat = list_compatible_skill_cards("Na", &owned);
    assert!(compat.iter().any(|b| b.card_id == "spell_h2o"));

    // Compile all 4 slots (Q, W, E, R) and verify strict Power Budgets (100/110/120/220)
    let q = compile_card_to_moba_skill("Na", SkillSlot::Q, "spell_h2o", &owned).expect("compile Q");
    let w = compile_card_to_moba_skill("Na", SkillSlot::W, "spell_naoh", &owned).expect("compile W");
    let e = compile_card_to_moba_skill("Na", SkillSlot::E, "trap_alkali_mine", &owned).expect("compile E");
    let r = compile_card_to_moba_skill("Na", SkillSlot::R, "fusion_halite_titan", &owned).expect("compile R");

    assert!(q.computed_power_budget <= 100);
    assert!(w.computed_power_budget <= 110);
    assert!(e.computed_power_budget <= 120);
    assert!(r.computed_power_budget <= 220);

    // Reject unowned card
    assert_eq!(
        compile_card_to_moba_skill("Na", SkillSlot::Q, "spell_aqua_regia", &owned),
        Err(SkillForgeError::CardNotOwned("spell_aqua_regia".into()))
    );
    // Reject Element Unit card
    assert_eq!(
        compile_card_to_moba_skill("Na", SkillSlot::Q, "elem_011_na", &["elem_011_na".into()]),
        Err(SkillForgeError::CardNotForgeable("elem_011_na".into()))
    );
    // Reject chemically incompatible card (e.g., Uranium/Thermite Metallurgy vs Noble Gas He)
    assert!(matches!(
        compile_card_to_moba_skill(
            "He",
            SkillSlot::Q,
            "fusion_thermite_colossus",
            &["fusion_thermite_colossus".into()]
        ),
        Err(SkillForgeError::IncompatibleElement { .. })
    ));

    // Valid Loadout passes validator
    let loadout = CompiledSkillLoadout {
        loadout_name: "Alkali Hydro Burst".into(),
        q: Some(q.clone()),
        w: Some(w),
        e: Some(e),
        r: Some(r),
    };
    assert!(validate_skill_loadout("hero_na_brawler", &loadout, &owned).is_ok());

    // Tampering damage above compiled Balance Guard cap is rejected!
    let mut tampered = loadout.clone();
    tampered.q.as_mut().expect("q").damage = 9999.0;
    assert!(matches!(
        validate_skill_loadout("hero_na_brawler", &tampered, &owned),
        Err(SkillForgeError::PowerBudgetExceeded { .. })
    ));

    // Duplicate card across 2 slots is rejected!
    let mut dup = loadout.clone();
    dup.w = Some(q);
    assert!(matches!(
        validate_skill_loadout("hero_na_brawler", &dup, &owned),
        Err(SkillForgeError::DuplicateCardInLoadout(_))
    ));

    // Max 3 saved loadouts per hero enforced
    let too_many = HeroSavedLoadouts {
        hero_id: "hero_na_brawler".into(),
        active_index: 0,
        loadouts: vec![loadout.clone(); MAX_SAVED_LOADOUTS_PER_HERO + 1],
    };
    assert_eq!(
        validate_saved_loadouts(&too_many, &owned),
        Err(SkillForgeError::TooManySavedLoadouts)
    );
}

// ============================================================================
// 6. PRO MOBA 2.5D: TOWER AGGRO, LAST-HIT +35%, JUNGLE/DRAGON, BUSH STEALTH,
//    BRANCHING ITEMS, 5 SUMMONER SPELLS, CC TIMERS & FORGED SKILL CASTING
// ============================================================================

#[test]
fn test_pro_moba_tower_aggro_swap_and_escalating_shots() {
    let mut m = MobaMatchState::new(
        MobaMode::ThreeVsThree,
        &["hero_na_brawler", "hero_fe_warden", "hero_cu_striker"],
        &["hero_cl_toxic", "hero_o_arsonist", "hero_ba_titan"],
    );

    // Find Red Mid Tower
    let red_tower_pos = m
        .towers
        .iter()
        .find(|t| t.team == Team::Red && !t.is_nexus)
        .expect("red tower")
        .pos;

    // Place a Blue minion AND Blue Na AND Red Cl inside Red Tower range
    m.spawn_minion_wave();
    let blue_minion = m
        .minions
        .iter_mut()
        .find(|mn| mn.team == Team::Blue)
        .expect("blue minion");
    blue_minion.pos = Vec2::new(red_tower_pos.x - 100.0, red_tower_pos.y);

    let blue_na_id = m.heroes[0].id.clone();
    let red_cl_id = m.heroes[3].id.clone();
    m.heroes[0].pos = Vec2::new(red_tower_pos.x - 120.0, red_tower_pos.y);
    m.heroes[3].pos = Vec2::new(red_tower_pos.x - 40.0, red_tower_pos.y);

    // Step 1: Turret MUST prioritize minion first!
    let step1 = m.step_moba_match(0.1);
    assert!(
        step1.tower_shots.iter().any(|s| !s.target_is_hero),
        "Turret must target minion before hero when hero hasn't attacked an ally!"
    );

    // Step 2: Blue Na damages Red Cl inside Red Turret range -> Turret IMMEDIATELY swaps aggro to Blue Na!
    assert!(m.notify_hero_damaged_hero(&blue_na_id, &red_cl_id));
    let locked = m.towers.iter().any(|t| {
        t.team == Team::Red
            && matches!(&t.aggro_state, TowerAggroState::TargetingPlayer(id) if id == &blue_na_id)
    });
    assert!(locked, "Turret must immediately swap aggro onto Blue Na");

    // Verify escalating shot damage: Shot 0 = 1.0x, Shot 1 = 1.25x, Shot 2 = 1.50x
    let mut hero_shot_damages = Vec::new();
    for _ in 0..3 {
        // Advance 1.1s in small steps so turret attack_cooldown (1.0s) fires
        for _ in 0..3 {
            let s = m.step_moba_match(0.4);
            for shot in s.tower_shots {
                if shot.target_is_hero && shot.target_id == blue_na_id {
                    hero_shot_damages.push(shot.damage);
                }
            }
        }
    }
    assert!(hero_shot_damages.len() >= 2, "Expected >=2 escalating turret shots, got {hero_shot_damages:?}");
    assert!(
        (hero_shot_damages[1] / hero_shot_damages[0] - 1.25).abs() < 0.02,
        "Expected +25% escalating damage per shot, got {hero_shot_damages:?}"
    );
}

#[test]
fn test_pro_moba_last_hit_jungle_dragon_bush_items_summoners_and_forged_skills() {
    let mut m = MobaMatchState::new(
        MobaMode::FiveVsFive,
        &["hero_na_brawler", "hero_fe_warden", "hero_cu_striker", "hero_al_vanguard", "hero_h_scout"],
        &["hero_cl_toxic", "hero_o_arsonist", "hero_ba_titan", "hero_c_mage", "hero_s_assassin"],
    );
    let na_id = m.heroes[0].id.clone();
    let cl_id = m.heroes[5].id.clone();

    // 1. 30s automatic Minion Wave spawn & +35% Last-Hit gold popup
    m.wave_timer = MINION_WAVE_INTERVAL_SECS - 0.1;
    let wave_step = m.step_moba_match(0.2);
    assert!(wave_step.wave_spawned);
    let red_minion_id = m.minions.iter().find(|mn| mn.team == Team::Red).expect("red minion").id;
    let gold_before = m.heroes[0].gold;
    let popup = m
        .apply_damage_to_minion(&na_id, red_minion_id, 900.0, DamageKind::True)
        .expect("last hit")
        .expect("gold popup");
    assert!(popup.is_last_hit_bonus);
    assert_eq!(popup.amount, 54); // 40 * 1.35 = 54
    assert_eq!(m.heroes[0].gold, gold_before + 54);

    // 2. Jungle Buffs (Catalyst + FusionHeat) & Plasma Dragon Boss (team buff + Super Minions)
    m.damage_jungle_camp(&na_id, "jungle_noble_sentinel", 5000.0, DamageKind::True)
        .expect("slay sentinel");
    assert!(m.heroes[0].has_buff(JungleBuffKind::CatalystBuff));
    assert!((m.heroes[0].cdr_pct() - 0.20).abs() < 0.001);

    m.damage_jungle_camp(&na_id, "jungle_alkali_golem", 5000.0, DamageKind::True)
        .expect("slay golem");
    assert!(m.heroes[0].has_buff(JungleBuffKind::FusionHeatBuff));

    m.damage_jungle_camp(&na_id, "dragon_elemental", 9000.0, DamageKind::True)
        .expect("slay Plasma Dragon");
    assert_eq!(m.dragon_buffs.0, 1);
    assert!(m.heroes[0].has_buff(JungleBuffKind::PlasmaDragonBuff));
    assert!(
        m.minions.iter().any(|mn| mn.team == Team::Blue && mn.is_super),
        "Slaying Plasma Dragon must spawn Super Minions!"
    );

    // 3. Bush Stealth / Fog of War (invisible to enemy inside bush, breaks on attack)
    let bush_center = m.bush_zones[0].center;
    m.heroes[0].pos = bush_center;
    m.heroes[0].stealth_break_timer = 0.0;
    m.step_moba_match(0.1);
    assert!(m.heroes[0].in_bush && m.heroes[0].stealthed);
    assert!(!m.is_hero_visible_to_team(&na_id, Team::Red));
    assert!(m.is_hero_visible_to_team(&na_id, Team::Blue));

    // 4. Levels 1..=15 + Branching Tier 1 -> Tier 2 -> Tier 3 Items + Quick-Buy
    let lvl = m
        .grant_hero_xp(&na_id, hero_xp_for_level(MAX_HERO_LEVEL))
        .expect("level 15");
    assert_eq!(lvl, MAX_HERO_LEVEL);
    assert!(branching_items_catalog().len() >= 18);

    m.heroes[0].gold = 4000;
    let c1 = m.buy_branching_item(&na_id, "t1_al_powder").expect("buy T1 Al");
    assert_eq!(c1, 350);
    let qb = m.quick_buy_recommendations(&na_id);
    assert!(!qb.is_empty() && qb[0].affordable);
    // Buying T2 Thermite Core (total 1200) deducts owned T1 Al Powder (350) -> costs 850!
    let c2 = m
        .buy_branching_item(&na_id, "t2_thermite_core")
        .expect("upgrade T2");
    assert_eq!(c2, 850);
    // Buying T3 Thermite Executioner (total 2800) deducts T2 (1200) -> costs 1600!
    let c3 = m
        .buy_branching_item(&na_id, "t3_thermite_executioner")
        .expect("upgrade T3");
    assert_eq!(c3, 1600);
    assert!(m.heroes[0].items.contains(&"t3_thermite_executioner".to_string()));

    // 5. All 5 Summoner Spells (Flash, Heal, Cleanse, Smite, Ignite) & CC Timers
    m.heroes[0].cc.stun = 2.0;
    m.heroes[0].cc.silence = 2.0;
    m.heroes[0].cc.slow = 2.0;
    m.heroes[0].cc.slow_pct = 0.4;
    assert_eq!(m.heroes[0].effective_move_speed(), 0.0);
    m.cast_summoner_spell(&na_id, SummonerSpell::Cleanse, Vec2::new(0.0, 0.0), None)
        .expect("Cleanse clears all CC");
    assert!(!m.heroes[0].cc.is_cast_blocked());

    let before_flash = m.heroes[0].pos;
    let flash_res = m
        .cast_summoner_spell(
            &na_id,
            SummonerSpell::Flash,
            Vec2::new(before_flash.x + 300.0, before_flash.y),
            None,
        )
        .expect("Flash");
    assert!((flash_res.new_pos.x - (before_flash.x + 300.0)).abs() < 1.0);

    m.heroes[0].hp = 300.0;
    let heal_res = m
        .cast_summoner_spell(&na_id, SummonerSpell::Heal, Vec2::new(0.0, 0.0), None)
        .expect("Heal");
    assert!(heal_res.heal_amount > 200.0 && m.heroes[0].hp > 500.0);

    let ignite_res = m
        .cast_summoner_spell(&na_id, SummonerSpell::Ignite, Vec2::new(0.0, 0.0), Some(&cl_id))
        .expect("Ignite");
    assert!(ignite_res.damage_dealt > 0.0);
    assert!(m.heroes[5].ignite_timer > 0.0 && m.heroes[5].cc.corrosion > 0.0);

    // Respawn a camp to test Smite True Damage
    m.jungle_camps[1].alive = true;
    m.jungle_camps[1].hp = 1000.0;
    let smite_res = m
        .cast_summoner_spell(
            &na_id,
            SummonerSpell::Smite,
            Vec2::new(0.0, 0.0),
            Some("jungle_alkali_golem"),
        )
        .expect("Smite");
    assert!(smite_res.damage_dealt >= 1000.0);

    // 6. Mount Card-Forged Skill Loadout and CAST forged Q & W inside MOBA 2.5D!
    let owned = vec![
        "spell_h2o".to_string(),
        "spell_heavy_rain_h2o".to_string(),
    ];
    let forged_q =
        compile_card_to_moba_skill("Na", SkillSlot::Q, "spell_h2o", &owned).expect("forged Q");
    let forged_w = compile_card_to_moba_skill("Na", SkillSlot::W, "spell_heavy_rain_h2o", &owned)
        .expect("forged W");
    let loadout = CompiledSkillLoadout {
        loadout_name: "Hydro Detonation".into(),
        q: Some(forged_q),
        w: Some(forged_w),
        e: None,
        r: None,
    };
    m.equip_hero_skill_loadout(&na_id, loadout, &owned)
        .expect("mount forged loadout");

    // Position Na next to Red Cl (carrying Na or primed H2O) and cast forged W (AoE H2O) & forged Q!
    m.heroes[0].pos = Vec2::new(1200.0, 1200.0);
    m.heroes[5].pos = Vec2::new(1280.0, 1200.0);
    m.heroes[5].elemental_status = Some("Na".into()); // Wet + Na triggers Na + H2O reaction!
    let cl_hp_before = m.heroes[5].hp;

    let cast_w = m
        .cast_forged_skill(&na_id, SkillSlot::W, Vec2::new(1280.0, 1200.0))
        .expect("cast forged W");
    assert!(cast_w.instant_damage_total > 0.0);
    assert!(
        cast_w.reactions.iter().any(|r| r.reaction_id == "rx_na_h2o"),
        "Forged W (H2O) hitting Na-primed enemy must trigger 2Na + 2H2O reaction!"
    );
    assert!(m.heroes[5].hp < cl_hp_before);

    let cast_q = m
        .cast_forged_skill(&na_id, SkillSlot::Q, Vec2::new(1280.0, 1200.0))
        .expect("cast forged Q");
    assert!(cast_q.projectile_id.is_some());
    assert!(m.heroes[0].skill_cooldowns[0] > 0.0);
    assert!(!m.heroes[0].stealthed, "Casting skill breaks bush stealth");
}

#[test]
fn test_duel_equal_atk_mutual_destruction_timeout_and_serde_backward_compat() {
    // 1. ATK == ATK (>0) destroys both monsters with 0 LP damage + ResolveChainTimeout safety
    let mut state = make_standard_duel(true);
    state.turn = 3;
    state.active_player = 0;
    state.phase = DuelPhase::MainPhase1;
    state.players[0].hand = vec!["elem_011_na".into(), "spell_hcl".into()];
    state.players[1].hand = vec!["elem_011_na".into()];

    state
        .apply_action(
            0,
            DuelAction::NormalSummonOrSet {
                card_id: "elem_011_na".into(),
                zone: 0,
                face_down_defense: false,
                tribute_zones: vec![],
            },
        )
        .expect("P0 summon Na");
    // Mirror identical Na on P1 zone 0
    state.players[1].monster_zones[0] = state.players[0].monster_zones[0].clone();

    // Activate HCl (CL1), then resolve via anti-softlock ResolveChainTimeout
    state
        .apply_action(
            0,
            DuelAction::ActivateSpellFromHand {
                card_id: "spell_hcl".into(),
                target_player: Some(1),
                target_zone: None,
            },
        )
        .expect("CL1 HCl");
    let timeout_out = state
        .apply_action(1, DuelAction::ResolveChainTimeout)
        .expect("timeout resolve");
    assert_eq!(timeout_out.chain_resolutions.len(), 1);
    assert!(state.chain_stack.is_empty());

    // Enter Battle Phase: identical ATK Na vs Na -> mutual destruction, 0 battle LP damage
    state.phase = DuelPhase::BattlePhase;
    let lp0_before = state.players[0].lp;
    let lp1_before = state.players[1].lp;
    state
        .apply_action(
            0,
            DuelAction::DeclareAttack {
                attacker_zone: 0,
                target_zone: Some(0),
            },
        )
        .expect("equal ATK clash");
    assert!(state.players[0].monster_zones[0].is_none());
    assert!(state.players[1].monster_zones[0].is_none());
    assert_eq!(state.players[0].lp, lp0_before);
    assert_eq!(state.players[1].lp, lp1_before);

    // 2. DuelState JSON round-trip
    let duel_json = serde_json::to_string(&state).expect("serialize DuelState");
    let duel_back: DuelState = serde_json::from_str(&duel_json).expect("deserialize DuelState");
    assert_eq!(state, duel_back);

    // 3. Backward-compatible v4.0 MobaMatchState JSON (without any v4.5 fields) deserializes cleanly via #[serde(default)]
    let v40_moba_json = r#"{
        "mode": "ThreeVsThree",
        "map_size": 2400.0,
        "elapsed_secs": 12.5,
        "heroes": [{
            "id": "Blue_Na_0",
            "hero_def_id": "hero_na_brawler",
            "symbol": "Na",
            "team": "Blue",
            "pos": { "x": 300.0, "y": 2100.0 },
            "radius": 36.0,
            "level": 1,
            "hp": 850.0,
            "max_hp": 850.0,
            "shield": 0.0,
            "mana": 320.0,
            "max_mana": 320.0,
            "ad": 58.0,
            "ap": 0.0,
            "armor": 38.0,
            "magic_resist": 32.0,
            "armor_pen_pct": 0.0,
            "move_speed": 345.0,
            "gold": 500,
            "kills": 0,
            "deaths": 0,
            "assists": 0,
            "alive": true,
            "respawn_timer": 0.0,
            "stun_timer": 0.0,
            "elemental_status": null,
            "items": []
        }],
        "projectiles": [],
        "towers": [{
            "id": "blue_nexus",
            "team": "Blue",
            "lane": "Mid",
            "is_nexus": true,
            "pos": { "x": 200.0, "y": 2200.0 },
            "hp": 4000.0,
            "max_hp": 4000.0,
            "attack_damage": 140.0,
            "attack_range": 420.0
        }],
        "minions": [{
            "id": 1,
            "team": "Blue",
            "lane": "Mid",
            "pos": { "x": 400.0, "y": 2000.0 },
            "hp": 420.0,
            "max_hp": 420.0,
            "ad": 24.0
        }],
        "jungle_camps": [],
        "dragon_buffs": [0, 0],
        "winner": null,
        "next_entity_id": 2
    }"#;
    let decoded: MobaMatchState =
        serde_json::from_str(v40_moba_json).expect("v4.0 JSON must deserialize with #[serde(default)]");
    assert_eq!(decoded.heroes.len(), 1);
    assert_eq!(decoded.minions[0].gold_value, 40);
    assert_eq!(decoded.towers[0].aggro_state, TowerAggroState::Safe);
}
