import { DEFAULT_PREFERENCES, EMPTY_PROFILE } from "@/domain/catalog";
import type { AppData } from "@/domain/types";
import type { NeuroFocusRepository } from "../repository";
import { migrateV1Result } from "../migrations";

/** Bump when the stored shape changes; add a migration in ../migrations.ts. */
export const STORAGE_VERSION = 2;
export const STORAGE_KEY = `neurofocus:data:v${STORAGE_VERSION}`;
const LEGACY_KEYS = ["neurofocus:data:v1"];
/** Read by the inline theme script before hydration. Kept tiny on purpose. */
export const PREFS_MIRROR_KEY = "neurofocus:prefs";

const emptyData = (): AppData => ({
  profile: { ...EMPTY_PROFILE },
  preferences: { ...DEFAULT_PREFERENCES },
  sessions: [],
  distractions: [],
  exerciseResults: [],
  programRuns: [],
});

function read(): AppData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return migrateLegacy() ?? emptyData();
    return normalise(JSON.parse(raw) as Partial<AppData>);
  } catch {
    return emptyData();
  }
}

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

/** Reads a v1 store once, converts it, writes v2 and removes the old key. */
function migrateLegacy(): AppData | null {
  for (const key of LEGACY_KEYS) {
    const raw = localStorage.getItem(key);
    if (!raw) continue;
    const old = JSON.parse(raw) as Partial<AppData> & { exerciseResults?: unknown[] };
    const data = normalise({ ...old, exerciseResults: (old.exerciseResults ?? []).map(migrateV1Result) });
    write(data);
    localStorage.removeItem(key);
    return data;
  }
  return null;
}

function write(data: AppData) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    const { theme, motion, textSize, highContrast } = data.preferences;
    localStorage.setItem(PREFS_MIRROR_KEY, JSON.stringify({ theme, motion, textSize, highContrast }));
  } catch {
    // Private mode or quota exceeded: the app keeps working in memory.
  }
}

function update(mutator: (data: AppData) => AppData) {
  write(mutator(read()));
}

export class LocalStorageRepository implements NeuroFocusRepository {
  async load() {
    return read();
  }
  async saveProfile(profile: AppData["profile"]) {
    update((d) => ({ ...d, profile }));
  }
  async savePreferences(preferences: AppData["preferences"]) {
    update((d) => ({ ...d, preferences }));
  }
  async addSession(session: AppData["sessions"][number]) {
    update((d) => ({ ...d, sessions: [session, ...d.sessions] }));
  }
  async addDistractions(events: AppData["distractions"]) {
    update((d) => ({ ...d, distractions: [...events, ...d.distractions] }));
  }
  async deleteDistraction(id: string) {
    update((d) => ({ ...d, distractions: d.distractions.filter((e) => e.id !== id) }));
  }
  async addExerciseResult(result: AppData["exerciseResults"][number]) {
    update((d) => ({ ...d, exerciseResults: [result, ...d.exerciseResults] }));
  }
  async saveProgramRun(run: AppData["programRuns"][number]) {
    update((d) => ({ ...d, programRuns: [run, ...d.programRuns.filter((r) => r.id !== run.id)] }));
  }
  async clearAll() {
    try {
      Object.keys(localStorage)
        .filter((k) => k.startsWith("neurofocus:"))
        .forEach((k) => localStorage.removeItem(k));
    } catch {
      // nothing stored
    }
  }
}
