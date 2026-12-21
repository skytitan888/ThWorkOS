import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { OFFLINE_TASK_CACHE_LIMIT, cacheTaskList, loadCachedTaskList } from "./web-task-cache";

/**
 * A just-enough in-memory IndexedDB for the offline task cache: one object
 * store, put/get by key, and the transaction completion the module awaits.
 * No third-party dependency.
 */

class FakeIDBTransaction {
  oncomplete: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onabort: (() => void) | null = null;
  error: DOMException | null = null;

  constructor(private readonly stores: Map<string, unknown>) {}

  objectStore(name: string): FakeIDBObjectStore {
    return new FakeIDBObjectStore(this.stores, name, this);
  }

  complete(): void {
    this.oncomplete?.();
  }
}

class FakeIDBObjectStore {
  constructor(
    private readonly stores: Map<string, unknown>,
    private readonly name: string,
    private readonly tx: FakeIDBTransaction,
  ) {}

  private map(): Map<string, unknown> {
    return this.stores.get(this.name) as Map<string, unknown>;
  }

  put(value: unknown, key: string): IDBRequest {
    this.map().set(key, value);
    const request: { onsuccess: (() => void) | null } = { onsuccess: null };
    queueMicrotask(() => {
      request.onsuccess?.();
      // Auto-commit after the awaiting module attaches the transaction
      // handlers: a macrotask always drains the pending promise hops first.
      setTimeout(() => this.tx.complete(), 0);
    });
    return request as unknown as IDBRequest;
  }

  get(key: string): IDBRequest {
    const request: { onsuccess: (() => void) | null; result: unknown } = {
      onsuccess: null,
      result: this.map().get(key),
    };
    queueMicrotask(() => {
      request.onsuccess?.();
      setTimeout(() => this.tx.complete(), 0);
    });
    return request as unknown as IDBRequest;
  }
}

class FakeIDBDatabase {
  constructor(private readonly stores: Map<string, unknown>) {}

  get objectStoreNames() {
    const names = Array.from(this.stores.keys());
    return { contains: (n: string) => names.includes(n) };
  }

  createObjectStore(name: string): FakeIDBObjectStore {
    if (!this.stores.has(name)) this.stores.set(name, new Map<string, unknown>());
    return new FakeIDBObjectStore(this.stores, name, new FakeIDBTransaction(this.stores));
  }

  transaction(_name: string, _mode: IDBTransactionMode): FakeIDBTransaction {
    return new FakeIDBTransaction(this.stores);
  }

  close(): void {
    /* in-memory: nothing to close */
  }
}

class FakeIndexedDB {
  private readonly stores = new Map<string, unknown>();

  open(_name: string, _version?: number): IDBOpenDBRequest {
    const database = new FakeIDBDatabase(this.stores);
    const request: {
      onupgradeneeded: (() => void) | null;
      onsuccess: (() => void) | null;
      onerror: (() => void) | null;
      onblocked: (() => void) | null;
      result: FakeIDBDatabase;
    } = {
      onupgradeneeded: null,
      onsuccess: null,
      onerror: null,
      onblocked: null,
      result: database,
    };
    queueMicrotask(() => {
      request.onupgradeneeded?.();
      request.onsuccess?.();
    });
    return request as unknown as IDBOpenDBRequest;
  }
}

describe("web-task-cache", () => {
  let realIndexedDB: unknown;

  beforeEach(() => {
    realIndexedDB = (globalThis as Record<string, unknown>)["indexedDB"];
    (globalThis as Record<string, unknown>)["indexedDB"] = new FakeIndexedDB();
  });

  afterEach(() => {
    if (realIndexedDB === undefined) delete (globalThis as Record<string, unknown>)["indexedDB"];
    else (globalThis as Record<string, unknown>)["indexedDB"] = realIndexedDB;
  });

  it("stores the newest rows per workspace and serves them back", async () => {
    const tasks = Array.from({ length: 80 }, (_, i) => ({
      id: `task-${i}`,
      title: `Task ${i}`,
      status: "running",
      workspaceId: "ws-1",
      createdAt: i,
      updatedAt: i,
    }));
    await cacheTaskList("ws-1", tasks);
    const cached = await loadCachedTaskList("ws-1");
    expect(cached).not.toBeNull();
    expect(cached!.tasks).toHaveLength(OFFLINE_TASK_CACHE_LIMIT);
    // Newest rows first: the source list is ordered newest->oldest, so the head is kept.
    expect((cached!.tasks[0] as { id: string }).id).toBe("task-0");
    // A different workspace has no cache yet.
    expect(await loadCachedTaskList("ws-2")).toBeNull();
  });

  it("keeps separate slots per workspace including the null (all) slot", async () => {
    await cacheTaskList(null, [{ id: "all" }]);
    await cacheTaskList("ws-1", [{ id: "one" }]);
    expect((await loadCachedTaskList(null))!.tasks[0] as { id: string }).toEqual({ id: "all" });
    expect((await loadCachedTaskList("ws-1"))!.tasks[0] as { id: string }).toEqual({ id: "one" });
  });

  it("returns null when there is nothing cached yet", async () => {
    expect(await loadCachedTaskList("never")).toBeNull();
  });
});
