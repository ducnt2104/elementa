use crate::auth::AuthUser;
use crate::error::{AppError, AppResult};
use crate::models::{
    default_quests, gmt7_day_key, gmt7_week_key, gmt7_yesterday_key, FlashLabSession,
    TowerActiveSession, UserRecord,
};
use crate::state::AppState;
use crate::storage::EconomyMutationRequest;
use axum::extract::State;
use axum::Json;
use chrono::{DateTime, Duration, Utc};
use elementa_core::ai::{choose_tcg_ai_action, AiDifficulty};
use elementa_core::cards::preset_decks;
use elementa_core::economy::{
    checkin_30_day_table, checkin_7_day_table, flash_lab_quiz_bank, open_booster_pack,
    periodic_dex_milestones, rank_for_elo, roll_daily_lucky_spin, sample_flash_lab_session,
    BoosterDropRates, QuestCadence,
};
use elementa_core::elements::{elements_by_family, ElementFamily};
use elementa_core::tcg::{
    tower_floor_boss, LabTowerRun, TcgAction, STANDARD_DECK_SIZE, TOWER_MAX_FLOOR,
};
use serde::Deserialize;
use serde_json::{json, Value};

/// Reset daily quests at 00:00 GMT+7 and weekly quests on Monday 00:00 GMT+7.
/// Exposed as `pub` so deterministic unit & integration tests can verify exact timezone boundaries.
pub fn maybe_reset_quests_at(user: &mut UserRecord, now: DateTime<Utc>) -> bool {
    let today = gmt7_day_key(now);
    let this_week = gmt7_week_key(now);
    let need_daily_reset = user.quest_reset_day != today || user.quests.is_empty();
    let need_weekly_reset = user.quest_reset_week != this_week || user.quests.is_empty();

    if !need_daily_reset && !need_weekly_reset {
        return false;
    }

    let previous = user.quests.clone();
    let mut fresh = default_quests();

    for q in &mut fresh {
        let preserve = match q.cadence {
            QuestCadence::Daily => !need_daily_reset,
            QuestCadence::Weekly => !need_weekly_reset,
        };
        if preserve {
            if let Some(prev) = previous.iter().find(|p| p.quest_id == q.quest_id) {
                q.progress = prev.progress;
                q.claimed = prev.claimed;
            }
        }
    }

    user.quests = fresh;
    if need_daily_reset {
        user.quest_milestones_claimed.clear();
        user.quest_reset_day = today;
    }
    if need_weekly_reset {
        user.quest_reset_week = this_week;
    }
    true
}

fn maybe_reset_daily_quests(user: &mut UserRecord) -> bool {
    maybe_reset_quests_at(user, Utc::now())
}

fn compute_quest_completion_pct(user: &UserRecord) -> u8 {
    if user.quests.is_empty() {
        return 0;
    }
    let done = user
        .quests
        .iter()
        .filter(|q| q.progress >= q.target || q.claimed)
        .count();
    ((done * 100) / user.quests.len()).min(100) as u8
}

fn milestone_chest_rewards(milestone: u8) -> Option<(i64, i64, i64)> {
    match milestone {
        25 => Some((100, 0, 25)),
        50 => Some((200, 15, 50)),
        75 => Some((350, 30, 100)),
        100 => Some((600, 75, 200)),
        _ => None,
    }
}

fn advance_quest_metric(user: &mut UserRecord, metric_key: &str, amount: u32) {
    maybe_reset_daily_quests(user);
    for q in &mut user.quests {
        if q.metric_key == metric_key {
            q.progress = q.progress.saturating_add(amount).min(q.target);
        }
    }
}

// ============================================================================
// 1. DAILY 7/30-DAY CHECK-IN
// ============================================================================

pub async fn checkin(
    State(state): State<AppState>,
    AuthUser(mut user): AuthUser,
) -> AppResult<Json<Value>> {
    let now = Utc::now();
    let today = gmt7_day_key(now);
    let yesterday = gmt7_yesterday_key(now);

    if user.last_checkin_date.as_deref() == Some(today.as_str()) {
        return Err(AppError::conflict(
            "ALREADY_CHECKED_IN",
            "You have already claimed today's check-in reward",
        ));
    }

    let next_streak = if user.last_checkin_date.as_deref() == Some(yesterday.as_str()) {
        user.checkin_streak.saturating_add(1)
    } else {
        1
    };

    let runtime_cfg = state.get_runtime_config().await?;
    let mult = i64::from(runtime_cfg.reward_multiplier());

    let table7 = checkin_7_day_table();
    let day7_idx = ((next_streak - 1) % 7) as usize;
    let r7 = &table7[day7_idx];

    let table30 = checkin_30_day_table();
    let day30_idx = ((next_streak - 1) % 30) as usize;
    let r30 = &table30[day30_idx];

    let reward_elc = (i64::from(r7.atoms) + i64::from(r30.atoms / 2)) * mult;
    let reward_atm = (i64::from(r7.quantum_crystals) + i64::from(r30.quantum_crystals)) * mult;
    let reward_dust = (i64::from(r7.atom_dust) + i64::from(r30.atom_dust / 2)) * mult;

    let mut bonus_cards = Vec::new();
    if let Some(pack_id) = r7.bonus_pack_id.or(r30.bonus_pack_id) {
        let opened = open_booster_pack(
            pack_id,
            BoosterDropRates::STANDARD,
            user.pity_counter,
            rand::random(),
        );
        for cid in opened.cards {
            bonus_cards.push((cid, 1u32));
        }
    }

    user.checkin_streak = next_streak;
    user.last_checkin_date = Some(today.clone());
    state.store.update_user(&user).await?;

    let res = state
        .store
        .apply_economy_mutation(EconomyMutationRequest {
            user_id: user.id.clone(),
            idempotency_key: format!("checkin:{}:{today}", user.id),
            kind: "daily_checkin".to_string(),
            delta_elc: reward_elc,
            delta_atm: reward_atm,
            delta_dust: reward_dust,
            add_cards: bonus_cards.clone(),
            remove_cards: Vec::new(),
            add_items: Vec::new(),
            remove_items: Vec::new(),
            set_pity_counter: None,
            set_pack_pity: None,
            add_xp: 75,
            ref_id: Some(format!("streak_{next_streak}")),
            note: format!("Daily check-in streak day {next_streak}"),
        })
        .await?;

    Ok(Json(json!({
        "streak": next_streak,
        "date": today,
        "multiplier": mult,
        "rewards": {
            "elc": reward_elc,
            "atm": reward_atm,
            "atom_dust": reward_dust,
            "bonus_cards": bonus_cards.into_iter().map(|(c, _)| c).collect::<Vec<_>>(),
        },
        "user": res.user.to_public(),
    })))
}

// ============================================================================
// 2. DAILY / WEEKLY QUESTS + 25/50/75/100% MILESTONE CHESTS
// ============================================================================

pub async fn get_quests(
    State(state): State<AppState>,
    AuthUser(mut user): AuthUser,
) -> AppResult<Json<Value>> {
    if maybe_reset_daily_quests(&mut user) {
        state.store.update_user(&user).await?;
    }
    let pct = compute_quest_completion_pct(&user);
    let milestones: Vec<Value> = [25u8, 50, 75, 100]
        .into_iter()
        .map(|m| {
            let (elc, atm, dust) = milestone_chest_rewards(m).unwrap_or((0, 0, 0));
            json!({
                "threshold": m,
                "eligible": pct >= m,
                "claimed": user.quest_milestones_claimed.contains(&m),
                "rewards": { "elc": elc, "atm": atm, "atom_dust": dust },
            })
        })
        .collect();

    Ok(Json(json!({
        "completion_pct": pct,
        "quests": user.quests,
        "milestones": milestones,
    })))
}

#[derive(Debug, Deserialize)]
pub struct ClaimQuestRequest {
    pub quest_id: Option<String>,
    pub milestone: Option<u8>,
}

pub async fn claim_quest(
    State(state): State<AppState>,
    AuthUser(mut user): AuthUser,
    Json(req): Json<ClaimQuestRequest>,
) -> AppResult<Json<Value>> {
    maybe_reset_daily_quests(&mut user);
    let runtime_cfg = state.get_runtime_config().await?;
    let mult = i64::from(runtime_cfg.reward_multiplier());

    if let Some(ms) = req.milestone {
        let (elc, atm, dust) = milestone_chest_rewards(ms).ok_or_else(|| {
            AppError::bad_request("Milestone must be one of 25, 50, 75, or 100")
        })?;
        let pct = compute_quest_completion_pct(&user);
        if pct < ms {
            return Err(AppError::bad_request_code(
                "MILESTONE_NOT_REACHED",
                format!("Quest completion {pct}% has not reached {ms}%"),
            ));
        }
        if user.quest_milestones_claimed.contains(&ms) {
            return Err(AppError::conflict(
                "MILESTONE_ALREADY_CLAIMED",
                format!("Milestone chest {ms}% already claimed"),
            ));
        }
        user.quest_milestones_claimed.push(ms);
        state.store.update_user(&user).await?;

        let res = state
            .store
            .apply_economy_mutation(EconomyMutationRequest {
                user_id: user.id.clone(),
                idempotency_key: format!("quest_ms:{}:{}:{}", user.id, user.quest_reset_day, ms),
                kind: "quest_milestone".to_string(),
                delta_elc: elc * mult,
                delta_atm: atm * mult,
                delta_dust: dust * mult,
                add_cards: Vec::new(),
                remove_cards: Vec::new(),
                add_items: Vec::new(),
                remove_items: Vec::new(),
                set_pity_counter: None,
            set_pack_pity: None,
                add_xp: 100,
                ref_id: Some(format!("milestone_{ms}")),
                note: format!("Claimed {ms}% quest milestone chest"),
            })
            .await?;

        return Ok(Json(json!({
            "milestone": ms,
            "rewards": { "elc": elc * mult, "atm": atm * mult, "atom_dust": dust * mult },
            "user": res.user.to_public(),
        })));
    }

    let qid = req
        .quest_id
        .as_deref()
        .ok_or_else(|| AppError::bad_request("Provide quest_id or milestone"))?;

    let quest = user
        .quests
        .iter_mut()
        .find(|q| q.quest_id == qid)
        .ok_or_else(|| AppError::not_found(format!("Quest '{qid}' not found")))?;

    if quest.claimed {
        return Err(AppError::conflict(
            "QUEST_ALREADY_CLAIMED",
            "Quest reward already claimed",
        ));
    }
    if quest.progress < quest.target {
        return Err(AppError::bad_request_code(
            "QUEST_INCOMPLETE",
            format!("Quest progress {}/{} is not complete", quest.progress, quest.target),
        ));
    }

    let reward_elc = i64::from(quest.reward_elc) * mult;
    let reward_dust = i64::from(quest.reward_dust) * mult;
    let reward_xp = u64::from(quest.reward_xp);
    quest.claimed = true;

    let reset_day = user.quest_reset_day.clone();
    state.store.update_user(&user).await?;

    let res = state
        .store
        .apply_economy_mutation(EconomyMutationRequest {
            user_id: user.id.clone(),
            idempotency_key: format!("quest:{}:{reset_day}:{qid}", user.id),
            kind: "quest_claim".to_string(),
            delta_elc: reward_elc,
            delta_atm: 0,
            delta_dust: reward_dust,
            add_cards: Vec::new(),
            remove_cards: Vec::new(),
            add_items: Vec::new(),
            remove_items: Vec::new(),
            set_pity_counter: None,
            set_pack_pity: None,
            add_xp: reward_xp,
            ref_id: Some(qid.to_string()),
            note: format!("Claimed quest {qid}"),
        })
        .await?;

    Ok(Json(json!({
        "quest_id": qid,
        "rewards": { "elc": reward_elc, "atom_dust": reward_dust, "xp": reward_xp },
        "user": res.user.to_public(),
    })))
}

pub async fn claim_all_quests(
    State(state): State<AppState>,
    AuthUser(mut user): AuthUser,
) -> AppResult<Json<Value>> {
    maybe_reset_daily_quests(&mut user);
    let runtime_cfg = state.get_runtime_config().await?;
    let mult = i64::from(runtime_cfg.reward_multiplier());

    let mut total_elc = 0i64;
    let mut total_atm = 0i64;
    let mut total_dust = 0i64;
    let mut total_xp = 0u64;
    let mut claimed_quests = Vec::new();
    let mut claimed_milestones = Vec::new();

    for q in &mut user.quests {
        if !q.claimed && q.progress >= q.target {
            q.claimed = true;
            total_elc += i64::from(q.reward_elc) * mult;
            total_dust += i64::from(q.reward_dust) * mult;
            total_xp += u64::from(q.reward_xp);
            claimed_quests.push(q.quest_id.clone());
        }
    }

    let pct = compute_quest_completion_pct(&user);
    for ms in [25u8, 50, 75, 100] {
        if pct >= ms && !user.quest_milestones_claimed.contains(&ms) {
            if let Some((e, a, d)) = milestone_chest_rewards(ms) {
                user.quest_milestones_claimed.push(ms);
                total_elc += e * mult;
                total_atm += a * mult;
                total_dust += d * mult;
                total_xp += 100;
                claimed_milestones.push(ms);
            }
        }
    }

    if claimed_quests.is_empty() && claimed_milestones.is_empty() {
        return Ok(Json(json!({
            "claimed_quests": [],
            "claimed_milestones": [],
            "rewards": { "elc": 0, "atm": 0, "atom_dust": 0, "xp": 0 },
            "user": user.to_public(),
        })));
    }

    state.store.update_user(&user).await?;
    let res = state
        .store
        .apply_economy_mutation(EconomyMutationRequest {
            user_id: user.id.clone(),
            idempotency_key: format!("quest_claim_all:{}:{}", user.id, uuid::Uuid::new_v4()),
            kind: "quest_claim_all".to_string(),
            delta_elc: total_elc,
            delta_atm: total_atm,
            delta_dust: total_dust,
            add_cards: Vec::new(),
            remove_cards: Vec::new(),
            add_items: Vec::new(),
            remove_items: Vec::new(),
            set_pity_counter: None,
            set_pack_pity: None,
            add_xp: total_xp,
            ref_id: Some(format!("{}q+{}m", claimed_quests.len(), claimed_milestones.len())),
            note: "Claimed all completed quests & milestones".to_string(),
        })
        .await?;

    Ok(Json(json!({
        "claimed_quests": claimed_quests,
        "claimed_milestones": claimed_milestones,
        "rewards": {
            "elc": total_elc,
            "atm": total_atm,
            "atom_dust": total_dust,
            "xp": total_xp,
        },
        "user": res.user.to_public(),
    })))
}

// ============================================================================
// 3. DAILY LUCKY SPIN (1 FREE/DAY)
// ============================================================================

pub async fn daily_spin(
    State(state): State<AppState>,
    AuthUser(mut user): AuthUser,
) -> AppResult<Json<Value>> {
    let today = gmt7_day_key(Utc::now());
    if user.last_spin_date.as_deref() == Some(today.as_str()) {
        return Err(AppError::conflict(
            "ALREADY_SPUN_TODAY",
            "Daily Lucky Spin can only be used once per day",
        ));
    }

    let runtime_cfg = state.get_runtime_config().await?;
    let mult = i64::from(runtime_cfg.reward_multiplier());
    let slice = roll_daily_lucky_spin(rand::random());

    let reward_elc = i64::from(slice.atoms) * mult;
    let reward_atm = i64::from(slice.quantum_crystals) * mult;
    let reward_dust = i64::from(slice.atom_dust) * mult;

    let mut bonus_cards = Vec::new();
    if let Some(pack_id) = slice.pack_id {
        let rates = if pack_id == "pack_quantum_premium" {
            BoosterDropRates::QUANTUM_PREMIUM
        } else {
            BoosterDropRates::STANDARD
        };
        let opened = open_booster_pack(pack_id, rates, user.pity_counter, rand::random());
        for cid in opened.cards {
            bonus_cards.push((cid, 1u32));
        }
    }

    user.last_spin_date = Some(today.clone());
    state.store.update_user(&user).await?;

    let res = state
        .store
        .apply_economy_mutation(EconomyMutationRequest {
            user_id: user.id.clone(),
            idempotency_key: format!("daily_spin:{}:{today}", user.id),
            kind: "daily_spin".to_string(),
            delta_elc: reward_elc,
            delta_atm: reward_atm,
            delta_dust: reward_dust,
            add_cards: bonus_cards.clone(),
            remove_cards: Vec::new(),
            add_items: Vec::new(),
            remove_items: Vec::new(),
            set_pity_counter: None,
            set_pack_pity: None,
            add_xp: 40,
            ref_id: Some(slice.id.to_string()),
            note: format!("Daily Lucky Spin: {}", slice.label_vi),
        })
        .await?;

    Ok(Json(json!({
        "slice": slice,
        "multiplier": mult,
        "rewards": {
            "elc": reward_elc,
            "atm": reward_atm,
            "atom_dust": reward_dust,
            "bonus_cards": bonus_cards.into_iter().map(|(c, _)| c).collect::<Vec<_>>(),
        },
        "user": res.user.to_public(),
    })))
}

// ============================================================================
// 4. FLASH LAB 30s QUIZ (SERVER-VERIFIED)
// ============================================================================

pub async fn flash_lab_start(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
) -> AppResult<Json<Value>> {
    let seed: u64 = rand::random();
    let sampled = sample_flash_lab_session(seed, 8);
    let session_id = uuid::Uuid::new_v4().to_string();
    let now = Utc::now();
    let expires_at = now + Duration::seconds(45); // 30s quiz + 15s network grace

    let session = FlashLabSession {
        session_id: session_id.clone(),
        user_id: user.id.clone(),
        question_ids: sampled.iter().map(|q| q.id.to_string()).collect(),
        started_at: now,
        expires_at,
        submitted: false,
    };

    state
        .flash_lab_sessions
        .write()
        .await
        .insert(session_id.clone(), session);

    // Strip `correct_index` before returning to client!
    let client_questions: Vec<Value> = sampled
        .into_iter()
        .map(|q| {
            json!({
                "id": q.id,
                "prompt_vi": q.prompt_vi,
                "choices": q.choices,
                "difficulty": q.difficulty,
            })
        })
        .collect();

    Ok(Json(json!({
        "session_id": session_id,
        "duration_secs": 30,
        "expires_at": expires_at,
        "questions": client_questions,
    })))
}

#[derive(Debug, Deserialize)]
pub struct FlashLabAnswer {
    pub question_id: String,
    pub choice_index: usize,
}

#[derive(Debug, Deserialize)]
pub struct FlashLabSubmitRequest {
    pub session_id: String,
    pub answers: Vec<FlashLabAnswer>,
}

pub async fn flash_lab_submit(
    State(state): State<AppState>,
    AuthUser(mut user): AuthUser,
    Json(req): Json<FlashLabSubmitRequest>,
) -> AppResult<Json<Value>> {
    let session = {
        let mut map = state.flash_lab_sessions.write().await;
        let s = map
            .get_mut(&req.session_id)
            .ok_or_else(|| AppError::not_found("Flash Lab session not found"))?;
        if s.user_id != user.id {
            return Err(AppError::forbidden("Session does not belong to you"));
        }
        if s.submitted {
            return Err(AppError::conflict(
                "SESSION_ALREADY_SUBMITTED",
                "Flash Lab session already graded",
            ));
        }
        if Utc::now() > s.expires_at {
            return Err(AppError::bad_request_code(
                "SESSION_EXPIRED",
                "30-second Flash Lab window expired",
            ));
        }
        s.submitted = true;
        s.clone()
    };

    let bank = flash_lab_quiz_bank();
    let mut correct = 0u32;
    let mut graded = Vec::new();

    for ans in &req.answers {
        if !session.question_ids.iter().any(|id| id == &ans.question_id) {
            continue;
        }
        if let Some(q) = bank.iter().find(|q| q.id == ans.question_id) {
            let is_correct = ans.choice_index == q.correct_index;
            if is_correct {
                correct += 1;
            }
            graded.push(json!({
                "question_id": q.id,
                "correct": is_correct,
                "correct_index": q.correct_index,
                "explanation_vi": q.explanation_vi,
            }));
        }
    }

    let runtime_cfg = state.get_runtime_config().await?;
    let mult = i64::from(runtime_cfg.reward_multiplier());
    let reward_elc = i64::from(correct) * 25 * mult;
    let reward_dust = i64::from(correct) * 5 * mult;
    let reward_xp = u64::from(correct) * 20;

    if correct >= 5 {
        advance_quest_metric(&mut user, "flash_lab_clears", 1);
        state.store.update_user(&user).await?;
    }

    let res = state
        .store
        .apply_economy_mutation(EconomyMutationRequest {
            user_id: user.id.clone(),
            idempotency_key: format!("flash_lab:{}:{}", user.id, session.session_id),
            kind: "flash_lab_reward".to_string(),
            delta_elc: reward_elc,
            delta_atm: 0,
            delta_dust: reward_dust,
            add_cards: Vec::new(),
            remove_cards: Vec::new(),
            add_items: Vec::new(),
            remove_items: Vec::new(),
            set_pity_counter: None,
            set_pack_pity: None,
            add_xp: reward_xp,
            ref_id: Some(session.session_id),
            note: format!("Flash Lab 30s score: {correct}/{}", session.question_ids.len()),
        })
        .await?;

    Ok(Json(json!({
        "correct_count": correct,
        "total_questions": session.question_ids.len(),
        "graded": graded,
        "rewards": {
            "elc": reward_elc,
            "atom_dust": reward_dust,
            "xp": reward_xp,
        },
        "user": res.user.to_public(),
    })))
}

// ============================================================================
// 5. PERIODIC DEX GROUP MILESTONE CLAIM
// ============================================================================

#[derive(Debug, Deserialize)]
pub struct DexClaimRequest {
    pub family: ElementFamily,
}

pub async fn dex_claim(
    State(state): State<AppState>,
    AuthUser(mut user): AuthUser,
    Json(req): Json<DexClaimRequest>,
) -> AppResult<Json<Value>> {
    let family_key = format!("{:?}", req.family);
    if user.claimed_dex_groups.iter().any(|g| g == &family_key) {
        return Err(AppError::conflict(
            "DEX_GROUP_ALREADY_CLAIMED",
            format!("Periodic Dex milestone '{family_key}' has already been claimed"),
        ));
    }

    let required_elements = elements_by_family(req.family);
    let unlocked_count = required_elements
        .iter()
        .filter(|e| user.unlocked_elements.contains(&e.atomic_number))
        .count();

    if unlocked_count < required_elements.len() {
        return Err(AppError::bad_request_code(
            "DEX_GROUP_INCOMPLETE",
            format!(
                "Unlocked {unlocked_count}/{} elements in family {:?}",
                required_elements.len(),
                req.family
            ),
        ));
    }

    let milestone = periodic_dex_milestones()
        .into_iter()
        .find(|m| m.family == req.family)
        .ok_or_else(|| AppError::not_found("Dex milestone not found"))?;

    let runtime_cfg = state.get_runtime_config().await?;
    let mult = i64::from(runtime_cfg.reward_multiplier());
    let reward_elc = i64::from(milestone.reward_atoms) * mult;
    let reward_atm = 50 * mult;
    let reward_dust = i64::from(milestone.reward_dust) * mult;
    let title_id = format!("title_dex_{}", family_key.to_ascii_lowercase());

    user.claimed_dex_groups.push(family_key.clone());
    state.store.update_user(&user).await?;

    let res = state
        .store
        .apply_economy_mutation(EconomyMutationRequest {
            user_id: user.id.clone(),
            idempotency_key: format!("dex_claim:{}:{family_key}", user.id),
            kind: "dex_milestone".to_string(),
            delta_elc: reward_elc,
            delta_atm: reward_atm,
            delta_dust: reward_dust,
            add_cards: Vec::new(),
            remove_cards: Vec::new(),
            add_items: vec![title_id.clone()],
            remove_items: Vec::new(),
            set_pity_counter: None,
            set_pack_pity: None,
            add_xp: 250,
            ref_id: Some(family_key),
            note: format!("Periodic Dex completion: {}", milestone.unlock_title_vi),
        })
        .await?;

    Ok(Json(json!({
        "family": req.family,
        "unlocked_title_id": title_id,
        "unlocked_title_vi": milestone.unlock_title_vi,
        "rewards": {
            "elc": reward_elc,
            "atm": reward_atm,
            "atom_dust": reward_dust,
        },
        "user": res.user.to_public(),
    })))
}

// ============================================================================
// 6. ROGUELIKE LAB TOWER (15 FLOORS)
// ============================================================================

#[derive(Debug, Default, Deserialize)]
pub struct TowerStartRequest {
    pub deck_id: Option<String>,
    pub seed: Option<u64>,
}

pub async fn tower_start(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
    body: Option<Json<TowerStartRequest>>,
) -> AppResult<Json<Value>> {
    let req = body.map(|Json(b)| b).unwrap_or_default();
    let deck = req
        .deck_id
        .as_deref()
        .and_then(|did| user.decks.iter().find(|d| d.id == did))
        .map(|d| d.card_ids.clone())
        .or_else(|| {
            user.decks
                .first()
                .filter(|d| d.card_ids.len() == STANDARD_DECK_SIZE)
                .map(|d| d.card_ids.clone())
        })
        .unwrap_or_else(|| preset_decks()[0].card_ids.clone());

    let seed = req.seed.unwrap_or_else(rand::random);
    let run = LabTowerRun::start(seed, deck)
        .map_err(|e| AppError::bad_request_code("TOWER_START_ERROR", e.to_string()))?;
    let match_state = run
        .start_floor_match(&user.display_name)
        .map_err(|e| AppError::bad_request_code("TOWER_MATCH_ERROR", e.to_string()))?;
    let boss = tower_floor_boss(run.current_floor)
        .map_err(|e| AppError::bad_request(e.to_string()))?;

    let session = TowerActiveSession {
        user_id: user.id.clone(),
        run: run.clone(),
        match_state: Some(match_state.clone()),
        updated_at: Utc::now(),
    };
    state
        .tower_sessions
        .write()
        .await
        .insert(user.id.clone(), session);

    Ok(Json(json!({
        "run": run,
        "boss": boss,
        "match_state": match_state,
    })))
}

#[derive(Debug, Deserialize)]
pub struct TowerActionRequest {
    pub action: TcgAction,
}

pub async fn tower_action(
    State(state): State<AppState>,
    AuthUser(mut user): AuthUser,
    Json(req): Json<TowerActionRequest>,
) -> AppResult<Json<Value>> {
    let (player_outcome, ai_events, updated_run, updated_match, floor_cleared_reward) = {
        let mut sessions = state.tower_sessions.write().await;
        let sess = sessions
            .get_mut(&user.id)
            .ok_or_else(|| AppError::not_found("No active Lab Tower run; call /tower/start first"))?;
        let m = sess
            .match_state
            .as_mut()
            .ok_or_else(|| AppError::bad_request("No active floor battle; pick reward or restart"))?;

        let player_outcome = m
            .apply_action(0, req.action)
            .map_err(|e| AppError::bad_request_code("INVALID_MOVE", e.to_string()))?;

        let mut ai_events = Vec::new();
        let floor = sess.run.current_floor;
        let difficulty = if floor <= 5 {
            AiDifficulty::Novice
        } else if floor <= 10 {
            AiDifficulty::Chemist
        } else {
            AiDifficulty::Professor
        };

        // Execute Boss AI actions until turn returns to player 0 or match ends
        let mut guard = 0usize;
        while m.winner.is_none() && m.active_player == 1 && guard < 16 {
            guard += 1;
            let ai_act = choose_tcg_ai_action(m, 1, difficulty, sess.run.seed ^ (guard as u64));
            match m.apply_action(1, ai_act) {
                Ok(out) => ai_events.extend(out.events),
                Err(_) => {
                    let _ = m.apply_action(1, TcgAction::EndTurn);
                    break;
                }
            }
        }

        let mut floor_reward: Option<(u8, u32)> = None;
        if m.winner == Some(0) {
            let boss = tower_floor_boss(floor)
                .map_err(|e| AppError::Internal(e.to_string()))?;
            let _ = sess.run.record_floor_victory();
            floor_reward = Some((floor, boss.atom_reward));
        }

        sess.updated_at = Utc::now();
        (
            player_outcome,
            ai_events,
            sess.run.clone(),
            m.clone(),
            floor_reward,
        )
    };

    let mut reward_elc = 0i64;
    if let Some((cleared_floor, base_atoms)) = floor_cleared_reward {
        let runtime_cfg = state.get_runtime_config().await?;
        let mult = i64::from(runtime_cfg.reward_multiplier());
        reward_elc = i64::from(base_atoms) * mult;

        user.tower_best_floor = user.tower_best_floor.max(cleared_floor);
        user.tower_floor = cleared_floor.saturating_add(1).min(TOWER_MAX_FLOOR);
        advance_quest_metric(&mut user, "tower_floors", 1);
        state.store.update_user(&user).await?;

        let res = state
            .store
            .apply_economy_mutation(EconomyMutationRequest {
                user_id: user.id.clone(),
                idempotency_key: format!(
                    "tower_clear:{}:{}:f{cleared_floor}",
                    user.id, updated_run.seed
                ),
                kind: "tower_floor_clear".to_string(),
                delta_elc: reward_elc,
                delta_atm: if cleared_floor == TOWER_MAX_FLOOR {
                    150 * mult
                } else {
                    0
                },
                delta_dust: 20 * mult,
                add_cards: Vec::new(),
                remove_cards: Vec::new(),
                add_items: Vec::new(),
                remove_items: Vec::new(),
                set_pity_counter: None,
            set_pack_pity: None,
                add_xp: 90,
                ref_id: Some(format!("tower_floor_{cleared_floor}")),
                note: format!("Cleared Lab Tower Floor {cleared_floor}"),
            })
            .await?;
        user = res.user;
    }

    Ok(Json(json!({
        "player_outcome": player_outcome,
        "ai_events": ai_events,
        "run": updated_run,
        "match_state": updated_match,
        "floor_reward_elc": reward_elc,
        "user": user.to_public(),
    })))
}

#[derive(Debug, Deserialize)]
pub struct TowerPickRewardRequest {
    pub choice_index: usize,
}

pub async fn tower_pick_reward(
    State(state): State<AppState>,
    AuthUser(mut user): AuthUser,
    Json(req): Json<TowerPickRewardRequest>,
) -> AppResult<Json<Value>> {
    let (run, next_match, boss) = {
        let mut sessions = state.tower_sessions.write().await;
        let sess = sessions
            .get_mut(&user.id)
            .ok_or_else(|| AppError::not_found("No active Lab Tower run"))?;
        let next_floor = sess
            .run
            .pick_draft_option(req.choice_index)
            .map_err(|e| AppError::bad_request_code("INVALID_DRAFT_CHOICE", e.to_string()))?;
        let next_match = sess
            .run
            .start_floor_match(&user.display_name)
            .map_err(|e| AppError::bad_request(e.to_string()))?;
        let boss = tower_floor_boss(next_floor)
            .map_err(|e| AppError::bad_request(e.to_string()))?;
        sess.match_state = Some(next_match.clone());
        sess.updated_at = Utc::now();
        (sess.run.clone(), next_match, boss)
    };

    user.tower_floor = run.current_floor;
    state.store.update_user(&user).await?;

    Ok(Json(json!({
        "run": run,
        "boss": boss,
        "match_state": next_match,
    })))
}

// ============================================================================
// 7. VALIDATED MATCH REWARD / WIN STREAK / RANK UP
// ============================================================================

#[derive(Debug, Deserialize)]
pub struct MatchRewardRequest {
    pub mode: String,
    pub won: bool,
    pub reactions_triggered: Option<u32>,
    pub fusions_synthesized: Option<u32>,
    pub valence_boosts: Option<u32>,
    /// Optional element symbols used during the match (Duel or MOBA) that earn Shared Mastery XP.
    #[serde(default)]
    pub elements_used: Vec<String>,
    /// Optional MOBA hero ID used during the match (auto-maps to element symbol for Shared Mastery XP).
    pub hero_id: Option<String>,
    pub idempotency_key: String,
}

pub async fn match_reward(
    State(state): State<AppState>,
    AuthUser(mut user): AuthUser,
    Json(req): Json<MatchRewardRequest>,
) -> AppResult<Json<Value>> {
    let mode = req.mode.trim().to_ascii_lowercase();
    if !matches!(mode.as_str(), "tcg" | "duel" | "moba" | "ranked" | "blitz") {
        return Err(AppError::bad_request(
            "mode must be one of 'tcg', 'duel', 'moba', 'ranked', 'blitz'",
        ));
    }
    if req.idempotency_key.trim().is_empty() {
        return Err(AppError::bad_request("idempotency_key is required"));
    }

    let reactions = req.reactions_triggered.unwrap_or(0).min(15);
    let fusions = req.fusions_synthesized.unwrap_or(0).min(5);
    let valences = req.valence_boosts.unwrap_or(0).min(10);

    let prev_tier = rank_for_elo(user.rank_mmr).tier;
    if req.won {
        user.wins += 1;
        user.win_streak += 1;
        user.rank_mmr = user.rank_mmr.saturating_add(25 + user.win_streak.min(5) * 4);
    } else {
        user.losses += 1;
        user.win_streak = 0;
        user.rank_mmr = user.rank_mmr.saturating_sub(12).max(800);
    }
    let new_tier_info = rank_for_elo(user.rank_mmr);
    let ranked_up = new_tier_info.tier > prev_tier;

    advance_quest_metric(&mut user, "reactions_triggered", reactions);
    advance_quest_metric(&mut user, "fusions_synthesized", fusions);
    advance_quest_metric(&mut user, "valence_boosts", valences);
    if mode == "moba" {
        advance_quest_metric(&mut user, "moba_matches", 1);
    }
    if req.won {
        if mode == "tcg" || mode == "duel" || mode == "blitz" || mode == "ranked" {
            advance_quest_metric(&mut user, "tcg_wins", 1);
        }
        if mode == "ranked" {
            advance_quest_metric(&mut user, "ranked_wins", 1);
        }
    }

    // Shared Mastery Lv.1–10 XP across Duel & MOBA
    let mut mastery_symbols: Vec<String> = Vec::new();
    for raw_sym in req.elements_used.iter().take(6) {
        if let Some(elem) = elementa_core::elements::element_by_symbol(raw_sym.trim()) {
            let sym = elem.symbol.to_string();
            if !mastery_symbols.contains(&sym) {
                mastery_symbols.push(sym);
            }
        }
    }
    if let Some(ref hid) = req.hero_id {
        let hero_sym = elementa_core::moba::moba_heroes_catalog()
            .iter()
            .find(|h| h.id == hid.trim())
            .map(|h| h.symbol.to_string())
            .or_else(|| {
                hid.trim()
                    .strip_prefix("hero_elem_")
                    .and_then(|s| elementa_core::elements::element_by_symbol(s))
                    .map(|e| e.symbol.to_string())
            });
        if let Some(sym) = hero_sym {
            if !mastery_symbols.contains(&sym) {
                mastery_symbols.push(sym);
            }
        }
    }
    let mastery_xp_gain: u32 = (if req.won { 90 } else { 35 }) + reactions.min(10) * 5;
    let mut mastery_updates = Vec::new();
    for sym in mastery_symbols {
        if let Some((new_xp, new_lvl)) = user.add_element_mastery_xp(&sym, mastery_xp_gain) {
            mastery_updates.push(json!({
                "symbol": sym,
                "xp_gained": mastery_xp_gain,
                "mastery_xp": new_xp,
                "mastery_level": new_lvl,
            }));
        }
    }

    state.store.update_user(&user).await?;

    let runtime_cfg = state.get_runtime_config().await?;
    let mult = i64::from(runtime_cfg.reward_multiplier());
    let base_elc: i64 = if req.won { 90 } else { 35 };
    let streak_bonus: i64 = if req.won {
        i64::from(user.win_streak.min(5)) * 15
    } else {
        0
    };
    let reaction_bonus: i64 = i64::from(reactions) * 5;
    let rank_up_atm: i64 = if ranked_up { 50 * mult } else { 0 };
    let total_elc = (base_elc + streak_bonus + reaction_bonus) * mult;
    let total_dust = (if req.won { 15 } else { 5 }) * mult;
    let total_xp = if req.won { 120 } else { 45 };

    let res = state
        .store
        .apply_economy_mutation(EconomyMutationRequest {
            user_id: user.id.clone(),
            idempotency_key: format!("match:{}:{}", user.id, req.idempotency_key.trim()),
            kind: format!("match_reward_{mode}"),
            delta_elc: total_elc,
            delta_atm: rank_up_atm,
            delta_dust: total_dust,
            add_cards: Vec::new(),
            remove_cards: Vec::new(),
            add_items: Vec::new(),
            remove_items: Vec::new(),
            set_pity_counter: None,
            set_pack_pity: None,
            add_xp: total_xp,
            ref_id: Some(req.idempotency_key),
            note: format!("Match reward ({mode}, won={})", req.won),
        })
        .await?;

    state.cache.invalidate_leaderboard().await;

    Ok(Json(json!({
        "won": req.won,
        "ranked_up": ranked_up,
        "new_rank_tier": new_tier_info.name_vi,
        "win_streak": res.user.win_streak,
        "idempotent_replay": res.idempotent_replay,
        "mastery_updates": mastery_updates,
        "rewards": {
            "elc": total_elc,
            "atm": rank_up_atm,
            "atom_dust": total_dust,
            "xp": total_xp,
        },
        "user": res.user.to_public(),
    })))
}
