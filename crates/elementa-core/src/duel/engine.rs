//! Complete Official-Logic Yu-Gi-Oh! Duel Engine implementation:
//! 6-Phase FSM, Turn 1 rules, Tribute/Fusion/Synchro/Xyz summons,
//! Spell Speed SS1/SS2/SS3, Same-Turn Set rule, LIFO Chain Resolver,
//! Smart Chain UX, Battle/Damage Step + Chemistry Clash, and Legal Action Hints.

use crate::duel::duel_card_profile;
use crate::duel::state::{
    ActionHighlightColor, ActiveDuelField, ChainLink, ChainResolutionEvent, ChemistryClashEvent,
    DuelAction, DuelActionOutcome, DuelCardSubtype, DuelEffectKind, DuelError, DuelEvent, DuelMode,
    DuelMonster, DuelPhase, DuelPlayerState, DuelState, FlipEffectKind, LegalActionHint,
    MonsterPosition, SetSpellTrap, SpellSpeed, MAX_CHAIN_LINKS,
};
use crate::reactions::resolve_reaction_trigger;
use crate::rng::DeterministicRng;

impl DuelState {
    /// Initialize a deterministic Yu-Gi-Oh! Duel in `Standard` (8000 LP, 5 zones, 40–60 Main)
    /// or `SpeedDuel` (4000 LP, 3 zones, 20–30 Main) mode.
    #[allow(clippy::too_many_arguments)]
    pub fn new(
        duel_id: u64,
        mode: DuelMode,
        seed: u64,
        auto_skip_empty_phases: bool,
        p0_name: impl Into<String>,
        mut p0_main: Vec<String>,
        p0_extra: Vec<String>,
        p1_name: impl Into<String>,
        mut p1_main: Vec<String>,
        p1_extra: Vec<String>,
    ) -> Result<Self, DuelError> {
        let (min_main, max_main) = mode.main_deck_bounds();
        let max_extra = mode.max_extra_deck();
        let validate = |main: &[String], extra: &[String]| -> Result<(), DuelError> {
            if main.len() < min_main || main.len() > max_main {
                return Err(DuelError::InvalidDeckSize {
                    actual: main.len(),
                    min: min_main,
                    max: max_main,
                });
            }
            if extra.len() > max_extra {
                return Err(DuelError::ExtraDeckTooLarge {
                    actual: extra.len(),
                    max: max_extra,
                });
            }
            for cid in main.iter().chain(extra.iter()) {
                if duel_card_profile(cid).is_none() {
                    return Err(DuelError::UnknownCard(cid.clone()));
                }
            }
            Ok(())
        };

        validate(&p0_main, &p0_extra)?;
        validate(&p1_main, &p1_extra)?;

        let mut rng = DeterministicRng::from_seed(seed);
        rng.shuffle(&mut p0_main);
        rng.shuffle(&mut p1_main);

        let zones = mode.zone_count();
        let lp = mode.starting_lp();
        let make_player = |idx: usize, name: String, main_deck: Vec<String>, extra_deck: Vec<String>| {
            DuelPlayerState {
                player_index: idx,
                name,
                lp,
                main_deck,
                extra_deck,
                hand: Vec::new(),
                monster_zones: vec![None; zones],
                spell_trap_zones: vec![None; zones],
                field_zone: None,
                graveyard: Vec::new(),
                banished: Vec::new(),
                normal_summon_used: false,
            }
        };

        let mut state = Self {
            duel_id,
            mode,
            turn: 1,
            active_player: 0,
            phase: DuelPhase::DrawPhase,
            auto_skip_empty_phases,
            players: [
                make_player(0, p0_name.into(), p0_main, p0_extra),
                make_player(1, p1_name.into(), p1_main, p1_extra),
            ],
            chain_stack: Vec::new(),
            chain_priority_player: None,
            chain_consecutive_passes: 0,
            entered_battle_this_turn: false,
            winner: None,
            next_instance_id: 1,
            rng,
        };

        // Draw opening hands (5 in Standard, 4 in SpeedDuel)
        let start_cards = mode.starting_hand_size();
        for p in 0..2 {
            for _ in 0..start_cards {
                if let Some(cid) = state.players[p].main_deck.pop() {
                    state.players[p].hand.push(cid);
                }
            }
        }

        // If auto-skip is enabled, immediately progress Turn 1 Draw (skipped) & Standby -> MainPhase1
        if auto_skip_empty_phases {
            state.phase = DuelPhase::MainPhase1;
        }

        Ok(state)
    }

    fn alloc_id(&mut self) -> u64 {
        let id = self.next_instance_id;
        self.next_instance_id += 1;
        id
    }

    /// Required tribute count for Normal Summon/Set according to official Yu-Gi-Oh! Star levels.
    pub const fn required_tributes_for_stars(stars: u8) -> usize {
        if stars <= 4 {
            0
        } else if stars <= 6 {
            1
        } else {
            2
        }
    }

    /// Active field condition tag for Chemistry Clash lookup.
    pub fn active_field_condition(&self) -> Option<&str> {
        self.players[self.active_player]
            .field_zone
            .as_ref()
            .or(self.players[1 - self.active_player].field_zone.as_ref())
            .map(|f| f.condition_tag.as_str())
    }

    /// Execute a single validated Yu-Gi-Oh! Duel action.
    pub fn apply_action(
        &mut self,
        player: usize,
        action: DuelAction,
    ) -> Result<DuelActionOutcome, DuelError> {
        if player > 1 {
            return Err(DuelError::InvalidPlayer(player));
        }
        if self.winner.is_some() {
            return Err(DuelError::DuelEnded);
        }

        if matches!(action, DuelAction::Surrender) {
            let opp = 1 - player;
            self.winner = Some(opp);
            return Ok(DuelActionOutcome {
                events: vec![DuelEvent::DuelEnded {
                    winner: opp,
                    reason: "Surrender".into(),
                }],
                chain_resolutions: Vec::new(),
                chemistry_clashes: Vec::new(),
                winner: self.winner,
            });
        }

        let mut events = Vec::new();
        let mut chain_resolutions = Vec::new();
        let mut chemistry_clashes = Vec::new();

        // Handle active Chain priority actions first
        if !self.chain_stack.is_empty() {
            match action {
                DuelAction::ResolveChainTimeout => {
                    self.resolve_chain_lifo(&mut events, &mut chain_resolutions);
                }
                DuelAction::PassChain => {
                    if self.chain_priority_player != Some(player) {
                        return Err(DuelError::NotYourPriority(player));
                    }
                    self.chain_consecutive_passes += 1;
                    if self.chain_consecutive_passes >= 2 {
                        self.resolve_chain_lifo(&mut events, &mut chain_resolutions);
                    } else {
                        let next = 1 - player;
                        self.chain_priority_player = Some(next);
                        // Smart Chain anti-softlock: if the other player also has zero legal chain responses, resolve immediately
                        if self.compute_legal_chain_responses(next).is_empty()
                            && self.chain_consecutive_passes >= 1
                        {
                            self.resolve_chain_lifo(&mut events, &mut chain_resolutions);
                        }
                    }
                }
                DuelAction::ActivateSetSpellTrap {
                    zone,
                    target_player,
                    target_zone,
                } => {
                    if self.chain_priority_player != Some(player) {
                        return Err(DuelError::NotYourPriority(player));
                    }
                    self.handle_activate_set_spell_trap(
                        player,
                        zone,
                        target_player,
                        target_zone,
                        &mut events,
                    )?;
                }
                DuelAction::ActivateSpellFromHand {
                    card_id,
                    target_player,
                    target_zone,
                } => {
                    if self.chain_priority_player != Some(player) {
                        return Err(DuelError::NotYourPriority(player));
                    }
                    self.handle_activate_spell_from_hand(
                        player,
                        &card_id,
                        target_player,
                        target_zone,
                        &mut events,
                    )?;
                }
                _ => return Err(DuelError::ChainInProgress),
            }

            self.check_win_condition(&mut events);
            return Ok(DuelActionOutcome {
                events,
                chain_resolutions,
                chemistry_clashes,
                winner: self.winner,
            });
        }

        // Open game state (empty Chain)
        match action {
            DuelAction::PassChain | DuelAction::ResolveChainTimeout => {
                return Err(DuelError::NoActiveChain);
            }
            DuelAction::ActivateSetSpellTrap {
                zone,
                target_player,
                target_zone,
            } => {
                // Traps & Set Quick-Play Spells (SS2/SS3) may activate on either player's turn
                self.handle_activate_set_spell_trap(
                    player,
                    zone,
                    target_player,
                    target_zone,
                    &mut events,
                )?;
            }
            other => {
                if self.active_player != player {
                    return Err(DuelError::NotYourPriority(player));
                }
                match other {
                    DuelAction::AdvancePhase => {
                        self.handle_advance_phase(&mut events)?;
                    }
                    DuelAction::NormalSummonOrSet {
                        card_id,
                        zone,
                        face_down_defense,
                        tribute_zones,
                    } => {
                        self.handle_normal_summon(
                            player,
                            &card_id,
                            zone,
                            face_down_defense,
                            &tribute_zones,
                            &mut events,
                        )?;
                    }
                    DuelAction::ChangePosition { zone } => {
                        self.handle_change_position(player, zone, &mut events)?;
                    }
                    DuelAction::FusionSummon {
                        extra_card_id,
                        synthesis_spell_id,
                        field_material_zones,
                        hand_material_ids,
                        target_zone,
                    } => {
                        self.handle_fusion_summon(
                            player,
                            &extra_card_id,
                            &synthesis_spell_id,
                            &field_material_zones,
                            &hand_material_ids,
                            target_zone,
                            &mut events,
                        )?;
                    }
                    DuelAction::SynchroSummon {
                        extra_card_id,
                        tuner_zone,
                        non_tuner_zones,
                        target_zone,
                    } => {
                        self.handle_synchro_summon(
                            player,
                            &extra_card_id,
                            tuner_zone,
                            &non_tuner_zones,
                            target_zone,
                            &mut events,
                        )?;
                    }
                    DuelAction::XyzSummon {
                        extra_card_id,
                        material_zones,
                        target_zone,
                    } => {
                        self.handle_xyz_summon(
                            player,
                            &extra_card_id,
                            &material_zones,
                            target_zone,
                            &mut events,
                        )?;
                    }
                    DuelAction::ActivateXyzEffect { zone, target_zone } => {
                        self.handle_activate_xyz_effect(player, zone, target_zone, &mut events)?;
                    }
                    DuelAction::SetSpellTrap { card_id, zone } => {
                        self.handle_set_spell_trap(player, &card_id, zone, &mut events)?;
                    }
                    DuelAction::ActivateSpellFromHand {
                        card_id,
                        target_player,
                        target_zone,
                    } => {
                        self.handle_activate_spell_from_hand(
                            player,
                            &card_id,
                            target_player,
                            target_zone,
                            &mut events,
                        )?;
                    }
                    DuelAction::DeclareAttack {
                        attacker_zone,
                        target_zone,
                    } => {
                        self.handle_declare_attack(
                            player,
                            attacker_zone,
                            target_zone,
                            &mut events,
                            &mut chemistry_clashes,
                        )?;
                    }
                    DuelAction::ActivateSetSpellTrap { .. }
                    | DuelAction::PassChain
                    | DuelAction::ResolveChainTimeout
                    | DuelAction::Surrender => {}
                }
            }
        }

        self.check_win_condition(&mut events);
        Ok(DuelActionOutcome {
            events,
            chain_resolutions,
            chemistry_clashes,
            winner: self.winner,
        })
    }

    fn require_main_phase(&self) -> Result<(), DuelError> {
        if matches!(self.phase, DuelPhase::MainPhase1 | DuelPhase::MainPhase2) {
            Ok(())
        } else {
            Err(DuelError::WrongPhase(self.phase))
        }
    }

    fn handle_advance_phase(&mut self, events: &mut Vec<DuelEvent>) -> Result<(), DuelError> {
        let mut next = match self.phase {
            DuelPhase::DrawPhase => {
                // Enforce Turn 1 rule: Turn 1 player skips Draw Phase draw!
                if self.turn == 1 {
                    events.push(DuelEvent::Turn1DrawSkipped {
                        player: self.active_player,
                    });
                } else {
                    self.draw_one(self.active_player, events);
                }
                DuelPhase::StandbyPhase
            }
            DuelPhase::StandbyPhase => DuelPhase::MainPhase1,
            DuelPhase::MainPhase1 => {
                // Enforce Turn 1 rule: cannot enter BattlePhase on Turn 1!
                let skip_battle = self.turn == 1
                    || (self.auto_skip_empty_phases && !self.has_any_attacker(self.active_player));
                if skip_battle {
                    DuelPhase::EndPhase
                } else {
                    self.entered_battle_this_turn = true;
                    DuelPhase::BattlePhase
                }
            }
            DuelPhase::BattlePhase => DuelPhase::MainPhase2,
            DuelPhase::MainPhase2 => DuelPhase::EndPhase,
            DuelPhase::EndPhase => {
                // Reset turn flags & pass turn to opponent
                let prev = self.active_player;
                for m in self.players[prev].monster_zones.iter_mut().flatten() {
                    if m.stunned_turns > 0 {
                        m.stunned_turns -= 1;
                    }
                }

                let next_p = 1 - prev;
                self.active_player = next_p;
                self.turn += 1;
                self.entered_battle_this_turn = false;
                self.players[next_p].normal_summon_used = false;
                for m in self.players[next_p].monster_zones.iter_mut().flatten() {
                    m.position_changed_this_turn = false;
                    m.attacked_this_turn = false;
                }
                DuelPhase::DrawPhase
            }
        };

        self.phase = next;
        events.push(DuelEvent::PhaseChanged {
            turn: self.turn,
            active_player: self.active_player,
            phase: self.phase,
        });

        // Auto-skip empty Draw/Standby phases cleanly when enabled
        if self.auto_skip_empty_phases {
            if self.phase == DuelPhase::DrawPhase {
                if self.turn == 1 {
                    events.push(DuelEvent::Turn1DrawSkipped {
                        player: self.active_player,
                    });
                } else {
                    self.draw_one(self.active_player, events);
                }
                next = DuelPhase::MainPhase1;
                self.phase = next;
                events.push(DuelEvent::PhaseChanged {
                    turn: self.turn,
                    active_player: self.active_player,
                    phase: self.phase,
                });
            } else if self.phase == DuelPhase::StandbyPhase {
                self.phase = DuelPhase::MainPhase1;
                events.push(DuelEvent::PhaseChanged {
                    turn: self.turn,
                    active_player: self.active_player,
                    phase: self.phase,
                });
            }
        }

        Ok(())
    }

    fn draw_one(&mut self, player: usize, events: &mut Vec<DuelEvent>) {
        if let Some(cid) = self.players[player].main_deck.pop() {
            self.players[player].hand.push(cid.clone());
            events.push(DuelEvent::CardDrawn {
                player,
                card_id: cid,
            });
        } else {
            // Deck-out loss per official rules
            let opp = 1 - player;
            self.winner = Some(opp);
            events.push(DuelEvent::DuelEnded {
                winner: opp,
                reason: "Deck Out".into(),
            });
        }
    }

    fn has_any_attacker(&self, player: usize) -> bool {
        self.players[player].monster_zones.iter().any(|slot| {
            slot.as_ref().is_some_and(|m| {
                m.position == MonsterPosition::FaceUpAttack
                    && !m.attacked_this_turn
                    && m.stunned_turns == 0
            })
        })
    }

    fn handle_normal_summon(
        &mut self,
        player: usize,
        card_id: &str,
        zone: usize,
        face_down_defense: bool,
        tribute_zones: &[usize],
        events: &mut Vec<DuelEvent>,
    ) -> Result<(), DuelError> {
        self.require_main_phase()?;
        if self.players[player].normal_summon_used {
            return Err(DuelError::NormalSummonAlreadyUsed);
        }
        let max_zones = self.mode.zone_count();
        if zone >= max_zones {
            return Err(DuelError::InvalidZone(zone));
        }

        let profile = duel_card_profile(card_id)
            .ok_or_else(|| DuelError::UnknownCard(card_id.to_string()))?;
        if !profile.subtype.is_monster() || profile.subtype.is_extra_deck() {
            return Err(DuelError::InvalidCardSubtype);
        }
        let hand_pos = self.players[player]
            .hand
            .iter()
            .position(|c| c == card_id)
            .ok_or_else(|| DuelError::CardNotInHand(card_id.to_string()))?;

        // Validate tributes (Stars 1-4: 0, 5-6: 1, 7-12: 2)
        let required = Self::required_tributes_for_stars(profile.stars);
        let mut unique_tributes = Vec::new();
        for &tz in tribute_zones {
            if tz >= max_zones {
                return Err(DuelError::InvalidZone(tz));
            }
            if !unique_tributes.contains(&tz) {
                if self.players[player].monster_zones[tz].is_none() {
                    return Err(DuelError::ZoneEmpty(tz));
                }
                unique_tributes.push(tz);
            }
        }
        if unique_tributes.len() != required {
            return Err(DuelError::InvalidTributeCount {
                stars: profile.stars,
                required,
                provided: unique_tributes.len(),
            });
        }

        // Target zone must be empty OR freed by one of the tributes
        if self.players[player].monster_zones[zone].is_some() && !unique_tributes.contains(&zone) {
            return Err(DuelError::ZoneOccupied(zone));
        }

        // Send tributes to Graveyard
        for &tz in &unique_tributes {
            if let Some(m) = self.players[player].monster_zones[tz].take() {
                self.players[player].graveyard.push(m.card_id);
                for ov in m.overlay_units {
                    self.players[player].graveyard.push(ov);
                }
            }
        }

        self.players[player].hand.remove(hand_pos);
        self.players[player].normal_summon_used = true;

        let position = if face_down_defense {
            MonsterPosition::FaceDownDefense
        } else {
            MonsterPosition::FaceUpAttack
        };
        let instance_id = self.alloc_id();
        self.players[player].monster_zones[zone] = Some(DuelMonster {
            instance_id,
            card_id: profile.card_id.clone(),
            name_vi: profile.name_vi,
            symbol_or_formula: profile.symbol_or_formula,
            subtype: profile.subtype,
            stars: profile.stars,
            base_atk: profile.atk,
            base_def: profile.def,
            atk_mod: 0,
            def_mod: 0,
            family: profile.family,
            chemical_tag: profile.chemical_tag,
            position,
            piercing: profile.piercing,
            summoned_turn: self.turn,
            position_changed_this_turn: false,
            attacked_this_turn: false,
            flip_triggered: false,
            stunned_turns: 0,
            overlay_units: Vec::new(),
        });

        events.push(DuelEvent::MonsterSummoned {
            player,
            zone,
            card_id: profile.card_id,
            position,
            summon_kind: if required > 0 {
                format!("Tribute({required})")
            } else if face_down_defense {
                "NormalSet".into()
            } else {
                "NormalSummon".into()
            },
            tributed_zones: unique_tributes,
        });
        Ok(())
    }

    fn handle_change_position(
        &mut self,
        player: usize,
        zone: usize,
        events: &mut Vec<DuelEvent>,
    ) -> Result<(), DuelError> {
        self.require_main_phase()?;
        if zone >= self.mode.zone_count() {
            return Err(DuelError::InvalidZone(zone));
        }
        let m = self.players[player].monster_zones[zone]
            .as_ref()
            .ok_or(DuelError::ZoneEmpty(zone))?;
        if m.summoned_turn == self.turn || m.position_changed_this_turn || m.attacked_this_turn {
            return Err(DuelError::PositionChangeForbidden);
        }

        let was_face_down = m.position == MonsterPosition::FaceDownDefense;
        let new_pos = match m.position {
            MonsterPosition::FaceUpAttack => MonsterPosition::FaceUpDefense,
            MonsterPosition::FaceUpDefense | MonsterPosition::FaceDownDefense => {
                MonsterPosition::FaceUpAttack
            }
        };

        if let Some(mon) = self.players[player].monster_zones[zone].as_mut() {
            mon.position = new_pos;
            mon.position_changed_this_turn = true;
        }
        events.push(DuelEvent::PositionChanged {
            player,
            zone,
            new_position: new_pos,
        });

        if was_face_down {
            self.trigger_flip_effect(player, zone, None, events);
        }
        Ok(())
    }

    fn trigger_flip_effect(
        &mut self,
        owner: usize,
        zone: usize,
        attacker: Option<(usize, usize)>,
        events: &mut Vec<DuelEvent>,
    ) {
        let Some(mon) = self.players[owner].monster_zones[zone].as_mut() else {
            return;
        };
        if mon.flip_triggered {
            return;
        }
        mon.flip_triggered = true;
        let cid = mon.card_id.clone();
        let Some(profile) = duel_card_profile(&cid) else {
            return;
        };
        let opp = 1 - owner;
        let summary = match profile.flip_effect {
            FlipEffectKind::None => return,
            FlipEffectKind::BurnLp(dmg) => {
                self.players[opp].lp = (self.players[opp].lp - dmg).max(0);
                format!("FLIP: Gây {dmg} sát thương LP cho đối thủ!")
            }
            FlipEffectKind::DrawOne => {
                self.draw_one(owner, events);
                "FLIP: Rút thêm 1 lá bài!".into()
            }
            FlipEffectKind::BoostAllies(boost) => {
                for m in self.players[owner].monster_zones.iter_mut().flatten() {
                    m.atk_mod += boost;
                    m.def_mod += boost;
                }
                format!("FLIP: Tăng +{boost} ATK/DEF toàn quái thú phe mình!")
            }
            FlipEffectKind::WeakenAttacker(drop) => {
                if let Some((ap, az)) = attacker {
                    if let Some(am) = self.players[ap].monster_zones[az].as_mut() {
                        am.atk_mod -= drop;
                    }
                }
                format!("FLIP Kết tủa: Giảm -{drop} ATK của kẻ tấn công!")
            }
            FlipEffectKind::HealLp(heal) => {
                self.players[owner].lp += heal;
                format!("FLIP Khí Hiếm: Hồi +{heal} LP!")
            }
        };
        events.push(DuelEvent::FlipEffectTriggered {
            player: owner,
            zone,
            card_id: cid,
            summary_vi: summary,
        });
    }

    #[allow(clippy::too_many_arguments)]
    fn handle_fusion_summon(
        &mut self,
        player: usize,
        extra_card_id: &str,
        synthesis_spell_id: &str,
        field_material_zones: &[usize],
        hand_material_ids: &[String],
        target_zone: usize,
        events: &mut Vec<DuelEvent>,
    ) -> Result<(), DuelError> {
        self.require_main_phase()?;
        let max_zones = self.mode.zone_count();
        if target_zone >= max_zones {
            return Err(DuelError::InvalidZone(target_zone));
        }

        let extra_pos = self.players[player]
            .extra_deck
            .iter()
            .position(|c| c == extra_card_id)
            .ok_or_else(|| DuelError::CardNotInExtraDeck(extra_card_id.to_string()))?;
        let boss = duel_card_profile(extra_card_id)
            .ok_or_else(|| DuelError::UnknownCard(extra_card_id.to_string()))?;
        if boss.subtype != DuelCardSubtype::FusionMonster {
            return Err(DuelError::InvalidCardSubtype);
        }

        // Validate Synthesis Spell in hand
        let spell_pos = self.players[player]
            .hand
            .iter()
            .position(|c| c == synthesis_spell_id)
            .ok_or_else(|| DuelError::CardNotInHand(synthesis_spell_id.to_string()))?;
        let spell_prof = duel_card_profile(synthesis_spell_id)
            .ok_or_else(|| DuelError::UnknownCard(synthesis_spell_id.to_string()))?;
        let valid_synth_spell = matches!(spell_prof.effect, DuelEffectKind::FusionSynthesisSpell)
            || matches!(
                synthesis_spell_id,
                "spell_pt_catalyst" | "spell_heat_delta" | "spell_thermite_igniter"
            );
        if !valid_synth_spell {
            return Err(DuelError::InvalidCardSubtype);
        }

        // Collect available material symbols from field + hand
        let mut unique_field_zones = Vec::new();
        let mut available_symbols = Vec::new();
        for &fz in field_material_zones {
            if fz >= max_zones {
                return Err(DuelError::InvalidZone(fz));
            }
            if !unique_field_zones.contains(&fz) {
                let m = self.players[player].monster_zones[fz]
                    .as_ref()
                    .ok_or(DuelError::ZoneEmpty(fz))?;
                unique_field_zones.push(fz);
                available_symbols.push(m.symbol_or_formula.clone());
            }
        }

        // Verify hand materials exist (excluding the synthesis spell itself)
        let mut hand_clone = self.players[player].hand.clone();
        hand_clone.remove(spell_pos);
        for hcid in hand_material_ids {
            let pos = hand_clone
                .iter()
                .position(|c| c == hcid)
                .ok_or_else(|| DuelError::CardNotInHand(hcid.clone()))?;
            hand_clone.remove(pos);
            let prof = duel_card_profile(hcid)
                .ok_or_else(|| DuelError::UnknownCard(hcid.clone()))?;
            available_symbols.push(prof.symbol_or_formula);
        }

        let mut missing = Vec::new();
        for req in &boss.fusion_materials {
            if let Some(pos) = available_symbols
                .iter()
                .position(|s| s.eq_ignore_ascii_case(req))
            {
                available_symbols.remove(pos);
            } else {
                missing.push(req.clone());
            }
        }
        if !missing.is_empty() {
            return Err(DuelError::FusionMaterialsMissing { missing });
        }

        if self.players[player].monster_zones[target_zone].is_some()
            && !unique_field_zones.contains(&target_zone)
        {
            return Err(DuelError::ZoneOccupied(target_zone));
        }

        // Commit: send spell, hand materials, field materials to GY & summon Fusion Boss
        self.players[player].hand.remove(spell_pos);
        self.players[player]
            .graveyard
            .push(synthesis_spell_id.to_string());
        for hcid in hand_material_ids {
            if let Some(p) = self.players[player].hand.iter().position(|c| c == hcid) {
                self.players[player].hand.remove(p);
                self.players[player].graveyard.push(hcid.clone());
            }
        }
        for &fz in &unique_field_zones {
            if let Some(m) = self.players[player].monster_zones[fz].take() {
                self.players[player].graveyard.push(m.card_id);
            }
        }
        self.players[player].extra_deck.remove(extra_pos);

        let id = self.alloc_id();
        self.players[player].monster_zones[target_zone] = Some(DuelMonster {
            instance_id: id,
            card_id: boss.card_id.clone(),
            name_vi: boss.name_vi,
            symbol_or_formula: boss.symbol_or_formula,
            subtype: boss.subtype,
            stars: boss.stars,
            base_atk: boss.atk,
            base_def: boss.def,
            atk_mod: 0,
            def_mod: 0,
            family: boss.family,
            chemical_tag: boss.chemical_tag,
            position: MonsterPosition::FaceUpAttack,
            piercing: boss.piercing,
            summoned_turn: self.turn,
            position_changed_this_turn: false,
            attacked_this_turn: false,
            flip_triggered: false,
            stunned_turns: 0,
            overlay_units: Vec::new(),
        });

        events.push(DuelEvent::MonsterSummoned {
            player,
            zone: target_zone,
            card_id: boss.card_id,
            position: MonsterPosition::FaceUpAttack,
            summon_kind: "FusionSummon".into(),
            tributed_zones: unique_field_zones,
        });
        Ok(())
    }

    fn handle_synchro_summon(
        &mut self,
        player: usize,
        extra_card_id: &str,
        tuner_zone: usize,
        non_tuner_zones: &[usize],
        target_zone: usize,
        events: &mut Vec<DuelEvent>,
    ) -> Result<(), DuelError> {
        self.require_main_phase()?;
        let max_zones = self.mode.zone_count();
        if tuner_zone >= max_zones || target_zone >= max_zones {
            return Err(DuelError::InvalidZone(target_zone.max(tuner_zone)));
        }

        let extra_pos = self.players[player]
            .extra_deck
            .iter()
            .position(|c| c == extra_card_id)
            .ok_or_else(|| DuelError::CardNotInExtraDeck(extra_card_id.to_string()))?;
        let synchro = duel_card_profile(extra_card_id)
            .ok_or_else(|| DuelError::UnknownCard(extra_card_id.to_string()))?;
        if synchro.subtype != DuelCardSubtype::SynchroMonster {
            return Err(DuelError::InvalidCardSubtype);
        }

        let tuner = self.players[player].monster_zones[tuner_zone]
            .as_ref()
            .ok_or(DuelError::ZoneEmpty(tuner_zone))?;
        if !tuner.is_face_up() || !tuner.is_tuner() {
            return Err(DuelError::SynchroRequirementFailed(
                "Tuner zone must contain a face-up Tuner monster".into(),
            ));
        }

        if non_tuner_zones.is_empty() {
            return Err(DuelError::SynchroRequirementFailed(
                "At least 1 non-Tuner material is required".into(),
            ));
        }

        let mut total_stars: u16 = u16::from(tuner.stars);
        let mut all_zones = vec![tuner_zone];
        for &nz in non_tuner_zones {
            if nz >= max_zones {
                return Err(DuelError::InvalidZone(nz));
            }
            if all_zones.contains(&nz) {
                return Err(DuelError::SynchroRequirementFailed(
                    "Duplicate Synchro material zone".into(),
                ));
            }
            let nt = self.players[player].monster_zones[nz]
                .as_ref()
                .ok_or(DuelError::ZoneEmpty(nz))?;
            if !nt.is_face_up() || nt.is_tuner() {
                return Err(DuelError::SynchroRequirementFailed(
                    "Non-Tuner zones must contain face-up non-Tuner monsters".into(),
                ));
            }
            total_stars += u16::from(nt.stars);
            all_zones.push(nz);
        }

        if total_stars != u16::from(synchro.stars) {
            return Err(DuelError::SynchroRequirementFailed(format!(
                "Star sum {total_stars} does not equal Synchro monster Level {}",
                synchro.stars
            )));
        }

        if self.players[player].monster_zones[target_zone].is_some()
            && !all_zones.contains(&target_zone)
        {
            return Err(DuelError::ZoneOccupied(target_zone));
        }

        for &z in &all_zones {
            if let Some(m) = self.players[player].monster_zones[z].take() {
                self.players[player].graveyard.push(m.card_id);
            }
        }
        self.players[player].extra_deck.remove(extra_pos);

        let id = self.alloc_id();
        self.players[player].monster_zones[target_zone] = Some(DuelMonster {
            instance_id: id,
            card_id: synchro.card_id.clone(),
            name_vi: synchro.name_vi,
            symbol_or_formula: synchro.symbol_or_formula,
            subtype: synchro.subtype,
            stars: synchro.stars,
            base_atk: synchro.atk,
            base_def: synchro.def,
            atk_mod: 0,
            def_mod: 0,
            family: synchro.family,
            chemical_tag: synchro.chemical_tag,
            position: MonsterPosition::FaceUpAttack,
            piercing: synchro.piercing,
            summoned_turn: self.turn,
            position_changed_this_turn: false,
            attacked_this_turn: false,
            flip_triggered: false,
            stunned_turns: 0,
            overlay_units: Vec::new(),
        });

        events.push(DuelEvent::MonsterSummoned {
            player,
            zone: target_zone,
            card_id: synchro.card_id,
            position: MonsterPosition::FaceUpAttack,
            summon_kind: "SynchroSummon".into(),
            tributed_zones: all_zones,
        });
        Ok(())
    }

    fn handle_xyz_summon(
        &mut self,
        player: usize,
        extra_card_id: &str,
        material_zones: &[usize],
        target_zone: usize,
        events: &mut Vec<DuelEvent>,
    ) -> Result<(), DuelError> {
        self.require_main_phase()?;
        let max_zones = self.mode.zone_count();
        if target_zone >= max_zones {
            return Err(DuelError::InvalidZone(target_zone));
        }

        let extra_pos = self.players[player]
            .extra_deck
            .iter()
            .position(|c| c == extra_card_id)
            .ok_or_else(|| DuelError::CardNotInExtraDeck(extra_card_id.to_string()))?;
        let xyz = duel_card_profile(extra_card_id)
            .ok_or_else(|| DuelError::UnknownCard(extra_card_id.to_string()))?;
        if xyz.subtype != DuelCardSubtype::XyzMonster {
            return Err(DuelError::InvalidCardSubtype);
        }

        let req_count = usize::from(xyz.xyz_material_count.max(2));
        let mut unique_zones = Vec::new();
        for &mz in material_zones {
            if mz >= max_zones {
                return Err(DuelError::InvalidZone(mz));
            }
            if unique_zones.contains(&mz) {
                continue;
            }
            let m = self.players[player].monster_zones[mz]
                .as_ref()
                .ok_or(DuelError::ZoneEmpty(mz))?;
            if !m.is_face_up() || m.subtype == DuelCardSubtype::XyzMonster || m.stars != xyz.stars {
                return Err(DuelError::XyzRequirementFailed(format!(
                    "Material in zone {mz} must be face-up Level {} (got {})",
                    xyz.stars, m.stars
                )));
            }
            unique_zones.push(mz);
        }

        if unique_zones.len() != req_count {
            return Err(DuelError::XyzRequirementFailed(format!(
                "Expected {req_count} Level-{} materials, got {}",
                xyz.stars,
                unique_zones.len()
            )));
        }
        if self.players[player].monster_zones[target_zone].is_some()
            && !unique_zones.contains(&target_zone)
        {
            return Err(DuelError::ZoneOccupied(target_zone));
        }

        // Overlay materials underneath Xyz monster (not sent to GY!)
        let mut overlay_units = Vec::with_capacity(req_count);
        for &mz in &unique_zones {
            if let Some(m) = self.players[player].monster_zones[mz].take() {
                overlay_units.push(m.card_id);
            }
        }
        self.players[player].extra_deck.remove(extra_pos);

        let id = self.alloc_id();
        self.players[player].monster_zones[target_zone] = Some(DuelMonster {
            instance_id: id,
            card_id: xyz.card_id.clone(),
            name_vi: xyz.name_vi,
            symbol_or_formula: xyz.symbol_or_formula,
            subtype: xyz.subtype,
            stars: xyz.stars,
            base_atk: xyz.atk,
            base_def: xyz.def,
            atk_mod: 0,
            def_mod: 0,
            family: xyz.family,
            chemical_tag: xyz.chemical_tag,
            position: MonsterPosition::FaceUpAttack,
            piercing: xyz.piercing,
            summoned_turn: self.turn,
            position_changed_this_turn: false,
            attacked_this_turn: false,
            flip_triggered: false,
            stunned_turns: 0,
            overlay_units,
        });

        events.push(DuelEvent::MonsterSummoned {
            player,
            zone: target_zone,
            card_id: xyz.card_id,
            position: MonsterPosition::FaceUpAttack,
            summon_kind: "XyzOverlay".into(),
            tributed_zones: unique_zones,
        });
        Ok(())
    }

    fn handle_activate_xyz_effect(
        &mut self,
        player: usize,
        zone: usize,
        target_zone: Option<usize>,
        events: &mut Vec<DuelEvent>,
    ) -> Result<(), DuelError> {
        self.require_main_phase()?;
        if zone >= self.mode.zone_count() {
            return Err(DuelError::InvalidZone(zone));
        }
        let m = self.players[player].monster_zones[zone]
            .as_mut()
            .ok_or(DuelError::ZoneEmpty(zone))?;
        if m.subtype != DuelCardSubtype::XyzMonster || !m.is_face_up() {
            return Err(DuelError::InvalidCardSubtype);
        }
        let detached = m.overlay_units.pop().ok_or(DuelError::NoOverlayUnits)?;
        let cid = m.card_id.clone();
        self.players[player].graveyard.push(detached.clone());

        events.push(DuelEvent::XyzMaterialDetached {
            player,
            zone,
            detached_card_id: detached,
        });

        let profile = duel_card_profile(&cid).ok_or_else(|| DuelError::UnknownCard(cid.clone()))?;
        let target_player = match profile.effect {
            DuelEffectKind::BuffMonster { .. } => Some(player),
            _ => Some(1 - player),
        };
        let resolved_target_zone = match profile.effect {
            DuelEffectKind::BuffMonster { .. } => Some(zone),
            _ => target_zone,
        };

        self.push_chain_link(
            player,
            cid,
            DuelCardSubtype::XyzMonster,
            SpellSpeed::SS1,
            Some(zone),
            target_player,
            resolved_target_zone,
            profile.effect,
            events,
        )
    }

    fn handle_set_spell_trap(
        &mut self,
        player: usize,
        card_id: &str,
        zone: usize,
        events: &mut Vec<DuelEvent>,
    ) -> Result<(), DuelError> {
        self.require_main_phase()?;
        if zone >= self.mode.zone_count() {
            return Err(DuelError::InvalidZone(zone));
        }
        if self.players[player].spell_trap_zones[zone].is_some() {
            return Err(DuelError::ZoneOccupied(zone));
        }
        let hand_pos = self.players[player]
            .hand
            .iter()
            .position(|c| c == card_id)
            .ok_or_else(|| DuelError::CardNotInHand(card_id.to_string()))?;
        let profile = duel_card_profile(card_id)
            .ok_or_else(|| DuelError::UnknownCard(card_id.to_string()))?;
        if !profile.subtype.is_spell() && !profile.subtype.is_trap() {
            return Err(DuelError::InvalidCardSubtype);
        }

        self.players[player].hand.remove(hand_pos);
        let id = self.alloc_id();
        self.players[player].spell_trap_zones[zone] = Some(SetSpellTrap {
            instance_id: id,
            card_id: profile.card_id.clone(),
            subtype: profile.subtype,
            face_up: false,
            set_turn: self.turn,
            equipped_monster_zone: None,
        });

        events.push(DuelEvent::SpellTrapSet {
            player,
            zone,
            card_id: profile.card_id,
        });
        Ok(())
    }

    fn handle_activate_spell_from_hand(
        &mut self,
        player: usize,
        card_id: &str,
        target_player: Option<usize>,
        target_zone: Option<usize>,
        events: &mut Vec<DuelEvent>,
    ) -> Result<(), DuelError> {
        let profile = duel_card_profile(card_id)
            .ok_or_else(|| DuelError::UnknownCard(card_id.to_string()))?;
        if !profile.subtype.is_spell() {
            return Err(DuelError::InvalidCardSubtype);
        }
        let speed = profile.subtype.spell_speed();

        if self.chain_stack.is_empty() {
            if self.active_player != player {
                return Err(DuelError::NotYourPriority(player));
            }
            if profile.subtype != DuelCardSubtype::QuickPlaySpell {
                self.require_main_phase()?;
            }
        } else {
            // Only Quick-Play Spells (SS2) on your own turn can chain from hand
            if self.active_player != player || profile.subtype != DuelCardSubtype::QuickPlaySpell {
                return Err(DuelError::InsufficientSpellSpeed {
                    attempted: speed,
                    required: SpellSpeed::SS2,
                });
            }
            self.validate_chain_speed(speed)?;
        }

        let hand_pos = self.players[player]
            .hand
            .iter()
            .position(|c| c == card_id)
            .ok_or_else(|| DuelError::CardNotInHand(card_id.to_string()))?;
        self.players[player].hand.remove(hand_pos);

        self.push_chain_link(
            player,
            profile.card_id,
            profile.subtype,
            speed,
            None,
            target_player,
            target_zone,
            profile.effect,
            events,
        )
    }

    fn handle_activate_set_spell_trap(
        &mut self,
        player: usize,
        zone: usize,
        target_player: Option<usize>,
        target_zone: Option<usize>,
        events: &mut Vec<DuelEvent>,
    ) -> Result<(), DuelError> {
        if zone >= self.mode.zone_count() {
            return Err(DuelError::InvalidZone(zone));
        }
        let set_card = self.players[player].spell_trap_zones[zone]
            .as_ref()
            .ok_or(DuelError::ZoneEmpty(zone))?
            .clone();

        // Enforce Official Same-Turn Set Rule: Traps & Set Quick-Play Spells cannot activate on turn Set!
        if (set_card.subtype.is_trap() || set_card.subtype == DuelCardSubtype::QuickPlaySpell)
            && set_card.set_turn == self.turn
        {
            return Err(DuelError::SameTurnSetRestriction);
        }

        let speed = set_card.subtype.spell_speed();
        if self.chain_stack.is_empty() {
            if speed == SpellSpeed::SS1 {
                if self.active_player != player {
                    return Err(DuelError::NotYourPriority(player));
                }
                self.require_main_phase()?;
            }
        } else {
            self.validate_chain_speed(speed)?;
        }

        let profile = duel_card_profile(&set_card.card_id)
            .ok_or_else(|| DuelError::UnknownCard(set_card.card_id.clone()))?;

        if let Some(slot) = self.players[player].spell_trap_zones[zone].as_mut() {
            slot.face_up = true;
        }

        self.push_chain_link(
            player,
            set_card.card_id,
            set_card.subtype,
            speed,
            Some(zone),
            target_player,
            target_zone,
            profile.effect,
            events,
        )
    }

    fn validate_chain_speed(&self, attempted: SpellSpeed) -> Result<(), DuelError> {
        let Some(top) = self.chain_stack.last() else {
            return Ok(());
        };
        if self.chain_stack.len() >= MAX_CHAIN_LINKS {
            return Err(DuelError::ChainLimitReached);
        }
        // Official Yu-Gi-Oh! Spell Speed rule:
        // - Cannot chain SS1 to anything.
        // - If top of chain is SS3 (Counter Trap), ONLY SS3 can chain to it!
        // - Otherwise attempted must be >= SS2 and >= top.spell_speed.
        if attempted == SpellSpeed::SS1 {
            return Err(DuelError::InsufficientSpellSpeed {
                attempted,
                required: top.spell_speed.max(SpellSpeed::SS2),
            });
        }
        if top.spell_speed == SpellSpeed::SS3 && attempted != SpellSpeed::SS3 {
            return Err(DuelError::InsufficientSpellSpeed {
                attempted,
                required: SpellSpeed::SS3,
            });
        }
        if attempted < top.spell_speed {
            return Err(DuelError::InsufficientSpellSpeed {
                attempted,
                required: top.spell_speed,
            });
        }
        Ok(())
    }

    #[allow(clippy::too_many_arguments)]
    fn push_chain_link(
        &mut self,
        player: usize,
        card_id: String,
        subtype: DuelCardSubtype,
        spell_speed: SpellSpeed,
        source_zone: Option<usize>,
        target_player: Option<usize>,
        target_zone: Option<usize>,
        effect: DuelEffectKind,
        events: &mut Vec<DuelEvent>,
    ) -> Result<(), DuelError> {
        if self.chain_stack.len() >= MAX_CHAIN_LINKS {
            return Err(DuelError::ChainLimitReached);
        }
        let link_number = (self.chain_stack.len() + 1) as u8;
        self.chain_stack.push(ChainLink {
            link_number,
            player,
            card_id: card_id.clone(),
            subtype,
            spell_speed,
            source_zone,
            target_player,
            target_zone,
            effect,
            negated: false,
        });
        self.chain_consecutive_passes = 0;
        self.chain_priority_player = Some(1 - player);

        events.push(DuelEvent::ChainLinkAdded {
            link_number,
            player,
            card_id,
            spell_speed,
        });
        Ok(())
    }

    /// Strict LIFO Chain Resolution (`CLn -> ... -> CL2 -> CL1`).
    fn resolve_chain_lifo(
        &mut self,
        events: &mut Vec<DuelEvent>,
        resolutions: &mut Vec<ChainResolutionEvent>,
    ) {
        let mut trace = Vec::with_capacity(self.chain_stack.len());

        while let Some(link) = self.chain_stack.pop() {
            let mut negated_target_link = None;
            let summary_vi = if link.negated {
                format!(
                    "CL{} ({}) bị vô hiệu hóa bởi Phản Bẫy!",
                    link.link_number, link.card_id
                )
            } else {
                let opp = 1 - link.player;
                match &link.effect {
                    DuelEffectKind::None | DuelEffectKind::FusionSynthesisSpell => {
                        format!("CL{} ({}) hoàn tất kích hoạt.", link.link_number, link.card_id)
                    }
                    DuelEffectKind::BurnOpponentLp(dmg) => {
                        self.players[opp].lp = (self.players[opp].lp - *dmg).max(0);
                        format!("CL{}: Gây {dmg} sát thương LP cho đối thủ!", link.link_number)
                    }
                    DuelEffectKind::HealControllerLp(heal) => {
                        self.players[link.player].lp += *heal;
                        format!("CL{}: Hồi phục +{heal} LP!", link.link_number)
                    }
                    DuelEffectKind::BuffMonster { atk, def } => {
                        let tp = link.target_player.unwrap_or(link.player);
                        let tz = link.target_zone.or_else(|| {
                            self.players[tp]
                                .monster_zones
                                .iter()
                                .position(|m| m.is_some())
                        });
                        if let Some(z) = tz {
                            if let Some(m) = self.players[tp].monster_zones.get_mut(z).and_then(|s| s.as_mut()) {
                                m.atk_mod += *atk;
                                m.def_mod += *def;
                            }
                        }
                        format!("CL{}: Cường hóa +{atk} ATK / +{def} DEF!", link.link_number)
                    }
                    DuelEffectKind::DebuffEnemyMonster { atk, def } => {
                        let tp = link.target_player.unwrap_or(opp);
                        let tz = link.target_zone.or_else(|| {
                            self.players[tp]
                                .monster_zones
                                .iter()
                                .position(|m| m.is_some())
                        });
                        if let Some(z) = tz {
                            if let Some(m) = self.players[tp].monster_zones.get_mut(z).and_then(|s| s.as_mut()) {
                                m.atk_mod -= *atk;
                                m.def_mod -= *def;
                            }
                        }
                        format!("CL{}: Ăn mòn -{atk} ATK / -{def} DEF mục tiêu!", link.link_number)
                    }
                    DuelEffectKind::DestroyEnemyMonster => {
                        let tp = link.target_player.unwrap_or(opp);
                        let tz = link.target_zone.or_else(|| {
                            self.players[tp]
                                .monster_zones
                                .iter()
                                .position(|m| m.is_some())
                        });
                        if let Some(z) = tz {
                            if let Some(m) = self.players[tp].monster_zones.get_mut(z).and_then(Option::take) {
                                let cid = m.card_id.clone();
                                self.players[tp].graveyard.push(m.card_id);
                                for ov in m.overlay_units {
                                    self.players[tp].graveyard.push(ov);
                                }
                                events.push(DuelEvent::MonsterDestroyed {
                                    player: tp,
                                    zone: z,
                                    card_id: cid,
                                });
                            }
                        }
                        format!("CL{}: Tiêu diệt quái thú đối thủ xuống Mộ!", link.link_number)
                    }
                    DuelEffectKind::BanishEnemyMonster => {
                        let tp = link.target_player.unwrap_or(opp);
                        let tz = link.target_zone.or_else(|| {
                            self.players[tp]
                                .monster_zones
                                .iter()
                                .position(|m| m.is_some())
                        });
                        if let Some(z) = tz {
                            if let Some(m) = self.players[tp].monster_zones.get_mut(z).and_then(Option::take) {
                                let cid = m.card_id.clone();
                                self.players[tp].banished.push(m.card_id);
                                events.push(DuelEvent::MonsterBanished {
                                    player: tp,
                                    zone: z,
                                    card_id: cid,
                                });
                            }
                        }
                        format!("CL{}: Trục xuất quái thú đối thủ khỏi trận đấu!", link.link_number)
                    }
                    DuelEffectKind::DrawCards(n) => {
                        for _ in 0..*n {
                            self.draw_one(link.player, events);
                        }
                        format!("CL{}: Rút {n} lá bài!", link.link_number)
                    }
                    DuelEffectKind::NegatePreviousChainLink { burn } => {
                        if let Some(prev) = self.chain_stack.last_mut() {
                            prev.negated = true;
                            negated_target_link = Some(prev.link_number);
                        }
                        if *burn > 0 {
                            self.players[opp].lp = (self.players[opp].lp - *burn).max(0);
                        }
                        format!(
                            "CL{} (SS3): Phủ quyết CL{}!",
                            link.link_number,
                            negated_target_link.unwrap_or(0)
                        )
                    }
                    DuelEffectKind::FieldEnvironmentAura {
                        condition_tag,
                        atk_bonus,
                        def_bonus,
                    } => {
                        if let Some(old) = self.players[link.player].field_zone.take() {
                            self.players[link.player].graveyard.push(old.card_id);
                        }
                        let name_vi = duel_card_profile(&link.card_id)
                            .map(|p| p.name_vi)
                            .unwrap_or_else(|| link.card_id.clone());
                        self.players[link.player].field_zone = Some(ActiveDuelField {
                            card_id: link.card_id.clone(),
                            name_vi,
                            condition_tag: condition_tag.clone(),
                            atk_bonus: *atk_bonus,
                            def_bonus: *def_bonus,
                        });
                        format!("CL{}: Kích hoạt Môi Trường ({condition_tag})!", link.link_number)
                    }
                }
            };

            // Move resolved non-continuous Spell/Traps to Graveyard
            let stays_on_field = matches!(
                link.subtype,
                DuelCardSubtype::FieldSpell
                    | DuelCardSubtype::ContinuousSpell
                    | DuelCardSubtype::ContinuousTrap
                    | DuelCardSubtype::EquipSpell
                    | DuelCardSubtype::XyzMonster
            );
            if !stays_on_field {
                if let Some(sz) = link.source_zone {
                    if let Some(s) = self.players[link.player].spell_trap_zones.get_mut(sz).and_then(Option::take) {
                        self.players[link.player].graveyard.push(s.card_id);
                    }
                } else {
                    self.players[link.player].graveyard.push(link.card_id.clone());
                }
            }

            trace.push(ChainResolutionEvent {
                link_number: link.link_number,
                player: link.player,
                card_id: link.card_id,
                spell_speed: link.spell_speed,
                negated: link.negated,
                negated_target_link,
                summary_vi,
            });
        }

        self.chain_priority_player = None;
        self.chain_consecutive_passes = 0;

        if !trace.is_empty() {
            resolutions.extend(trace.clone());
            events.push(DuelEvent::ChainResolved(trace));
        }
    }

    fn handle_declare_attack(
        &mut self,
        player: usize,
        attacker_zone: usize,
        target_zone: Option<usize>,
        events: &mut Vec<DuelEvent>,
        clashes: &mut Vec<ChemistryClashEvent>,
    ) -> Result<(), DuelError> {
        if self.turn == 1 {
            return Err(DuelError::Turn1NoBattlePhase);
        }
        if self.phase != DuelPhase::BattlePhase {
            return Err(DuelError::WrongPhase(self.phase));
        }
        let max_zones = self.mode.zone_count();
        if attacker_zone >= max_zones {
            return Err(DuelError::InvalidZone(attacker_zone));
        }

        let opp = 1 - player;
        let atk_mon = self.players[player].monster_zones[attacker_zone]
            .as_ref()
            .ok_or(DuelError::ZoneEmpty(attacker_zone))?;
        if atk_mon.position != MonsterPosition::FaceUpAttack
            || atk_mon.attacked_this_turn
            || atk_mon.stunned_turns > 0
        {
            return Err(DuelError::MonsterCannotAttack(attacker_zone));
        }

        events.push(DuelEvent::AttackDeclared {
            attacker_player: player,
            attacker_zone,
            target_zone,
        });

        let atk_field = self.players[player].field_atk_mod();
        let def_field_atk = self.players[opp].field_atk_mod();
        let def_field_def = self.players[opp].field_def_mod();

        match target_zone {
            None => {
                // Direct Attack allowed ONLY when opponent has 0 monsters
                if self.players[opp].monster_count() > 0 {
                    return Err(DuelError::DirectAttackBlocked);
                }
                let dmg = self.players[player].monster_zones[attacker_zone]
                    .as_ref()
                    .map_or(0, |m| m.current_atk(atk_field));
                if let Some(m) = self.players[player].monster_zones[attacker_zone].as_mut() {
                    m.attacked_this_turn = true;
                }
                self.players[opp].lp = (self.players[opp].lp - dmg).max(0);
                events.push(DuelEvent::BattleDamage {
                    victim_player: opp,
                    amount: dmg,
                    piercing: false,
                    reflected: false,
                });
            }
            Some(dz) => {
                if dz >= max_zones {
                    return Err(DuelError::InvalidZone(dz));
                }
                if self.players[opp].monster_zones[dz].is_none() {
                    return Err(DuelError::ZoneEmpty(dz));
                }
                if let Some(m) = self.players[player].monster_zones[attacker_zone].as_mut() {
                    m.attacked_this_turn = true;
                }

                // Step 1: Flip Face-Down Defense monster face-up and trigger Flip effect!
                let flipped = self.players[opp].monster_zones[dz]
                    .as_ref()
                    .is_some_and(|d| d.position == MonsterPosition::FaceDownDefense);
                if flipped {
                    if let Some(d) = self.players[opp].monster_zones[dz].as_mut() {
                        d.position = MonsterPosition::FaceUpDefense;
                    }
                    events.push(DuelEvent::PositionChanged {
                        player: opp,
                        zone: dz,
                        new_position: MonsterPosition::FaceUpDefense,
                    });
                    self.trigger_flip_effect(opp, dz, Some((player, attacker_zone)), events);
                }

                // Step 2: Automatic Chemistry Clash via reactions.rs
                let atk_tag = self.players[player].monster_zones[attacker_zone]
                    .as_ref()
                    .map(|m| m.chemical_tag.clone())
                    .unwrap_or_default();
                let def_tag = self.players[opp].monster_zones[dz]
                    .as_ref()
                    .map(|m| m.chemical_tag.clone())
                    .unwrap_or_default();
                let field_cond = self.active_field_condition().map(str::to_string);

                let mut clash_atk_swing = 0;
                if let Some(rx) = resolve_reaction_trigger(&atk_tag, &def_tag, field_cond.as_deref())
                {
                    let bonus_lp = (rx.effect.aoe_damage + rx.effect.true_damage) * 5;
                    let heal_lp = rx.effect.cleanse_and_heal * 5;
                    let stun = rx.effect.stun_petrify_turns;
                    clash_atk_swing = if rx.effect.cc_immune_shield > 0 {
                        -(rx.effect.cc_immune_shield * 4)
                    } else {
                        rx.effect.aoe_damage * 4
                    };

                    if bonus_lp > 0 {
                        self.players[opp].lp = (self.players[opp].lp - bonus_lp).max(0);
                    }
                    if heal_lp > 0 {
                        self.players[player].lp += heal_lp;
                    }
                    if stun > 0 {
                        if let Some(dm) = self.players[opp].monster_zones[dz].as_mut() {
                            dm.stunned_turns = dm.stunned_turns.max(stun);
                        }
                    }

                    let clash = ChemistryClashEvent {
                        reaction_id: rx.id.to_string(),
                        reaction_name_vi: rx.name_vi.to_string(),
                        balanced_equation: rx.balanced_equation.to_string(),
                        attacker_tag: atk_tag,
                        defender_tag: def_tag,
                        bonus_lp_damage: bonus_lp,
                        atk_swing: clash_atk_swing,
                        stun_turns: stun,
                        heal_lp,
                        vfx_tag: rx.effect.vfx_tag.to_string(),
                    };
                    clashes.push(clash.clone());
                    events.push(DuelEvent::ChemistryClash(clash));
                }

                // Step 3: Official Yu-Gi-Oh! Damage Calculation (ATK vs ATK / ATK vs DEF)
                let (atk_val, piercing) = match self.players[player].monster_zones[attacker_zone].as_ref() {
                    Some(m) => ((m.current_atk(atk_field) + clash_atk_swing).max(0), m.piercing),
                    None => return Ok(()),
                };
                let (def_pos, def_atk, def_def) = match self.players[opp].monster_zones[dz].as_ref() {
                    Some(d) => (
                        d.position,
                        d.current_atk(def_field_atk),
                        d.current_def(def_field_def),
                    ),
                    None => return Ok(()),
                };

                match def_pos {
                    MonsterPosition::FaceUpAttack => {
                        if atk_val > def_atk {
                            let diff = atk_val - def_atk;
                            self.destroy_monster(opp, dz, events);
                            self.players[opp].lp = (self.players[opp].lp - diff).max(0);
                            events.push(DuelEvent::BattleDamage {
                                victim_player: opp,
                                amount: diff,
                                piercing: false,
                                reflected: false,
                            });
                        } else if atk_val < def_atk {
                            let diff = def_atk - atk_val;
                            self.destroy_monster(player, attacker_zone, events);
                            self.players[player].lp = (self.players[player].lp - diff).max(0);
                            events.push(DuelEvent::BattleDamage {
                                victim_player: player,
                                amount: diff,
                                piercing: false,
                                reflected: true,
                            });
                        } else if atk_val > 0 {
                            // Equal ATK (>0) destroys both monsters, 0 LP damage
                            self.destroy_monster(opp, dz, events);
                            self.destroy_monster(player, attacker_zone, events);
                        }
                    }
                    MonsterPosition::FaceUpDefense | MonsterPosition::FaceDownDefense => {
                        if atk_val > def_def {
                            self.destroy_monster(opp, dz, events);
                            if piercing {
                                let diff = atk_val - def_def;
                                self.players[opp].lp = (self.players[opp].lp - diff).max(0);
                                events.push(DuelEvent::BattleDamage {
                                    victim_player: opp,
                                    amount: diff,
                                    piercing: true,
                                    reflected: false,
                                });
                            }
                        } else if atk_val < def_def {
                            let reflect = def_def - atk_val;
                            self.players[player].lp = (self.players[player].lp - reflect).max(0);
                            events.push(DuelEvent::BattleDamage {
                                victim_player: player,
                                amount: reflect,
                                piercing: false,
                                reflected: true,
                            });
                        }
                        // atk_val == def_def -> neither destroyed, 0 damage
                    }
                }
            }
        }

        Ok(())
    }

    fn destroy_monster(&mut self, owner: usize, zone: usize, events: &mut Vec<DuelEvent>) {
        if let Some(m) = self.players[owner].monster_zones[zone].take() {
            let cid = m.card_id.clone();
            self.players[owner].graveyard.push(m.card_id);
            for ov in m.overlay_units {
                self.players[owner].graveyard.push(ov);
            }
            events.push(DuelEvent::MonsterDestroyed {
                player: owner,
                zone,
                card_id: cid,
            });
        }
    }

    fn check_win_condition(&mut self, events: &mut Vec<DuelEvent>) {
        if self.winner.is_some() {
            return;
        }
        if self.players[1].lp <= 0 {
            self.winner = Some(0);
            events.push(DuelEvent::DuelEnded {
                winner: 0,
                reason: "Opponent LP reduced to 0".into(),
            });
        } else if self.players[0].lp <= 0 {
            self.winner = Some(1);
            events.push(DuelEvent::DuelEnded {
                winner: 1,
                reason: "Player LP reduced to 0".into(),
            });
        }
    }

    /// Smart Chain UX: compute ONLY genuinely legal chain responses for `player`
    /// respecting Spell Speed (`SS2` vs `SS3` Counter Trap exclusivity) and the Same-Turn Set Rule.
    pub fn compute_legal_chain_responses(&self, player: usize) -> Vec<LegalActionHint> {
        if self.winner.is_some() || player > 1 || self.chain_stack.is_empty() {
            return Vec::new();
        }
        if self.chain_stack.len() >= MAX_CHAIN_LINKS {
            return Vec::new();
        }
        let mut hints = Vec::new();
        let opp = 1 - player;
        let opp_first_mon = self.players[opp]
            .monster_zones
            .iter()
            .position(|m| m.is_some());

        // Set Traps & Set Quick-Play Spells (must have been set on an earlier turn!)
        for (z, slot) in self.players[player].spell_trap_zones.iter().enumerate() {
            let Some(sc) = slot else { continue };
            if sc.face_up {
                continue;
            }
            if (sc.subtype.is_trap() || sc.subtype == DuelCardSubtype::QuickPlaySpell)
                && sc.set_turn == self.turn
            {
                continue;
            }
            let speed = sc.subtype.spell_speed();
            if self.validate_chain_speed(speed).is_ok() {
                hints.push(LegalActionHint {
                    highlight: ActionHighlightColor::ActivateGold,
                    label_vi: format!("Chain {:?}: Kích hoạt {}", speed, sc.card_id),
                    action: DuelAction::ActivateSetSpellTrap {
                        zone: z,
                        target_player: Some(opp),
                        target_zone: opp_first_mon,
                    },
                });
            }
        }

        // Quick-Play Spells directly from hand on your own turn
        if self.active_player == player && self.validate_chain_speed(SpellSpeed::SS2).is_ok() {
            let mut seen = Vec::new();
            for cid in &self.players[player].hand {
                if seen.contains(&cid.as_str()) {
                    continue;
                }
                seen.push(cid.as_str());
                if let Some(p) = duel_card_profile(cid) {
                    if p.subtype == DuelCardSubtype::QuickPlaySpell {
                        hints.push(LegalActionHint {
                            highlight: ActionHighlightColor::ActivateGold,
                            label_vi: format!("Chain SS2: {}", p.name_vi),
                            action: DuelAction::ActivateSpellFromHand {
                                card_id: cid.clone(),
                                target_player: Some(opp),
                                target_zone: opp_first_mon,
                            },
                        });
                    }
                }
            }
        }

        hints
    }

    /// Compute categorized legal actions (`SummonBlue`, `ActivateGold`, `AttackRed`, `PhaseNeutral`)
    /// for UI Smart Glows and the Yu-Gi-Oh! AI Bot.
    pub fn compute_legal_actions(&self, player: usize) -> Vec<LegalActionHint> {
        if self.winner.is_some() || player > 1 {
            return Vec::new();
        }
        if !self.chain_stack.is_empty() {
            if self.chain_priority_player != Some(player) {
                return Vec::new();
            }
            let mut out = self.compute_legal_chain_responses(player);
            out.push(LegalActionHint {
                highlight: ActionHighlightColor::PhaseNeutral,
                label_vi: "Bỏ qua Chain (Pass)".into(),
                action: DuelAction::PassChain,
            });
            return out;
        }

        if self.active_player != player {
            return Vec::new();
        }

        let mut hints = Vec::new();
        let me = &self.players[player];
        let opp = &self.players[1 - player];
        let opp_first_mon = opp.monster_zones.iter().position(|m| m.is_some());
        let my_first_mon = me.monster_zones.iter().position(|m| m.is_some());
        let empty_mon = me.monster_zones.iter().position(|m| m.is_none());
        let empty_st = me.spell_trap_zones.iter().position(|s| s.is_none());

        if matches!(self.phase, DuelPhase::MainPhase1 | DuelPhase::MainPhase2) {
            let occupied_mons: Vec<usize> = me
                .monster_zones
                .iter()
                .enumerate()
                .filter_map(|(z, m)| m.as_ref().map(|_| z))
                .collect();

            // 1. Normal Summon / Set (SummonBlue)
            if !me.normal_summon_used {
                let mut seen = Vec::new();
                for cid in &me.hand {
                    if seen.contains(&cid.as_str()) {
                        continue;
                    }
                    seen.push(cid.as_str());
                    let Some(p) = duel_card_profile(cid) else {
                        continue;
                    };
                    if !p.subtype.is_monster() || p.subtype.is_extra_deck() {
                        continue;
                    }
                    let req_tribs = Self::required_tributes_for_stars(p.stars);
                    if req_tribs == 0 {
                        if let Some(z) = empty_mon {
                            hints.push(LegalActionHint {
                                highlight: ActionHighlightColor::SummonBlue,
                                label_vi: format!("Triệu hồi Công: {}", p.name_vi),
                                action: DuelAction::NormalSummonOrSet {
                                    card_id: cid.clone(),
                                    zone: z,
                                    face_down_defense: false,
                                    tribute_zones: Vec::new(),
                                },
                            });
                            if p.subtype == DuelCardSubtype::FlipMonster || p.def > p.atk {
                                hints.push(LegalActionHint {
                                    highlight: ActionHighlightColor::SummonBlue,
                                    label_vi: format!("Úp Thủ: {}", p.name_vi),
                                    action: DuelAction::NormalSummonOrSet {
                                        card_id: cid.clone(),
                                        zone: z,
                                        face_down_defense: true,
                                        tribute_zones: Vec::new(),
                                    },
                                });
                            }
                        }
                    } else if occupied_mons.len() >= req_tribs {
                        let tribs: Vec<usize> = occupied_mons.iter().copied().take(req_tribs).collect();
                        let target_z = empty_mon.unwrap_or(tribs[0]);
                        hints.push(LegalActionHint {
                            highlight: ActionHighlightColor::SummonBlue,
                            label_vi: format!("Hiến tế ({req_tribs}): {}", p.name_vi),
                            action: DuelAction::NormalSummonOrSet {
                                card_id: cid.clone(),
                                zone: target_z,
                                face_down_defense: false,
                                tribute_zones: tribs,
                            },
                        });
                    }
                }
            }

            // 2. Extra Deck Summons: Fusion / Synchro / Xyz (SummonBlue)
            let synth_spell_in_hand = me.hand.iter().find(|c| {
                duel_card_profile(c).is_some_and(|p| {
                    matches!(p.effect, DuelEffectKind::FusionSynthesisSpell)
                        || matches!(
                            c.as_str(),
                            "spell_pt_catalyst" | "spell_heat_delta" | "spell_thermite_igniter"
                        )
                })
            });

            let mut seen_extra = Vec::new();
            for ecid in &me.extra_deck {
                if seen_extra.contains(&ecid.as_str()) {
                    continue;
                }
                seen_extra.push(ecid.as_str());
                let Some(ep) = duel_card_profile(ecid) else {
                    continue;
                };
                match ep.subtype {
                    DuelCardSubtype::FusionMonster => {
                        if let Some(spell_id) = synth_spell_in_hand {
                            let mut field_used = Vec::new();
                            let mut hand_used = Vec::new();
                            let mut remaining_hand: Vec<String> = me.hand.clone();
                            if let Some(sp) = remaining_hand.iter().position(|c| c == spell_id) {
                                remaining_hand.remove(sp);
                            }
                            let mut ok = true;
                            for req in &ep.fusion_materials {
                                // Prefer field material first, then hand material
                                if let Some(fz) = me.monster_zones.iter().enumerate().find_map(|(z, m)| {
                                    if !field_used.contains(&z) {
                                        m.as_ref()
                                            .filter(|u| u.symbol_or_formula.eq_ignore_ascii_case(req))
                                            .map(|_| z)
                                    } else {
                                        None
                                    }
                                }) {
                                    field_used.push(fz);
                                } else if let Some(hp) = remaining_hand.iter().position(|hc| {
                                    duel_card_profile(hc)
                                        .is_some_and(|hp| hp.symbol_or_formula.eq_ignore_ascii_case(req))
                                }) {
                                    let picked = remaining_hand.remove(hp);
                                    hand_used.push(picked);
                                } else {
                                    ok = false;
                                    break;
                                }
                            }
                            if ok {
                                if let Some(tz) = empty_mon.or_else(|| field_used.first().copied()) {
                                    hints.push(LegalActionHint {
                                        highlight: ActionHighlightColor::SummonBlue,
                                        label_vi: format!("Dung Hợp: {}", ep.name_vi),
                                        action: DuelAction::FusionSummon {
                                            extra_card_id: ecid.clone(),
                                            synthesis_spell_id: spell_id.clone(),
                                            field_material_zones: field_used,
                                            hand_material_ids: hand_used,
                                            target_zone: tz,
                                        },
                                    });
                                }
                            }
                        }
                    }
                    DuelCardSubtype::SynchroMonster => {
                        // Look for 1 Tuner + 1 Non-Tuner summing to ep.stars
                        'syn: for (tz, tm_opt) in me.monster_zones.iter().enumerate() {
                            let Some(tm) = tm_opt else { continue };
                            if !tm.is_face_up() || !tm.is_tuner() {
                                continue;
                            }
                            for (nz, nm_opt) in me.monster_zones.iter().enumerate() {
                                if nz == tz {
                                    continue;
                                }
                                let Some(nm) = nm_opt else { continue };
                                if !nm.is_face_up() || nm.is_tuner() {
                                    continue;
                                }
                                if tm.stars + nm.stars == ep.stars {
                                    hints.push(LegalActionHint {
                                        highlight: ActionHighlightColor::SummonBlue,
                                        label_vi: format!("Synchro: {}", ep.name_vi),
                                        action: DuelAction::SynchroSummon {
                                            extra_card_id: ecid.clone(),
                                            tuner_zone: tz,
                                            non_tuner_zones: vec![nz],
                                            target_zone: tz,
                                        },
                                    });
                                    break 'syn;
                                }
                            }
                        }
                    }
                    DuelCardSubtype::XyzMonster => {
                        let matching: Vec<usize> = me
                            .monster_zones
                            .iter()
                            .enumerate()
                            .filter_map(|(z, m)| {
                                m.as_ref()
                                    .filter(|u| {
                                        u.is_face_up()
                                            && u.subtype != DuelCardSubtype::XyzMonster
                                            && u.stars == ep.stars
                                    })
                                    .map(|_| z)
                            })
                            .collect();
                        if matching.len() >= 2 {
                            hints.push(LegalActionHint {
                                highlight: ActionHighlightColor::SummonBlue,
                                label_vi: format!("Xyz Overlay: {}", ep.name_vi),
                                action: DuelAction::XyzSummon {
                                    extra_card_id: ecid.clone(),
                                    material_zones: vec![matching[0], matching[1]],
                                    target_zone: matching[0],
                                },
                            });
                        }
                    }
                    _ => {}
                }
            }

            // 3. Xyz Detach Effect (ActivateGold)
            for (z, m_opt) in me.monster_zones.iter().enumerate() {
                if let Some(m) = m_opt {
                    if m.subtype == DuelCardSubtype::XyzMonster
                        && m.is_face_up()
                        && !m.overlay_units.is_empty()
                    {
                        hints.push(LegalActionHint {
                            highlight: ActionHighlightColor::ActivateGold,
                            label_vi: format!("Tách Xyz: {}", m.name_vi),
                            action: DuelAction::ActivateXyzEffect {
                                zone: z,
                                target_zone: opp_first_mon,
                            },
                        });
                    }
                }
            }

            // 4. Spells from hand & Setting Traps (ActivateGold)
            let mut seen_st = Vec::new();
            for cid in &me.hand {
                if seen_st.contains(&cid.as_str()) {
                    continue;
                }
                seen_st.push(cid.as_str());
                let Some(p) = duel_card_profile(cid) else {
                    continue;
                };
                if p.subtype.is_spell() && !matches!(p.effect, DuelEffectKind::FusionSynthesisSpell) {
                    let (tp, tz) = match p.effect {
                        DuelEffectKind::BuffMonster { .. } => (Some(player), my_first_mon),
                        _ => (Some(1 - player), opp_first_mon),
                    };
                    hints.push(LegalActionHint {
                        highlight: ActionHighlightColor::ActivateGold,
                        label_vi: format!("Kích hoạt Phép: {}", p.name_vi),
                        action: DuelAction::ActivateSpellFromHand {
                            card_id: cid.clone(),
                            target_player: tp,
                            target_zone: tz,
                        },
                    });
                } else if p.subtype.is_trap() {
                    if let Some(sz) = empty_st {
                        hints.push(LegalActionHint {
                            highlight: ActionHighlightColor::ActivateGold,
                            label_vi: format!("Úp Bẫy: {}", p.name_vi),
                            action: DuelAction::SetSpellTrap {
                                card_id: cid.clone(),
                                zone: sz,
                            },
                        });
                    }
                }
            }
        }

        // 5. Battle Phase attacks (AttackRed)
        if self.phase == DuelPhase::BattlePhase && self.turn > 1 {
            let opp_mons: Vec<usize> = opp
                .monster_zones
                .iter()
                .enumerate()
                .filter_map(|(z, m)| m.as_ref().map(|_| z))
                .collect();
            for (az, m_opt) in me.monster_zones.iter().enumerate() {
                let Some(m) = m_opt else { continue };
                if m.position != MonsterPosition::FaceUpAttack
                    || m.attacked_this_turn
                    || m.stunned_turns > 0
                {
                    continue;
                }
                if opp_mons.is_empty() {
                    hints.push(LegalActionHint {
                        highlight: ActionHighlightColor::AttackRed,
                        label_vi: format!("Tấn công trực tiếp: {}", m.name_vi),
                        action: DuelAction::DeclareAttack {
                            attacker_zone: az,
                            target_zone: None,
                        },
                    });
                } else {
                    for &dz in &opp_mons {
                        hints.push(LegalActionHint {
                            highlight: ActionHighlightColor::AttackRed,
                            label_vi: format!("{} tấn công ô M{}", m.name_vi, dz + 1),
                            action: DuelAction::DeclareAttack {
                                attacker_zone: az,
                                target_zone: Some(dz),
                            },
                        });
                    }
                }
            }
        }

        // Always allow advancing phase
        hints.push(LegalActionHint {
            highlight: ActionHighlightColor::PhaseNeutral,
            label_vi: format!("Chuyển pha tiếp ({:?})", self.phase.next_linear()),
            action: DuelAction::AdvancePhase,
        });
        hints
    }
}
