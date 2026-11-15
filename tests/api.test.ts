import { describe, expect, it } from "vitest";
import { createHttpRepository, fromExport } from "@/data/adapters/http";
import { createApiClient, errorFromResponse } from "@/data/api";
import { isPersistError } from "@/data/errors";
import { fakeApi } from "./helpers/fake-api";

const client = (api: ReturnType<typeof fakeApi>) => createApiClient({ fetch: api.fetch, document: api.doc });

describe("api client", () => {
  it("sends the CSRF token on unsafe methods only, with same-origin credentials", async () => {
    const api = fakeApi({ "GET me/": () => ({ status: 200, body: {} }), "PATCH me/preferences/": () => ({ status: 200, body: {} }) });
    api.doc.cookie = "other=1; csrftoken=abc";
    const c = client(api);
    await c.request("GET", "me/");
    await c.request("PATCH", "me/preferences/", { theme: "dark" });
    expect(api.calls[0].headers["X-CSRFToken"]).toBeUndefined();
    expect(api.calls[1].headers["X-CSRFToken"]).toBe("abc");
    expect(api.calls.every((r) => r.credentials === "same-origin")).toBe(true);
  });

  it("fetches a CSRF cookie first when none exists", async () => {
    const api = fakeApi({ "POST auth/logout/": () => ({ status: 204 }) });
    await client(api).request("POST", "auth/logout/");
    expect(api.calls.map((r) => r.path)).toEqual(["auth/csrf/", "auth/logout/"]);
    expect(api.calls[1].headers["X-CSRFToken"]).toBe("tok1");
  });

  it("refreshes a rejected CSRF token once and retries", async () => {
    let n = 0;
    const api = fakeApi({
      "POST distractions/": () => (n++ === 0 ? { status: 403, body: { error: { code: "csrf", message: "CSRF Failed" } } } : { status: 201, body: [] }),
    });
    api.doc.cookie = "csrftoken=stale";
    const res = await client(api).request("POST", "distractions/", []);
    expect(res.status).toBe(201);
    expect(api.calls.map((r) => `${r.method} ${r.path}`)).toEqual(["POST distractions/", "GET auth/csrf/", "POST distractions/"]);
  });

  it.each([
    [400, "invalid"],
    [401, "auth-expired"],
    [403, "forbidden"],
    [409, "conflict"],
    [413, "quota"],
    [429, "server-unavailable"],
    [502, "server-unavailable"],
    [503, "server-unavailable"],
    [504, "server-unavailable"],
  ] as const)("maps HTTP %i to %s", (status, code) => {
    expect(errorFromResponse(status, null).code).toBe(code);
  });

  it("403 'unauthorized' from Django means the session expired; any other 403 is a permission problem", () => {
    expect(errorFromResponse(403, { error: { code: "unauthorized", message: "x" } }).code).toBe("auth-expired");
    expect(errorFromResponse(403, { error: { code: "forbidden", message: "x" } }).code).toBe("forbidden");
  });

  it("a JSON 500 is a server error; a non-JSON 500 means the server did not answer", () => {
    expect(errorFromResponse(500, { error: { code: "server_error", message: "x" } }).code).toBe("server-error");
    expect(errorFromResponse(500, null).code).toBe("server-unavailable");
  });

  it("keeps the server's message and field errors", async () => {
    const api = fakeApi({ "GET x/": () => ({ status: 400, body: { error: { code: "validation", message: "Neispravni podaci.", fields: { trials: ["bad"] } } } }) });
    const e = await client(api).request("GET", "x/").catch((err) => err);
    expect(isPersistError(e) && e.code === "invalid" && e.message === "Neispravni podaci." && e.fields).toEqual({ trials: ["bad"] });
  });

  it("reports network failures and proxy error pages", async () => {
    const down = createApiClient({ fetch: (() => Promise.reject(new TypeError("fetch failed"))) as typeof fetch, document: { cookie: "" } });
    expect((await down.request("GET", "me/").catch((e) => e)).code).toBe("network");
    const api = fakeApi({ "GET me/": () => ({ status: 500, raw: "<html>Internal Server Error</html>" }) });
    expect((await client(api).request("GET", "me/").catch((e) => e)).code).toBe("server-unavailable");
  });
});

describe("http repository", () => {
  const exportBody = {
    data: {
      profile: { name: "Ana", goals: ["study"], onboardedAt: null, timezone: "Europe/Podgorica", researchConsent: false },
      preferences: { theme: "dark" },
      sessions: [{ id: "s1", startedAt: "2026-11-01T08:00:00.000Z" }, { id: "s2", startedAt: "2026-11-02T08:00:00.000Z" }],
      distractions: [],
      exerciseResults: [{ id: "r1", completedAt: "2026-11-01T09:00:00.000Z" }, { id: "r2", completedAt: "2026-11-03T09:00:00.000Z" }],
      programRuns: [],
    },
  };

  it("loads the export newest first with frontend-only profile fields", () => {
    const d = fromExport(exportBody as never);
    expect(d.sessions.map((s) => s.id)).toEqual(["s2", "s1"]);
    expect(d.exerciseResults.map((r) => r.id)).toEqual(["r2", "r1"]);
    expect(d.profile).toEqual({ name: "Ana", goals: ["study"], onboardedAt: null });
    expect(d.preferences.theme).toBe("dark");
    expect(d.preferences.defaultFocusMinutes).toBeTypeOf("number"); // defaults filled in
  });

  it("maps repository calls onto endpoints", async () => {
    const seen: string[] = [];
    const ok = (status = 200, body: unknown = {}) => (r: { method: string; path: string; body: unknown }) => {
      seen.push(`${r.method} ${r.path} ${JSON.stringify(r.body ?? null)}`);
      return { status, body };
    };
    const api = fakeApi({
      "PUT program-runs/p1/": ok(201),
      "DELETE distractions/d1/": () => ({ status: 404, body: { error: { code: "not_found", message: "gone" } } }),
      "POST focus-sessions/": ok(201),
      "DELETE me/data/": ok(204),
    });
    api.doc.cookie = "csrftoken=t";
    const repo = createHttpRepository(client(api));
    await repo.saveProgramRun({ id: "p1", programId: "balanced", startedAt: "2026-11-01T08:00:00.000Z", steps: [], completed: [] });
    await repo.deleteDistraction("d1"); // already gone counts as done
    await repo.addSession({ id: "s" } as never, []);
    await repo.addDistractions([]); // no request for an empty batch
    await repo.clearAll();
    expect(seen[0]).toBe('PUT program-runs/p1/ {"programId":"balanced","startedAt":"2026-11-01T08:00:00.000Z","steps":[],"completed":[]}');
    expect(seen[1]).toBe('POST focus-sessions/ {"session":{"id":"s"},"interruptions":[]}');
    expect(seen).toHaveLength(3);
  });
});
