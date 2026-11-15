import { emptyData } from "./local-storage";
import type { AppData, DistractionEvent, ExerciseResult, FocusSession, Preferences, Profile, ProgramRun } from "@/domain/types";
import { type ApiClient, api as defaultApi } from "../api";
import { isPersistError } from "../errors";
import type { NeuroFocusRepository } from "../repository";

/**
 * Repository backed by the Django API, used while the user is signed in.
 *
 *   load                → GET    me/state/   (results without trials; me/export/ is the full download)
 *   saveProfile         → PATCH  me/profile/
 *   updatePreferences   → PATCH  me/preferences/
 *   addSession          → POST   focus-sessions/   {session, interruptions} (one transaction)
 *   addDistractions     → POST   distractions/     [events]
 *   deleteDistraction   → DELETE distractions/:id/
 *   addExerciseResult   → POST   exercise-results/ (client UUID = idempotency key)
 *   saveProgramRun      → PUT    program-runs/:id/
 *   clearAll            → DELETE me/data/          (records only; the account stays)
 *
 * Every method resolves only after the server confirmed, and rejects with a PersistError.
 */

interface ExportBody {
  data: AppData;
}

const newestFirst = <T,>(get: (x: T) => string) => (a: T, b: T) => get(b).localeCompare(get(a));

/** Server records carry a few extra fields (validation, receivedAt…); the UI ignores them. */
export function fromExport(body: ExportBody): AppData {
  const base = emptyData();
  const d = body.data;
  const { name, goals, onboardedAt } = d.profile;
  return {
    profile: { ...base.profile, name: name ?? "", goals: goals ?? [], onboardedAt: onboardedAt ?? null },
    preferences: { ...base.preferences, ...d.preferences },
    sessions: [...d.sessions].sort(newestFirst((s) => s.startedAt)),
    distractions: [...d.distractions].sort(newestFirst((e) => e.at)),
    // me/state/ sends results without trials (only trialCount); the app never needs them after the result screen.
    exerciseResults: [...d.exerciseResults].map((r) => ({ ...r, trials: r.trials ?? [] })).sort(newestFirst((r) => r.completedAt)),
    programRuns: [...d.programRuns].sort(newestFirst((r) => r.startedAt)),
  };
}

export function createHttpRepository(client: ApiClient = defaultApi): NeuroFocusRepository {
  return {
    async load() {
      const { data } = await client.request<ExportBody>("GET", "me/state/");
      return fromExport(data);
    },
    async saveProfile(profile: Profile) {
      await client.request("PATCH", "me/profile/", { name: profile.name, goals: profile.goals, onboardedAt: profile.onboardedAt });
    },
    async updatePreferences(patch: Partial<Preferences>) {
      const { data } = await client.request<Preferences>("PATCH", "me/preferences/", patch);
      return data;
    },
    async addSession(session: FocusSession, interruptions: DistractionEvent[]) {
      await client.request("POST", "focus-sessions/", { session, interruptions });
    },
    async addDistractions(events: DistractionEvent[]) {
      if (events.length) await client.request("POST", "distractions/", events);
    },
    async deleteDistraction(id: string) {
      try {
        await client.request("DELETE", `distractions/${encodeURIComponent(id)}/`);
      } catch (e) {
        if (isPersistError(e) && e.status === 404) return; // already gone: the outcome the user asked for
        throw e;
      }
    },
    async addExerciseResult(result: ExerciseResult) {
      const { data } = await client.request<{ validation?: ExerciseResult["validation"] }>("POST", "exercise-results/", result);
      return { queued: false, validation: data?.validation };
    },
    async saveProgramRun(run: ProgramRun) {
      const { id, ...body } = run;
      await client.request("PUT", `program-runs/${encodeURIComponent(id)}/`, body);
    },
    async clearAll() {
      await client.request("DELETE", "me/data/");
    },
  };
}
