use crate::auth::AuthUser;
use crate::error::{AppError, AppResult};
use crate::models::{MatchHistoryRecord, MatchReplayRecord, MatchSnapshotRecord};
use crate::state::AppState;
use axum::extract::{Path, Query, State};
use axum::http::StatusCode;
use axum::Json;
use chrono::Utc;
use elementa_core::ai::AiDifficulty;
use elementa_core::cards::preset_decks;
use elementa_core::duel::{duel_starter_decks, DuelMode, DuelState};
use elementa_core::moba::{MobaMatchState, MobaMode};
use serde::Deserialize;
use serde_json::{json, Value};

const MAX_REPLAY_BYTES: usize = 1_500_000; // 1.5 MB cap for compact JSON/binary event logs

// ============================================================================
// 1. MATCH SNAPSHOT SAVE / RESTORE / CLEAR (F5 & NETWORK DROP AUTO-RECONNECT)
// ============================================================================

#[derive(Debug, Deserialize)]
pub struct SaveSnapshotRequest {
    pub match_id: String,
    pub mode: String, // "tcg" | "moba"
    #[serde(default)]
    pub turn_or_tick: u64,
    pub state: Value,
    #[serde(default)]
    pub metadata: Value,
}

#[derive(Debug, Deserialize)]
pub struct SnapshotQuery {
    pub mode: Option<String>,
}

fn normalize_match_mode(raw: &str) -> AppResult<String> {
    match raw.trim().to_ascii_lowercase().as_str() {
        "tcg" | "duel" => Ok("tcg".to_string()),
        "moba" | "moba_3v3" | "moba_5v5" => Ok("moba".to_string()),
        other => Err(AppError::bad_request_code(
            "INVALID_MATCH_MODE",
            format!("Unsupported match mode '{other}'; expected 'tcg' or 'moba'"),
        )),
    }
}

pub async fn save_snapshot(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
    Json(req): Json<SaveSnapshotRequest>,
) -> AppResult<Json<Value>> {
    let match_id = req.match_id.trim();
    if match_id.is_empty() || match_id.len() > 128 {
        return Err(AppError::bad_request("match_id must be 1..=128 characters"));
    }
    let mode = normalize_match_mode(&req.mode)?;
    let now = Utc::now();

    let existing = state
        .store
        .get_match_snapshot(&user.id, Some(&mode))
        .await?;
    let snapshot = MatchSnapshotRecord {
        id: existing
            .as_ref()
            .map(|e| e.id.clone())
            .unwrap_or_else(|| format!("snap_{}", uuid::Uuid::new_v4().simple())),
        user_id: user.id.clone(),
        match_id: match_id.to_string(),
        mode,
        turn_or_tick: req.turn_or_tick,
        state: req.state,
        metadata: req.metadata,
        created_at: existing.map(|e| e.created_at).unwrap_or(now),
        updated_at: now,
    };

    let saved = state.store.save_match_snapshot(snapshot).await?;
    Ok(Json(json!({
        "saved": true,
        "snapshot": saved,
    })))
}

pub async fn get_snapshot(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
    Query(q): Query<SnapshotQuery>,
) -> AppResult<Json<Value>> {
    let mode = match q.mode.as_deref() {
        Some(raw) if !raw.trim().is_empty() => Some(normalize_match_mode(raw)?),
        _ => None,
    };
    let snapshot = state
        .store
        .get_match_snapshot(&user.id, mode.as_deref())
        .await?;
    Ok(Json(json!({
        "has_snapshot": snapshot.is_some(),
        "snapshot": snapshot,
    })))
}

pub async fn clear_snapshot(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
    Query(q): Query<SnapshotQuery>,
) -> AppResult<Json<Value>> {
    let mode = match q.mode.as_deref() {
        Some(raw) if !raw.trim().is_empty() => Some(normalize_match_mode(raw)?),
        _ => None,
    };
    let deleted = state
        .store
        .delete_match_snapshot(&user.id, mode.as_deref())
        .await?;
    Ok(Json(json!({
        "cleared": true,
        "deleted_count": deleted,
    })))
}

// ============================================================================
// 2. MATCH REPLAY STORAGE (SAVE, LIST, FETCH, DELETE)
// ============================================================================

#[derive(Debug, Deserialize)]
pub struct SaveReplayRequest {
    pub match_id: Option<String>,
    pub mode: String, // "tcg" | "moba"
    pub title: Option<String>,
    pub opponent_name: Option<String>,
    pub result: Option<String>, // "win" | "loss" | "draw"
    pub duration_secs: Option<u32>,
    pub format: Option<String>, // "json" | "binary_b64"
    pub events: Value,
    #[serde(default)]
    pub summary: Value,
    #[serde(default)]
    pub is_public: bool,
}

#[derive(Debug, Deserialize)]
pub struct ListReplaysQuery {
    pub mode: Option<String>,
    pub page: Option<u64>,
    pub limit: Option<u64>,
}

pub async fn save_replay(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
    Json(req): Json<SaveReplayRequest>,
) -> AppResult<(StatusCode, Json<Value>)> {
    let mode = normalize_match_mode(&req.mode)?;
    let encoded_size = serde_json::to_vec(&req.events)
        .map(|b| b.len())
        .unwrap_or(usize::MAX);
    if encoded_size > MAX_REPLAY_BYTES {
        return Err(AppError::bad_request_code(
            "REPLAY_TOO_LARGE",
            "Replay payload exceeds 1.5 MB compact log limit",
        ));
    }

    let format = match req.format.as_deref().unwrap_or("json").trim() {
        "binary_b64" => "binary_b64".to_string(),
        _ => "json".to_string(),
    };
    let result = match req
        .result
        .as_deref()
        .unwrap_or("win")
        .trim()
        .to_ascii_lowercase()
        .as_str()
    {
        "win" => "win",
        "loss" => "loss",
        _ => "draw",
    }
    .to_string();

    let match_id = req
        .match_id
        .filter(|s| !s.trim().is_empty())
        .unwrap_or_else(|| format!("{}_{}", mode, uuid::Uuid::new_v4().simple()));
    let opponent = req
        .opponent_name
        .filter(|s| !s.trim().is_empty())
        .unwrap_or_else(|| "AI Opponent".to_string());
    let title = req
        .title
        .filter(|s| !s.trim().is_empty())
        .unwrap_or_else(|| format!("{} vs {}", user.display_name, opponent));

    let record = MatchReplayRecord {
        id: format!("rpl_{}", uuid::Uuid::new_v4().simple()),
        match_id,
        user_id: user.id.clone(),
        display_name: user.display_name.clone(),
        mode,
        title,
        opponent_name: opponent,
        result,
        duration_secs: req.duration_secs.unwrap_or(0),
        format,
        events: req.events,
        summary: req.summary,
        is_public: req.is_public,
        created_at: Utc::now(),
    };

    let saved = state.store.save_match_replay(record).await?;
    Ok((
        StatusCode::CREATED,
        Json(json!({
            "replay": saved,
        })),
    ))
}

pub async fn list_replays(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
    Query(q): Query<ListReplaysQuery>,
) -> AppResult<Json<Value>> {
    let mode = match q.mode.as_deref() {
        Some(raw) if !raw.trim().is_empty() => Some(normalize_match_mode(raw)?),
        _ => None,
    };
    let page = q.page.unwrap_or(1).max(1);
    let limit = q.limit.unwrap_or(20).clamp(1, 100);
    let (replays, total) = state
        .store
        .list_match_replays(Some(&user.id), mode.as_deref(), page, limit)
        .await?;

    // Compact list omits full raw events array to keep response snappy
    let summaries: Vec<Value> = replays
        .into_iter()
        .map(|r| {
            let event_count = r.events.as_array().map(|a| a.len()).unwrap_or(0);
            json!({
                "id": r.id,
                "match_id": r.match_id,
                "user_id": r.user_id,
                "display_name": r.display_name,
                "mode": r.mode,
                "title": r.title,
                "opponent_name": r.opponent_name,
                "result": r.result,
                "duration_secs": r.duration_secs,
                "format": r.format,
                "event_count": event_count,
                "summary": r.summary,
                "is_public": r.is_public,
                "created_at": r.created_at,
            })
        })
        .collect();

    Ok(Json(json!({
        "page": page,
        "limit": limit,
        "total": total,
        "replays": summaries,
    })))
}

pub async fn get_replay(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
    Path(replay_id): Path<String>,
) -> AppResult<Json<Value>> {
    let replay = state
        .store
        .get_match_replay(&replay_id)
        .await?
        .ok_or_else(|| AppError::not_found("Replay not found"))?;

    if replay.user_id != user.id && !replay.is_public && !user.role.is_admin() {
        return Err(AppError::forbidden("You do not have permission to view this replay"));
    }

    Ok(Json(json!({ "replay": replay })))
}

pub async fn delete_replay(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
    Path(replay_id): Path<String>,
) -> AppResult<Json<Value>> {
    let deleted = state.store.delete_match_replay(&replay_id, &user.id).await?;
    if !deleted {
        return Err(AppError::not_found("Replay not found"));
    }
    Ok(Json(json!({ "deleted": true, "id": replay_id })))
}

// ============================================================================
// 3. REST MATCHMAKING (AI 4 LEVELS, CUSTOM 6-CHAR ROOMS, HISTORY & RECORDING)
// ============================================================================

#[derive(Debug, Deserialize)]
pub struct MatchmakingStartRequest {
    pub game_mode: String,        // "tcg" | "moba"
    pub queue_type: String,       // "ai" | "ranked" | "casual" | "custom"
    pub ai_difficulty: Option<String>, // "easy" | "medium" | "hard" | "master"
    pub moba_format: Option<String>,   // "3v3" | "5v5"
    pub hero_id: Option<String>,
    pub deck_card_ids: Option<Vec<String>>,
    pub auto_bot_fill: Option<bool>,
    pub bot_timeout_secs: Option<u64>,
    pub room_name: Option<String>,
}

pub async fn start_matchmaking(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
    Json(req): Json<MatchmakingStartRequest>,
) -> AppResult<Json<Value>> {
    let gm = normalize_match_mode(&req.game_mode)?;
    let qtype = req.queue_type.trim().to_ascii_lowercase();
    let bot_timeout = req.bot_timeout_secs.unwrap_or(15).clamp(3, 60);
    let auto_bot_fill = req.auto_bot_fill.unwrap_or(true);

    match qtype.as_str() {
        "ai" => {
            let diff = AiDifficulty::parse_str(req.ai_difficulty.as_deref().unwrap_or("medium"))
                .map_err(AppError::bad_request)?;
            let seed: u64 = rand::random();
            let match_id = format!("{}_ai_{}", gm, uuid::Uuid::new_v4().simple());

            if gm == "tcg" {
                let starters = duel_starter_decks();
                let p0_main = req
                    .deck_card_ids
                    .filter(|d| d.len() >= 40)
                    .unwrap_or_else(|| starters[0].main_deck.clone());
                let p0_extra = starters[0].extra_deck.clone();
                let p1_main = starters[1].main_deck.clone();
                let p1_extra = starters[1].extra_deck.clone();
                let bot_name = match diff {
                    AiDifficulty::Novice => "Bot Tân Thủ (Dễ)",
                    AiDifficulty::Chemist => "Bot Hóa Sĩ (Trung bình)",
                    AiDifficulty::Professor => "Bot Giáo Sư (Khó)",
                    AiDifficulty::Master => "Bot Viện Sĩ (Cao thủ)",
                };
                let duel_state = DuelState::new(
                    seed,
                    DuelMode::Standard,
                    seed,
                    true,
                    user.display_name.clone(),
                    p0_main,
                    p0_extra,
                    bot_name,
                    p1_main,
                    p1_extra,
                )
                .map_err(|e| AppError::bad_request(e.to_string()))?;

                return Ok(Json(json!({
                    "match_id": match_id,
                    "game_mode": "tcg",
                    "queue_type": "ai",
                    "is_bot_match": true,
                    "ai_difficulty": diff,
                    "ai_level": diff.level(),
                    "bot_name": bot_name,
                    "seed": seed,
                    "state": duel_state,
                })));
            }

            let moba_mode = if req
                .moba_format
                .as_deref()
                .is_some_and(|f| f.eq_ignore_ascii_case("5v5"))
            {
                MobaMode::FiveVsFive
            } else {
                MobaMode::ThreeVsThree
            };
            let hero_pick = req.hero_id.as_deref().unwrap_or("hero_na_brawler");
            let blue: Vec<&str> = match moba_mode {
                MobaMode::ThreeVsThree => vec![hero_pick, "hero_fe_warden", "hero_cu_striker"],
                MobaMode::FiveVsFive => vec![
                    hero_pick,
                    "hero_fe_warden",
                    "hero_cu_striker",
                    "hero_he_guardian",
                    "hero_au_mage",
                ],
            };
            let red: Vec<&str> = match moba_mode {
                MobaMode::ThreeVsThree => vec!["hero_cl_toxic", "hero_o_arsonist", "hero_ba_titan"],
                MobaMode::FiveVsFive => vec![
                    "hero_cl_toxic",
                    "hero_o_arsonist",
                    "hero_ba_titan",
                    "hero_u_nuke",
                    "hero_al_thermite",
                ],
            };
            let moba_state = MobaMatchState::new(moba_mode, &blue, &red);
            Ok(Json(json!({
                "match_id": match_id,
                "game_mode": "moba",
                "moba_format": if moba_mode == MobaMode::FiveVsFive { "5v5" } else { "3v5" }.replace("3v5", "3v3"),
                "queue_type": "ai",
                "is_bot_match": true,
                "ai_difficulty": diff,
                "ai_level": diff.level(),
                "seed": seed,
                "state": moba_state,
            })))
        }
        "custom" => {
            let room_code = state
                .ws_hub
                .create_room_rest(
                    &user,
                    &gm,
                    req.room_name,
                    req.deck_card_ids,
                )
                .await;
            Ok(Json(json!({
                "game_mode": gm,
                "queue_type": "custom",
                "room_code": room_code,
                "host_user_id": user.id,
                "ws_instructions": "Connect to /ws and send start_room once your friend joins with this 6-character code.",
            })))
        }
        "ranked" | "casual" => Ok(Json(json!({
            "game_mode": gm,
            "queue_type": qtype,
            "auto_bot_fill": auto_bot_fill,
            "bot_timeout_secs": bot_timeout,
            "ws_action": {
                "type": "queue_join",
                "mode": if gm == "tcg" { if qtype == "ranked" { "duel" } else { "casual" } } else { "moba" },
                "auto_bot_fill": auto_bot_fill,
                "bot_timeout_secs": bot_timeout,
                "ai_difficulty": req.ai_difficulty.unwrap_or_else(|| "medium".to_string()),
            },
            "online_ccu": state.ws_hub.online_ccu().await,
            "active_matches": state.ws_hub.active_matches_count().await,
        }))),
        other => Err(AppError::bad_request(format!(
            "Unsupported queue_type '{other}'; expected 'ai', 'ranked', 'casual', or 'custom'"
        ))),
    }
}

#[derive(Debug, Deserialize)]
pub struct CreateRoomRestRequest {
    pub game_mode: String, // "tcg" | "moba"
    pub room_name: Option<String>,
    pub deck_card_ids: Option<Vec<String>>,
}

pub async fn create_room_rest(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
    Json(req): Json<CreateRoomRestRequest>,
) -> AppResult<(StatusCode, Json<Value>)> {
    let gm = normalize_match_mode(&req.game_mode)?;
    let room_code = state
        .ws_hub
        .create_room_rest(&user, &gm, req.room_name.clone(), req.deck_card_ids)
        .await;
    Ok((
        StatusCode::CREATED,
        Json(json!({
            "room_code": room_code,
            "game_mode": gm,
            "host_user_id": user.id,
            "host_name": user.display_name,
        })),
    ))
}

#[derive(Debug, Default, Deserialize)]
pub struct JoinRoomRestRequest {
    pub deck_card_ids: Option<Vec<String>>,
}

pub async fn join_room_rest(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
    Path(code): Path<String>,
    body: Option<Json<JoinRoomRestRequest>>,
) -> AppResult<Json<Value>> {
    let deck = body.and_then(|Json(b)| b.deck_card_ids);
    let summary = state
        .ws_hub
        .join_room_rest(&user, &code, deck)
        .await
        .map_err(AppError::bad_request)?;
    Ok(Json(summary))
}

pub async fn get_room_rest(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Path(code): Path<String>,
) -> AppResult<Json<Value>> {
    let info = state
        .ws_hub
        .get_room_info(&code)
        .await
        .ok_or_else(|| AppError::not_found("Room not found"))?;
    Ok(Json(info))
}

#[derive(Debug, Deserialize)]
pub struct RecordMatchHistoryRequest {
    pub match_id: Option<String>,
    pub mode: String, // "tcg" | "moba"
    #[serde(default)]
    pub ranked: bool,
    #[serde(default)]
    pub opponent_id: Option<String>,
    pub won: bool,
    #[serde(default)]
    pub summary: Value,
}

pub async fn record_match_history(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
    Json(req): Json<RecordMatchHistoryRequest>,
) -> AppResult<(StatusCode, Json<Value>)> {
    let mode = normalize_match_mode(&req.mode)?;
    let now = Utc::now();
    let mut player_ids = vec![user.id.clone()];
    if let Some(ref opp) = req.opponent_id {
        if !opp.trim().is_empty() && opp != &user.id {
            player_ids.push(opp.clone());
        }
    }
    let winner_id = if req.won {
        Some(user.id.clone())
    } else {
        req.opponent_id.clone()
    };
    let rec = MatchHistoryRecord {
        id: format!("mh_{}", uuid::Uuid::new_v4().simple()),
        match_id: req
            .match_id
            .filter(|s| !s.trim().is_empty())
            .unwrap_or_else(|| format!("{}_{}", mode, uuid::Uuid::new_v4().simple())),
        mode,
        ranked: req.ranked,
        player_ids,
        winner_id,
        summary: req.summary,
        started_at: now,
        ended_at: now,
    };
    state.store.record_match_history(rec.clone()).await?;
    Ok((StatusCode::CREATED, Json(json!({ "match": rec }))))
}

#[derive(Debug, Deserialize)]
pub struct MatchHistoryQuery {
    pub limit: Option<u64>,
}

pub async fn get_match_history(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
    Query(q): Query<MatchHistoryQuery>,
) -> AppResult<Json<Value>> {
    let limit = q.limit.unwrap_or(20).clamp(1, 100);
    let matches = state.store.list_match_history(&user.id, limit).await?;
    Ok(Json(json!({
        "count": matches.len(),
        "matches": matches,
    })))
}

// ============================================================================
// 4. ACTIVE BROADCAST BANNER (HTTP READ FOR INITIAL SPA LOAD)
// ============================================================================

pub async fn get_active_broadcast(State(state): State<AppState>) -> AppResult<Json<Value>> {
    let cfg = state.get_runtime_config().await?;
    let now = Utc::now();
    let active = cfg
        .active_broadcast
        .filter(|b| b.expires_at.is_none_or(|exp| exp > now));
    Ok(Json(json!({
        "active": active.is_some(),
        "banner": active,
    })))
}

/// Helper to return a default deck if a client omits deck_card_ids.
#[allow(dead_code)]
pub fn default_tcg_deck() -> Vec<String> {
    preset_decks()[0].card_ids.clone()
}
