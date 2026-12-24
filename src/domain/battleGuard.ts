// src/domain/battleGuard.ts
// Active Match Navigation Lock, Auto-Save Snapshot & Seamless F5 Auto-Reconnect Guard
// Persists snapshots to LocalStorage + IndexedDB + optional Rust server API without blocking gameplay.

import { useEffect } from 'react';
import { rustApiClient } from '../services/rustApiClient';

export type BattleGuardMode = 'TCG' | 'MOBA';

export interface ActiveMatchSnapshot {
  matchId: string;
  mode: BattleGuardMode;
  savedAt: number;
  turnOrTime: string;
  playerSummary: string;
  opponentSummary: string;
  serializedState: Record<string, unknown>;
}

const SNAPSHOT_STORAGE_KEY = 'elementa_active_match_snapshot_v1';
const SNAPSHOT_MAX_AGE_MS = 24 * 60 * 60 * 1000; // 24 hours
const IDB_NAME = 'elementa_battle_guard_db';
const IDB_STORE = 'snapshots';

function openSnapshotIdb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function writeSnapshotIdb(snapshot: ActiveMatchSnapshot | null): Promise<void> {
  const db = await openSnapshotIdb();
  if (!db) return;
  try {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    const store = tx.objectStore(IDB_STORE);
    if (snapshot) {
      store.put(snapshot, 'active');
    } else {
      store.delete('active');
    }
  } catch {
    // Graceful no-op
  }
}

export async function loadActiveMatchSnapshotAsync(): Promise<ActiveMatchSnapshot | null> {
  const local = loadActiveMatchSnapshot();
  if (local) return local;

  const db = await openSnapshotIdb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get('active');
      req.onsuccess = () => {
        const snap = req.result as ActiveMatchSnapshot | undefined;
        if (snap && Date.now() - snap.savedAt < SNAPSHOT_MAX_AGE_MS) {
          resolve(snap);
        } else {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export function saveActiveMatchSnapshot(snapshot: ActiveMatchSnapshot): void {
  if (typeof window === 'undefined') return;
  const payload: ActiveMatchSnapshot = {
    ...snapshot,
    savedAt: Date.now(),
  };

  try {
    window.localStorage.setItem(SNAPSHOT_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Storage quota exceeded — fallback to IndexedDB
  }

  void writeSnapshotIdb(payload);

  // Best-effort async server snapshot sync when authenticated & backend available
  try {
    if (rustApiClient.getToken()) {
      const turnMatch = payload.turnOrTime.match(/\d+/);
      const turnOrTick = turnMatch ? parseInt(turnMatch[0], 10) : 1;
      void rustApiClient
        .saveMatchSnapshot({
          match_id: payload.matchId,
          mode: payload.mode === 'TCG' ? 'tcg' : 'moba',
          turn_or_tick: Number.isFinite(turnOrTick) ? turnOrTick : 1,
          state: payload.serializedState,
          metadata: {
            turn_or_time: payload.turnOrTime,
            player_summary: payload.playerSummary,
            opponent_summary: payload.opponentSummary,
          },
        })
        .catch(() => {});
    }
  } catch {
    // Offline fallback stays silent
  }
}

export function loadActiveMatchSnapshot(): ActiveMatchSnapshot | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(SNAPSHOT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ActiveMatchSnapshot;
    if (
      !parsed ||
      !parsed.matchId ||
      (parsed.mode !== 'TCG' && parsed.mode !== 'MOBA') ||
      !parsed.serializedState
    ) {
      return null;
    }
    if (Date.now() - (parsed.savedAt || 0) > SNAPSHOT_MAX_AGE_MS) {
      clearActiveMatchSnapshot();
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearActiveMatchSnapshot(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(SNAPSHOT_STORAGE_KEY);
  } catch {
    // ignore
  }
  void writeSnapshotIdb(null);

  try {
    if (rustApiClient.getToken()) {
      void rustApiClient.clearMatchSnapshot().catch(() => {});
    }
  } catch {
    // ignore
  }
}

/**
 * React hook enforcing Battle Guard during active TCG or MOBA matches:
 * - Notifies parent Shell (`onMatchStateChange(true)`) so global Nav & Footer are completely locked/hidden.
 * - Attaches `beforeunload` warning and `popstate` back-button lock while active.
 * - Releases lock cleanly on unmount or when match ends.
 */
export function useBattleGuard(
  isMatchActive: boolean,
  onMatchStateChange?: (active: boolean) => void,
): void {
  useEffect(() => {
    onMatchStateChange?.(isMatchActive);

    if (!isMatchActive || typeof window === 'undefined') {
      return () => {
        onMatchStateChange?.(false);
      };
    }

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = 'Trận đấu đang diễn ra! Dữ liệu sẽ được lưu tự động để kết nối lại.';
      return e.returnValue;
    };

    // Guard browser back navigation during live battle
    try {
      window.history.pushState({ elementaBattleGuard: true }, '', window.location.href);
    } catch {
      // Ignore history restrictions in sandboxed frames
    }

    const handlePopState = () => {
      try {
        window.history.pushState({ elementaBattleGuard: true }, '', window.location.href);
      } catch {
        // Ignore
      }
      window.dispatchEvent(new CustomEvent('elementa:battle-guard-blocked'));
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    window.addEventListener('popstate', handlePopState);

    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      window.removeEventListener('popstate', handlePopState);
      onMatchStateChange?.(false);
    };
  }, [isMatchActive, onMatchStateChange]);
}
