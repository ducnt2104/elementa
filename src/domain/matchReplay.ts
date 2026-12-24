// src/domain/matchReplay.ts
// Lightweight JSON Match Replay Recording & Retrieval Service for ELEMENTA (TCG & MOBA)

import { rustApiClient } from '../services/rustApiClient';

export type ReplayGameMode = 'TCG' | 'MOBA';

export interface MatchReplayEvent {
  seq: number;
  timeOrTurn: string;
  actor: 'PLAYER' | 'OPPONENT' | 'SYSTEM' | 'REACTION';
  actionType: string;
  titleVi: string;
  detailVi?: string;
  equation?: string;
  playerVital?: number; // Player LP (TCG) or Blue Kills/Nexus HP (MOBA)
  opponentVital?: number; // Opponent LP (TCG) or Red Kills/Nexus HP (MOBA)
  timestampMs: number;
}

export interface MatchReplayRecord {
  id: string;
  mode: ReplayGameMode;
  createdAt: string;
  durationSeconds: number;
  outcome: 'VICTORY' | 'DEFEAT' | 'DRAW';
  playerName: string;
  opponentName: string;
  modeDetail: string; // e.g. 'TCG 8000 LP • Chuyên Gia' or 'MOBA 5v5 • Khó'
  summary: {
    turnsOrMinutes: string;
    reactionsCount: number;
    playerFinalScore: string;
    opponentFinalScore: string;
  };
  events: MatchReplayEvent[];
}

const REPLAYS_STORAGE_KEY = 'elementa_match_replays_v1';
const MAX_STORED_REPLAYS = 25;

export class MatchReplayRecorder {
  public readonly id: string;
  public readonly mode: ReplayGameMode;
  public readonly startedAt: number;
  public readonly playerName: string;
  public readonly opponentName: string;
  public readonly modeDetail: string;
  private events: MatchReplayEvent[] = [];

  constructor(params: {
    mode: ReplayGameMode;
    playerName: string;
    opponentName: string;
    modeDetail: string;
  }) {
    this.id = `replay_${params.mode.toLowerCase()}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    this.mode = params.mode;
    this.startedAt = Date.now();
    this.playerName = params.playerName;
    this.opponentName = params.opponentName;
    this.modeDetail = params.modeDetail;
  }

  public pushEvent(event: Omit<MatchReplayEvent, 'seq' | 'timestampMs'>): void {
    if (this.events.length >= 250) return; // Cap replay payload cleanly
    this.events.push({
      ...event,
      seq: this.events.length + 1,
      timestampMs: Date.now() - this.startedAt,
    });
  }

  public finishAndSave(params: {
    outcome: 'VICTORY' | 'DEFEAT' | 'DRAW';
    turnsOrMinutes: string;
    reactionsCount: number;
    playerFinalScore: string;
    opponentFinalScore: string;
  }): MatchReplayRecord {
    const durationSeconds = Math.max(1, Math.round((Date.now() - this.startedAt) / 1000));
    const record: MatchReplayRecord = {
      id: this.id,
      mode: this.mode,
      createdAt: new Date().toISOString(),
      durationSeconds,
      outcome: params.outcome,
      playerName: this.playerName,
      opponentName: this.opponentName,
      modeDetail: this.modeDetail,
      summary: {
        turnsOrMinutes: params.turnsOrMinutes,
        reactionsCount: params.reactionsCount,
        playerFinalScore: params.playerFinalScore,
        opponentFinalScore: params.opponentFinalScore,
      },
      events: [...this.events],
    };

    MatchReplayService.saveReplay(record);
    return record;
  }
}

export const MatchReplayService = {
  listReplays(): MatchReplayRecord[] {
    if (typeof window === 'undefined') return [];
    try {
      const raw = window.localStorage.getItem(REPLAYS_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as MatchReplayRecord[]) : [];
    } catch {
      return [];
    }
  },

  getReplayById(id: string): MatchReplayRecord | undefined {
    return this.listReplays().find((r) => r.id === id);
  },

  saveReplay(record: MatchReplayRecord): void {
    if (typeof window === 'undefined') return;
    const list = this.listReplays().filter((r) => r.id !== record.id);
    list.unshift(record);
    const trimmed = list.slice(0, MAX_STORED_REPLAYS);
    try {
      window.localStorage.setItem(REPLAYS_STORAGE_KEY, JSON.stringify(trimmed));
    } catch {
      // If quota tight, keep latest 10
      try {
        window.localStorage.setItem(REPLAYS_STORAGE_KEY, JSON.stringify(trimmed.slice(0, 10)));
      } catch {
        // ignore
      }
    }

    // Best-effort async server sync when authenticated & backend available
    try {
      if (rustApiClient.getToken()) {
        void rustApiClient
          .saveMatchReplay({
            match_id: record.id,
            mode: record.mode === 'TCG' ? 'tcg' : 'moba',
            title: `${record.playerName} vs ${record.opponentName}`,
            opponent_name: record.opponentName,
            result:
              record.outcome === 'VICTORY'
                ? 'win'
                : record.outcome === 'DEFEAT'
                  ? 'loss'
                  : 'draw',
            duration_secs: record.durationSeconds,
            format: 'json',
            events: record.events,
            summary: {
              ...record.summary,
              modeDetail: record.modeDetail,
            },
          })
          .catch(() => {});
      }
    } catch {
      // ignore offline
    }
  },

  deleteReplay(id: string): MatchReplayRecord[] {
    const next = this.listReplays().filter((r) => r.id !== id);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(REPLAYS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
    }
    return next;
  },

  exportReplayJson(record: MatchReplayRecord): string {
    return JSON.stringify(record, null, 2);
  },
};
