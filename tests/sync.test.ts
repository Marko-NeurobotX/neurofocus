import { afterEach, describe, expect, it } from "vitest";
import { emptyData } from "@/data/adapters/local-storage";
import { createApiClient } from "@/data/api";
import { createAuth } from "@/data/auth";
import { createMemoryOutbox } from "@/data/outbox";
import type { NeuroFocusRepository } from "@/data/repository";
import { createStore } from "@/data/store";
import { backoffMs, createSyncRepository } from "@/data/sync";
import { fakeDjango, result, urge } from "./helpers/fake-django";

const flush = (ms = 5) => new Promise((r) => setTimeout(r, ms));

function guestRepo(): NeuroFocusRepository {
  const data = emptyData();
  return {
    load: async () => structuredClone(data),
    saveProfile: async () => undefined,
    updatePreferences: async () => data.preferences,
    addSession: async () => undefined,
    addDistractions: async (e) => void data.distractions.unshift(...e),
    deleteDistraction: async () => undefined,
    addExerciseResult: async (r) => void data.exerciseResults.unshift(r),
    saveProgramRun: async () => undefined,
    clearAll: async () => undefined,
  };
}

/** A browser tab: store + auth over a shared fake server and a (shared) outbox, like one IndexedDB. */
function tab(server = fakeDjango(), outbox = createMemoryOutbox(), opts: { hint?: string | null } = {}) {
  hint = opts.hint === undefined ? hint : opts.hint;
  const store = createStore(guestRepo(), { held: true });
  store.subscribe(() => {});
  const auth = createAuth({
    client: createApiClient({ fetch: server.fetch, document: server.doc }),
    store,
    local: guestRepo(),
    outbox,
    setTimer: () => () => undefined, // probes and backoff are driven by the test
  });
  return { server, outbox, store, auth };
}

// readAuthHint() reads window.localStorage; give the node test a tiny stand-in.
let hint: string | null = null;
const storage = new Map<string, string>();
Object.assign(globalThis, {
  window: Object.assign(globalThis.window ?? {}, {
    localStorage: {
      getItem: (k: string) => (k === "neurofocus:auth-hint" ? storage.get(k) ?? (hint ? JSON.stringify({ userId: hint }) : null) : storage.get(k) ?? null),
      setItem: (k: string, v: string) => void storage.set(k, v),
      removeItem: (k: string) => void storage.delete(k),
    },
  }),
});

afterEach(() => {
  storage.clear();
  hint = null;
});

async function signedInTab() {
  const t = tab();
  await t.auth.recheck();
  await flush();
  expect(t.auth.getSnapshot().status).toBe("signed-in");
  return t;
}

describe("1/2 · server outage or 503 during a save", () => {
  it.each(["network-down", "503", "proxy-500"] as const)("%s: the record is queued, durable and labelled, never shown as synced", async (mode) => {
    const t = await signedInTab();
    t.server.state.mode = mode;
    const r = await t.store.actions.addExerciseResult(result("r1"));
    expect(r).toEqual({ ok: true, status: "queued" });
    expect([...t.outbox.ops.values()].map((o) => [o.owner, o.kind, o.state])).toEqual([["user-a", "result", "pending"]]);
    expect(t.store.getSnapshot().data.exerciseResults.map((x) => x.id)).toEqual(["r1"]);
    expect(t.store.getSnapshot().sync?.records.r1.state).toBe("pending");
    expect(t.auth.getSnapshot()).toMatchObject({ status: "offline", owner: "user-a" });
    expect(t.server.users.A.data.exerciseResults).toHaveLength(0);
  });
});

describe("3 · browser storage failure", () => {
  it("server down and no usable outbox: the write fails, is rolled back and says it was stored nowhere", async () => {
    let broken = false;
    const outbox = createMemoryOutbox({ fail: () => broken });
    const t = tab(fakeDjango(), outbox);
    await t.auth.recheck();
    await flush();
    broken = true;
    t.server.state.mode = "network-down";
    const r = await t.store.actions.addDistraction(urge("u1"));
    expect(r.ok).toBe(false);
    expect(!r.ok && r.error.notQueued).toBe(true);
    expect(!r.ok && r.error.code).toBe("network");
    expect(t.store.getSnapshot().data.distractions).toHaveLength(0); // the audit bug: no ghost record
  });

  it("a permanent refusal while online rolls the optimistic record back", async () => {
    const t = await signedInTab();
    t.server.state.invalid.add("bad");
    const r = await t.store.actions.addExerciseResult(result("bad"));
    expect(r.ok === false && r.error.code).toBe("invalid");
    expect(t.store.getSnapshot().data.exerciseResults).toHaveLength(0);
    expect(t.outbox.ops.size).toBe(0); // invalid data is never queued for retries
  });
});

describe("4/5 · expired session, then re-authentication", () => {
  it("queues under the original owner, shows expired (not guest), sends once after the same user signs in", async () => {
    const t = await signedInTab();
    t.server.state.session = null; // session expired server-side
    const r = await t.store.actions.addDistraction(urge("u1"));
    expect(r).toEqual({ ok: true, status: "queued" });
    await flush();
    expect(t.auth.getSnapshot()).toMatchObject({ status: "expired", owner: "user-a" });
    expect(t.store.getSnapshot().data.distractions.map((d) => d.id)).toEqual(["u1"]);
    expect(t.server.state.writes).toHaveLength(0); // the refused attempt never became a write

    // A probe while still expired must not send anything.
    await t.auth.recheck();
    await flush();
    expect(t.auth.getSnapshot().status).toBe("expired");

    t.server.state.session = "A";
    await t.auth.login("ana@example.test", "x");
    await t.auth.currentSync()!.idle();
    expect(t.server.users.A.data.distractions.map((d) => d.id)).toEqual(["u1"]);
    expect(t.server.state.writes.filter((w) => w.path === "distractions/" && w.user === "user-a")).toHaveLength(1); // exactly once
    expect(t.outbox.ops.size).toBe(0);
    expect(t.store.getSnapshot().sync?.records.u1).toBeUndefined();
  });
});

describe("6/8 · offline creation, reload, later upload", () => {
  it("a reload while offline shows the account's cached data plus the queued record; reconnection uploads it once", async () => {
    const outbox = createMemoryOutbox();
    const server = fakeDjango();
    const first = tab(server, outbox);
    await first.auth.recheck();
    await first.store.actions.addExerciseResult(result("online-1", "2026-11-14T09:00:00.000Z"));
    await flush();
    server.state.mode = "network-down";
    expect((await first.store.actions.addExerciseResult(result("offline-1"))).ok).toBe(true);

    // "Reload": a new tab on the same outbox, server still down, hint remembers the account.
    const second = tab(server, outbox, { hint: "user-a" });
    await second.auth.recheck();
    await flush(10);
    expect(second.auth.getSnapshot()).toMatchObject({ status: "offline", owner: "user-a", email: "ana@example.test" });
    expect(second.store.getSnapshot().data.exerciseResults.map((r) => r.id)).toEqual(["offline-1", "online-1"]);
    expect(second.store.getSnapshot().sync?.records["offline-1"].state).toBe("pending");

    server.state.mode = "up";
    await second.auth.recheck();
    await second.auth.currentSync()!.idle();
    expect(server.users.A.data.exerciseResults.map((r) => r.id).sort()).toEqual(["offline-1", "online-1"]);
    expect(server.state.writes.filter((w) => w.id === "offline-1")).toHaveLength(1);
    expect(second.store.getSnapshot().sync?.pending).toBe(0);
  });
});

describe("7 · duplicate submission prevention", () => {
  it("an op left 'syncing' by a closed tab is replayed safely; the server keeps one row", async () => {
    const outbox = createMemoryOutbox();
    const server = fakeDjango();
    const first = tab(server, outbox);
    await first.auth.recheck();
    server.state.mode = "network-down";
    await first.store.actions.addExerciseResult(result("r1"));
    // Simulate a crash mid-send: the request reached the server, the tab died before removing the op.
    const op = [...outbox.ops.values()][0];
    outbox.ops.set(op.id, { ...op, state: "syncing" });
    server.state.mode = "up";
    server.users.A.data.exerciseResults.unshift(result("r1"));

    const second = tab(server, outbox, { hint: "user-a" });
    await second.auth.recheck();
    await second.auth.currentSync()!.idle();
    expect(server.users.A.data.exerciseResults.filter((r) => r.id === "r1")).toHaveLength(1);
    expect(outbox.ops.size).toBe(0);
  });

  it("flushNow called repeatedly sends each op once", async () => {
    const t = await signedInTab();
    t.server.state.mode = "503";
    await t.store.actions.addDistraction(urge("u1"));
    t.server.state.mode = "up";
    await t.auth.recheck();
    const sync = t.auth.currentSync()!;
    await Promise.all([sync.flushNow(), sync.flushNow(), sync.flushNow()]);
    await sync.idle();
    expect(t.server.state.writes.filter((w) => w.path === "distractions/")).toHaveLength(1); // the 503 never reached Django; one accepted send
    expect(t.server.users.A.data.distractions).toHaveLength(1);
  });
});

describe("9 · a different user signs in while records are pending", () => {
  it("never sends user A's queue with user B's session; A's records go up when A signs in again", async () => {
    const outbox = createMemoryOutbox();
    const server = fakeDjango();
    const t = tab(server, outbox);
    await t.auth.recheck();
    server.state.session = null;
    await t.store.actions.addExerciseResult(result("from-a"));
    await flush();
    expect(t.auth.getSnapshot().status).toBe("expired");

    server.state.session = "B";
    await t.auth.login("boris@example.test", "x");
    await t.auth.currentSync()!.idle();
    expect(t.auth.getSnapshot()).toMatchObject({ status: "signed-in", owner: "user-b", otherAccountsPending: 1 });
    expect(server.users.B.data.exerciseResults).toHaveLength(0);
    expect(t.store.getSnapshot().data.exerciseResults).toHaveLength(0); // B never sees A's record
    expect([...outbox.ops.values()].map((o) => o.owner)).toEqual(["user-a"]);

    await t.auth.logout().catch(() => undefined);
    server.state.session = "A";
    await t.auth.login("ana@example.test", "x");
    await t.auth.currentSync()!.idle();
    expect(server.users.A.data.exerciseResults.map((r) => r.id)).toEqual(["from-a"]);
    expect(outbox.ops.size).toBe(0);
  });

  it("logout keeps the account's queue on this device", async () => {
    const t = await signedInTab();
    t.server.state.mode = "network-down";
    await t.store.actions.addDistraction(urge("u1"));
    t.server.state.mode = "up";
    t.auth.currentSync()!.pause();
    await t.auth.logout();
    expect(t.auth.getSnapshot().status).toBe("anonymous");
    expect([...t.outbox.ops.values()].map((o) => o.owner)).toEqual(["user-a"]);
  });
});

describe("10 · permanent validation errors are not retried", () => {
  it("a 400 during replay marks the op failed; later flushes do not send it again", async () => {
    const t = await signedInTab();
    t.server.state.mode = "network-down";
    await t.store.actions.addExerciseResult(result("bad"));
    await t.store.actions.addExerciseResult(result("good"));
    t.server.state.mode = "up";
    t.server.state.invalid.add("bad");
    await t.auth.recheck();
    const sync = t.auth.currentSync()!;
    await sync.idle();
    await sync.flushNow();
    await sync.flushNow();
    expect(t.server.state.writes.filter((w) => w.id === "bad")).toHaveLength(1);
    expect(t.server.users.A.data.exerciseResults.map((r) => r.id)).toEqual(["good"]); // later ops are not blocked
    expect(sync.getState()).toMatchObject({ pending: 0, failed: 1 });
    expect(sync.failedPayloads()).toHaveLength(1);
    await sync.discardFailed();
    expect(t.outbox.ops.size).toBe(0);
  });
});

describe("11 · two tabs", () => {
  it("only one tab sends at a time (Web Locks); every op reaches the server once", async () => {
    const held = new Set<string>();
    const locks = {
      async request(name: string, _opts: unknown, cb: (lock: object | null) => Promise<unknown>) {
        if (held.has(name)) return cb(null);
        held.add(name);
        try {
          return await cb({});
        } finally {
          held.delete(name);
        }
      },
    };
    Object.defineProperty(globalThis, "navigator", { value: { locks }, configurable: true });
    try {
      const outbox = createMemoryOutbox();
      const server = fakeDjango();
      const a = tab(server, outbox);
      await a.auth.recheck();
      server.state.mode = "network-down";
      for (const id of ["u1", "u2", "u3"]) await a.store.actions.addDistraction(urge(id));
      server.state.mode = "up";
      const b = tab(server, outbox, { hint: "user-a" });
      await Promise.all([a.auth.recheck(), b.auth.recheck()]);
      await Promise.all([a.auth.currentSync()!.idle(), b.auth.currentSync()!.idle()]);
      await flush(20);
      const ids = server.state.writes.filter((w) => w.path === "distractions/" && w.method === "POST").length;
      expect(server.users.A.data.distractions.map((d) => d.id).sort()).toEqual(["u1", "u2", "u3"]);
      expect(ids).toBeLessThanOrEqual(4); // 3 accepted + at most the first direct attempt; no duplicate rows either way
    } finally {
      Object.defineProperty(globalThis, "navigator", { value: undefined, configurable: true });
    }
  });
});

describe("outbox details", () => {
  it("backoff grows exponentially and is bounded at 5 minutes", () => {
    const fixed = () => 0.5;
    expect([1, 2, 3, 4].map((n) => backoffMs(n, fixed))).toEqual([2000, 4000, 8000, 16000]);
    expect(backoffMs(30, fixed)).toBe(300_000);
  });

  it("queued preference changes coalesce into one request; deleting a still-queued urge needs no request", async () => {
    const t = await signedInTab();
    t.server.state.mode = "network-down";
    await t.store.actions.updatePreferences({ theme: "dark" });
    await t.store.actions.updatePreferences({ textSize: "large" });
    await t.store.actions.addDistraction(urge("u1"));
    await t.store.actions.deleteDistraction("u1");
    expect([...t.outbox.ops.values()].map((o) => [o.kind, o.payload])).toEqual([["preferences", { theme: "dark", textSize: "large" }]]);
    t.server.state.mode = "up";
    await t.auth.recheck();
    await t.auth.currentSync()!.idle();
    expect(t.server.state.writes.filter((w) => w.path === "me/preferences/")).toHaveLength(1); // two changes, one request
    expect(t.server.users.A.data.preferences).toMatchObject({ theme: "dark", textSize: "large" });
    expect(t.server.users.A.data.distractions).toHaveLength(0);
  });

  it("a network error at start-up with a remembered account is 'offline', never 'anonymous'", async () => {
    const server = fakeDjango();
    server.state.mode = "network-down";
    const t = tab(server, createMemoryOutbox(), { hint: "user-a" });
    await t.auth.recheck();
    await flush();
    expect(t.auth.getSnapshot()).toMatchObject({ status: "offline", owner: "user-a" });
  });

  it("the sync repository never sends ops of another owner", async () => {
    const outbox = createMemoryOutbox();
    const server = fakeDjango();
    await outbox.put({ id: "x", owner: "user-a", kind: "distractions", key: "u9", payload: [urge("u9")], recordIds: ["u9"], createdAt: "2026-11-15T00:00:00.000Z", state: "pending", attempts: 0, nextAttemptAt: 0 });
    server.state.session = "B";
    const repo = createSyncRepository({ owner: "user-b", client: createApiClient({ fetch: server.fetch, document: server.doc }), outbox, setTimer: () => () => undefined });
    repo.sync.resume();
    await repo.sync.idle();
    expect(server.state.writes).toHaveLength(0);
    expect(outbox.ops.size).toBe(1);
  });
});
