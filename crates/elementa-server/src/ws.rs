use crate::auth::authenticate_token;
use crate::models::{BroadcastBanner, UserRecord};
use crate::state::AppState;
use axum::extract::ws::{Message, WebSocket, WebSocketUpgrade};
use axum::extract::{Query, State};
use axum::response::IntoResponse;
use chrono::Utc;
use elementa_core::ai::AiDifficulty;
use elementa_core::cards::preset_decks;
use elementa_core::duel::{duel_starter_decks, DuelAction, DuelMode, DuelState};
use elementa_core::tcg::{TcgAction, TcgMatchState, TcgMode, STANDARD_DECK_SIZE};
use futures_util::{SinkExt, StreamExt};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{Duration, Instant};
use tokio::sync::{mpsc, RwLock};

type WsTx = mpsc::UnboundedSender<String>;

#[derive(Debug, Deserialize)]
pub struct WsQuery {
    pub token: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum WsClientMsg {
    Auth {
        token: String,
    },
    Ping,
    QueueJoin {
        mode: Option<String>,
        deck_card_ids: Option<Vec<String>>,
        extra_deck_card_ids: Option<Vec<String>>,
        auto_bot_fill: Option<bool>,
        bot_timeout_secs: Option<u64>,
        ai_difficulty: Option<String>,
    },
    QueueLeave,
    CreateRoom {
        game_mode: String,
        room_name: Option<String>,
        seed: Option<u64>,
        deck_card_ids: Option<Vec<String>>,
        extra_deck_card_ids: Option<Vec<String>>,
        duel_mode: Option<DuelMode>,
        auto_skip_empty_phases: Option<bool>,
        custom_mode: Option<bool>,
    },
    JoinRoom {
        room_code: String,
        deck_card_ids: Option<Vec<String>>,
        extra_deck_card_ids: Option<Vec<String>>,
    },
    LeaveRoom {
        room_code: String,
    },
    StartRoom {
        room_code: String,
    },
    TcgAction {
        match_id: String,
        action: TcgAction,
    },
    DuelAction {
        match_id: String,
        action: DuelAction,
    },
    ReconnectMatch {
        match_id: String,
    },
    ChatSend {
        channel: Option<String>,
        message: String,
    },
    ChallengeSend {
        target_user_id: String,
        deck_card_ids: Option<Vec<String>>,
    },
    ChallengeAccept {
        challenge_id: String,
        deck_card_ids: Option<Vec<String>>,
    },
    ChallengeDecline {
        challenge_id: String,
    },
}

#[derive(Debug, Clone, Serialize)]
pub struct MatchPlayerSummary {
    pub seat: usize,
    pub user_id: String,
    pub display_name: String,
    pub rank_mmr: u32,
}

#[derive(Debug, Clone)]
struct QueueEntry {
    user_id: String,
    display_name: String,
    rank_mmr: u32,
    mode: String,
    deck: Vec<String>,
    extra_deck: Option<Vec<String>>,
    queue_ticket: u64,
}

#[derive(Debug, Clone)]
struct RoomMember {
    user_id: String,
    display_name: String,
    rank_mmr: u32,
    deck: Option<Vec<String>>,
    extra_deck: Option<Vec<String>>,
}

#[derive(Debug, Clone)]
struct CustomRoom {
    game_mode: String, // "tcg", "duel", or "moba"
    host_user_id: String,
    custom_mode: bool,
    duel_mode: DuelMode,
    auto_skip_empty_phases: bool,
    seed: Option<u64>,
    members: Vec<RoomMember>,
    started_match_id: Option<String>,
}

#[derive(Debug, Clone)]
struct DirectChallenge {
    challenger_id: String,
    challenger_name: String,
    challenger_mmr: u32,
    challenger_deck: Option<Vec<String>>,
    target_id: String,
    created_at: Instant,
}

#[derive(Debug)]
struct LiveTcgMatch {
    match_id: String,
    ranked: bool,
    player_ids: [String; 2],
    state: TcgMatchState,
    disconnected_since: [Option<Instant>; 2],
    disconnect_epoch: [u64; 2],
}

#[derive(Debug)]
struct LiveDuelMatch {
    match_id: String,
    ranked: bool,
    player_ids: [String; 2],
    state: DuelState,
    disconnected_since: [Option<Instant>; 2],
    disconnect_epoch: [u64; 2],
}

#[derive(Default)]
struct HubInner {
    /// user_id -> map<conn_id, sender>
    connections: HashMap<String, HashMap<u64, WsTx>>,
    queue: Vec<QueueEntry>,
    rooms: HashMap<String, CustomRoom>,
    matches: HashMap<String, LiveTcgMatch>,
    duel_matches: HashMap<String, LiveDuelMatch>,
    challenges: HashMap<String, DirectChallenge>,
}

/// Unified real-time WebSocket Hub for Ranked Matchmaking, Custom TCG/MOBA Rooms,
/// Server-Authoritative TCG PvP, Disconnect/Reconnect Grace Period, Chat, Direct Challenges,
/// and Admin Inbox Broadcast Notifications.
pub struct WsHub {
    inner: RwLock<HubInner>,
    next_conn_id: AtomicU64,
    next_match_num: AtomicU64,
    reconnect_grace_secs: u64,
}

impl WsHub {
    pub fn new(reconnect_grace_secs: u64) -> Self {
        Self {
            inner: RwLock::new(HubInner::default()),
            next_conn_id: AtomicU64::new(1),
            next_match_num: AtomicU64::new(1),
            reconnect_grace_secs: reconnect_grace_secs.max(1),
        }
    }

    pub async fn online_ccu(&self) -> usize {
        self.inner.read().await.connections.len()
    }

    pub async fn active_matches_count(&self) -> usize {
        let inner = self.inner.read().await;
        let tcg = inner
            .matches
            .values()
            .filter(|m| m.state.winner.is_none())
            .count();
        let duel = inner
            .duel_matches
            .values()
            .filter(|m| m.state.winner.is_none())
            .count();
        tcg + duel
    }

    pub async fn active_rooms_count(&self) -> usize {
        self.inner.read().await.rooms.len()
    }

    pub async fn send_to_user(&self, user_id: &str, payload: &serde_json::Value) {
        let Ok(text) = serde_json::to_string(payload) else {
            return;
        };
        let inner = self.inner.read().await;
        if let Some(conns) = inner.connections.get(user_id) {
            for tx in conns.values() {
                let _ = tx.send(text.clone());
            }
        }
    }

    pub async fn broadcast_all(&self, payload: &serde_json::Value) {
        let Ok(text) = serde_json::to_string(payload) else {
            return;
        };
        let inner = self.inner.read().await;
        for conns in inner.connections.values() {
            for tx in conns.values() {
                let _ = tx.send(text.clone());
            }
        }
    }

    /// Push a real-time inbox badge notification to targeted users or all online users (`None`).
    pub async fn push_inbox_notification(
        &self,
        target_user_ids: Option<&[String]>,
        mail_id: &str,
        title: &str,
        is_global: bool,
    ) {
        let payload = serde_json::json!({
            "type": "inbox_badge",
            "mail_id": mail_id,
            "title": title,
            "is_global": is_global,
            "timestamp": Utc::now().to_rfc3339(),
        });
        match target_user_ids {
            None => self.broadcast_all(&payload).await,
            Some(ids) => {
                for uid in ids {
                    self.send_to_user(uid, &payload).await;
                }
            }
        }
    }

    /// Push a global Broadcast Banner event over WebSocket to all connected clients.
    pub async fn broadcast_banner(&self, banner: &BroadcastBanner) {
        let payload = serde_json::json!({
            "type": "broadcast_banner",
            "id": banner.id,
            "message": banner.message,
            "severity": banner.severity,
            "created_by": banner.created_by,
            "created_at": banner.created_at,
            "expires_at": banner.expires_at,
        });
        self.broadcast_all(&payload).await;
    }

    /// Notify all connected clients that the active Broadcast Banner was cleared.
    pub async fn clear_broadcast_banner(&self) {
        let payload = serde_json::json!({
            "type": "broadcast_banner",
            "cleared": true,
            "message": "",
            "severity": "info",
            "timestamp": Utc::now().to_rfc3339(),
        });
        self.broadcast_all(&payload).await;
    }

    /// Create a 6-character Friend Custom Room from REST (shared live with WS Hub).
    pub async fn create_room_rest(
        &self,
        user: &UserRecord,
        game_mode: &str,
        _room_name: Option<String>,
        deck_card_ids: Option<Vec<String>>,
    ) -> String {
        let room_code = generate_room_code();
        let room = CustomRoom {
            game_mode: game_mode.to_string(),
            host_user_id: user.id.clone(),
            custom_mode: true,
            duel_mode: DuelMode::Standard,
            auto_skip_empty_phases: true,
            seed: None,
            members: vec![RoomMember {
                user_id: user.id.clone(),
                display_name: user.display_name.clone(),
                rank_mmr: user.rank_mmr,
                deck: deck_card_ids,
                extra_deck: None,
            }],
            started_match_id: None,
        };
        self.inner.write().await.rooms.insert(room_code.clone(), room);
        room_code
    }

    /// Join an existing 6-character Friend Custom Room from REST and notify WS room members.
    pub async fn join_room_rest(
        &self,
        user: &UserRecord,
        room_code: &str,
        deck_card_ids: Option<Vec<String>>,
    ) -> Result<serde_json::Value, String> {
        let code = room_code.trim().to_uppercase();
        let (gm, host_id, members_summary, member_ids) = {
            let mut hub = self.inner.write().await;
            let room = hub
                .rooms
                .get_mut(&code)
                .ok_or_else(|| "Room not found".to_string())?;
            let max_players = if room.game_mode == "moba" { 10 } else { 2 };
            if !room.members.iter().any(|m| m.user_id == user.id) {
                if room.members.len() >= max_players {
                    return Err("Room is full".to_string());
                }
                room.members.push(RoomMember {
                    user_id: user.id.clone(),
                    display_name: user.display_name.clone(),
                    rank_mmr: user.rank_mmr,
                    deck: deck_card_ids,
                    extra_deck: None,
                });
            }
            let summary: Vec<serde_json::Value> = room
                .members
                .iter()
                .map(|m| {
                    serde_json::json!({
                        "user_id": m.user_id,
                        "display_name": m.display_name,
                        "rank_mmr": m.rank_mmr,
                    })
                })
                .collect();
            let ids: Vec<String> = room.members.iter().map(|m| m.user_id.clone()).collect();
            (room.game_mode.clone(), room.host_user_id.clone(), summary, ids)
        };

        let ws_payload = serde_json::json!({
            "type": "room_joined",
            "room_code": code,
            "game_mode": gm,
            "user_id": user.id,
            "display_name": user.display_name,
            "members": member_ids,
        });
        for mid in &member_ids {
            self.send_to_user(mid, &ws_payload).await;
        }

        Ok(serde_json::json!({
            "room_code": code,
            "game_mode": gm,
            "host_user_id": host_id,
            "members": members_summary,
        }))
    }

    /// Inspect an active 6-character Custom Room.
    pub async fn get_room_info(&self, room_code: &str) -> Option<serde_json::Value> {
        let code = room_code.trim().to_uppercase();
        let hub = self.inner.read().await;
        let room = hub.rooms.get(&code)?;
        Some(serde_json::json!({
            "room_code": code,
            "game_mode": room.game_mode,
            "host_user_id": room.host_user_id,
            "started_match_id": room.started_match_id,
            "members": room.members.iter().map(|m| serde_json::json!({
                "user_id": m.user_id,
                "display_name": m.display_name,
                "rank_mmr": m.rank_mmr,
            })).collect::<Vec<_>>(),
        }))
    }

    fn alloc_conn_id(&self) -> u64 {
        self.next_conn_id.fetch_add(1, Ordering::Relaxed)
    }

    fn alloc_match_num(&self) -> u64 {
        self.next_match_num.fetch_add(1, Ordering::Relaxed)
    }
}

pub async fn ws_upgrade_handler(
    ws: WebSocketUpgrade,
    Query(query): Query<WsQuery>,
    State(state): State<AppState>,
) -> impl IntoResponse {
    ws.on_upgrade(move |socket| handle_ws_connection(socket, state, query.token))
}

async fn handle_ws_connection(socket: WebSocket, state: AppState, query_token: Option<String>) {
    let (mut ws_sender, mut ws_receiver) = socket.split();
    let (tx, mut rx) = mpsc::unbounded_channel::<String>();

    let writer_task = tokio::spawn(async move {
        while let Some(msg) = rx.recv().await {
            if ws_sender.send(Message::Text(msg)).await.is_err() {
                break;
            }
        }
    });

    let conn_id = state.ws_hub.alloc_conn_id();
    let mut authed_user: Option<UserRecord> = None;

    if let Some(tok) = query_token.as_deref().filter(|s| !s.trim().is_empty()) {
        match authenticate_token(&state, tok).await {
            Ok(user) => {
                register_connection_and_restore(&state, &user, conn_id, tx.clone()).await;
                authed_user = Some(user);
            }
            Err(err) => {
                send_error(&tx, "AUTH_FAILED", &err.to_string());
                drop(tx);
                let _ = writer_task.await;
                return;
            }
        }
    }

    while let Some(Ok(frame)) = ws_receiver.next().await {
        match frame {
            Message::Text(text) => {
                let started = Instant::now();
                let parsed: Result<WsClientMsg, _> = serde_json::from_str(&text);
                let msg = match parsed {
                    Ok(m) => m,
                    Err(e) => {
                        send_error(&tx, "INVALID_FRAME", &format!("Malformed WS JSON: {e}"));
                        state.metrics.record_ws_latency(started.elapsed());
                        continue;
                    }
                };

                match msg {
                    WsClientMsg::Auth { token } => {
                        match authenticate_token(&state, &token).await {
                            Ok(user) => {
                                register_connection_and_restore(&state, &user, conn_id, tx.clone())
                                    .await;
                                authed_user = Some(user);
                            }
                            Err(err) => {
                                send_error(&tx, "AUTH_FAILED", &err.to_string());
                            }
                        }
                    }
                    WsClientMsg::Ping => {
                        let _ = tx.send(
                            serde_json::json!({
                                "type": "pong",
                                "timestamp": Utc::now().to_rfc3339()
                            })
                            .to_string(),
                        );
                    }
                    other => {
                        let Some(ref user) = authed_user else {
                            send_error(
                                &tx,
                                "UNAUTHENTICATED",
                                "Authenticate first via ?token= or {\"type\":\"auth\",\"token\":...}",
                            );
                            state.metrics.record_ws_latency(started.elapsed());
                            continue;
                        };
                        handle_authed_message(&state, user, &tx, other).await;
                    }
                }
                state.metrics.record_ws_latency(started.elapsed());
            }
            Message::Close(_) => break,
            Message::Ping(_) | Message::Pong(_) | Message::Binary(_) => {}
        }
    }

    // Connection closed: clean up and trigger Disconnect Grace Period if in live match
    if let Some(user) = authed_user {
        handle_disconnect(&state, &user.id, conn_id).await;
    }

    drop(tx);
    let _ = writer_task.await;
}

async fn register_connection_and_restore(
    state: &AppState,
    user: &UserRecord,
    conn_id: u64,
    tx: WsTx,
) {
    enum RestoredMatch {
        Tcg {
            match_id: String,
            seat: usize,
            state: Box<TcgMatchState>,
            opp_id: String,
        },
        Duel {
            match_id: String,
            seat: usize,
            state: Box<DuelState>,
            opp_id: String,
        },
    }

    let mut active_restore: Option<RestoredMatch> = None;

    {
        let mut hub = state.ws_hub.inner.write().await;
        hub.connections
            .entry(user.id.clone())
            .or_default()
            .insert(conn_id, tx.clone());

        // Check live unfinished TCG matches
        for m in hub.matches.values_mut() {
            if m.state.winner.is_some() {
                continue;
            }
            if let Some(seat) = m.player_ids.iter().position(|id| id == &user.id) {
                let was_disconnected = m.disconnected_since[seat].is_some();
                m.disconnected_since[seat] = None;
                m.disconnect_epoch[seat] = m.disconnect_epoch[seat].wrapping_add(1);
                let opp_id = if was_disconnected {
                    m.player_ids[1 - seat].clone()
                } else {
                    String::new()
                };
                active_restore = Some(RestoredMatch::Tcg {
                    match_id: m.match_id.clone(),
                    seat,
                    state: Box::new(m.state.clone()),
                    opp_id,
                });
                break;
            }
        }

        // Check live unfinished v4.5 Yu-Gi-Oh! Duel matches
        if active_restore.is_none() {
            for m in hub.duel_matches.values_mut() {
                if m.state.winner.is_some() {
                    continue;
                }
                if let Some(seat) = m.player_ids.iter().position(|id| id == &user.id) {
                    let was_disconnected = m.disconnected_since[seat].is_some();
                    m.disconnected_since[seat] = None;
                    m.disconnect_epoch[seat] = m.disconnect_epoch[seat].wrapping_add(1);
                    let opp_id = if was_disconnected {
                        m.player_ids[1 - seat].clone()
                    } else {
                        String::new()
                    };
                    active_restore = Some(RestoredMatch::Duel {
                        match_id: m.match_id.clone(),
                        seat,
                        state: Box::new(m.state.clone()),
                        opp_id,
                    });
                    break;
                }
            }
        }
    }

    let active_match_id = active_restore.as_ref().map(|r| match r {
        RestoredMatch::Tcg { match_id, .. } | RestoredMatch::Duel { match_id, .. } => {
            match_id.as_str()
        }
    });

    let auth_ok = serde_json::json!({
        "type": "auth_ok",
        "user_id": user.id,
        "display_name": user.display_name,
        "role": user.role,
        "active_match_id": active_match_id,
    });
    let _ = tx.send(auth_ok.to_string());

    // Push any active unexpired Global Broadcast Banner immediately upon connect
    if let Ok(cfg) = state.get_runtime_config().await {
        if let Some(banner) = cfg.active_broadcast {
            if banner.expires_at.is_none_or(|exp| exp > Utc::now()) {
                let b_payload = serde_json::json!({
                    "type": "broadcast_banner",
                    "id": banner.id,
                    "message": banner.message,
                    "severity": banner.severity,
                    "created_by": banner.created_by,
                    "created_at": banner.created_at,
                    "expires_at": banner.expires_at,
                });
                let _ = tx.send(b_payload.to_string());
            }
        }
    }

    if let Some(restored) = active_restore {
        match restored {
            RestoredMatch::Tcg {
                match_id,
                seat,
                state: match_state,
                opp_id,
            } => {
                let reconnected = serde_json::json!({
                    "type": "match_reconnected",
                    "engine": "tcg",
                    "match_id": match_id,
                    "seat": seat,
                    "state": match_state,
                });
                let _ = tx.send(reconnected.to_string());
                if !opp_id.is_empty() {
                    state
                        .ws_hub
                        .send_to_user(
                            &opp_id,
                            &serde_json::json!({
                                "type": "opponent_reconnected",
                                "engine": "tcg",
                                "match_id": match_id,
                                "seat": seat,
                            }),
                        )
                        .await;
                }
            }
            RestoredMatch::Duel {
                match_id,
                seat,
                state: duel_state,
                opp_id,
            } => {
                let legal_actions = duel_state.compute_legal_actions(seat);
                let legal_chain = duel_state.compute_legal_chain_responses(seat);
                let reconnected = serde_json::json!({
                    "type": "match_reconnected",
                    "engine": "duel",
                    "match_id": match_id,
                    "seat": seat,
                    "state": duel_state,
                    "legal_actions": legal_actions,
                    "legal_chain_responses": legal_chain,
                });
                let _ = tx.send(reconnected.to_string());
                if !opp_id.is_empty() {
                    state
                        .ws_hub
                        .send_to_user(
                            &opp_id,
                            &serde_json::json!({
                                "type": "opponent_reconnected",
                                "engine": "duel",
                                "match_id": match_id,
                                "seat": seat,
                            }),
                        )
                        .await;
                }
            }
        }
    }
}

async fn handle_disconnect(state: &AppState, user_id: &str, conn_id: u64) {
    let mut pending_grace: Option<(String, bool, usize, u64, String)> = None;

    {
        let mut hub = state.ws_hub.inner.write().await;
        let still_online = if let Some(conns) = hub.connections.get_mut(user_id) {
            conns.remove(&conn_id);
            if conns.is_empty() {
                hub.connections.remove(user_id);
                false
            } else {
                true
            }
        } else {
            false
        };

        if !still_online {
            // Remove from matchmaking queue
            hub.queue.retain(|q| q.user_id != user_id);

            // Check live TCG matches for Disconnect Grace Period
            for m in hub.matches.values_mut() {
                if m.state.winner.is_some() {
                    continue;
                }
                if let Some(seat) = m.player_ids.iter().position(|id| id == user_id) {
                    m.disconnected_since[seat] = Some(Instant::now());
                    m.disconnect_epoch[seat] = m.disconnect_epoch[seat].wrapping_add(1);
                    let epoch = m.disconnect_epoch[seat];
                    let opp_id = m.player_ids[1 - seat].clone();
                    pending_grace = Some((m.match_id.clone(), false, seat, epoch, opp_id));
                    break;
                }
            }

            // Check live v4.5 Duel matches for Disconnect Grace Period
            if pending_grace.is_none() {
                for m in hub.duel_matches.values_mut() {
                    if m.state.winner.is_some() {
                        continue;
                    }
                    if let Some(seat) = m.player_ids.iter().position(|id| id == user_id) {
                        m.disconnected_since[seat] = Some(Instant::now());
                        m.disconnect_epoch[seat] = m.disconnect_epoch[seat].wrapping_add(1);
                        let epoch = m.disconnect_epoch[seat];
                        let opp_id = m.player_ids[1 - seat].clone();
                        pending_grace = Some((m.match_id.clone(), true, seat, epoch, opp_id));
                        break;
                    }
                }
            }
        }
    }

    if let Some((match_id, is_duel, seat, epoch, opp_id)) = pending_grace {
        let grace = state.ws_hub.reconnect_grace_secs;
        state
            .ws_hub
            .send_to_user(
                &opp_id,
                &serde_json::json!({
                    "type": "opponent_disconnected",
                    "engine": if is_duel { "duel" } else { "tcg" },
                    "match_id": match_id,
                    "seat": seat,
                    "grace_seconds": grace,
                }),
            )
            .await;

        let state_clone = state.clone();
        tokio::spawn(async move {
            tokio::time::sleep(Duration::from_secs(grace)).await;
            let forfeit_info = {
                let mut hub = state_clone.ws_hub.inner.write().await;
                if is_duel {
                    if let Some(m) = hub.duel_matches.get_mut(&match_id) {
                        if m.state.winner.is_none()
                            && m.disconnected_since[seat].is_some()
                            && m.disconnect_epoch[seat] == epoch
                        {
                            let winner_seat = 1 - seat;
                            m.state.winner = Some(winner_seat);
                            Some((
                                m.player_ids[winner_seat].clone(),
                                m.player_ids[seat].clone(),
                                winner_seat,
                                m.ranked,
                                serde_json::to_value(&m.state).unwrap_or(serde_json::Value::Null),
                            ))
                        } else {
                            None
                        }
                    } else {
                        None
                    }
                } else if let Some(m) = hub.matches.get_mut(&match_id) {
                    if m.state.winner.is_none()
                        && m.disconnected_since[seat].is_some()
                        && m.disconnect_epoch[seat] == epoch
                    {
                        let winner_seat = 1 - seat;
                        m.state.winner = Some(winner_seat);
                        Some((
                            m.player_ids[winner_seat].clone(),
                            m.player_ids[seat].clone(),
                            winner_seat,
                            m.ranked,
                            serde_json::to_value(&m.state).unwrap_or(serde_json::Value::Null),
                        ))
                    } else {
                        None
                    }
                } else {
                    None
                }
            };

            if let Some((winner_id, loser_id, winner_seat, ranked, final_state)) = forfeit_info {
                let msg = serde_json::json!({
                    "type": "match_forfeited",
                    "engine": if is_duel { "duel" } else { "tcg" },
                    "match_id": match_id,
                    "winner": winner_seat,
                    "reason": "Opponent failed to reconnect within grace period",
                    "state": final_state,
                });
                state_clone.ws_hub.send_to_user(&winner_id, &msg).await;
                state_clone.ws_hub.send_to_user(&loser_id, &msg).await;
                if ranked {
                    let _ = record_pvp_result(&state_clone, &winner_id, &loser_id).await;
                }
            }
        });
    }
}

async fn handle_authed_message(
    state: &AppState,
    user: &UserRecord,
    tx: &WsTx,
    msg: WsClientMsg,
) {
    match msg {
        WsClientMsg::QueueJoin {
            mode,
            deck_card_ids,
            extra_deck_card_ids,
            auto_bot_fill,
            bot_timeout_secs,
            ai_difficulty,
        } => {
            let mode_str = mode.unwrap_or_else(|| "ranked".to_string());
            let deck = if mode_str == "duel" || mode_str == "duel_speed" {
                deck_card_ids.unwrap_or_default()
            } else {
                resolve_player_deck(user, deck_card_ids)
            };
            let ticket = state.ws_hub.alloc_match_num();
            let mut paired: Option<(QueueEntry, QueueEntry)> = None;

            {
                let mut hub = state.ws_hub.inner.write().await;
                hub.queue.retain(|q| q.user_id != user.id);

                // Find closest MMR opponent in same mode
                let best_idx = hub
                    .queue
                    .iter()
                    .enumerate()
                    .filter(|(_, q)| q.mode == mode_str)
                    .min_by_key(|(_, q)| q.rank_mmr.abs_diff(user.rank_mmr))
                    .map(|(i, _)| i);

                let me = QueueEntry {
                    user_id: user.id.clone(),
                    display_name: user.display_name.clone(),
                    rank_mmr: user.rank_mmr,
                    mode: mode_str.clone(),
                    deck: deck.clone(),
                    extra_deck: extra_deck_card_ids.clone(),
                    queue_ticket: ticket,
                };

                if let Some(idx) = best_idx {
                    let opp = hub.queue.remove(idx);
                    paired = Some((opp, me));
                } else {
                    hub.queue.push(me);
                }
            }

            if let Some((p0, p1)) = paired {
                if p0.mode == "duel" || p0.mode == "duel_speed" {
                    let dmode = if p0.mode == "duel_speed" {
                        DuelMode::SpeedDuel
                    } else {
                        DuelMode::Standard
                    };
                    let (m0, e0) = resolve_duel_decks(
                        dmode,
                        if p0.deck.is_empty() { None } else { Some(p0.deck) },
                        p0.extra_deck,
                    );
                    let (m1, e1) = resolve_duel_decks(
                        dmode,
                        if p1.deck.is_empty() { None } else { Some(p1.deck) },
                        p1.extra_deck,
                    );
                    let _ = create_and_broadcast_duel_match(
                        state,
                        None,
                        true,
                        dmode,
                        true,
                        None,
                        (p0.user_id, p0.display_name, p0.rank_mmr, m0, e0),
                        (p1.user_id, p1.display_name, p1.rank_mmr, m1, e1),
                    )
                    .await;
                } else {
                    let _ = create_and_broadcast_tcg_match(
                        state,
                        None,
                        p0.mode == "ranked",
                        if p0.mode == "blitz" {
                            TcgMode::Blitz
                        } else {
                            TcgMode::Ranked
                        },
                        None,
                        (p0.user_id, p0.display_name, p0.rank_mmr, p0.deck),
                        (p1.user_id, p1.display_name, p1.rank_mmr, p1.deck),
                    )
                    .await;
                }
            } else {
                let enable_bot_fill = auto_bot_fill.unwrap_or(false);
                let timeout_secs = bot_timeout_secs.unwrap_or(15).clamp(1, 60);
                let _ = tx.send(
                    serde_json::json!({
                        "type": "queue_joined",
                        "mode": mode_str,
                        "rank_mmr": user.rank_mmr,
                        "auto_bot_fill": enable_bot_fill,
                        "bot_timeout_secs": if enable_bot_fill { Some(timeout_secs) } else { None },
                    })
                    .to_string(),
                );

                // Configurable Auto-Bot Fill fallback when human queue stays unmatched
                if enable_bot_fill {
                    let state_clone = state.clone();
                    let uid = user.id.clone();
                    let uname = user.display_name.clone();
                    let ummr = user.rank_mmr;
                    let qmode = mode_str.clone();
                    let diff = AiDifficulty::parse_str(
                        ai_difficulty.as_deref().unwrap_or("medium"),
                    )
                    .unwrap_or(AiDifficulty::Chemist);

                    tokio::spawn(async move {
                        tokio::time::sleep(Duration::from_secs(timeout_secs)).await;
                        let still_waiting = {
                            let mut hub = state_clone.ws_hub.inner.write().await;
                            if let Some(pos) = hub
                                .queue
                                .iter()
                                .position(|q| q.user_id == uid && q.queue_ticket == ticket)
                            {
                                hub.queue.remove(pos);
                                true
                            } else {
                                false
                            }
                        };
                        if !still_waiting {
                            return;
                        }

                        let seed: u64 = rand::random();
                        let match_id = format!("bot_{}_{}", qmode, uuid::Uuid::new_v4().simple());
                        let bot_name = match diff {
                            AiDifficulty::Novice => "Bot Tân Thủ (Dễ)",
                            AiDifficulty::Chemist => "Bot Hóa Sĩ (Trung bình)",
                            AiDifficulty::Professor => "Bot Giáo Sư (Khó)",
                            AiDifficulty::Master => "Bot Viện Sĩ (Cao thủ)",
                        };
                        let payload = serde_json::json!({
                            "type": "bot_match_found",
                            "match_id": match_id,
                            "mode": qmode,
                            "is_bot_match": true,
                            "ai_difficulty": diff,
                            "ai_level": diff.level(),
                            "bot_name": bot_name,
                            "seed": seed,
                            "player": {
                                "user_id": uid,
                                "display_name": uname,
                                "rank_mmr": ummr,
                            },
                        });
                        state_clone.ws_hub.send_to_user(&uid, &payload).await;
                    });
                }
            }
        }
        WsClientMsg::QueueLeave => {
            let mut hub = state.ws_hub.inner.write().await;
            hub.queue.retain(|q| q.user_id != user.id);
            let _ = tx.send(serde_json::json!({ "type": "queue_left" }).to_string());
        }
        WsClientMsg::CreateRoom {
            game_mode,
            room_name,
            seed,
            deck_card_ids,
            extra_deck_card_ids,
            duel_mode,
            auto_skip_empty_phases,
            custom_mode,
        } => {
            let gm = game_mode.trim().to_ascii_lowercase();
            if gm != "tcg" && gm != "duel" && gm != "moba" {
                send_error(
                    tx,
                    "INVALID_GAME_MODE",
                    "game_mode must be 'tcg', 'duel', or 'moba'",
                );
                return;
            }
            let room_code = generate_room_code();
            let display_room_name =
                room_name.unwrap_or_else(|| format!("{}'s Lab", user.display_name));
            let room = CustomRoom {
                game_mode: gm.clone(),
                host_user_id: user.id.clone(),
                custom_mode: custom_mode.unwrap_or(false),
                duel_mode: duel_mode.unwrap_or(DuelMode::Standard),
                auto_skip_empty_phases: auto_skip_empty_phases.unwrap_or(true),
                seed,
                members: vec![RoomMember {
                    user_id: user.id.clone(),
                    display_name: user.display_name.clone(),
                    rank_mmr: user.rank_mmr,
                    deck: deck_card_ids,
                    extra_deck: extra_deck_card_ids,
                }],
                started_match_id: None,
            };
            state
                .ws_hub
                .inner
                .write()
                .await
                .rooms
                .insert(room_code.clone(), room);
            let _ = tx.send(
                serde_json::json!({
                    "type": "room_created",
                    "room_code": room_code,
                    "room_name": display_room_name,
                    "game_mode": gm,
                    "host_user_id": user.id,
                })
                .to_string(),
            );
        }
        WsClientMsg::JoinRoom {
            room_code,
            deck_card_ids,
            extra_deck_card_ids,
        } => {
            let code = room_code.trim().to_uppercase();
            let result = {
                let mut hub = state.ws_hub.inner.write().await;
                if let Some(room) = hub.rooms.get_mut(&code) {
                    let max_players = if room.game_mode == "moba" { 10 } else { 2 };
                    if room.members.iter().any(|m| m.user_id == user.id) {
                        Ok((
                            room.game_mode.clone(),
                            room.members
                                .iter()
                                .map(|m| m.user_id.clone())
                                .collect::<Vec<_>>(),
                        ))
                    } else if room.members.len() >= max_players {
                        Err("Room is full")
                    } else {
                        room.members.push(RoomMember {
                            user_id: user.id.clone(),
                            display_name: user.display_name.clone(),
                            rank_mmr: user.rank_mmr,
                            deck: deck_card_ids,
                            extra_deck: extra_deck_card_ids,
                        });
                        Ok((
                            room.game_mode.clone(),
                            room.members
                                .iter()
                                .map(|m| m.user_id.clone())
                                .collect::<Vec<_>>(),
                        ))
                    }
                } else {
                    Err("Room not found")
                }
            };

            match result {
                Ok((gm, member_ids)) => {
                    let payload = serde_json::json!({
                        "type": "room_joined",
                        "room_code": code,
                        "game_mode": gm,
                        "user_id": user.id,
                        "display_name": user.display_name,
                        "members": member_ids,
                    });
                    for mid in member_ids {
                        state.ws_hub.send_to_user(&mid, &payload).await;
                    }
                }
                Err(reason) => send_error(tx, "ROOM_JOIN_FAILED", reason),
            }
        }
        WsClientMsg::LeaveRoom { room_code } => {
            let code = room_code.trim().to_uppercase();
            let mut hub = state.ws_hub.inner.write().await;
            if let Some(room) = hub.rooms.get_mut(&code) {
                room.members.retain(|m| m.user_id != user.id);
                if room.members.is_empty() {
                    hub.rooms.remove(&code);
                }
            }
            let _ = tx.send(
                serde_json::json!({
                    "type": "room_left",
                    "room_code": code,
                })
                .to_string(),
            );
        }
        WsClientMsg::StartRoom { room_code } => {
            let code = room_code.trim().to_uppercase();
            let room_opt = state.ws_hub.inner.read().await.rooms.get(&code).cloned();
            let Some(room) = room_opt else {
                send_error(tx, "ROOM_NOT_FOUND", "Room does not exist");
                return;
            };
            if room.host_user_id != user.id {
                send_error(tx, "NOT_ROOM_HOST", "Only the room host can start the match");
                return;
            }
            if room.members.len() < 2 {
                send_error(tx, "NEED_OPPONENT", "At least 2 players are required to start");
                return;
            }

            if room.game_mode == "tcg" {
                let p0 = &room.members[0];
                let p1 = &room.members[1];
                let deck0 = p0
                    .deck
                    .clone()
                    .unwrap_or_else(|| preset_decks()[0].card_ids.clone());
                let deck1 = p1
                    .deck
                    .clone()
                    .unwrap_or_else(|| preset_decks()[0].card_ids.clone());
                let tcg_mode = if room.custom_mode
                    || deck0.len() != STANDARD_DECK_SIZE
                    || deck1.len() != STANDARD_DECK_SIZE
                {
                    TcgMode::Custom
                } else {
                    TcgMode::Standard
                };
                if let Err(err) = create_and_broadcast_tcg_match(
                    state,
                    Some(code.clone()),
                    false,
                    tcg_mode,
                    room.seed,
                    (p0.user_id.clone(), p0.display_name.clone(), p0.rank_mmr, deck0),
                    (p1.user_id.clone(), p1.display_name.clone(), p1.rank_mmr, deck1),
                )
                .await
                {
                    send_error(tx, "MATCH_START_FAILED", &err);
                }
            } else if room.game_mode == "duel" {
                let p0 = &room.members[0];
                let p1 = &room.members[1];
                let (m0, e0) =
                    resolve_duel_decks(room.duel_mode, p0.deck.clone(), p0.extra_deck.clone());
                let (m1, e1) =
                    resolve_duel_decks(room.duel_mode, p1.deck.clone(), p1.extra_deck.clone());
                if let Err(err) = create_and_broadcast_duel_match(
                    state,
                    Some(code.clone()),
                    false,
                    room.duel_mode,
                    room.auto_skip_empty_phases,
                    room.seed,
                    (
                        p0.user_id.clone(),
                        p0.display_name.clone(),
                        p0.rank_mmr,
                        m0,
                        e0,
                    ),
                    (
                        p1.user_id.clone(),
                        p1.display_name.clone(),
                        p1.rank_mmr,
                        m1,
                        e1,
                    ),
                )
                .await
                {
                    send_error(tx, "MATCH_START_FAILED", &err);
                }
            } else {
                let match_id = format!("moba_{}", uuid::Uuid::new_v4());
                let payload = serde_json::json!({
                    "type": "moba_match_started",
                    "match_id": match_id,
                    "room_code": code,
                    "players": room.members.iter().enumerate().map(|(i, m)| serde_json::json!({
                        "seat": i,
                        "user_id": m.user_id,
                        "display_name": m.display_name,
                        "team": if i % 2 == 0 { "Blue" } else { "Red" },
                    })).collect::<Vec<_>>(),
                });
                for m in &room.members {
                    state.ws_hub.send_to_user(&m.user_id, &payload).await;
                }
            }
        }
        WsClientMsg::TcgAction { match_id, action } => {
            let outcome_res = {
                let mut hub = state.ws_hub.inner.write().await;
                match hub.matches.get_mut(&match_id) {
                    None => Err(("MATCH_NOT_FOUND", "Match not found".to_string())),
                    Some(live) => {
                        if let Some(seat_idx) = live.player_ids.iter().position(|id| id == &user.id) {
                            match live.state.apply_action(seat_idx, action) {
                                Ok(outcome) => Ok((
                                    seat_idx,
                                    outcome,
                                    live.state.clone(),
                                    live.player_ids.clone(),
                                    live.ranked,
                                )),
                                Err(tcg_err) => Err(("INVALID_MOVE", tcg_err.to_string())),
                            }
                        } else {
                            Err((
                                "NOT_IN_MATCH",
                                "You are not a participant in this match".to_string(),
                            ))
                        }
                    }
                }
            };

            match outcome_res {
                Err((code, msg_str)) => {
                    send_error(tx, code, &msg_str);
                }
                Ok((seat, outcome, new_state, player_ids, ranked)) => {
                    let update_msg = serde_json::json!({
                        "type": "tcg_state_update",
                        "match_id": match_id,
                        "actor_seat": seat,
                        "events": outcome.events,
                        "reactions": outcome.reactions_triggered,
                        "winner": outcome.winner,
                        "state": new_state,
                    });
                    for pid in &player_ids {
                        state.ws_hub.send_to_user(pid, &update_msg).await;
                    }

                    if let Some(win_seat) = outcome.winner {
                        let winner_id = &player_ids[win_seat];
                        let loser_id = &player_ids[1 - win_seat];
                        if ranked {
                            let _ = record_pvp_result(state, winner_id, loser_id).await;
                        }
                    }
                }
            }
        }
        WsClientMsg::DuelAction { match_id, action } => {
            let outcome_res = {
                let mut hub = state.ws_hub.inner.write().await;
                match hub.duel_matches.get_mut(&match_id) {
                    None => Err(("MATCH_NOT_FOUND", "Duel match not found".to_string())),
                    Some(live) => {
                        if let Some(seat_idx) = live.player_ids.iter().position(|id| id == &user.id)
                        {
                            match live.state.apply_action(seat_idx, action) {
                                Ok(outcome) => Ok((
                                    seat_idx,
                                    outcome,
                                    live.state.clone(),
                                    live.player_ids.clone(),
                                    live.ranked,
                                )),
                                Err(duel_err) => Err(("INVALID_MOVE", duel_err.to_string())),
                            }
                        } else {
                            Err((
                                "NOT_IN_MATCH",
                                "You are not a participant in this duel".to_string(),
                            ))
                        }
                    }
                }
            };

            match outcome_res {
                Err((code, msg_str)) => {
                    send_error(tx, code, &msg_str);
                }
                Ok((seat, outcome, new_state, player_ids, ranked)) => {
                    for (p_seat, pid) in player_ids.iter().enumerate() {
                        let legal_actions = new_state.compute_legal_actions(p_seat);
                        let legal_chain = new_state.compute_legal_chain_responses(p_seat);
                        let update_msg = serde_json::json!({
                            "type": "duel_state_update",
                            "match_id": match_id,
                            "actor_seat": seat,
                            "your_seat": p_seat,
                            "events": outcome.events,
                            "chain_resolutions": outcome.chain_resolutions,
                            "chemistry_clashes": outcome.chemistry_clashes,
                            "winner": outcome.winner,
                            "state": new_state,
                            "legal_actions": legal_actions,
                            "legal_chain_responses": legal_chain,
                        });
                        state.ws_hub.send_to_user(pid, &update_msg).await;
                    }

                    if let Some(win_seat) = outcome.winner {
                        let winner_id = &player_ids[win_seat];
                        let loser_id = &player_ids[1 - win_seat];
                        if ranked {
                            let _ = record_pvp_result(state, winner_id, loser_id).await;
                        }
                    }
                }
            }
        }
        WsClientMsg::ReconnectMatch { match_id } => {
            enum ReconnectPayload {
                Tcg(usize, Box<TcgMatchState>, String),
                Duel(usize, Box<DuelState>, String),
            }

            let restored = {
                let mut hub = state.ws_hub.inner.write().await;
                if let Some(live) = hub.matches.get_mut(&match_id) {
                    if let Some(seat) = live.player_ids.iter().position(|id| id == &user.id) {
                        live.disconnected_since[seat] = None;
                        live.disconnect_epoch[seat] = live.disconnect_epoch[seat].wrapping_add(1);
                        Ok(ReconnectPayload::Tcg(
                            seat,
                            Box::new(live.state.clone()),
                            live.player_ids[1 - seat].clone(),
                        ))
                    } else {
                        Err("You are not in this match")
                    }
                } else if let Some(live) = hub.duel_matches.get_mut(&match_id) {
                    if let Some(seat) = live.player_ids.iter().position(|id| id == &user.id) {
                        live.disconnected_since[seat] = None;
                        live.disconnect_epoch[seat] = live.disconnect_epoch[seat].wrapping_add(1);
                        Ok(ReconnectPayload::Duel(
                            seat,
                            Box::new(live.state.clone()),
                            live.player_ids[1 - seat].clone(),
                        ))
                    } else {
                        Err("You are not in this duel")
                    }
                } else {
                    Err("Match not found")
                }
            };

            match restored {
                Ok(ReconnectPayload::Tcg(seat, live_state, opp_id)) => {
                    let _ = tx.send(
                        serde_json::json!({
                            "type": "match_reconnected",
                            "engine": "tcg",
                            "match_id": match_id,
                            "seat": seat,
                            "state": live_state,
                        })
                        .to_string(),
                    );
                    state
                        .ws_hub
                        .send_to_user(
                            &opp_id,
                            &serde_json::json!({
                                "type": "opponent_reconnected",
                                "engine": "tcg",
                                "match_id": match_id,
                                "seat": seat,
                            }),
                        )
                        .await;
                }
                Ok(ReconnectPayload::Duel(seat, live_state, opp_id)) => {
                    let legal_actions = live_state.compute_legal_actions(seat);
                    let legal_chain = live_state.compute_legal_chain_responses(seat);
                    let _ = tx.send(
                        serde_json::json!({
                            "type": "match_reconnected",
                            "engine": "duel",
                            "match_id": match_id,
                            "seat": seat,
                            "state": live_state,
                            "legal_actions": legal_actions,
                            "legal_chain_responses": legal_chain,
                        })
                        .to_string(),
                    );
                    state
                        .ws_hub
                        .send_to_user(
                            &opp_id,
                            &serde_json::json!({
                                "type": "opponent_reconnected",
                                "engine": "duel",
                                "match_id": match_id,
                                "seat": seat,
                            }),
                        )
                        .await;
                }
                Err(msg_str) => send_error(tx, "RECONNECT_FAILED", msg_str),
            }
        }
        WsClientMsg::ChatSend { channel, message } => {
            let trimmed = message.trim();
            if trimmed.is_empty() || trimmed.len() > 400 {
                send_error(tx, "INVALID_CHAT", "Message must be 1..=400 characters");
                return;
            }
            // Reload user from store to enforce live admin mutes immediately
            if let Ok(Some(fresh)) = state.store.get_user_by_id(&user.id).await {
                if fresh.is_muted() {
                    send_error(
                        tx,
                        "MUTED",
                        "You are currently muted and cannot send chat messages",
                    );
                    return;
                }
            }
            let chan = channel.unwrap_or_else(|| "global".to_string());
            let payload = serde_json::json!({
                "type": "chat_message",
                "channel": chan,
                "user_id": user.id,
                "display_name": user.display_name,
                "role": user.role,
                "message": trimmed,
                "timestamp": Utc::now().to_rfc3339(),
            });

            if let Some(code) = chan.strip_prefix("room:") {
                let members: Vec<String> = state
                    .ws_hub
                    .inner
                    .read()
                    .await
                    .rooms
                    .get(&code.to_uppercase())
                    .map(|r| r.members.iter().map(|m| m.user_id.clone()).collect())
                    .unwrap_or_default();
                for mid in members {
                    state.ws_hub.send_to_user(&mid, &payload).await;
                }
            } else {
                state.ws_hub.broadcast_all(&payload).await;
            }
        }
        WsClientMsg::ChallengeSend {
            target_user_id,
            deck_card_ids,
        } => {
            if target_user_id == user.id {
                send_error(tx, "INVALID_CHALLENGE", "Cannot challenge yourself");
                return;
            }
            let challenge_id = uuid::Uuid::new_v4().to_string();
            let challenge = DirectChallenge {
                challenger_id: user.id.clone(),
                challenger_name: user.display_name.clone(),
                challenger_mmr: user.rank_mmr,
                challenger_deck: deck_card_ids,
                target_id: target_user_id.clone(),
                created_at: Instant::now(),
            };
            state
                .ws_hub
                .inner
                .write()
                .await
                .challenges
                .insert(challenge_id.clone(), challenge);

            let _ = tx.send(
                serde_json::json!({
                    "type": "challenge_sent",
                    "challenge_id": challenge_id,
                    "target_user_id": target_user_id,
                })
                .to_string(),
            );
            state
                .ws_hub
                .send_to_user(
                    &target_user_id,
                    &serde_json::json!({
                        "type": "challenge_received",
                        "challenge_id": challenge_id,
                        "from_user_id": user.id,
                        "from_display_name": user.display_name,
                        "from_rank_mmr": user.rank_mmr,
                    }),
                )
                .await;
        }
        WsClientMsg::ChallengeAccept {
            challenge_id,
            deck_card_ids,
        } => {
            let challenge = {
                let mut hub = state.ws_hub.inner.write().await;
                match hub.challenges.remove(&challenge_id) {
                    Some(c) if c.target_id == user.id && c.created_at.elapsed() < Duration::from_secs(120) => Some(c),
                    _ => None,
                }
            };
            let Some(c) = challenge else {
                send_error(tx, "CHALLENGE_NOT_FOUND", "Challenge expired or not found");
                return;
            };
            let p0_deck = c
                .challenger_deck
                .unwrap_or_else(|| preset_decks()[0].card_ids.clone());
            let p1_deck = resolve_player_deck(user, deck_card_ids);
            let mode = if p0_deck.len() != STANDARD_DECK_SIZE || p1_deck.len() != STANDARD_DECK_SIZE {
                TcgMode::Custom
            } else {
                TcgMode::Standard
            };
            if let Err(err) = create_and_broadcast_tcg_match(
                state,
                None,
                false,
                mode,
                None,
                (c.challenger_id, c.challenger_name, c.challenger_mmr, p0_deck),
                (user.id.clone(), user.display_name.clone(), user.rank_mmr, p1_deck),
            )
            .await
            {
                send_error(tx, "CHALLENGE_START_FAILED", &err);
            }
        }
        WsClientMsg::ChallengeDecline { challenge_id } => {
            let removed = state
                .ws_hub
                .inner
                .write()
                .await
                .challenges
                .remove(&challenge_id);
            if let Some(c) = removed {
                state
                    .ws_hub
                    .send_to_user(
                        &c.challenger_id,
                        &serde_json::json!({
                            "type": "challenge_declined",
                            "challenge_id": challenge_id,
                            "by_user_id": user.id,
                        }),
                    )
                    .await;
            }
        }
        WsClientMsg::Auth { .. } | WsClientMsg::Ping => {}
    }
}

async fn create_and_broadcast_tcg_match(
    state: &AppState,
    room_code: Option<String>,
    ranked: bool,
    mode: TcgMode,
    seed_opt: Option<u64>,
    p0: (String, String, u32, Vec<String>),
    p1: (String, String, u32, Vec<String>),
) -> Result<String, String> {
    let match_num = state.ws_hub.alloc_match_num();
    let match_id = format!("tcg_{match_num}_{}", uuid::Uuid::new_v4().simple());
    let seed = seed_opt.unwrap_or_else(rand::random);

    let tcg_state = TcgMatchState::new(
        match_num,
        mode,
        seed,
        p0.1.clone(),
        p0.3,
        p1.1.clone(),
        p1.3,
    )
    .map_err(|e| e.to_string())?;

    let players_summary = vec![
        MatchPlayerSummary {
            seat: 0,
            user_id: p0.0.clone(),
            display_name: p0.1.clone(),
            rank_mmr: p0.2,
        },
        MatchPlayerSummary {
            seat: 1,
            user_id: p1.0.clone(),
            display_name: p1.1.clone(),
            rank_mmr: p1.2,
        },
    ];

    let live = LiveTcgMatch {
        match_id: match_id.clone(),
        ranked,
        player_ids: [p0.0.clone(), p1.0.clone()],
        state: tcg_state.clone(),
        disconnected_since: [None, None],
        disconnect_epoch: [0, 0],
    };

    {
        let mut hub = state.ws_hub.inner.write().await;
        if let Some(ref rc) = room_code {
            if let Some(r) = hub.rooms.get_mut(rc) {
                r.started_match_id = Some(match_id.clone());
            }
        }
        hub.matches.insert(match_id.clone(), live);
    }

    for (seat, uid) in [p0.0, p1.0].iter().enumerate() {
        let payload = serde_json::json!({
            "type": "match_started",
            "engine": "tcg",
            "match_id": match_id,
            "room_code": room_code,
            "ranked": ranked,
            "your_seat": seat,
            "players": players_summary,
            "state": tcg_state,
        });
        state.ws_hub.send_to_user(uid, &payload).await;
    }

    Ok(match_id)
}

#[allow(clippy::too_many_arguments)]
async fn create_and_broadcast_duel_match(
    state: &AppState,
    room_code: Option<String>,
    ranked: bool,
    mode: DuelMode,
    auto_skip_empty_phases: bool,
    seed_opt: Option<u64>,
    p0: (String, String, u32, Vec<String>, Vec<String>),
    p1: (String, String, u32, Vec<String>, Vec<String>),
) -> Result<String, String> {
    let match_num = state.ws_hub.alloc_match_num();
    let match_id = format!("duel_{match_num}_{}", uuid::Uuid::new_v4().simple());
    let seed = seed_opt.unwrap_or_else(rand::random);

    let duel_state = DuelState::new(
        match_num,
        mode,
        seed,
        auto_skip_empty_phases,
        p0.1.clone(),
        p0.3,
        p0.4,
        p1.1.clone(),
        p1.3,
        p1.4,
    )
    .map_err(|e| e.to_string())?;

    let players_summary = vec![
        MatchPlayerSummary {
            seat: 0,
            user_id: p0.0.clone(),
            display_name: p0.1.clone(),
            rank_mmr: p0.2,
        },
        MatchPlayerSummary {
            seat: 1,
            user_id: p1.0.clone(),
            display_name: p1.1.clone(),
            rank_mmr: p1.2,
        },
    ];

    let live = LiveDuelMatch {
        match_id: match_id.clone(),
        ranked,
        player_ids: [p0.0.clone(), p1.0.clone()],
        state: duel_state.clone(),
        disconnected_since: [None, None],
        disconnect_epoch: [0, 0],
    };

    {
        let mut hub = state.ws_hub.inner.write().await;
        if let Some(ref rc) = room_code {
            if let Some(r) = hub.rooms.get_mut(rc) {
                r.started_match_id = Some(match_id.clone());
            }
        }
        hub.duel_matches.insert(match_id.clone(), live);
    }

    for (seat, uid) in [p0.0, p1.0].iter().enumerate() {
        let legal_actions = duel_state.compute_legal_actions(seat);
        let legal_chain = duel_state.compute_legal_chain_responses(seat);
        let payload = serde_json::json!({
            "type": "duel_started",
            "engine": "duel",
            "match_id": match_id,
            "room_code": room_code,
            "ranked": ranked,
            "duel_mode": mode,
            "your_seat": seat,
            "players": players_summary,
            "state": duel_state,
            "legal_actions": legal_actions,
            "legal_chain_responses": legal_chain,
        });
        state.ws_hub.send_to_user(uid, &payload).await;
    }

    Ok(match_id)
}

fn resolve_duel_decks(
    mode: DuelMode,
    main_opt: Option<Vec<String>>,
    extra_opt: Option<Vec<String>>,
) -> (Vec<String>, Vec<String>) {
    let starters = duel_starter_decks();
    let fallback = starters
        .iter()
        .find(|d| d.mode == mode)
        .unwrap_or(&starters[0]);
    let main = main_opt
        .filter(|d| !d.is_empty())
        .unwrap_or_else(|| fallback.main_deck.clone());
    let extra = extra_opt.unwrap_or_else(|| fallback.extra_deck.clone());
    (main, extra)
}

async fn record_pvp_result(state: &AppState, winner_id: &str, loser_id: &str) -> Result<(), ()> {
    if let Ok(Some(mut winner)) = state.store.get_user_by_id(winner_id).await {
        winner.wins += 1;
        winner.win_streak += 1;
        winner.rank_mmr = winner.rank_mmr.saturating_add(25 + (winner.win_streak.min(5) * 3));
        winner.elc += 80;
        winner.add_xp(120);
        let _ = state.store.update_user(&winner).await;
    }
    if let Ok(Some(mut loser)) = state.store.get_user_by_id(loser_id).await {
        loser.losses += 1;
        loser.win_streak = 0;
        loser.rank_mmr = loser.rank_mmr.saturating_sub(15).max(800);
        loser.elc += 25;
        loser.add_xp(40);
        let _ = state.store.update_user(&loser).await;
    }
    state.cache.invalidate_leaderboard().await;
    Ok(())
}

fn resolve_player_deck(user: &UserRecord, requested: Option<Vec<String>>) -> Vec<String> {
    if let Some(deck) = requested {
        if !deck.is_empty() {
            return deck;
        }
    }
    if let Some(saved) = user.decks.first() {
        if saved.card_ids.len() == STANDARD_DECK_SIZE {
            return saved.card_ids.clone();
        }
    }
    preset_decks()[0].card_ids.clone()
}

fn generate_room_code() -> String {
    let raw = uuid::Uuid::new_v4().simple().to_string();
    raw[..6].to_uppercase()
}

fn send_error(tx: &WsTx, code: &str, message: &str) {
    let _ = tx.send(
        serde_json::json!({
            "type": "error",
            "code": code,
            "message": message,
        })
        .to_string(),
    );
}
