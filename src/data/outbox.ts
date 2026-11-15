import type { AppData } from "@/domain/types";
import { PersistError } from "./errors";

/**
 * Durable, per-account storage for writes the server has not confirmed yet,
 * plus a cached copy of the account's last server data (so a reload during an
 * outage still shows the account, not guest data).
 *
 * IndexedDB, not localStorage: a single exercise result carries every trial, and
 * IndexedDB has far more room and transactional writes. Everything is keyed by
 * the owner's user id, so records can never be sent to a different account.
 */

export type OpKind = "result" | "session" | "distractions" | "deleteDistraction" | "programRun" | "preferences" | "profile";
export type OpState = "pending" | "syncing" | "failed";

export interface OutboxOp {
  /** Op id (UUID). The records inside keep their own client UUIDs, which are the server's idempotency keys. */
  id: string;
  /** User id of the account this write belongs to. Never sent for any other account. */
  owner: string;
  kind: OpKind;
  /** Coalescing key: the record id, or "preferences" / "profile". */
  key: string;
  payload: unknown;
  /** Ids of the records this op carries, for "waiting to sync" labels. */
  recordIds: string[];
  createdAt: string;
  state: OpState;
  attempts: number;
  /** Epoch ms; the op is not retried before this. */
  nextAttemptAt: number;
  lastError?: { code: string; message: string };
}

export interface AccountSnapshot {
  owner: string;
  savedAt: string;
  email: string | null;
  data: AppData;
}

export interface OutboxStore {
  list(): Promise<OutboxOp[]>;
  put(op: OutboxOp): Promise<void>;
  remove(id: string): Promise<void>;
  getSnapshot(owner: string): Promise<AccountSnapshot | null>;
  putSnapshot(snapshot: AccountSnapshot): Promise<void>;
  /** Removes every op and the snapshot of one account (account deletion). */
  removeOwner(owner: string): Promise<void>;
}

const DB_NAME = "neurofocus-sync";
const DB_VERSION = 1;
const OPS = "outbox";
const SNAPSHOTS = "snapshots";

function unavailable(cause?: unknown) {
  return new PersistError("storage-unavailable", "IndexedDB is not available", { cause });
}

function request<T>(r: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

/** Resolves when the transaction is committed: the data is on disk, not just queued. */
function committed(tx: IDBTransaction) {
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error("IndexedDB transaction aborted"));
  });
}

export function createIdbOutbox(factory: () => IDBFactory | undefined = () => (typeof indexedDB === "undefined" ? undefined : indexedDB)): OutboxStore {
  let dbPromise: Promise<IDBDatabase> | null = null;

  function db(): Promise<IDBDatabase> {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
      let idb: IDBFactory | undefined;
      try {
        idb = factory();
      } catch (e) {
        return reject(unavailable(e));
      }
      if (!idb) return reject(unavailable());
      let open: IDBOpenDBRequest;
      try {
        open = idb.open(DB_NAME, DB_VERSION);
      } catch (e) {
        return reject(unavailable(e));
      }
      open.onupgradeneeded = () => {
        const d = open.result;
        if (!d.objectStoreNames.contains(OPS)) d.createObjectStore(OPS, { keyPath: "id" }).createIndex("owner", "owner");
        if (!d.objectStoreNames.contains(SNAPSHOTS)) d.createObjectStore(SNAPSHOTS, { keyPath: "owner" });
      };
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(unavailable(open.error));
      open.onblocked = () => reject(unavailable(new Error("IndexedDB open blocked")));
    }).catch((e) => {
      dbPromise = null; // allow a later attempt (e.g. after the user frees storage)
      throw e;
    });
    return dbPromise;
  }

  async function write(stores: string[], fn: (tx: IDBTransaction) => void) {
    const d = await db();
    try {
      const tx = d.transaction(stores, "readwrite");
      const done = committed(tx);
      fn(tx);
      await done;
    } catch (e) {
      const name = (e as { name?: string })?.name;
      if (name === "QuotaExceededError") throw new PersistError("quota", "IndexedDB quota exceeded", { cause: e });
      throw unavailable(e);
    }
  }

  return {
    async list() {
      const d = await db();
      const ops = await request(d.transaction(OPS).objectStore(OPS).getAll() as IDBRequest<OutboxOp[]>);
      return ops.sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
    },
    put: (op) => write([OPS], (tx) => tx.objectStore(OPS).put(op)),
    remove: (id) => write([OPS], (tx) => tx.objectStore(OPS).delete(id)),
    async getSnapshot(owner) {
      const d = await db();
      return (await request(d.transaction(SNAPSHOTS).objectStore(SNAPSHOTS).get(owner) as IDBRequest<AccountSnapshot | undefined>)) ?? null;
    },
    putSnapshot: (snapshot) => write([SNAPSHOTS], (tx) => tx.objectStore(SNAPSHOTS).put(snapshot)),
    async removeOwner(owner) {
      const ids = (await this.list()).filter((o) => o.owner === owner).map((o) => o.id);
      await write([OPS, SNAPSHOTS], (tx) => {
        for (const id of ids) tx.objectStore(OPS).delete(id);
        tx.objectStore(SNAPSHOTS).delete(owner);
      });
    },
  };
}

/** In-memory store for tests. `fail` makes every write throw, like blocked browser storage. */
export function createMemoryOutbox(opts: { fail?: () => boolean } = {}): OutboxStore & { ops: Map<string, OutboxOp>; snapshots: Map<string, AccountSnapshot> } {
  const ops = new Map<string, OutboxOp>();
  const snapshots = new Map<string, AccountSnapshot>();
  const guard = () => {
    if (opts.fail?.()) throw unavailable();
  };
  const clone = <T,>(x: T): T => structuredClone(x);
  return {
    ops,
    snapshots,
    async list() {
      return [...ops.values()].map(clone).sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
    },
    async put(op) {
      guard();
      ops.set(op.id, clone(op));
    },
    async remove(id) {
      guard();
      ops.delete(id);
    },
    async getSnapshot(owner) {
      const s = snapshots.get(owner);
      return s ? clone(s) : null;
    },
    async putSnapshot(s) {
      guard();
      snapshots.set(s.owner, clone(s));
    },
    async removeOwner(owner) {
      guard();
      for (const [id, op] of ops) if (op.owner === owner) ops.delete(id);
      snapshots.delete(owner);
    },
  };
}
