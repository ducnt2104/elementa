// src/domain/matchPersistence.ts
// Full Anti-F5 / Reload Match Persistence & Auto-Reconnect Layer for BOTH TCG & MOBA
// Saves snapshots locally on every transition + 1s heartbeat and mirrors checkpoints to Rust backend.

import { rustApiClient } from '../services/rustApiClient';

const ACTIVE_MATCH_STORAGE_KEY = 'elementa_active_match_snapshot_v2';
const MAX_SNAPSHOT_AGE_MS = 2 * 60 * 60 * 1000; // 2 hours

export interface PersistedTcgMatchPayload {
  matchId: string;
  mode: 'NORMAL' | 'TOWER' | 'RANKED';
  towerFloor: number;
  turnSeconds: number;
  matchState: unknown;
}

export interface PersistedMobaMatchPayload {
  matchId: string;
  subMode: 'QUICK_3MIN' | 'TACTICAL';
  heroId: string;
  engineSnapshot: unknown;
}

export type ActiveMatchSnapshot =
  | {
      version: 2;
      game: 'TCG';
      savedAt: number;
      payload: PersistedTcgMatchPayload;
    }
  | {
      version: 2;
      game: 'MOBA';
      savedAt: number;
      payload: PersistedMobaMatchPayload;
    };

let lastRemoteSyncAt = 0;

export function saveActiveMatchSnapshot(
  snapshot: ActiveMatchSnapshot,
  options?: { syncRemote?: boolean },
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ACTIVE_MATCH_STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // ignore storage quota errors
  }

  // Throttle remote checkpoint sync to at most once every 3s when authenticated
  const now = Date.now();
  if (
    options?.syncRemote !== false &&
    rustApiClient.getToken() &&
    now - lastRemoteSyncAt >= 3000
  ) {
    lastRemoteSyncAt = now;
    const matchId = snapshot.payload.matchId;
    const mode = snapshot.game === 'TCG' ? 'tcg' : 'moba';
    void rustApiClient
      .saveMatchSnapshot({
        match_id: matchId,
        mode,
        turn_or_tick: now,
        state: snapshot,
        metadata: { game: snapshot.game, savedAt: snapshot.savedAt },
      })
      .catch(() => {
        // non-fatal; local snapshot remains authoritative for instant F5 restore
      });
  }
}

export function loadActiveMatchSnapshot(): ActiveMatchSnapshot | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(ACTIVE_MATCH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ActiveMatchSnapshot>;
    if (
      parsed.version !== 2 ||
      (parsed.game !== 'TCG' && parsed.game !== 'MOBA') ||
      typeof parsed.savedAt !== 'number' ||
      !parsed.payload
    ) {
      return null;
    }
    if (Date.now() - parsed.savedAt > MAX_SNAPSHOT_AGE_MS) {
      clearActiveMatchSnapshot();
      return null;
    }
    return parsed as ActiveMatchSnapshot;
  } catch {
    return null;
  }
}

export function clearActiveMatchSnapshot(mode?: 'tcg' | 'moba'): void {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(ACTIVE_MATCH_STORAGE_KEY);
    } catch {
      // ignore
    }
  }
  if (rustApiClient.getToken()) {
    void rustApiClient.clearMatchSnapshot(mode).catch(() => {});
  }
}
