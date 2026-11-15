import type { AppData, DistractionEvent } from "@/domain/types";
import type { ApiClient } from "./api";
import { isPersistError } from "./errors";

/**
 * One-time, user-initiated upload of records made in this browser without an
 * account. Local data is only read, never changed or deleted. Every record keeps
 * its client UUID, so running the import again is safe: the server answers 200
 * for records it already has. Demo records are never uploaded.
 */

export interface LocalRecords {
  sessions: AppData["sessions"];
  distractions: AppData["distractions"];
  exerciseResults: AppData["exerciseResults"];
  programRuns: AppData["programRuns"];
  profile: AppData["profile"];
}

export interface ImportCounts {
  results: number;
  sessions: number;
  distractions: number;
  programs: number;
  total: number;
}

export interface ImportReport {
  sent: number;
  existing: number;
  rejected: { kind: "result" | "session" | "distractions" | "program"; id: string; reason: string }[];
}

/** User-made records only. */
export function importable(data: AppData): LocalRecords {
  const user = <T extends { source?: string }>(xs: T[]) => xs.filter((x) => x.source !== "demo");
  return {
    profile: data.profile,
    sessions: user(data.sessions),
    distractions: user(data.distractions),
    exerciseResults: user(data.exerciseResults),
    programRuns: data.programRuns,
  };
}

export function countImportable(r: LocalRecords): ImportCounts {
  const c = { results: r.exerciseResults.length, sessions: r.sessions.length, distractions: r.distractions.length, programs: r.programRuns.length };
  return { ...c, total: c.results + c.sessions + c.distractions + c.programs };
}

/** Changes whenever the set of local records changes, so a finished import is not offered again for the same data. */
export function signature(r: LocalRecords) {
  const ids = [...r.exerciseResults, ...r.sessions, ...r.distractions, ...r.programRuns].map((x) => x.id).sort();
  let h = 0;
  for (const id of ids) for (let i = 0; i < id.length; i++) h = (Math.imul(31, h) + id.charCodeAt(i)) | 0;
  return `${ids.length}:${(h >>> 0).toString(36)}`;
}

const MARK_PREFIX = "neurofocus:import-done:";

export function importDone(userId: string, sig: string): boolean {
  try {
    return window.localStorage.getItem(MARK_PREFIX + userId) === sig;
  } catch {
    return false;
  }
}

export function markImportDone(userId: string, sig: string) {
  try {
    window.localStorage.setItem(MARK_PREFIX + userId, sig);
  } catch {
    // only affects whether the offer is shown again
  }
}

const reason = (e: unknown) => (isPersistError(e) ? (e.fields ? JSON.stringify(e.fields).slice(0, 300) : e.message) : String(e));

/** A refusal of this one record (stays local); anything else (network, auth, server down) aborts the import. */
const isRecordLevel = (e: unknown) => isPersistError(e) && (e.code === "invalid" || e.code === "conflict");

export async function importLocalData(
  records: LocalRecords,
  client: ApiClient,
  opts: { serverOnboarded: boolean; onProgress?: (done: number, total: number) => void },
): Promise<ImportReport> {
  const report: ImportReport = { sent: 0, existing: 0, rejected: [] };
  const total = countImportable(records).total;
  let done = 0;
  const step = (n = 1) => {
    done += n;
    opts.onProgress?.(done, total);
  };
  const tally = (status: number) => (status === 201 ? report.sent++ : report.existing++);

  async function each<T>(items: T[], kind: ImportReport["rejected"][number]["kind"], id: (x: T) => string, send: (x: T) => Promise<number>) {
    for (const item of items) {
      try {
        tally(await send(item));
      } catch (e) {
        if (!isRecordLevel(e)) throw e;
        report.rejected.push({ kind, id: id(item), reason: reason(e) });
      }
      step();
    }
  }

  // Profile only when the account has none yet (e.g. right after registering on this device).
  if (!opts.serverOnboarded && records.profile.onboardedAt) {
    const { name, goals, onboardedAt } = records.profile;
    await client.request("PATCH", "me/profile/", { name, goals, onboardedAt });
  }

  const sessionIds = new Set(records.sessions.map((s) => s.id));
  const interruptionsOf = new Map<string, DistractionEvent[]>();
  const loose: DistractionEvent[] = [];
  for (const d of records.distractions) {
    if (d.kind === "interruption" && d.sessionId && sessionIds.has(d.sessionId)) {
      interruptionsOf.set(d.sessionId, [...(interruptionsOf.get(d.sessionId) ?? []), d]);
    } else {
      // Urges, and interruptions whose session no longer exists locally.
      loose.push(d.kind === "urge" ? d : { ...d, sessionId: undefined });
    }
  }

  // Oldest first, so the server's received order matches what happened.
  const byTime = <T,>(get: (x: T) => string) => (xs: T[]) => [...xs].sort((a, b) => get(a).localeCompare(get(b)));

  await each(byTime((s: LocalRecords["sessions"][number]) => s.startedAt)(records.sessions), "session", (s) => s.id, async (s) => {
    const interruptions = interruptionsOf.get(s.id) ?? [];
    const res = await client.request("POST", "focus-sessions/", { session: s, interruptions });
    step(interruptions.length); // counted together with their session
    if (res.status === 201) report.sent += interruptions.length;
    else report.existing += interruptions.length;
    return res.status;
  });

  for (let i = 0; i < loose.length; i += 200) {
    const batch = loose.slice(i, i + 200);
    try {
      const { data } = await client.request<unknown[]>("POST", "distractions/", batch);
      const fresh = Array.isArray(data) ? data.length : 0;
      report.sent += fresh;
      report.existing += batch.length - fresh;
    } catch (e) {
      if (!isRecordLevel(e)) throw e;
      report.rejected.push({ kind: "distractions", id: `${batch.length} events`, reason: reason(e) });
    }
    step(batch.length);
  }

  await each(byTime((r: LocalRecords["exerciseResults"][number]) => r.completedAt)(records.exerciseResults), "result", (r) => r.id, async (r) => {
    return (await client.request("POST", "exercise-results/", r)).status;
  });

  await each(records.programRuns, "program", (r) => r.id, async ({ id, ...body }) => {
    return (await client.request("PUT", `program-runs/${encodeURIComponent(id)}/`, body)).status;
  });

  return report;
}
