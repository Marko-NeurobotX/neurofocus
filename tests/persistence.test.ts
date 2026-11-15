import { describe, expect, it } from "vitest";
import { CORRUPT_PREFIX, LocalStorageRepository, STORAGE_KEY } from "@/data/adapters/local-storage";
import { PersistError } from "@/data/errors";
import type { NeuroFocusRepository } from "@/data/repository";
import { createStore } from "@/data/store";
import type { DistractionEvent, FocusSession } from "@/domain/types";
import { MemoryStorage, sharedBrowser } from "./helpers/memory-storage";

const urge = (id: string): DistractionEvent => ({ id, source: "user", kind: "urge", at: "2026-11-14T10:00:00.000Z", trigger: "boredom", outcome: "resisted" });
const session = (id: string): FocusSession => ({
  id, source: "user", goal: "g", plannedMinutes: 25, startedAt: "2026-11-14T09:00:00.000Z",
  endedAt: "2026-11-14T09:25:00.000Z", focusedSeconds: 1500, status: "completed",
});

function repoOn(storage: MemoryStorage) {
  return new LocalStorageRepository({ storage: () => storage, events: () => undefined });
}

async function loaded(repo: NeuroFocusRepository) {
  const store = createStore(repo);
  store.subscribe(() => {});
  await store.actions.reload();
  return store;
}

describe("corrupted storage", () => {
  it("never overwrites unreadable JSON and refuses writes", async () => {
    const storage = new MemoryStorage();
    storage.setItem(STORAGE_KEY, '{"sessions": [ {"id": "a"');
    const before = storage.getItem(STORAGE_KEY);
    const repo = repoOn(storage);

    await expect(repo.load()).rejects.toMatchObject({ code: "corrupt", key: STORAGE_KEY });
    await expect(repo.addDistractions([urge("u1")])).rejects.toMatchObject({ code: "corrupt" });
    expect(storage.getItem(STORAGE_KEY)).toBe(before);

    const store = await loaded(repo);
    expect(store.getSnapshot().status).toBe("corrupt");
    const result = await store.actions.addDistraction(urge("u2"));
    expect(result.ok).toBe(false);
    expect(store.getSnapshot().data.distractions).toHaveLength(0);
    expect(storage.getItem(STORAGE_KEY)).toBe(before);
  });

  it("treats valid JSON with a broken shape as corrupt", async () => {
    const storage = new MemoryStorage();
    storage.setItem(STORAGE_KEY, JSON.stringify({ sessions: "not a list" }));
    await expect(repoOn(storage).load()).rejects.toMatchObject({ code: "corrupt" });
  });

  it("exposes the raw text and keeps a copy when the user starts fresh", async () => {
    const storage = new MemoryStorage();
    storage.setItem(STORAGE_KEY, "{oops");
    const store = await loaded(repoOn(storage));
    expect(store.actions.corruptRaw()).toBe("{oops");

    expect((await store.actions.startFresh()).ok).toBe(true);
    const backups = [...storage.map.keys()].filter((k) => k.startsWith(CORRUPT_PREFIX));
    expect(backups).toHaveLength(1);
    expect(storage.getItem(backups[0])).toBe("{oops");
    expect(store.getSnapshot().status).toBe("ready");
    expect((await store.actions.addDistraction(urge("u1"))).ok).toBe(true);
  });
});

describe("storage failures", () => {
  it("reports quota errors instead of claiming success, and rolls memory back", async () => {
    const storage = new MemoryStorage();
    const store = await loaded(repoOn(storage));
    expect((await store.actions.addDistraction(urge("small"))).ok).toBe(true);

    storage.quota = storage.map.get(STORAGE_KEY)!.length + 40; // room for almost nothing
    const result = await store.actions.addSession(session("big"), [urge("i1"), urge("i2")]);
    expect(result).toMatchObject({ ok: false, error: { code: "quota" } });

    const s = store.getSnapshot();
    expect(s.lastWriteError?.code).toBe("quota");
    expect(s.pendingWrites).toBe(0);
    // The UI must not keep showing what was not stored.
    expect(s.data.sessions).toHaveLength(0);
    expect(s.data.distractions.map((d) => d.id)).toEqual(["small"]);

    // After space is freed, the same write succeeds and the error clears.
    storage.quota = Infinity;
    expect((await store.actions.addSession(session("big"), [])).ok).toBe(true);
    expect(store.getSnapshot().lastWriteError).toBeNull();
  });

  it("reports blocked storage as storage-unavailable", async () => {
    const storage = new MemoryStorage();
    storage.blocked = true;
    const store = await loaded(repoOn(storage));
    expect(store.getSnapshot().loadError?.code).toBe("storage-unavailable");
    expect(await store.actions.updatePreferences({ theme: "dark" })).toMatchObject({ ok: false, error: { code: "storage-unavailable" } });
  });

  it("keeps saving when only the theme mirror cannot be written", async () => {
    const storage = new MemoryStorage();
    const repo = repoOn(storage);
    const orig = storage.setItem.bind(storage);
    storage.setItem = (k, v) => (k === "neurofocus:prefs" ? (() => { throw Object.assign(new Error(), { name: "QuotaExceededError" }); })() : orig(k, v));
    await expect(repo.updatePreferences({ theme: "dark" })).resolves.toMatchObject({ theme: "dark" });
  });
});

describe("async write failures (any adapter)", () => {
  function flakyRepo(failTimes: number) {
    const inner = repoOn(new MemoryStorage());
    let failures = failTimes;
    const methods = Object.getOwnPropertyNames(LocalStorageRepository.prototype).filter((k) => k !== "constructor");
    const bound = Object.fromEntries(methods.map((k) => [k, (inner as unknown as Record<string, (...a: unknown[]) => unknown>)[k].bind(inner)]));
    const repo: NeuroFocusRepository = {
      ...bound,
      load: () => inner.load(),
      async addExerciseResult(r) {
        await new Promise((res) => setTimeout(res, 5));
        if (failures-- > 0) throw new PersistError("network", "offline");
        return inner.addExerciseResult(r);
      },
    } as NeuroFocusRepository;
    return { repo, inner };
  }

  it("tracks pending writes, surfaces the error, and succeeds on retry", async () => {
    const { repo, inner } = flakyRepo(1);
    const store = await loaded(repo);
    const r = { id: "11111111-1111-4111-8111-111111111111" } as never;
    const pending = store.actions.addExerciseResult(r);
    expect(store.getSnapshot().pendingWrites).toBe(1);
    const first = await pending;
    expect(first).toMatchObject({ ok: false, error: { code: "network" } });
    await store.settled();
    expect(store.getSnapshot().data.exerciseResults).toHaveLength(0);

    expect((await store.actions.addExerciseResult(r)).ok).toBe(true);
    expect((await inner.load()).exerciseResults).toHaveLength(1);
    expect(store.getSnapshot().pendingWrites).toBe(0);
  });

  it("runs writes in order", async () => {
    const storage = new MemoryStorage();
    const store = await loaded(repoOn(storage));
    await Promise.all([1, 2, 3].map((n) => store.actions.addDistraction(urge(`u${n}`))));
    const stored = JSON.parse(storage.getItem(STORAGE_KEY)!).distractions.map((d: { id: string }) => d.id);
    expect(stored).toEqual(["u3", "u2", "u1"]);
  });
});

describe("multiple tabs", () => {
  it("merges writes from two tabs instead of overwriting, and refreshes the other tab", async () => {
    const browser = sharedBrowser();
    const a = browser.tab();
    const b = browser.tab();
    const storeA = await loaded(new LocalStorageRepository(a.env));
    const storeB = await loaded(new LocalStorageRepository(b.env));

    expect((await storeA.actions.addDistraction(urge("fromA"))).ok).toBe(true);
    a.broadcast(STORAGE_KEY);
    await new Promise((r) => setTimeout(r, 0));
    expect(storeB.getSnapshot().data.distractions.map((d) => d.id)).toEqual(["fromA"]);

    // B writes without having seen a later change from A: both survive.
    await storeA.actions.addDistraction(urge("fromA2"));
    expect((await storeB.actions.addDistraction(urge("fromB"))).ok).toBe(true);
    const stored = JSON.parse(browser.storage.getItem(STORAGE_KEY)!).distractions.map((d: { id: string }) => d.id);
    expect(stored.sort()).toEqual(["fromA", "fromA2", "fromB"]);
  });

  it("applies preference changes as patches, so tabs do not revert each other", async () => {
    const browser = sharedBrowser();
    const storeA = await loaded(new LocalStorageRepository(browser.tab().env));
    const storeB = await loaded(new LocalStorageRepository(browser.tab().env));
    await storeA.actions.updatePreferences({ theme: "dark" });
    await storeB.actions.updatePreferences({ highContrast: true }); // B never reloaded
    const prefs = JSON.parse(browser.storage.getItem(STORAGE_KEY)!).preferences;
    expect(prefs).toMatchObject({ theme: "dark", highContrast: true });
  });
});
