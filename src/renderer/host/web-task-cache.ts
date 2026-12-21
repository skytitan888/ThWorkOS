/**
 * Offline cache for the browser workbench: the most recent task rows are kept
 * in IndexedDB after every successful task-list read, so a PWA companion on a
 * disconnected device can still browse what it last saw. The host-side API is
 * deliberately out of scope; large artifacts stay live-only.
 */

export const OFFLINE_TASK_CACHE_LIMIT = 50;

export interface CachedTaskList {
  workspaceId: string | null;
  tasks: unknown[];
  savedAt: number;
}

const DB_NAME = "thwork-web-cache";
const DB_VERSION = 1;
const STORE = "lists";

function openDatabase(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STORE)) database.createObjectStore(STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(null);
    request.onblocked = () => resolve(null);
  });
}

async function withStore<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => Promise<T>,
): Promise<T | null> {
  const db = await openDatabase();
  if (!db) return null;
  try {
    const tx = db.transaction(STORE, mode);
    const result = await run(tx.objectStore(STORE));
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("The offline cache transaction failed."));
      tx.onabort = () =>
        reject(tx.error ?? new Error("The offline cache transaction was aborted."));
    });
    return result;
  } finally {
    db.close();
  }
}

function cacheKey(workspaceId: string | null): string {
  return `task.list:${workspaceId ?? "all"}`;
}

/** Keep the newest rows in the per-workspace slot (best effort, never throws). */
export async function cacheTaskList(workspaceId: string | null, tasks: unknown[]): Promise<void> {
  const record: CachedTaskList = {
    workspaceId,
    tasks: tasks.slice(0, OFFLINE_TASK_CACHE_LIMIT),
    savedAt: Date.now(),
  };
  await withStore("readwrite", async (store) => {
    await new Promise<void>((resolve, reject) => {
      const request = store.put(record, cacheKey(workspaceId));
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error ?? new Error("The offline cache write failed."));
    });
  }).catch(() => undefined);
}

export async function loadCachedTaskList(
  workspaceId: string | null,
): Promise<CachedTaskList | null> {
  const record = await withStore<CachedTaskList | null>("readonly", async (store) => {
    return new Promise((resolve, reject) => {
      const request = store.get(cacheKey(workspaceId));
      request.onsuccess = () => resolve((request.result as CachedTaskList | undefined) ?? null);
      request.onerror = () => reject(request.error ?? new Error("The offline cache read failed."));
    });
  });
  if (record && Array.isArray(record.tasks) && record.tasks.length > 0) return record;
  return null;
}
