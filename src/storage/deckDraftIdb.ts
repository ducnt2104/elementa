// Lightweight IndexedDB Auto-Save Helper for ELEMENTA v4.0 / v4.5 Deck Drafts & UI/VFX Settings
// Zero-blocking async persistence with graceful localStorage & in-memory fallback (SSR / headless safe).

import type { VfxQualityTier } from '../vfx/livingVfxEngine';

export type DeckFormatMode = 'standard' | 'speed_duel';

export interface DeckDraftRecord {
  id: string;
  name: string;
  format: DeckFormatMode;
  mainCardIds: string[];
  extraCardIds: string[];
  updatedAt: number;
  syncedToServer?: boolean;
}

export interface LocalUiVfxPrefs {
  vfxQuality: VfxQualityTier;
  autoSkipEmptyPhases: boolean;
  reducedMotion: boolean;
  compactCards: boolean;
  updatedAt: number;
}

const DB_NAME = 'elementa_v4_local_db';
const DB_VERSION = 1;
const STORE_DRAFTS = 'deck_drafts';
const STORE_PREFS = 'ui_prefs';

const LS_DRAFTS_KEY = 'elementa_v4_deck_drafts_fallback';
const LS_PREFS_KEY = 'elementa_v4_ui_vfx_prefs_fallback';

const DEFAULT_PREFS: LocalUiVfxPrefs = {
  vfxQuality: 'HIGH',
  autoSkipEmptyPhases: false,
  reducedMotion: false,
  compactCards: false,
  updatedAt: 0,
};

const memoryDrafts = new Map<string, DeckDraftRecord>();
let memoryPrefs: LocalUiVfxPrefs = { ...DEFAULT_PREFS };
let dbPromise: Promise<IDBDatabase | null> | null = null;

function hasIndexedDb(): boolean {
  return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
}

function openDb(): Promise<IDBDatabase | null> {
  if (!hasIndexedDb()) return Promise.resolve(null);
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_DRAFTS)) {
          db.createObjectStore(STORE_DRAFTS, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_PREFS)) {
          db.createObjectStore(STORE_PREFS, { keyPath: 'key' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });

  return dbPromise;
}

function readLsDrafts(): Record<string, DeckDraftRecord> {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
    return Object.fromEntries(memoryDrafts.entries());
  }
  try {
    const raw = window.localStorage.getItem(LS_DRAFTS_KEY);
    if (!raw) return Object.fromEntries(memoryDrafts.entries());
    const parsed = JSON.parse(raw) as Record<string, DeckDraftRecord>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return Object.fromEntries(memoryDrafts.entries());
  }
}

function writeLsDrafts(map: Record<string, DeckDraftRecord>): void {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') return;
  try {
    window.localStorage.setItem(LS_DRAFTS_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

/** Auto-save a Deck draft (Main Deck + Extra Deck) to IndexedDB with fallback. */
export async function saveDeckDraft(draft: DeckDraftRecord): Promise<void> {
  const stamped: DeckDraftRecord = {
    ...draft,
    updatedAt: draft.updatedAt || Date.now(),
  };
  memoryDrafts.set(stamped.id, stamped);

  const db = await openDb();
  if (db) {
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_DRAFTS, 'readwrite');
        tx.objectStore(STORE_DRAFTS).put(stamped);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      return;
    } catch {
      // Fall through to localStorage fallback
    }
  }

  const map = readLsDrafts();
  map[stamped.id] = stamped;
  writeLsDrafts(map);
}

/** Load a saved Deck draft by ID (defaults to `'active_draft'`). */
export async function loadDeckDraft(id = 'active_draft'): Promise<DeckDraftRecord | null> {
  const db = await openDb();
  if (db) {
    try {
      const record = await new Promise<DeckDraftRecord | null>((resolve, reject) => {
        const tx = db.transaction(STORE_DRAFTS, 'readonly');
        const req = tx.objectStore(STORE_DRAFTS).get(id);
        req.onsuccess = () => resolve((req.result as DeckDraftRecord | undefined) ?? null);
        req.onerror = () => reject(req.error);
      });
      if (record) {
        memoryDrafts.set(record.id, record);
        return record;
      }
    } catch {
      // Fall through to fallback
    }
  }

  const map = readLsDrafts();
  return map[id] ?? memoryDrafts.get(id) ?? null;
}

/** List all locally saved Deck drafts ordered by most recent update. */
export async function listDeckDrafts(): Promise<DeckDraftRecord[]> {
  const db = await openDb();
  if (db) {
    try {
      const rows = await new Promise<DeckDraftRecord[]>((resolve, reject) => {
        const tx = db.transaction(STORE_DRAFTS, 'readonly');
        const req = tx.objectStore(STORE_DRAFTS).getAll();
        req.onsuccess = () => resolve((req.result as DeckDraftRecord[]) ?? []);
        req.onerror = () => reject(req.error);
      });
      return rows.sort((a, b) => b.updatedAt - a.updatedAt);
    } catch {
      // Fall through
    }
  }

  return Object.values(readLsDrafts()).sort((a, b) => b.updatedAt - a.updatedAt);
}

/** Delete a Deck draft by ID. */
export async function deleteDeckDraft(id: string): Promise<void> {
  memoryDrafts.delete(id);
  const db = await openDb();
  if (db) {
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_DRAFTS, 'readwrite');
        tx.objectStore(STORE_DRAFTS).delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      return;
    } catch {
      // Fall through
    }
  }

  const map = readLsDrafts();
  delete map[id];
  writeLsDrafts(map);
}

/** Persist local UI / VFX settings to IndexedDB with fallback. */
export async function saveUiVfxPrefs(
  patch: Partial<LocalUiVfxPrefs>,
): Promise<LocalUiVfxPrefs> {
  const current = await loadUiVfxPrefs();
  const next: LocalUiVfxPrefs = {
    ...current,
    ...patch,
    updatedAt: Date.now(),
  };
  memoryPrefs = next;

  const db = await openDb();
  if (db) {
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_PREFS, 'readwrite');
        tx.objectStore(STORE_PREFS).put({ key: 'global', value: next });
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      return next;
    } catch {
      // Fall through
    }
  }

  if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
    try {
      window.localStorage.setItem(LS_PREFS_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }
  return next;
}

/** Load persisted UI / VFX settings. */
export async function loadUiVfxPrefs(): Promise<LocalUiVfxPrefs> {
  const db = await openDb();
  if (db) {
    try {
      const rec = await new Promise<{ key: string; value: LocalUiVfxPrefs } | null>(
        (resolve, reject) => {
          const tx = db.transaction(STORE_PREFS, 'readonly');
          const req = tx.objectStore(STORE_PREFS).get('global');
          req.onsuccess = () =>
            resolve(
              (req.result as { key: string; value: LocalUiVfxPrefs } | undefined) ?? null,
            );
          req.onerror = () => reject(req.error);
        },
      );
      if (rec?.value) {
        memoryPrefs = { ...DEFAULT_PREFS, ...rec.value };
        return memoryPrefs;
      }
    } catch {
      // Fall through
    }
  }

  if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(LS_PREFS_KEY);
      if (raw) {
        memoryPrefs = { ...DEFAULT_PREFS, ...(JSON.parse(raw) as Partial<LocalUiVfxPrefs>) };
        return memoryPrefs;
      }
    } catch {
      // ignore
    }
  }

  return { ...memoryPrefs };
}
