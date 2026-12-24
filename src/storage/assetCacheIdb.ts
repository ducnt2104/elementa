// IndexedDB + OPFS Asset & Snapshot Cache Utility for ELEMENTA
// Caches 3D models (.glb/.gltf), decoded/raw Audio buffers, Card/Element DB JSON,
// and Match Snapshot local backups so assets load instantly without blocking the UI thread.

export type AssetCacheCategory = 'model3d' | 'audio' | 'card_db' | 'texture' | 'misc';

export interface CachedAssetEntry {
  key: string;
  category: AssetCacheCategory;
  contentType: string;
  sizeBytes: number;
  updatedAt: number;
  etag?: string;
  data: ArrayBuffer;
}

export interface LocalSnapshotRecord {
  key: string; // e.g. 'active_tcg' | 'active_moba' | 'active'
  matchId: string;
  mode: 'tcg' | 'moba';
  turnOrTick: number;
  state: unknown;
  metadata?: Record<string, unknown>;
  updatedAt: number;
}

export interface AssetCacheStats {
  assetCount: number;
  totalBytes: number;
  snapshotCount: number;
  hasOpfs: boolean;
  hasIndexedDb: boolean;
}

const DB_NAME = 'elementa_asset_cache_db';
const DB_VERSION = 1;
const STORE_ASSETS = 'assets';
const STORE_JSON_DB = 'json_db';
const STORE_SNAPSHOTS = 'match_snapshots';

const OPFS_DIR = 'elementa_assets';
const LS_SNAPSHOT_PREFIX = 'elementa_snap_backup_';
const LS_JSON_PREFIX = 'elementa_db_cache_';

const memoryAssets = new Map<string, CachedAssetEntry>();
const memoryJson = new Map<string, { data: unknown; updatedAt: number; version: string }>();
const memorySnapshots = new Map<string, LocalSnapshotRecord>();

let dbPromise: Promise<IDBDatabase | null> | null = null;

function hasIndexedDb(): boolean {
  return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
}

function hasOpfs(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    typeof navigator.storage !== 'undefined' &&
    typeof navigator.storage.getDirectory === 'function'
  );
}

function sanitizeOpfsFilename(key: string): string {
  return key.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 180);
}

function openDb(): Promise<IDBDatabase | null> {
  if (!hasIndexedDb()) return Promise.resolve(null);
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_ASSETS)) {
          const store = db.createObjectStore(STORE_ASSETS, { keyPath: 'key' });
          store.createIndex('category', 'category', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_JSON_DB)) {
          db.createObjectStore(STORE_JSON_DB, { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains(STORE_SNAPSHOTS)) {
          db.createObjectStore(STORE_SNAPSHOTS, { keyPath: 'key' });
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

async function getOpfsDir(): Promise<FileSystemDirectoryHandle | null> {
  if (!hasOpfs()) return null;
  try {
    const root = await navigator.storage.getDirectory();
    return await root.getDirectoryHandle(OPFS_DIR, { create: true });
  } catch {
    return null;
  }
}

async function writeOpfsBinary(key: string, data: ArrayBuffer): Promise<boolean> {
  const dir = await getOpfsDir();
  if (!dir) return false;
  try {
    const fh = await dir.getFileHandle(sanitizeOpfsFilename(key), { create: true });
    const writable = await fh.createWritable();
    await writable.write(data);
    await writable.close();
    return true;
  } catch {
    return false;
  }
}

async function readOpfsBinary(key: string): Promise<ArrayBuffer | null> {
  const dir = await getOpfsDir();
  if (!dir) return null;
  try {
    const fh = await dir.getFileHandle(sanitizeOpfsFilename(key));
    const file = await fh.getFile();
    return await file.arrayBuffer();
  } catch {
    return null;
  }
}

async function deleteOpfsBinary(key: string): Promise<void> {
  const dir = await getOpfsDir();
  if (!dir) return;
  try {
    await dir.removeEntry(sanitizeOpfsFilename(key));
  } catch {
    // Missing entry is fine
  }
}

// ============================================================================
// 1. BINARY ASSET CACHE (3D MODELS, AUDIO BUFFERS, TEXTURES)
// ============================================================================

/** Persist a binary asset (3D GLB/GLTF, Audio buffer, texture) in OPFS / IndexedDB. */
export async function cacheBinaryAsset(
  key: string,
  data: ArrayBuffer,
  options: { category?: AssetCacheCategory; contentType?: string; etag?: string } = {},
): Promise<void> {
  const entry: CachedAssetEntry = {
    key,
    category: options.category ?? 'misc',
    contentType: options.contentType ?? 'application/octet-stream',
    sizeBytes: data.byteLength,
    updatedAt: Date.now(),
    etag: options.etag,
    data: data.slice(0),
  };

  memoryAssets.set(key, entry);

  // Large binary blobs (>= 64 KB) prefer OPFS when supported for zero-jank reads
  if (data.byteLength >= 65_536 && (await writeOpfsBinary(key, entry.data))) {
    const metaOnly: CachedAssetEntry = { ...entry, data: new ArrayBuffer(0) };
    const db = await openDb();
    if (db) {
      await new Promise<void>((resolve) => {
        try {
          const tx = db.transaction(STORE_ASSETS, 'readwrite');
          tx.objectStore(STORE_ASSETS).put(metaOnly);
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        } catch {
          resolve();
        }
      });
    }
    return;
  }

  const db = await openDb();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_ASSETS, 'readwrite');
        tx.objectStore(STORE_ASSETS).put(entry);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }
}

/** Read a cached binary asset from memory, IndexedDB, or OPFS. */
export async function getCachedBinaryAsset(key: string): Promise<CachedAssetEntry | null> {
  const mem = memoryAssets.get(key);
  if (mem && mem.data.byteLength > 0) {
    return { ...mem, data: mem.data.slice(0) };
  }

  const db = await openDb();
  if (db) {
    const row = await new Promise<CachedAssetEntry | null>((resolve) => {
      try {
        const tx = db.transaction(STORE_ASSETS, 'readonly');
        const req = tx.objectStore(STORE_ASSETS).get(key);
        req.onsuccess = () => resolve((req.result as CachedAssetEntry | undefined) ?? null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });

    if (row) {
      if (row.data.byteLength === 0 && row.sizeBytes > 0) {
        const opfsBuf = await readOpfsBinary(key);
        if (opfsBuf) {
          const full: CachedAssetEntry = { ...row, data: opfsBuf };
          memoryAssets.set(key, full);
          return { ...full, data: opfsBuf.slice(0) };
        }
      } else {
        memoryAssets.set(key, row);
        return { ...row, data: row.data.slice(0) };
      }
    }
  }

  const fallbackOpfs = await readOpfsBinary(key);
  if (fallbackOpfs) {
    const synthesized: CachedAssetEntry = {
      key,
      category: 'misc',
      contentType: 'application/octet-stream',
      sizeBytes: fallbackOpfs.byteLength,
      updatedAt: Date.now(),
      data: fallbackOpfs,
    };
    memoryAssets.set(key, synthesized);
    return { ...synthesized, data: fallbackOpfs.slice(0) };
  }

  return null;
}

/**
 * Fetch a remote 3D asset or Audio file with persistent cache-first lookup.
 * Stores successfully downloaded responses in OPFS / IndexedDB for subsequent instant loads.
 */
export async function fetchAssetWithCache(
  url: string,
  category: AssetCacheCategory = 'misc',
  options: { forceRefresh?: boolean } = {},
): Promise<ArrayBuffer> {
  if (!options.forceRefresh) {
    const hit = await getCachedBinaryAsset(url);
    if (hit) return hit.data;
  }

  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to fetch asset ${url}: HTTP ${res.status}`);
  }
  const buffer = await res.arrayBuffer();
  const contentType = res.headers.get('content-type') ?? 'application/octet-stream';
  const etag = res.headers.get('etag') ?? undefined;
  await cacheBinaryAsset(url, buffer, { category, contentType, etag });
  return buffer;
}

/** Remove a single cached binary asset. */
export async function deleteCachedBinaryAsset(key: string): Promise<void> {
  memoryAssets.delete(key);
  await deleteOpfsBinary(key);
  const db = await openDb();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_ASSETS, 'readwrite');
        tx.objectStore(STORE_ASSETS).delete(key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }
}

// ============================================================================
// 2. CARD / ELEMENT DATABASE JSON CACHE
// ============================================================================

interface JsonCacheRecord {
  key: string;
  version: string;
  data: unknown;
  updatedAt: number;
}

/** Persist structured catalog JSON (Cards, Elements, Reactions, Heroes) in IndexedDB. */
export async function cacheJsonDb<T>(key: string, data: T, version = '1'): Promise<void> {
  const record: JsonCacheRecord = { key, version, data, updatedAt: Date.now() };
  memoryJson.set(key, { data, version, updatedAt: record.updatedAt });

  const db = await openDb();
  if (db) {
    const stored = await new Promise<boolean>((resolve) => {
      try {
        const tx = db.transaction(STORE_JSON_DB, 'readwrite');
        tx.objectStore(STORE_JSON_DB).put(record);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
    if (stored) return;
  }

  if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
    try {
      window.localStorage.setItem(`${LS_JSON_PREFIX}${key}`, JSON.stringify(record));
    } catch {
      // Ignore quota exceeded
    }
  }
}

/** Read a versioned structured JSON DB entry from cache. */
export async function getCachedJsonDb<T>(key: string, requiredVersion?: string): Promise<T | null> {
  const mem = memoryJson.get(key);
  if (mem && (!requiredVersion || mem.version === requiredVersion)) {
    return mem.data as T;
  }

  const db = await openDb();
  if (db) {
    const row = await new Promise<JsonCacheRecord | null>((resolve) => {
      try {
        const tx = db.transaction(STORE_JSON_DB, 'readonly');
        const req = tx.objectStore(STORE_JSON_DB).get(key);
        req.onsuccess = () => resolve((req.result as JsonCacheRecord | undefined) ?? null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
    if (row && (!requiredVersion || row.version === requiredVersion)) {
      memoryJson.set(key, { data: row.data, version: row.version, updatedAt: row.updatedAt });
      return row.data as T;
    }
  }

  if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(`${LS_JSON_PREFIX}${key}`);
      if (raw) {
        const parsed = JSON.parse(raw) as JsonCacheRecord;
        if (!requiredVersion || parsed.version === requiredVersion) {
          memoryJson.set(key, {
            data: parsed.data,
            version: parsed.version,
            updatedAt: parsed.updatedAt,
          });
          return parsed.data as T;
        }
      }
    } catch {
      // Ignore parse error
    }
  }

  return null;
}

// ============================================================================
// 3. LOCAL MATCH SNAPSHOT BACKUP (F5 & OFFLINE AUTO-RECONNECT)
// ============================================================================

/** Save an active TCG/MOBA match snapshot locally to IndexedDB + localStorage backup. */
export async function saveLocalMatchSnapshot(
  snapshot: Omit<LocalSnapshotRecord, 'key' | 'updatedAt'> & { key?: string; updatedAt?: number },
): Promise<LocalSnapshotRecord> {
  const modeKey = snapshot.key ?? `active_${snapshot.mode}`;
  const record: LocalSnapshotRecord = {
    key: modeKey,
    matchId: snapshot.matchId,
    mode: snapshot.mode,
    turnOrTick: snapshot.turnOrTick,
    state: snapshot.state,
    metadata: snapshot.metadata,
    updatedAt: snapshot.updatedAt ?? Date.now(),
  };

  memorySnapshots.set(modeKey, record);

  // Mirror compact backup to localStorage so synchronous page reload reads also succeed
  if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
    try {
      window.localStorage.setItem(`${LS_SNAPSHOT_PREFIX}${modeKey}`, JSON.stringify(record));
    } catch {
      // Ignore quota exceeded for very large snapshots; IndexedDB handles them below
    }
  }

  const db = await openDb();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_SNAPSHOTS, 'readwrite');
        tx.objectStore(STORE_SNAPSHOTS).put(record);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  return record;
}

/** Load the saved local match snapshot for `'tcg'`, `'moba'`, or the latest across both modes. */
export async function loadLocalMatchSnapshot(
  mode?: 'tcg' | 'moba',
): Promise<LocalSnapshotRecord | null> {
  const targetKey = mode ? `active_${mode}` : undefined;

  const db = await openDb();
  if (db) {
    if (targetKey) {
      const row = await new Promise<LocalSnapshotRecord | null>((resolve) => {
        try {
          const tx = db.transaction(STORE_SNAPSHOTS, 'readonly');
          const req = tx.objectStore(STORE_SNAPSHOTS).get(targetKey);
          req.onsuccess = () => resolve((req.result as LocalSnapshotRecord | undefined) ?? null);
          req.onerror = () => resolve(null);
        } catch {
          resolve(null);
        }
      });
      if (row) return row;
    } else {
      const rows = await new Promise<LocalSnapshotRecord[]>((resolve) => {
        try {
          const tx = db.transaction(STORE_SNAPSHOTS, 'readonly');
          const req = tx.objectStore(STORE_SNAPSHOTS).getAll();
          req.onsuccess = () => resolve((req.result as LocalSnapshotRecord[]) ?? []);
          req.onerror = () => resolve([]);
        } catch {
          resolve([]);
        }
      });
      if (rows.length > 0) {
        return rows.sort((a, b) => b.updatedAt - a.updatedAt)[0];
      }
    }
  }

  // Fallback: memory or localStorage
  if (targetKey) {
    const mem = memorySnapshots.get(targetKey);
    if (mem) return mem;
    if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
      try {
        const raw = window.localStorage.getItem(`${LS_SNAPSHOT_PREFIX}${targetKey}`);
        if (raw) return JSON.parse(raw) as LocalSnapshotRecord;
      } catch {
        return null;
      }
    }
    return null;
  }

  const candidates: LocalSnapshotRecord[] = Array.from(memorySnapshots.values());
  if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
    for (const m of ['tcg', 'moba'] as const) {
      try {
        const raw = window.localStorage.getItem(`${LS_SNAPSHOT_PREFIX}active_${m}`);
        if (raw) candidates.push(JSON.parse(raw) as LocalSnapshotRecord);
      } catch {
        // Ignore parse error
      }
    }
  }
  if (candidates.length === 0) return null;
  return candidates.sort((a, b) => b.updatedAt - a.updatedAt)[0];
}

/** Clear local match snapshot(s) when a match ends or player surrenders. */
export async function clearLocalMatchSnapshot(mode?: 'tcg' | 'moba'): Promise<void> {
  const keys = mode ? [`active_${mode}`] : ['active_tcg', 'active_moba'];
  for (const k of keys) {
    memorySnapshots.delete(k);
    if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
      try {
        window.localStorage.removeItem(`${LS_SNAPSHOT_PREFIX}${k}`);
      } catch {
        // ignore
      }
    }
  }

  const db = await openDb();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_SNAPSHOTS, 'readwrite');
        const store = tx.objectStore(STORE_SNAPSHOTS);
        if (mode) {
          store.delete(`active_${mode}`);
        } else {
          store.clear();
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }
}

// ============================================================================
// 4. DIAGNOSTICS & CLEAR
// ============================================================================

export async function getAssetCacheStats(): Promise<AssetCacheStats> {
  let assetCount = memoryAssets.size;
  let totalBytes = 0;
  for (const a of memoryAssets.values()) {
    totalBytes += a.sizeBytes;
  }
  let snapshotCount = memorySnapshots.size;

  const db = await openDb();
  if (db) {
    try {
      const assets = await new Promise<CachedAssetEntry[]>((resolve) => {
        const tx = db.transaction(STORE_ASSETS, 'readonly');
        const req = tx.objectStore(STORE_ASSETS).getAll();
        req.onsuccess = () => resolve((req.result as CachedAssetEntry[]) ?? []);
        req.onerror = () => resolve([]);
      });
      assetCount = assets.length;
      totalBytes = assets.reduce((sum, item) => sum + (item.sizeBytes || 0), 0);

      const snaps = await new Promise<LocalSnapshotRecord[]>((resolve) => {
        const tx = db.transaction(STORE_SNAPSHOTS, 'readonly');
        const req = tx.objectStore(STORE_SNAPSHOTS).getAll();
        req.onsuccess = () => resolve((req.result as LocalSnapshotRecord[]) ?? []);
        req.onerror = () => resolve([]);
      });
      snapshotCount = snaps.length;
    } catch {
      // Keep memory estimates
    }
  }

  return {
    assetCount,
    totalBytes,
    snapshotCount,
    hasOpfs: hasOpfs(),
    hasIndexedDb: hasIndexedDb(),
  };
}

export async function clearAllAssetCaches(): Promise<void> {
  memoryAssets.clear();
  memoryJson.clear();
  memorySnapshots.clear();

  const dir = await getOpfsDir();
  if (dir) {
    try {
      const root = await navigator.storage.getDirectory();
      await root.removeEntry(OPFS_DIR, { recursive: true });
    } catch {
      // Ignore cleanup errors
    }
  }

  const db = await openDb();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction([STORE_ASSETS, STORE_JSON_DB, STORE_SNAPSHOTS], 'readwrite');
        tx.objectStore(STORE_ASSETS).clear();
        tx.objectStore(STORE_JSON_DB).clear();
        tx.objectStore(STORE_SNAPSHOTS).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }
}

export const assetCacheIdb = {
  cacheBinaryAsset,
  getCachedBinaryAsset,
  fetchAssetWithCache,
  deleteCachedBinaryAsset,
  cacheJsonDb,
  getCachedJsonDb,
  saveLocalMatchSnapshot,
  loadLocalMatchSnapshot,
  clearLocalMatchSnapshot,
  getAssetCacheStats,
  clearAllAssetCaches,
};

export default assetCacheIdb;
