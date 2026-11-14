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
 * Contract for every adapter (localStorage today, HTTP/Django next):
 * - Every method is async and either resolves after the change is durable, or
 *   rejects with a `PersistError` (see ./errors.ts). Never resolve on failure.
 * - `load()` rejects with code "corrupt" when stored data cannot be read. It
 *   must never replace unreadable data with an empty state.
 * - Writes are record-level (add / patch / delete), not whole-document
 *   replacements, so concurrent writers (tabs, devices) do not erase each other.
 */
export interface NeuroFocusRepository {
  load(): Promise<AppData>;
  saveProfile(profile: Profile): Promise<void>;
  /** Applies a partial update and returns the stored preferences. */
  updatePreferences(patch: Partial<Preferences>): Promise<Preferences>;
  /** Stores a focus session together with its interruptions, atomically. */
  addSession(session: FocusSession, interruptions: DistractionEvent[]): Promise<void>;
  addDistractions(events: DistractionEvent[]): Promise<void>;
  deleteDistraction(id: string): Promise<void>;
  addExerciseResult(result: ExerciseResult): Promise<void>;
  /** Insert or replace a training-programme run. */
  saveProgramRun(run: ProgramRun): Promise<void>;
  /** Removes every user record, profile and preference held by this adapter. */
  clearAll(): Promise<void>;

  /** Notifies when data changed outside this tab or process. Returns an unsubscribe function. */
  subscribe?(onExternalChange: () => void): () => void;
  /** Raw stored text for recovery when `load()` reported corrupt data. */
  readRaw?(key?: string): string | null;
  /** Moves unreadable data to a recovery key (kept, never deleted) so the app can start fresh. */
  quarantineCorrupt?(key?: string): Promise<string>;
}
