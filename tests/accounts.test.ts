import { describe, expect, it } from "vitest";
import { emptyData } from "@/data/adapters/local-storage";
import { createApiClient } from "@/data/api";
import { createAuth } from "@/data/auth";
import { createMemoryOutbox } from "@/data/outbox";
import { importLocalData, importable, signature } from "@/data/import";
import type { NeuroFocusRepository } from "@/data/repository";
import { createStore } from "@/data/store";
import type { AppData, DistractionEvent, ExerciseResult, FocusSession } from "@/domain/types";
import { fakeApi } from "./helpers/fake-api";

function memoryRepo(data: Partial<AppData> = {}, delayMs = 0): NeuroFocusRepository & { data: AppData } {
  const repo = {
    data: { ...emptyData(), ...data },
    async load() {
      if (delayMs) await new Promise((r) => setTimeout(r, delayMs));
      return structuredClone(repo.data);
    },
    async saveProfile() {},
    async updatePreferences() {
      return repo.data.preferences;
    },
    async addSession() {},
    async addDistractions() {},
    async deleteDistraction() {},
    async addExerciseResult(r: ExerciseResult) {
      repo.data.exerciseResults.unshift(r);
    },
    async saveProgramRun() {},
    async clearAll() {},
  };
  return repo;
}

const named = (name: string) => memoryRepo({ profile: { name, goals: [], onboardedAt: null } });
const flush = () => new Promise((r) => setTimeout(r, 5));

describe("store repository switching", () => {
  it("a held store does not load until released", async () => {
    const store = createStore(named("local"), { held: true });
    store.subscribe(() => {});
    await flush();
    expect(store.getSnapshot().status).toBe("loading");
    store.release();
    await flush();
    expect(store.getSnapshot().data.profile.name).toBe("local");
  });

  it("switches to another repository and reloads from it", async () => {
    const store = createStore(named("local"));
    store.subscribe(() => {});
    await flush();
    await store.useRepository(named("server"));
    await flush();
    expect(store.getSnapshot().data.profile.name).toBe("server");
  });

  it("a slow load from the previous repository cannot overwrite the new one", async () => {
    const store = createStore(memoryRepo({ profile: { name: "slow-local", goals: [], onboardedAt: null } }, 30));
    store.subscribe(() => {});
    await store.useRepository(named("server"));
    await new Promise((r) => setTimeout(r, 50));
    expect(store.getSnapshot().data.profile.name).toBe("server");
  });
});

const ME = {
  id: "u1", email: "ana@example.test", isStaff: false, roles: ["user"], dateJoined: "2026-11-15T08:00:00Z",
  profile: { name: "", goals: [], onboardedAt: null, timezone: "Europe/Podgorica", researchConsent: false },
  preferences: emptyData().preferences,
};
const EXPORT = { data: { ...emptyData(), profile: ME.profile } };

function setup(routes: Parameters<typeof fakeApi>[0]) {
  const api = fakeApi({ "GET me/state/": () => ({ status: 200, body: EXPORT }), ...routes });
  const local = named("local");
  const store = createStore(local, { held: true });
  store.subscribe(() => {});
  const auth = createAuth({
    client: createApiClient({ fetch: api.fetch, document: api.doc }),
    store,
    local,
    outbox: createMemoryOutbox(),
    setTimer: () => () => undefined,
  });
  return { api, store, auth };
}

describe("auth", () => {
  it("a valid session switches the store to the server", async () => {
    const { auth, store, api } = setup({ "GET me/": () => ({ status: 200, body: ME }) });
    await auth.recheck();
    await flush();
    expect(auth.getSnapshot()).toMatchObject({ status: "signed-in", user: { email: "ana@example.test" } });
    expect(store.getSnapshot().data.profile.name).toBe("");
    expect(api.calls.some((c) => c.path === "me/state/")).toBe(true); // the light copy, no trials
  });

  it("no session → anonymous, local data", async () => {
    const { auth, store } = setup({ "GET me/": () => ({ status: 403, body: { error: { code: "unauthorized", message: "no" } } }) });
    await auth.recheck();
    await flush();
    expect(auth.getSnapshot().status).toBe("anonymous");
    expect(store.getSnapshot().data.profile.name).toBe("local");
  });

  it("backend unreachable → unavailable, app keeps working locally", async () => {
    const { auth, store } = setup({ "GET me/": () => ({ status: 502, raw: "Bad Gateway" }) });
    await auth.recheck();
    await flush();
    expect(auth.getSnapshot().status).toBe("unavailable");
    expect(store.getSnapshot().data.profile.name).toBe("local");
  });

  it("login primes CSRF, then signs in; failure keeps the server message", async () => {
    let good = false;
    const { auth, api } = setup({
      "POST auth/login/": () => (good ? { status: 200, body: ME } : { status: 400, body: { error: { code: "validation", message: "Pogrešan email ili lozinka." } } }),
    });
    const bad = await auth.login("ana@example.test", "pogresna-lozinka");
    expect(bad.ok === false && bad.error.message).toBe("Pogrešan email ili lozinka.");
    good = true;
    expect((await auth.login("ana@example.test", "dobra-lozinka-1")).ok).toBe(true);
    expect(auth.getSnapshot().status).toBe("signed-in");
    const login = api.calls.filter((c) => c.path === "auth/login/").at(-1)!;
    expect(login.headers["X-CSRFToken"]).toBe("tok1");
  });

  it("logout returns to local data", async () => {
    const { auth, store } = setup({ "GET me/": () => ({ status: 200, body: ME }), "POST auth/logout/": () => ({ status: 204 }) });
    await auth.recheck();
    await auth.logout();
    await flush();
    expect(auth.getSnapshot().status).toBe("anonymous");
    expect(store.getSnapshot().data.profile.name).toBe("local");
  });
});

describe("local data import", () => {
  const session = (id: string, startedAt: string): FocusSession => ({
    id, source: "user", goal: "", plannedMinutes: 25, startedAt, endedAt: startedAt, focusedSeconds: 0, status: "ended-early",
  });
  const ev = (id: string, kind: DistractionEvent["kind"], sessionId?: string, source: "user" | "demo" = "user"): DistractionEvent => ({
    id, source, at: "2026-11-01T08:05:00.000Z", trigger: "noise", kind, ...(sessionId ? { sessionId } : {}),
  });
  const result = (id: string, source: "user" | "demo" = "user") => ({ id, source, completedAt: "2026-11-01T09:00:00.000Z" }) as unknown as ExerciseResult;

  const local: AppData = {
    ...emptyData(),
    profile: { name: "Ana", goals: ["study"], onboardedAt: "2026-10-01T08:00:00.000Z" },
    sessions: [session("s1", "2026-11-01T08:00:00.000Z")],
    distractions: [ev("i1", "interruption", "s1"), ev("i2", "interruption", "missing"), ev("u1", "urge"), ev("demo", "urge", undefined, "demo")],
    exerciseResults: [result("r1"), result("r2"), result("r3", "demo")],
  };

  it("uploads user records only, grouped as the server expects", async () => {
    const api = fakeApi({
      "PATCH me/profile/": () => ({ status: 200, body: {} }),
      "POST focus-sessions/": () => ({ status: 201, body: {} }),
      "POST distractions/": (r) => ({ status: 201, body: (r.body as unknown[]).slice(0, 1) }), // second one already stored
      "POST exercise-results/": (r) =>
        (r.body as { id: string }).id === "r1"
          ? { status: 200, body: {} }
          : { status: 400, body: { error: { code: "validation", message: "Neispravni podaci.", fields: { trials: ["x"] } } } },
    });
    const progress: number[] = [];
    const report = await importLocalData(importable(local), createApiClient({ fetch: api.fetch, document: api.doc }), {
      serverOnboarded: false,
      onProgress: (d) => progress.push(d),
    });
    const sessionCall = api.calls.find((c) => c.path === "focus-sessions/")!;
    expect((sessionCall.body as { interruptions: { id: string }[] }).interruptions.map((i) => i.id)).toEqual(["i1"]);
    const batch = api.calls.find((c) => c.path === "distractions/")!.body as DistractionEvent[];
    expect(batch.map((d) => d.id)).toEqual(["i2", "u1"]);
    expect(batch[0].sessionId).toBeUndefined(); // orphan interruption no longer points at a missing session
    expect(api.calls.filter((c) => c.path === "exercise-results/").map((c) => (c.body as { id: string }).id)).toEqual(["r1", "r2"]);
    expect(report).toMatchObject({ sent: 1 + 1 + 1, existing: 1 + 1 });
    expect(report.rejected).toEqual([{ kind: "result", id: "r2", reason: '{"trials":["x"]}' }]);
    expect(api.calls[0].path).toBe("auth/csrf/");
    expect(api.calls[1]).toMatchObject({ method: "PATCH", path: "me/profile/" });
    expect(progress.at(-1)).toBe(6);
  });

  it("does not touch an onboarded server profile and stops on network loss", async () => {
    const api = fakeApi({ "POST focus-sessions/": () => ({ status: 502, raw: "down" }) });
    const err = await importLocalData(importable(local), createApiClient({ fetch: api.fetch, document: api.doc }), { serverOnboarded: true }).catch((e) => e);
    expect(err.code).toBe("server-unavailable");
    expect(api.calls.some((c) => c.path === "me/profile/")).toBe(false);
    expect(api.calls.some((c) => c.path === "exercise-results/")).toBe(false);
  });

  it("signature changes when local records change", () => {
    const a = signature(importable(local));
    expect(signature(importable({ ...local, exerciseResults: [...local.exerciseResults, result("r9")] }))).not.toBe(a);
    expect(signature(importable(structuredClone(local)))).toBe(a);
  });
});
