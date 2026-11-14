import { DEFAULT_PREFERENCES, EMPTY_PROFILE } from "@/domain/catalog";
import type {
  AppData,
  DistractionEvent,
  ExerciseResult,
  FocusSession,
  Preferences,
  Profile,
  ProgramRun,
} from "@/domain/types";
import { LocalStorageRepository } from "./adapters/local-storage";
import type { NeuroFocusRepository } from "./repository";

export interface StoreState {
  /** False until the repository has loaded on the client. */
  ready: boolean;
  data: AppData;
}

const initialState: StoreState = {
  ready: false,
  data: {
    profile: EMPTY_PROFILE,
    preferences: DEFAULT_PREFERENCES,
    sessions: [],
    distractions: [],
    exerciseResults: [],
    programRuns: [],
  },
};

/**
 * Small external store (used through `useSyncExternalStore`).
 * Updates memory first so the UI responds instantly, then writes through the repository.
 */
export function createStore(repository: NeuroFocusRepository) {
  let state = initialState;
  let loading = false;
  const listeners = new Set<() => void>();

  const emit = () => listeners.forEach((l) => l());
  const set = (data: AppData) => {
    state = { ready: true, data };
    emit();
  };
  const ensureLoaded = () => {
    if (loading || state.ready) return;
    loading = true;
    repository.load().then(set, () => set(initialState.data));
  };

  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      ensureLoaded();
      return () => listeners.delete(listener);
    },
    getSnapshot: () => state,
    getServerSnapshot: () => initialState,

    actions: {
      saveProfile(profile: Profile) {
        set({ ...state.data, profile });
        return repository.saveProfile(profile);
      },
      updatePreferences(patch: Partial<Preferences>) {
        const preferences = { ...state.data.preferences, ...patch };
        set({ ...state.data, preferences });
        return repository.savePreferences(preferences);
      },
      async addSession(session: FocusSession, interruptions: DistractionEvent[]) {
        set({
          ...state.data,
          sessions: [session, ...state.data.sessions],
          distractions: [...interruptions, ...state.data.distractions],
        });
        await repository.addSession(session);
        if (interruptions.length) await repository.addDistractions(interruptions);
      },
      addDistraction(event: DistractionEvent) {
        set({ ...state.data, distractions: [event, ...state.data.distractions] });
        return repository.addDistractions([event]);
      },
      deleteDistraction(id: string) {
        set({ ...state.data, distractions: state.data.distractions.filter((d) => d.id !== id) });
        return repository.deleteDistraction(id);
      },
      addExerciseResult(result: ExerciseResult) {
        set({ ...state.data, exerciseResults: [result, ...state.data.exerciseResults] });
        return repository.addExerciseResult(result);
      },
      saveProgramRun(run: ProgramRun) {
        set({ ...state.data, programRuns: [run, ...state.data.programRuns.filter((r) => r.id !== run.id)] });
        return repository.saveProgramRun(run);
      },
      async clearAll() {
        await repository.clearAll();
        set(initialState.data);
      },
    },
  };
}

export const appStore = createStore(new LocalStorageRepository());
export type AppActions = typeof appStore.actions;
