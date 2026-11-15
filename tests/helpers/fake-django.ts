import type { AppData, DistractionEvent, ExerciseResult, FocusSession, ProgramRun } from "@/domain/types";
import { emptyData } from "@/data/adapters/local-storage";

/**
 * In-memory stand-in for the Django API with the semantics the outbox relies on:
 * client UUIDs are idempotency keys (same id + same body → 200, never a second row),
 * sessions are per user, and the server can be taken down or answer 503.
 */
export type Mode = "up" | "network-down" | "503" | "proxy-500";

export function fakeDjango() {
  const users: Record<string, { id: string; email: string; data: AppData }> = {
    A: { id: "user-a", email: "ana@example.test", data: emptyData() },
    B: { id: "user-b", email: "boris@example.test", data: emptyData() },
  };
  const state = {
    mode: "up" as Mode,
    /** Which user the session cookie belongs to; null = no valid session. */
    session: "A" as "A" | "B" | null,
    /** Every write request that reached the server, for exactly-once checks. */
    writes: [] as { method: string; path: string; user: string; id?: string }[],
    /** Respond 400 to these result ids. */
    invalid: new Set<string>(),
  };
  const doc = { cookie: "csrftoken=t" };

  const json = (status: number, body: unknown) => new Response(status === 204 ? null : JSON.stringify(body), { status });

  const fetch = (async (url: string, init: RequestInit = {}) => {
    if (state.mode === "network-down") throw new TypeError("fetch failed");
    if (state.mode === "503") return new Response("Service Unavailable", { status: 503 });
    if (state.mode === "proxy-500") return new Response("Internal Server Error", { status: 500 });
    const path = url.replace(/^\/api\/v1\//, "");
    const method = init.method ?? "GET";
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    if (path === "auth/csrf/") return json(200, { csrfToken: "t" });
    if (path === "auth/login/" && method === "POST") {
      const key = (Object.keys(users) as ("A" | "B")[]).find((k) => users[k].email === body?.email);
      if (!key) return json(400, { error: { code: "validation", message: "Pogrešan email ili lozinka." } });
      state.session = key;
      const u = users[key];
      return json(200, { id: u.id, email: u.email, isStaff: false, roles: ["user"], dateJoined: "", profile: { ...u.data.profile, timezone: "UTC", researchConsent: false }, preferences: u.data.preferences });
    }
    if (path === "auth/logout/" && method === "POST") {
      state.session = null;
      return json(204, null);
    }
    if (!state.session) return json(403, { error: { code: "unauthorized", message: "Authentication credentials were not provided." } });
    const u = users[state.session];
    const d = u.data;
    if (method !== "GET") state.writes.push({ method, path, user: u.id, id: body?.id ?? body?.session?.id });

    if (path === "me/") return json(200, { id: u.id, email: u.email, isStaff: false, roles: ["user"], dateJoined: "", profile: { ...d.profile, timezone: "UTC", researchConsent: false }, preferences: d.preferences });
    if (path === "me/export/") return json(200, { account: { email: u.email }, data: d });
    // Like Django's me/state/: results without trials, with trialCount.
    if (path === "me/state/")
      return json(200, { trialsIncluded: false, account: { email: u.email }, data: { ...d, exerciseResults: d.exerciseResults.map(({ trials, ...r }) => ({ ...r, trialCount: trials.length })) } });
    if (path === "exercise-results/" && method === "POST") {
      const r = body as ExerciseResult;
      if (state.invalid.has(r.id)) return json(400, { error: { code: "validation", message: "Neispravni podaci.", fields: { trials: ["x"] } } });
      const owner = Object.values(users).find((x) => x.data.exerciseResults.some((e) => e.id === r.id));
      if (owner && owner !== u) return json(409, { error: { code: "conflict", message: "conflict" } });
      if (owner) return json(200, r);
      d.exerciseResults.unshift(r);
      return json(201, r);
    }
    if (path === "focus-sessions/" && method === "POST") {
      const { session, interruptions } = body as { session: FocusSession; interruptions: DistractionEvent[] };
      if (d.sessions.some((s) => s.id === session.id)) return json(200, session);
      d.sessions.unshift(session);
      d.distractions.unshift(...interruptions);
      return json(201, session);
    }
    if (path === "distractions/" && method === "POST") {
      const fresh = (body as DistractionEvent[]).filter((e) => !d.distractions.some((x) => x.id === e.id));
      d.distractions.unshift(...fresh);
      return json(201, fresh);
    }
    if (path.startsWith("distractions/") && method === "DELETE") {
      const id = path.split("/")[1];
      const before = d.distractions.length;
      d.distractions = d.distractions.filter((x) => x.id !== id);
      return before === d.distractions.length ? json(404, { error: { code: "not_found", message: "x" } }) : json(204, null);
    }
    if (path.startsWith("program-runs/") && method === "PUT") {
      const id = path.split("/")[1];
      const run = { ...(body as Omit<ProgramRun, "id">), id } as ProgramRun;
      const existed = d.programRuns.some((r) => r.id === id);
      d.programRuns = [run, ...d.programRuns.filter((r) => r.id !== id)];
      return json(existed ? 200 : 201, run);
    }
    if (path === "me/preferences/" && method === "PATCH") {
      d.preferences = { ...d.preferences, ...body };
      return json(200, d.preferences);
    }
    if (path === "me/profile/" && method === "PATCH") {
      d.profile = { ...d.profile, ...body };
      return json(200, d.profile);
    }
    return json(404, { error: { code: "not_found", message: `no route ${method} ${path}` } });
  }) as typeof globalThis.fetch;

  return { fetch, doc, state, users };
}

export function result(id: string, completedAt = "2026-11-15T09:00:00.000Z"): ExerciseResult {
  return {
    id,
    schemaVersion: 3,
    taskVersion: 1,
    source: "user",
    exerciseId: "stroop",
    sessionId: `s-${id}`,
    difficulty: { level: "beginner", params: {}, options: {} },
    configKey: "stroop|default|beginner|-",
    seed: 1,
    startedAt: completedAt,
    completedAt,
    durationMs: 1000,
    interruptions: 0,
    trials: [],
    metrics: { interference: 10 },
    primaryMetric: "interference",
    accuracy: 0,
  };
}

export const urge = (id: string): DistractionEvent => ({ id, source: "user", kind: "urge", at: "2026-11-15T10:00:00.000Z", trigger: "boredom", outcome: "resisted" });
