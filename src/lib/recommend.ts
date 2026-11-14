import { CATEGORIES, EXERCISE_META } from "@/domain/exercises";
import type { ExerciseCategory, ExerciseId, ExerciseResult } from "@/domain/types";

/** The four entry exercises, one per category, shown first to new users. */
export const CORE_EXERCISES: ExerciseId[] = ["stroop", "memory-grid", "go-no-go", "visual-search"];

export type Recommendation =
  | { exerciseId: ExerciseId; reason: "untried" }
  | { exerciseId: ExerciseId; reason: "stale"; category: ExerciseCategory; days: number }
  | { exerciseId: ExerciseId; reason: "never-category"; category: ExerciseCategory };

const categoryOf = (id: ExerciseId) => EXERCISE_META.find((e) => e.id === id)!.category;

/**
 * Transparent, deterministic suggestion from the user's own results only:
 * 1. a core exercise not tried yet; otherwise
 * 2. a category never practised; otherwise
 * 3. the category practised longest ago (its least recently played exercise).
 */
export function recommendExercise(results: ExerciseResult[], now: Date): Recommendation {
  const own = results.filter((r) => r.source === "user");
  const played = new Set(own.map((r) => r.exerciseId));
  const untried = CORE_EXERCISES.find((id) => !played.has(id));
  if (untried) return { exerciseId: untried, reason: "untried" };

  const lastByCategory = new Map<ExerciseCategory, number>();
  const lastByExercise = new Map<ExerciseId, number>();
  for (const r of own) {
    const t = new Date(r.completedAt).getTime();
    const c = categoryOf(r.exerciseId);
    lastByCategory.set(c, Math.max(lastByCategory.get(c) ?? 0, t));
    lastByExercise.set(r.exerciseId, Math.max(lastByExercise.get(r.exerciseId) ?? 0, t));
  }
  const never = CATEGORIES.find((c) => !lastByCategory.has(c));
  if (never) {
    const id = EXERCISE_META.find((e) => e.category === never)!.id;
    return { exerciseId: id, reason: "never-category", category: never };
  }
  const [category, last] = [...lastByCategory.entries()].sort((a, b) => a[1] - b[1])[0];
  const candidates = EXERCISE_META.filter((e) => e.category === category).map((e) => e.id);
  const exerciseId = candidates.sort((a, b) => (lastByExercise.get(a) ?? 0) - (lastByExercise.get(b) ?? 0))[0];
  return { exerciseId, reason: "stale", category, days: Math.floor((now.getTime() - last) / 86_400_000) };
}
