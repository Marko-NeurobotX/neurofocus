import { DEFAULT_PREFERENCES, EMPTY_PROFILE } from "@/domain/catalog";
import type { AppData } from "@/domain/types";
import { PersistError, fromStorageException } from "../errors";
import { type V2Result, migrateDataV2toV3, migrateV1Result } from "../migrations";
import type { NeuroFocusRepository } from "../repository";
import { describeAppDataProblem } from "../validate";

/** Bump when the stored shape changes; add a migration in ../migrations.ts. */
export const STORAGE_VERSION = 3;
export const STORAGE_KEY = `neurofocus:data:v${STORAGE_VERSION}`;
/** Older keys, newest first. They are read for migration and never deleted automatically. */
export const LEGACY_KEYS = ["neurofocus:data:v2", "neurofocus:data:v1"];
/** Read by the inline theme script before hydration. Kept tiny on purpose. */
export const PREFS_MIRROR_KEY = "neurofocus:prefs";
/** Unreadable data is moved here (with a timestamp) only when the user chooses to start fresh. */
export const CORRUPT_PREFIX = "neurofocus:corrupt:";

export const emptyData = (): AppData => ({
  profile: { ...EMPTY_PROFILE },
  preferences: { ...DEFAULT_PREFERENCES },
  sessions: [],
  distractions: [],
  exerciseResults: [],
  programRuns: [],
});

function normalise(parsed: Partial<AppData>): AppData {
  const base = emptyData();
  return {
    profile: { ...base.profile, ...parsed.profile },
    preferences: { ...base.preferences, ...parsed.preferences },
    sessions: parsed.sessions ?? [],
    distractions: parsed.distractions ?? [],
    exerciseResults: parsed.exerciseResults ?? [],
    programRuns: parsed.programRuns ?? [],
  };
}

/** Minimal surface used here, so tests can pass an in-memory implementation. */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  key(index: number): string | null;
  readonly length: number;
}

interface Env {
  storage: () => StorageLike | undefined;
  events: () => Pick<EventTarget, "addEventListener" | "removeEventListener"> | undefined;
}

const browserEnv: Env = {
  storage: () => {
    try {
      return typeof window === "undefined" ? undefined : window.localStorage;
    } catch {
      return undefined; // access itself can throw when storage is blocked
    }
  },
  events: () => (typeof window === "undefined" ? undefined : window),
};

/**
 * localStorage adapter. Guarantees:
 * - unreadable JSON is never overwritten: load and every write reject with "corrupt";
 * - write failures (quota, blocked storage) reject instead of being swallowed;
 * - every write re-reads storage first, so changes from other tabs are merged, not replaced;
 * - legacy keys are migrated by copy and left in place as a backup.
 */
export class LocalStorageRepository implements NeuroFocusRepository {
  constructor(private env: Env = browserEnv) {}

  private store(): StorageLike {
    const s = this.env.storage();
    if (!s) throw new PersistError("storage-unavailable", "localStorage is not available");
    return s;
  }

  private parse(key: string, raw: string): Partial<AppData> {
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch (e) {
      throw new PersistError("corrupt", `Stored data under ${key} is not valid JSON`, { key, cause: e });
    }
    const problem = describeAppDataProblem(parsed);
    if (problem) throw new PersistError("corrupt", `Stored data under ${key} is malformed: ${problem}`, { key });
    return parsed as Partial<AppData>;
  }

  /** Current data; migrates legacy keys by copy. Throws PersistError. */
  private read(): AppData {
    const s = this.store();
    let raw: string | null;
    try {
      raw = s.getItem(STORAGE_KEY);
    } catch (e) {
      throw fromStorageException(e);
    }
    if (raw !== null) return normalise(this.parse(STORAGE_KEY, raw));

    for (const key of LEGACY_KEYS) {
      const legacy = s.getItem(key);
      if (legacy === null) continue;
      const old = this.parse(key, legacy) as Partial<AppData> & { exerciseResults?: unknown[] };
      // v1 results are first lifted to v2; v2 documents go straight to v3.
      const v2Results = (old.exerciseResults ?? []).map((r) => (key.endsWith(":v1") ? migrateV1Result(r) : (r as unknown as V2Result)));
      const data = migrateDataV2toV3({ ...normalise({ ...old, exerciseResults: [] }), exerciseResults: v2Results });
      // Best effort: if the migrated copy cannot be written, the legacy key still holds everything.
      try {
        this.write(data);
      } catch {
        /* surfaced on the next write */
      }
      return data;
    }
    return emptyData();
  }

  private write(data: AppData) {
    const s = this.store();
    try {
      s.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (e) {
      throw fromStorageException(e);
    }
    try {
      const { theme, motion, textSize, highContrast } = data.preferences;
      s.setItem(PREFS_MIRROR_KEY, JSON.stringify({ theme, motion, textSize, highContrast }));
    } catch {
      // The mirror only avoids a theme flash; the real data is already saved.
    }
  }

  /** Read-modify-write against the latest stored state. */
  private async update(mutator: (data: AppData) => AppData) {
    this.write(mutator(this.read()));
  }

  async load() {
    return this.read();
  }
  async saveProfile(profile: AppData["profile"]) {
    await this.update((d) => ({ ...d, profile }));
  }
  async updatePreferences(patch: Partial<AppData["preferences"]>) {
    let next = this.read().preferences;
    await this.update((d) => {
      next = { ...d.preferences, ...patch };
      return { ...d, preferences: next };
    });
    return next;
  }
  async addSession(session: AppData["sessions"][number], interruptions: AppData["distractions"]) {
    await this.update((d) => ({
      ...d,
      sessions: [session, ...d.sessions.filter((s) => s.id !== session.id)],
      distractions: [...interruptions, ...d.distractions.filter((x) => !interruptions.some((i) => i.id === x.id))],
    }));
  }
  async addDistractions(events: AppData["distractions"]) {
    await this.update((d) => ({ ...d, distractions: [...events, ...d.distractions.filter((x) => !events.some((e) => e.id === x.id))] }));
  }
  async deleteDistraction(id: string) {
    await this.update((d) => ({ ...d, distractions: d.distractions.filter((e) => e.id !== id) }));
  }
  async addExerciseResult(result: AppData["exerciseResults"][number]) {
    await this.update((d) => ({ ...d, exerciseResults: [result, ...d.exerciseResults.filter((r) => r.id !== result.id)] }));
  }
  async saveProgramRun(run: AppData["programRuns"][number]) {
    await this.update((d) => ({ ...d, programRuns: [run, ...d.programRuns.filter((r) => r.id !== run.id)] }));
  }
  async clearAll() {
    const s = this.store();
    try {
      const keys: string[] = [];
      for (let i = 0; i < s.length; i++) {
        const k = s.key(i);
        if (k?.startsWith("neurofocus:")) keys.push(k);
      }
      keys.forEach((k) => s.removeItem(k));
    } catch (e) {
      throw fromStorageException(e);
    }
  }

  subscribe(onExternalChange: () => void) {
    const target = this.env.events();
    if (!target) return () => {};
    // The storage event fires only in other tabs, never in the one that wrote.
    const handler = (e: Event) => {
      const key = (e as StorageEvent).key;
      if (key === null || key === STORAGE_KEY) onExternalChange();
    };
    target.addEventListener("storage", handler);
    return () => target.removeEventListener("storage", handler);
  }

  readRaw(key = STORAGE_KEY) {
    try {
      return this.store().getItem(key);
    } catch {
      return null;
    }
  }

  async quarantineCorrupt(key = STORAGE_KEY) {
    const s = this.store();
    const raw = s.getItem(key);
    const target = `${CORRUPT_PREFIX}${new Date().toISOString()}`;
    if (raw === null) return target;
    try {
      // Copy first; remove the original only after the copy is safely written.
      s.setItem(target, raw);
      s.removeItem(key);
    } catch (e) {
      throw fromStorageException(e);
    }
    return target;
  }
}
