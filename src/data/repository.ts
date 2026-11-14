import type {
  AppData,
  DistractionEvent,
  ExerciseResult,
  FocusSession,
  Preferences,
  ProgramRun,
  Profile,
} from "@/domain/types";

/**
 * The single seam between the UI and persistence.
 *
 * Phase 1 ships `LocalStorageRepository`. Phase 2 adds an HTTP adapter with the
 * same interface (see `adapters/http.ts`), so screens and hooks do not change.
 * Methods are async on purpose, even though localStorage is synchronous.
 */
export interface NeuroFocusRepository {
  load(): Promise<AppData>;
  saveProfile(profile: Profile): Promise<void>;
  savePreferences(preferences: Preferences): Promise<void>;
  addSession(session: FocusSession): Promise<void>;
  addDistractions(events: DistractionEvent[]): Promise<void>;
  deleteDistraction(id: string): Promise<void>;
  addExerciseResult(result: ExerciseResult): Promise<void>;
  /** Insert or replace a training-programme run. */
  saveProgramRun(run: ProgramRun): Promise<void>;
  /** Removes every user record, profile and preference on this device. */
  clearAll(): Promise<void>;
}
