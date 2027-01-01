export interface ProgressionMove {
  uci: string;
  san: string;
  fen: string;
  cp: number | null;
  mate: number | null;
}

export interface ProgressionLine {
  id: "engine" | "maia";
  label: string;
  description: string;
  pgn: string;
  moves: ProgressionMove[];
  decisive: boolean;
  decisiveAtPly: number | null;
  decisiveNote: string | null;
  stopReason: string | null;
}

export interface CachedProgression {
  key: string;
  version: 3;
  gameId: string;
  ply: number;
  startingFen: string;
  userRating: number | null;
  lines: [ProgressionLine, ProgressionLine];
  generatedAt: number;
}

const DB_NAME = "ghost-progression-cache";
const STORE_NAME = "continuations";
const CACHE_VERSION = 3;

function progressionKey(gameId: string, ply: number) {
  return `${gameId}:${ply}`;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, CACHE_VERSION);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) {
        request.result.createObjectStore(STORE_NAME, { keyPath: "key" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open continuation cache."));
  });
}

export async function getCachedProgression(gameId: string, ply: number): Promise<CachedProgression | null> {
  if (typeof indexedDB === "undefined") return null;
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE_NAME, "readonly").objectStore(STORE_NAME).get(progressionKey(gameId, ply));
    request.onsuccess = () => {
      db.close();
      const value = request.result as CachedProgression | undefined;
      resolve(value?.version === CACHE_VERSION ? value : null);
    };
    request.onerror = () => {
      db.close();
      reject(request.error ?? new Error("Could not read continuation cache."));
    };
  });
}

interface RemoteContinuationPayload {
  gameId: string;
  ply: number;
  startingFen: string;
  userRating: number | null;
  lines: ProgressionLine[];
  generatedAt: number;
}

/** Account-synced continuation lookup. Returns null when signed out, offline,
 * or when no row exists — callers should fall back to IndexedDB. */
export async function fetchRemoteProgression(gameId: string, ply: number): Promise<CachedProgression | null> {
  try {
    const response = await fetch(`/api/continuations?gameId=${encodeURIComponent(gameId)}&ply=${ply}`, { cache: "no-store" });
    if (!response.ok) return null;
    const data = (await response.json()) as { continuation?: RemoteContinuationPayload | null };
    const remote = data.continuation;
    if (!remote || remote.gameId !== gameId || remote.ply !== ply || !Array.isArray(remote.lines) || remote.lines.length === 0) return null;
    return {
      key: progressionKey(gameId, ply),
      version: CACHE_VERSION,
      gameId: remote.gameId,
      ply: remote.ply,
      startingFen: remote.startingFen,
      userRating: remote.userRating ?? null,
      lines: remote.lines as CachedProgression["lines"],
      generatedAt: remote.generatedAt ?? Date.now(),
    };
  } catch {
    return null;
  }
}

/** Persists a continuation to the account. Returns false on any failure so
 * callers can keep the honest "browser only" notice. */
export async function saveRemoteProgression(value: Omit<CachedProgression, "key" | "version" | "generatedAt">): Promise<boolean> {
  try {
    const response = await fetch("/api/continuations", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        gameId: value.gameId,
        ply: value.ply,
        startingFen: value.startingFen,
        userRating: value.userRating,
        lines: value.lines,
      }),
    });
    return response.ok;
  } catch {
    return false;
  }
}

export interface LoadedProgression {
  value: CachedProgression;
  /** True when the row came from the account (cross-device), false for a
   * browser-only IndexedDB copy. */
  remote: boolean;
}

/** Remote-first read with IndexedDB fallback. Remote hits warm IndexedDB so
 * the position still works offline; local-only hits are pushed to the account
 * in the background so older browser-saved continuations start syncing. */
export async function loadProgression(gameId: string, ply: number): Promise<LoadedProgression | null> {
  const remote = await fetchRemoteProgression(gameId, ply);
  if (remote) {
    void putCachedProgression(remote).catch(() => {});
    return { value: remote, remote: true };
  }
  const local = await getCachedProgression(gameId, ply);
  if (local) void saveRemoteProgression(local).catch(() => {});
  return local ? { value: local, remote: false } : null;
}

export async function putCachedProgression(value: Omit<CachedProgression, "key" | "version" | "generatedAt">): Promise<void> {
  if (typeof indexedDB === "undefined") return;
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, "readwrite");
    transaction.objectStore(STORE_NAME).put({
      ...value,
      key: progressionKey(value.gameId, value.ply),
      version: CACHE_VERSION,
      generatedAt: Date.now(),
    } satisfies CachedProgression);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error("Could not save continuation cache."));
    transaction.onabort = () => reject(transaction.error ?? new Error("Continuation cache write was aborted."));
  }).finally(() => db.close());
}
