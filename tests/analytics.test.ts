import { describe, expect, it } from "vitest";
import { fromExport } from "@/data/adapters/http";
import { historyPath } from "@/data/analytics";
import { createApiClient } from "@/data/api";
import { createMemoryOutbox } from "@/data/outbox";
import { createSyncRepository } from "@/data/sync";
import { verificationState } from "@/components/training/verification-badge";
import { configLabel } from "@/components/insights/config-label";
import { getExerciseCopy, getMessages } from "@/i18n";
import { emptyData } from "@/data/adapters/local-storage";
import { createStore } from "@/data/store";
import { fakeDjango, result } from "./helpers/fake-django";

const m = getMessages("me");

describe("light account load", () => {
  it("results from me/state/ come without trials and still work in the app", () => {
    const d = fromExport({ data: { ...emptyData(), exerciseResults: [{ ...result("r1"), trials: undefined, trialCount: 24, validation: { status: "verified" } } as never] } } as never);
    expect(d.exerciseResults[0].trials).toEqual([]);
    expect(d.exerciseResults[0].trialCount).toBe(24);
    expect(d.exerciseResults[0].validation?.status).toBe("verified");
  });

  it("the sync repository loads me/state/, never the full export", async () => {
    const server = fakeDjango();
    const calls: string[] = [];
    const fetch = ((url: string, init?: RequestInit) => {
      calls.push(url);
      return server.fetch(url, init);
    }) as typeof globalThis.fetch;
    const repo = createSyncRepository({ owner: "user-a", client: createApiClient({ fetch, document: server.doc }), outbox: createMemoryOutbox(), setTimer: () => () => undefined });
    await repo.load();
    expect(calls).toContain("/api/v1/me/state/");
    expect(calls).not.toContain("/api/v1/me/export/");
  });

  it("the cached account snapshot stays light after a confirmed write", async () => {
    const server = fakeDjango();
    const outbox = createMemoryOutbox();
    const repo = createSyncRepository({ owner: "user-a", client: createApiClient({ fetch: server.fetch, document: server.doc }), outbox, setTimer: () => () => undefined });
    await repo.load();
    repo.sync.resume();
    await repo.addExerciseResult({ ...result("r1"), trials: [{ index: 0 } as never, { index: 1 } as never] });
    await new Promise((r) => setTimeout(r, 5));
    const snap = await outbox.getSnapshot("user-a");
    expect(snap?.data.exerciseResults[0]).toMatchObject({ id: "r1", trials: [], trialCount: 2 });
  });

  it("the server's verification verdict reaches the store", async () => {
    const server = fakeDjango();
    const client = createApiClient({ fetch: server.fetch, document: server.doc });
    // The fake answers with the result body; give it a verdict like Django does.
    const fetch = (async (url: string, init?: RequestInit) => {
      const res = await server.fetch(url, init);
      if (url.endsWith("exercise-results/") && init?.method === "POST") {
        const body = await res.json();
        return new Response(JSON.stringify({ ...body, validation: { status: "verified", notes: [] } }), { status: res.status });
      }
      return res;
    }) as typeof globalThis.fetch;
    const repo = createSyncRepository({ owner: "user-a", client: createApiClient({ fetch, document: server.doc }), outbox: createMemoryOutbox(), setTimer: () => () => undefined });
    void client;
    const store = createStore(repo);
    store.subscribe(() => {});
    await store.actions.reload();
    repo.sync.resume();
    const out = await store.actions.addExerciseResult(result("r1"));
    expect(out).toMatchObject({ ok: true, status: "saved", validation: { status: "verified" } });
    expect(store.getSnapshot().data.exerciseResults[0].validation?.status).toBe("verified");
  });
});

describe("verification labels", () => {
  it.each([
    [{ status: "verified" as const }, null, true, "verified"],
    [{ status: "unverified" as const }, null, true, "unverified"],
    [{ status: "mismatch" as const }, null, true, "mismatch"],
    [{ status: "verified" as const }, "pending" as const, true, "pending"], // waiting always wins
    [undefined, "failed" as const, true, "failed"],
    [undefined, null, false, "local"],
    [undefined, null, true, null],
  ])("%j + %s (signed in: %s) → %s", (validation, pending, signedIn, expected) => {
    expect(verificationState(validation, pending, signedIn)).toBe(expected);
  });

  it("explains that verification is technical, not a judgement or diagnosis", () => {
    expect(m.verification.explain).toMatch(/tehnička/);
    expect(m.verification.explain).toMatch(/ne govori ništa o zdravlju/);
    expect(m.verification.explainStatus.unverified).toMatch(/jednako važeći/);
  });
});

describe("history helpers", () => {
  it("builds paginated, filtered history paths", () => {
    expect(historyPath({ page: 2, pageSize: 10 })).toBe("exercise-results/?page=2&page_size=10");
    expect(historyPath({ exercise: "stroop", level: "advanced", configKey: "stroop|default|advanced|timed=true", page: 1, pageSize: 10 })).toBe(
      "exercise-results/?page=1&page_size=10&exercise=stroop&level=advanced&config_key=stroop%7Cdefault%7Cadvanced%7Ctimed%3Dtrue",
    );
  });

  it("labels configurations in plain words", () => {
    expect(configLabel(m, getExerciseCopy("me", "stroop"), "stroop|default|beginner|-")).toBe(m.training.levels.beginner);
    expect(configLabel(m, getExerciseCopy("me", "go-no-go"), "go-no-go|letters|adaptive|-")).toContain(",");
  });

  it("explains the two-result minimum for trends", () => {
    expect(m.accountAnalytics.trendNeedsTwo(1, 2)).toMatch(/bar 2 rezultata na istoj postavci.*Sada: 1/);
  });
});
