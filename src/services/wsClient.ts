// Unified WebSocket Client for ELEMENTA v4.0 / v4.5 Rust Axum `/ws` Hub
// Features: JWT auth, exponential-backoff auto-reconnect supporting the 30s PvP grace window
// with automatic live match state restore, ping/pong keepalive, and typed event pub/sub.

import { RUST_JWT_STORAGE_KEY, rustApiClient, type UserRole } from './rustApiClient';
import type {
  ChainResolutionEvent,
  ChemistryClashEvent,
  DuelAction,
  DuelMode,
  DuelState,
  LegalActionHint,
  TcgAction,
  TcgMatchState,
  TcgReactionTriggerEvent,
} from './wasmBridge';

// ============================================================================
// PUBLIC TYPES & EVENT PAYLOADS
// ============================================================================

export type WsConnectionStatus =
  | 'DISCONNECTED'
  | 'CONNECTING'
  | 'CONNECTED'
  | 'AUTHENTICATED'
  | 'RECONNECTING';

export interface MatchPlayerSummary {
  seat: number;
  user_id: string;
  display_name: string;
  rank_mmr: number;
}

export interface MatchFoundEvent {
  type: 'match_started' | 'match_reconnected';
  match_id: string;
  room_code?: string | null;
  ranked?: boolean;
  your_seat: number;
  players?: MatchPlayerSummary[];
  state: TcgMatchState;
  reconnected: boolean;
}

export interface RoomUpdateEvent {
  kind: 'created' | 'joined' | 'left';
  room_code: string;
  room_name?: string;
  game_mode?: 'tcg' | 'moba' | string;
  host_user_id?: string;
  user_id?: string;
  display_name?: string;
  members?: string[];
}

export interface TcgStateEvent {
  match_id: string;
  actor_seat?: number;
  events: Array<Record<string, unknown>>;
  reactions: TcgReactionTriggerEvent[];
  winner: number | null;
  state: TcgMatchState;
  forfeited?: boolean;
  reason?: string;
}

export interface DuelStateEvent {
  match_id: string;
  room_code?: string | null;
  ranked?: boolean;
  duel_mode?: DuelMode;
  actor_seat?: number;
  your_seat?: number;
  players?: MatchPlayerSummary[];
  events: Array<Record<string, unknown>>;
  chain_resolutions: ChainResolutionEvent[];
  chemistry_clashes: ChemistryClashEvent[];
  winner: number | null;
  state: DuelState;
  legal_actions: LegalActionHint[];
  legal_chain_responses: LegalActionHint[];
  reconnected?: boolean;
}

export interface InvalidMoveEvent {
  code: string;
  message: string;
  match_id?: string | null;
}

export interface ReactionTriggerWsEvent {
  match_id?: string;
  reaction: TcgReactionTriggerEvent;
}

export interface MobaRoomEvent {
  type: 'moba_match_started' | 'room_update';
  match_id?: string;
  room_code: string;
  players?: Array<{
    seat: number;
    user_id: string;
    display_name: string;
    team: 'Blue' | 'Red';
  }>;
  members?: string[];
}

export interface ChatMessageEvent {
  channel: string;
  user_id: string;
  display_name: string;
  role: UserRole;
  message: string;
  timestamp: string;
}

export interface ChallengeReceivedEvent {
  challenge_id: string;
  from_user_id: string;
  from_display_name: string;
  from_rank_mmr: number;
}

export interface InboxNotificationEvent {
  mail_id: string;
  title: string;
  is_global: boolean;
  timestamp: string;
}

export interface OnlineCountEvent {
  online_ccu: number;
  active_matches?: number;
  active_rooms?: number;
}

export interface AuthOkEvent {
  user_id: string;
  display_name: string;
  role: UserRole;
  active_match_id: string | null;
}

export interface OpponentConnectionEvent {
  match_id: string;
  seat: number;
  grace_seconds?: number;
}

export interface WsErrorEvent {
  code: string;
  message: string;
}

export interface BroadcastBannerEvent {
  id?: string;
  message: string;
  severity: 'info' | 'warning' | 'event' | 'maintenance' | string;
  created_by?: string;
  created_at?: string;
  expires_at?: string | null;
  cleared?: boolean;
}

export interface BotMatchFoundEvent {
  match_id: string;
  mode: string;
  is_bot_match: true;
  ai_difficulty: string;
  ai_level: number;
  bot_name: string;
  seed: number;
  player: {
    user_id: string;
    display_name: string;
    rank_mmr: number;
  };
}

export interface WsEventMap {
  MATCH_FOUND: MatchFoundEvent;
  BOT_MATCH_FOUND: BotMatchFoundEvent;
  BROADCAST_BANNER: BroadcastBannerEvent;
  ROOM_UPDATE: RoomUpdateEvent;
  TCG_STATE: TcgStateEvent;
  DUEL_STARTED: DuelStateEvent;
  DUEL_STATE: DuelStateEvent;
  INVALID_MOVE: InvalidMoveEvent;
  REACTION_TRIGGER: ReactionTriggerWsEvent;
  MOBA_ROOM: MobaRoomEvent;
  CHAT_MESSAGE: ChatMessageEvent;
  CHALLENGE_RECEIVED: ChallengeReceivedEvent;
  INBOX_NOTIFICATION: InboxNotificationEvent;
  ONLINE_COUNT: OnlineCountEvent;
  AUTH_OK: AuthOkEvent;
  OPPONENT_DISCONNECTED: OpponentConnectionEvent;
  OPPONENT_RECONNECTED: OpponentConnectionEvent;
  QUEUE_UPDATE: {
    status: 'joined' | 'left';
    mode?: string;
    rank_mmr?: number;
    auto_bot_fill?: boolean;
    bot_timeout_secs?: number | null;
  };
  CONNECTION_CHANGE: { status: WsConnectionStatus; attempt: number };
  ERROR: WsErrorEvent;
}

export type WsEventName = keyof WsEventMap;
type EventHandler<K extends WsEventName> = (payload: WsEventMap[K]) => void;

// ============================================================================
// URL & TIMING CONSTANTS
// ============================================================================

const INITIAL_RECONNECT_MS = 600;
const MAX_RECONNECT_MS = 7_500; // Multiple reconnect attempts well within 30s PvP grace period
const PING_INTERVAL_MS = 15_000;
const PONG_TIMEOUT_MS = 10_000;

function resolveWsUrl(token?: string | null): string {
  const apiBase = rustApiClient.getBaseUrl();
  let wsOrigin: string;

  if (apiBase) {
    wsOrigin = apiBase.replace(/^http:\/\//i, 'ws://').replace(/^https:\/\//i, 'wss://');
  } else if (typeof window !== 'undefined' && window.location) {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    wsOrigin = `${proto}//${window.location.host}`;
  } else {
    wsOrigin = 'ws://127.0.0.1:8080';
  }

  const base = `${wsOrigin.replace(/\/+$/, '')}/ws`;
  return token ? `${base}?token=${encodeURIComponent(token)}` : base;
}

function getStoredJwt(): string | null {
  const fromClient = rustApiClient.getToken();
  if (fromClient) return fromClient;
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
    return null;
  }
  try {
    return window.localStorage.getItem(RUST_JWT_STORAGE_KEY);
  } catch {
    return null;
  }
}

// ============================================================================
// UNIFIED WEBSOCKET CLIENT
// ============================================================================

export class ElementaWsClient {
  private socket: WebSocket | null = null;
  private status: WsConnectionStatus = 'DISCONNECTED';
  private token: string | null = null;
  private manualClose = false;
  private reconnectAttempt = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private pongTimer: ReturnType<typeof setTimeout> | null = null;
  private activeMatchId: string | null = null;
  private pendingFrames: string[] = [];

  private readonly listeners: {
    [K in WsEventName]?: Set<EventHandler<K>>;
  } = {};

  public getStatus(): WsConnectionStatus {
    return this.status;
  }

  public isConnected(): boolean {
    return (
      this.socket !== null &&
      this.socket.readyState === WebSocket.OPEN &&
      (this.status === 'CONNECTED' || this.status === 'AUTHENTICATED')
    );
  }

  public getActiveMatchId(): string | null {
    return this.activeMatchId;
  }

  public on<K extends WsEventName>(event: K, handler: EventHandler<K>): () => void {
    let set = this.listeners[event] as Set<EventHandler<K>> | undefined;
    if (!set) {
      set = new Set<EventHandler<K>>();
      this.listeners[event] = set as never;
    }
    set.add(handler);
    return () => this.off(event, handler);
  }

  public once<K extends WsEventName>(event: K, handler: EventHandler<K>): () => void {
    const wrapped: EventHandler<K> = (payload) => {
      this.off(event, wrapped);
      handler(payload);
    };
    return this.on(event, wrapped);
  }

  public off<K extends WsEventName>(event: K, handler: EventHandler<K>): void {
    const set = this.listeners[event] as Set<EventHandler<K>> | undefined;
    set?.delete(handler);
  }

  private emit<K extends WsEventName>(event: K, payload: WsEventMap[K]): void {
    const set = this.listeners[event] as Set<EventHandler<K>> | undefined;
    if (!set) return;
    for (const fn of set) {
      try {
        fn(payload);
      } catch {
        // Isolate listener failures
      }
    }
  }

  private setStatus(next: WsConnectionStatus): void {
    if (this.status === next && next !== 'RECONNECTING') return;
    this.status = next;
    this.emit('CONNECTION_CHANGE', {
      status: next,
      attempt: this.reconnectAttempt,
    });
  }

  /** Open (or re-authenticate) the WebSocket connection to Rust `/ws`. */
  public connect(explicitToken?: string | null): void {
    if (typeof WebSocket === 'undefined') {
      return; // Headless / SSR safe no-op
    }

    const jwt = explicitToken !== undefined ? explicitToken : getStoredJwt();
    this.token = jwt;
    this.manualClose = false;

    if (
      this.socket &&
      (this.socket.readyState === WebSocket.OPEN ||
        this.socket.readyState === WebSocket.CONNECTING)
    ) {
      if (jwt && this.socket.readyState === WebSocket.OPEN && this.status !== 'AUTHENTICATED') {
        this.sendRaw({ type: 'auth', token: jwt });
      }
      return;
    }

    this.clearTimers();
    this.setStatus(this.reconnectAttempt > 0 ? 'RECONNECTING' : 'CONNECTING');

    const url = resolveWsUrl(jwt);
    try {
      const ws = new WebSocket(url);
      this.socket = ws;

      ws.onopen = () => {
        if (this.socket !== ws) return;
        this.reconnectAttempt = 0;
        this.setStatus('CONNECTED');
        this.startKeepalive();

        // Also send explicit auth frame if token was set after URL creation
        if (!url.includes('token=') && this.token) {
          this.sendRaw({ type: 'auth', token: this.token });
        }
        this.flushQueue();
      };

      ws.onmessage = (evt: MessageEvent) => {
        if (typeof evt.data !== 'string') return;
        this.handleIncomingFrame(evt.data);
      };

      ws.onerror = () => {
        // Browser always fires `onclose` immediately after `onerror`
      };

      ws.onclose = () => {
        if (this.socket === ws) {
          this.socket = null;
        }
        this.stopKeepalive();

        if (this.manualClose) {
          this.setStatus('DISCONNECTED');
          return;
        }
        this.scheduleReconnect();
      };
    } catch {
      this.scheduleReconnect();
    }
  }

  public disconnect(): void {
    this.manualClose = true;
    this.clearTimers();
    this.pendingFrames = [];
    this.activeMatchId = null;

    if (this.socket) {
      try {
        this.socket.close(1000, 'client_disconnect');
      } catch {
        // Ignore close errors
      }
      this.socket = null;
    }
    this.setStatus('DISCONNECTED');
  }

  public send(payload: Record<string, unknown>): boolean {
    return this.sendRaw(payload);
  }

  private sendRaw(payload: Record<string, unknown>): boolean {
    const serialized = JSON.stringify(payload);
    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      try {
        this.socket.send(serialized);
        return true;
      } catch {
        return false;
      }
    }
    // Queue non-ping frames for immediate replay once reconnected (max 24 frames)
    if (payload.type !== 'ping' && this.pendingFrames.length < 24) {
      this.pendingFrames.push(serialized);
    }
    return false;
  }

  private flushQueue(): void {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) return;
    while (this.pendingFrames.length > 0) {
      const next = this.pendingFrames.shift();
      if (next) {
        try {
          this.socket.send(next);
        } catch {
          break;
        }
      }
    }
  }

  private startKeepalive(): void {
    this.stopKeepalive();
    this.pingTimer = setInterval(() => {
      if (!this.socket || this.socket.readyState !== WebSocket.OPEN) return;
      this.sendRaw({ type: 'ping' });
      if (this.pongTimer) clearTimeout(this.pongTimer);
      this.pongTimer = setTimeout(() => {
        // Socket silently dropped — force close to trigger fast PvP grace reconnect
        try {
          this.socket?.close();
        } catch {
          // ignore
        }
      }, PONG_TIMEOUT_MS);
    }, PING_INTERVAL_MS);
  }

  private stopKeepalive(): void {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    if (this.pongTimer) {
      clearTimeout(this.pongTimer);
      this.pongTimer = null;
    }
  }

  private clearTimers(): void {
    this.stopKeepalive();
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private scheduleReconnect(): void {
    if (this.manualClose) return;
    this.reconnectAttempt += 1;
    this.setStatus('RECONNECTING');

    const expDelay = Math.min(
      INITIAL_RECONNECT_MS * Math.pow(1.75, this.reconnectAttempt - 1),
      MAX_RECONNECT_MS,
    );
    const jitter = Math.random() * 250;
    const delayMs = Math.round(expDelay + jitter);

    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = setTimeout(() => {
      if (!this.manualClose) {
        this.connect(this.token ?? getStoredJwt());
      }
    }, delayMs);
  }

  private handleIncomingFrame(raw: string): void {
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return;
    }

    const type = typeof msg.type === 'string' ? msg.type : '';
    switch (type) {
      case 'pong': {
        if (this.pongTimer) {
          clearTimeout(this.pongTimer);
          this.pongTimer = null;
        }
        break;
      }

      case 'auth_ok': {
        this.setStatus('AUTHENTICATED');
        const serverActiveMatch =
          typeof msg.active_match_id === 'string' ? msg.active_match_id : null;
        this.emit('AUTH_OK', {
          user_id: String(msg.user_id ?? ''),
          display_name: String(msg.display_name ?? ''),
          role: (msg.role as UserRole) ?? 'user',
          active_match_id: serverActiveMatch,
        });

        // If we had a live match before disconnect and server hasn't already pushed state, request restore
        const restoreId = serverActiveMatch ?? this.activeMatchId;
        if (restoreId && !serverActiveMatch) {
          this.reconnectMatch(restoreId);
        }
        break;
      }

      case 'queue_joined': {
        this.emit('QUEUE_UPDATE', {
          status: 'joined',
          mode: typeof msg.mode === 'string' ? msg.mode : undefined,
          rank_mmr: typeof msg.rank_mmr === 'number' ? msg.rank_mmr : undefined,
          auto_bot_fill: Boolean(msg.auto_bot_fill),
          bot_timeout_secs:
            typeof msg.bot_timeout_secs === 'number' ? msg.bot_timeout_secs : null,
        });
        break;
      }

      case 'bot_match_found': {
        this.emit('BOT_MATCH_FOUND', {
          match_id: String(msg.match_id ?? ''),
          mode: String(msg.mode ?? 'duel'),
          is_bot_match: true,
          ai_difficulty: String(msg.ai_difficulty ?? 'Chemist'),
          ai_level: Number(msg.ai_level ?? 2),
          bot_name: String(msg.bot_name ?? 'Bot Hóa Sĩ'),
          seed: Number(msg.seed ?? Date.now()),
          player: (msg.player as BotMatchFoundEvent['player']) ?? {
            user_id: '',
            display_name: '',
            rank_mmr: 1000,
          },
        });
        break;
      }

      case 'broadcast_banner': {
        this.emit('BROADCAST_BANNER', {
          id: typeof msg.id === 'string' ? msg.id : undefined,
          message: String(msg.message ?? ''),
          severity: String(msg.severity ?? 'info'),
          created_by: typeof msg.created_by === 'string' ? msg.created_by : undefined,
          created_at: typeof msg.created_at === 'string' ? msg.created_at : undefined,
          expires_at: (msg.expires_at as string | null | undefined) ?? null,
          cleared: Boolean(msg.cleared),
        });
        break;
      }

      case 'queue_left': {
        this.emit('QUEUE_UPDATE', { status: 'left' });
        break;
      }

      case 'room_created':
      case 'room_joined':
      case 'room_left': {
        const kind =
          type === 'room_created' ? 'created' : type === 'room_joined' ? 'joined' : 'left';
        const roomPayload: RoomUpdateEvent = {
          kind,
          room_code: String(msg.room_code ?? ''),
          room_name: typeof msg.room_name === 'string' ? msg.room_name : undefined,
          game_mode: typeof msg.game_mode === 'string' ? msg.game_mode : undefined,
          host_user_id: typeof msg.host_user_id === 'string' ? msg.host_user_id : undefined,
          user_id: typeof msg.user_id === 'string' ? msg.user_id : undefined,
          display_name: typeof msg.display_name === 'string' ? msg.display_name : undefined,
          members: Array.isArray(msg.members) ? (msg.members as string[]) : undefined,
        };
        this.emit('ROOM_UPDATE', roomPayload);

        if (roomPayload.game_mode === 'moba') {
          this.emit('MOBA_ROOM', {
            type: 'room_update',
            room_code: roomPayload.room_code,
            members: roomPayload.members,
          });
        }
        break;
      }

      case 'match_started':
      case 'match_reconnected': {
        const matchId = String(msg.match_id ?? '');
        const isDuelEngine = msg.engine === 'duel';
        const yourSeat =
          typeof msg.your_seat === 'number'
            ? msg.your_seat
            : typeof msg.seat === 'number'
              ? msg.seat
              : 0;

        if (isDuelEngine) {
          const duelState = msg.state as DuelState;
          this.activeMatchId = duelState?.winner == null ? matchId : null;
          const duelPayload: DuelStateEvent = {
            match_id: matchId,
            room_code: (msg.room_code as string | null | undefined) ?? null,
            ranked: Boolean(msg.ranked),
            duel_mode: msg.duel_mode as DuelMode | undefined,
            your_seat: yourSeat,
            players: Array.isArray(msg.players)
              ? (msg.players as MatchPlayerSummary[])
              : undefined,
            events: [],
            chain_resolutions: [],
            chemistry_clashes: [],
            winner: duelState?.winner ?? null,
            state: duelState,
            legal_actions: Array.isArray(msg.legal_actions)
              ? (msg.legal_actions as LegalActionHint[])
              : [],
            legal_chain_responses: Array.isArray(msg.legal_chain_responses)
              ? (msg.legal_chain_responses as LegalActionHint[])
              : [],
            reconnected: type === 'match_reconnected',
          };
          this.emit('DUEL_STATE', duelPayload);
          break;
        }

        const state = msg.state as TcgMatchState;
        this.activeMatchId = state?.winner == null ? matchId : null;

        this.emit('MATCH_FOUND', {
          type,
          match_id: matchId,
          room_code: (msg.room_code as string | null | undefined) ?? null,
          ranked: Boolean(msg.ranked),
          your_seat: yourSeat,
          players: Array.isArray(msg.players)
            ? (msg.players as MatchPlayerSummary[])
            : undefined,
          state,
          reconnected: type === 'match_reconnected',
        });

        this.emit('TCG_STATE', {
          match_id: matchId,
          events: [],
          reactions: [],
          winner: state?.winner ?? null,
          state,
        });
        break;
      }

      case 'duel_started': {
        const matchId = String(msg.match_id ?? '');
        const duelState = msg.state as DuelState;
        this.activeMatchId = duelState?.winner == null ? matchId : null;
        const payload: DuelStateEvent = {
          match_id: matchId,
          room_code: (msg.room_code as string | null | undefined) ?? null,
          ranked: Boolean(msg.ranked),
          duel_mode: msg.duel_mode as DuelMode | undefined,
          your_seat: typeof msg.your_seat === 'number' ? msg.your_seat : 0,
          players: Array.isArray(msg.players)
            ? (msg.players as MatchPlayerSummary[])
            : undefined,
          events: [],
          chain_resolutions: [],
          chemistry_clashes: [],
          winner: duelState?.winner ?? null,
          state: duelState,
          legal_actions: Array.isArray(msg.legal_actions)
            ? (msg.legal_actions as LegalActionHint[])
            : [],
          legal_chain_responses: Array.isArray(msg.legal_chain_responses)
            ? (msg.legal_chain_responses as LegalActionHint[])
            : [],
          reconnected: false,
        };
        this.emit('DUEL_STARTED', payload);
        this.emit('DUEL_STATE', payload);
        break;
      }

      case 'duel_state_update': {
        const matchId = String(msg.match_id ?? '');
        const duelState = msg.state as DuelState;
        const winner = typeof msg.winner === 'number' ? msg.winner : null;
        const clashes = Array.isArray(msg.chemistry_clashes)
          ? (msg.chemistry_clashes as ChemistryClashEvent[])
          : [];

        if (winner !== null) {
          this.activeMatchId = null;
        }

        this.emit('DUEL_STATE', {
          match_id: matchId,
          actor_seat: typeof msg.actor_seat === 'number' ? msg.actor_seat : undefined,
          your_seat: typeof msg.your_seat === 'number' ? msg.your_seat : undefined,
          events: Array.isArray(msg.events)
            ? (msg.events as Array<Record<string, unknown>>)
            : [],
          chain_resolutions: Array.isArray(msg.chain_resolutions)
            ? (msg.chain_resolutions as ChainResolutionEvent[])
            : [],
          chemistry_clashes: clashes,
          winner,
          state: duelState,
          legal_actions: Array.isArray(msg.legal_actions)
            ? (msg.legal_actions as LegalActionHint[])
            : [],
          legal_chain_responses: Array.isArray(msg.legal_chain_responses)
            ? (msg.legal_chain_responses as LegalActionHint[])
            : [],
        });

        for (const clash of clashes) {
          this.emit('REACTION_TRIGGER', {
            match_id: matchId,
            reaction: {
              reaction_id: clash.reaction_id,
              reaction_name_vi: clash.reaction_name_vi,
              balanced_equation: clash.balanced_equation,
              actor_tag: clash.attacker_tag,
              target_tag: clash.defender_tag,
              bonus_damage: clash.bonus_lp_damage,
              true_damage: 0,
              heal_and_cleanse: clash.heal_lp,
              shield_granted: 0,
              stun_turns: clash.stun_turns,
              h2_tokens_spawned: 0,
              applied_status: '',
              vfx_tag: clash.vfx_tag,
            },
          });
        }
        break;
      }

      case 'tcg_state_update': {
        const matchId = String(msg.match_id ?? '');
        const state = msg.state as TcgMatchState;
        const winner = typeof msg.winner === 'number' ? msg.winner : null;
        const reactions = Array.isArray(msg.reactions)
          ? (msg.reactions as TcgReactionTriggerEvent[])
          : [];

        if (winner !== null) {
          this.activeMatchId = null;
        }

        this.emit('TCG_STATE', {
          match_id: matchId,
          actor_seat: typeof msg.actor_seat === 'number' ? msg.actor_seat : undefined,
          events: Array.isArray(msg.events)
            ? (msg.events as Array<Record<string, unknown>>)
            : [],
          reactions,
          winner,
          state,
        });

        for (const reaction of reactions) {
          this.emit('REACTION_TRIGGER', { match_id: matchId, reaction });
        }
        break;
      }

      case 'match_forfeited': {
        const matchId = String(msg.match_id ?? '');
        const state = msg.state as TcgMatchState;
        this.activeMatchId = null;
        this.emit('TCG_STATE', {
          match_id: matchId,
          events: [],
          reactions: [],
          winner: typeof msg.winner === 'number' ? msg.winner : null,
          state,
          forfeited: true,
          reason: typeof msg.reason === 'string' ? msg.reason : undefined,
        });
        break;
      }

      case 'opponent_disconnected': {
        this.emit('OPPONENT_DISCONNECTED', {
          match_id: String(msg.match_id ?? ''),
          seat: Number(msg.seat ?? 0),
          grace_seconds:
            typeof msg.grace_seconds === 'number' ? msg.grace_seconds : 30,
        });
        break;
      }

      case 'opponent_reconnected': {
        this.emit('OPPONENT_RECONNECTED', {
          match_id: String(msg.match_id ?? ''),
          seat: Number(msg.seat ?? 0),
        });
        break;
      }

      case 'reaction_trigger': {
        if (msg.reaction && typeof msg.reaction === 'object') {
          this.emit('REACTION_TRIGGER', {
            match_id: typeof msg.match_id === 'string' ? msg.match_id : undefined,
            reaction: msg.reaction as TcgReactionTriggerEvent,
          });
        }
        break;
      }

      case 'moba_match_started': {
        this.emit('MOBA_ROOM', {
          type: 'moba_match_started',
          match_id: typeof msg.match_id === 'string' ? msg.match_id : undefined,
          room_code: String(msg.room_code ?? ''),
          players: Array.isArray(msg.players)
            ? (msg.players as MobaRoomEvent['players'])
            : undefined,
        });
        break;
      }

      case 'chat_message': {
        this.emit('CHAT_MESSAGE', {
          channel: String(msg.channel ?? 'global'),
          user_id: String(msg.user_id ?? ''),
          display_name: String(msg.display_name ?? ''),
          role: (msg.role as UserRole) ?? 'user',
          message: String(msg.message ?? ''),
          timestamp: String(msg.timestamp ?? new Date().toISOString()),
        });
        break;
      }

      case 'challenge_received': {
        this.emit('CHALLENGE_RECEIVED', {
          challenge_id: String(msg.challenge_id ?? ''),
          from_user_id: String(msg.from_user_id ?? ''),
          from_display_name: String(msg.from_display_name ?? ''),
          from_rank_mmr: Number(msg.from_rank_mmr ?? 1000),
        });
        break;
      }

      case 'inbox_badge': {
        this.emit('INBOX_NOTIFICATION', {
          mail_id: String(msg.mail_id ?? ''),
          title: String(msg.title ?? 'Thư Mới'),
          is_global: Boolean(msg.is_global),
          timestamp: String(msg.timestamp ?? new Date().toISOString()),
        });
        break;
      }

      case 'online_count': {
        this.emit('ONLINE_COUNT', {
          online_ccu: Number(msg.online_ccu ?? msg.count ?? 0),
          active_matches:
            typeof msg.active_matches === 'number' ? msg.active_matches : undefined,
          active_rooms:
            typeof msg.active_rooms === 'number' ? msg.active_rooms : undefined,
        });
        break;
      }

      case 'error': {
        const code = String(msg.code ?? 'WS_ERROR');
        const message = String(msg.message ?? 'Lỗi kết nối thời gian thực');
        if (code === 'INVALID_MOVE' || code === 'NOT_IN_MATCH' || code === 'MATCH_NOT_FOUND') {
          this.emit('INVALID_MOVE', {
            code,
            message,
            match_id: this.activeMatchId,
          });
        }
        this.emit('ERROR', { code, message });
        break;
      }

      default:
        break;
    }
  }

  // ==========================================================================
  // TYPED OUTBOUND ACTION HELPERS
  // ==========================================================================

  public joinQueue(
    mode: 'ranked' | 'blitz' | 'standard' | 'duel' | 'duel_speed' | 'casual' | 'moba' = 'ranked',
    deckCardIds?: string[],
    options?: {
      extraDeckCardIds?: string[];
      autoBotFill?: boolean;
      botTimeoutSecs?: number;
      aiDifficulty?: 'easy' | 'medium' | 'hard' | 'master';
    },
  ): void {
    this.sendRaw({
      type: 'queue_join',
      mode,
      deck_card_ids: deckCardIds,
      extra_deck_card_ids: options?.extraDeckCardIds,
      auto_bot_fill: options?.autoBotFill,
      bot_timeout_secs: options?.botTimeoutSecs,
      ai_difficulty: options?.aiDifficulty,
    });
  }

  public leaveQueue(): void {
    this.sendRaw({ type: 'queue_leave' });
  }

  public createRoom(
    gameMode: 'tcg' | 'moba' | 'duel',
    options: {
      roomName?: string;
      seed?: number;
      deckCardIds?: string[];
      extraDeckCardIds?: string[];
      duelMode?: DuelMode;
      autoSkipEmptyPhases?: boolean;
      customMode?: boolean;
    } = {},
  ): void {
    this.sendRaw({
      type: 'create_room',
      game_mode: gameMode,
      room_name: options.roomName,
      seed: options.seed,
      deck_card_ids: options.deckCardIds,
      extra_deck_card_ids: options.extraDeckCardIds,
      duel_mode: options.duelMode,
      auto_skip_empty_phases: options.autoSkipEmptyPhases,
      custom_mode: options.customMode,
    });
  }

  public joinRoom(roomCode: string, deckCardIds?: string[]): void {
    this.sendRaw({
      type: 'join_room',
      room_code: roomCode.trim().toUpperCase(),
      deck_card_ids: deckCardIds,
    });
  }

  public leaveRoom(roomCode: string): void {
    this.sendRaw({
      type: 'leave_room',
      room_code: roomCode.trim().toUpperCase(),
    });
  }

  public startRoom(roomCode: string): void {
    this.sendRaw({
      type: 'start_room',
      room_code: roomCode.trim().toUpperCase(),
    });
  }

  public sendTcgAction(matchId: string, action: TcgAction): void {
    this.sendRaw({
      type: 'tcg_action',
      match_id: matchId,
      action,
    });
  }

  public sendDuelAction(matchId: string, action: DuelAction): void {
    this.sendRaw({
      type: 'duel_action',
      match_id: matchId,
      action,
    });
  }

  public reconnectMatch(matchId: string): void {
    this.activeMatchId = matchId;
    this.sendRaw({
      type: 'reconnect_match',
      match_id: matchId,
    });
  }

  public sendChat(message: string, channel = 'global'): void {
    this.sendRaw({
      type: 'chat_send',
      channel,
      message: message.trim(),
    });
  }

  public sendChallenge(targetUserId: string, deckCardIds?: string[]): void {
    this.sendRaw({
      type: 'challenge_send',
      target_user_id: targetUserId,
      deck_card_ids: deckCardIds,
    });
  }

  public acceptChallenge(challengeId: string, deckCardIds?: string[]): void {
    this.sendRaw({
      type: 'challenge_accept',
      challenge_id: challengeId,
      deck_card_ids: deckCardIds,
    });
  }

  public declineChallenge(challengeId: string): void {
    this.sendRaw({
      type: 'challenge_decline',
      challenge_id: challengeId,
    });
  }
}

export const wsClient = new ElementaWsClient();
export default wsClient;
