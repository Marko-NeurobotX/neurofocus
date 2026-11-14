import type { NeuroFocusRepository } from "../repository";

/**
 * Phase 2 placeholder. Planned endpoints (see docs/BACKEND_ROADMAP.md):
 *
 *   GET    /api/v1/me                 -> AppData (user records only)
 *   PUT    /api/v1/me/profile
 *   PUT    /api/v1/me/preferences
 *   POST   /api/v1/sessions
 *   POST   /api/v1/distractions       (batch)
 *   DELETE /api/v1/distractions/:id
 *   POST   /api/v1/exercise-results     (result + trials)
 *   PUT    /api/v1/program-runs/:id
 *   DELETE /api/v1/me                 (account + data deletion)
 *
 * Not wired into the app. Selecting it today would be a bug, so every method throws.
 */
export function createHttpRepository(baseUrl: string): NeuroFocusRepository {
  const notYet = (method: string) => () =>
    Promise.reject(new Error(`HttpRepository.${method} is planned for phase 2 (${baseUrl}).`));
  return {
    load: notYet("load"),
    saveProfile: notYet("saveProfile"),
    updatePreferences: notYet("updatePreferences"),
    addSession: notYet("addSession"),
    addDistractions: notYet("addDistractions"),
    deleteDistraction: notYet("deleteDistraction"),
    addExerciseResult: notYet("addExerciseResult"),
    saveProgramRun: notYet("saveProgramRun"),
    clearAll: notYet("clearAll"),
  };
}
