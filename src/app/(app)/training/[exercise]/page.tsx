import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ExerciseScreen } from "@/components/training/journey/exercise-screen";
import { EXERCISE_META, isExerciseId } from "@/domain/exercises";
import { getExerciseCopy } from "@/i18n";

export function generateStaticParams() {
  return EXERCISE_META.map((e) => ({ exercise: e.id }));
}

export async function generateMetadata({ params }: PageProps<"/training/[exercise]">): Promise<Metadata> {
  const { exercise } = await params;
  return { title: isExerciseId(exercise) ? getExerciseCopy("me", exercise).title : "Vježba" };
}

export default async function ExercisePage({ params }: PageProps<"/training/[exercise]">) {
  const { exercise } = await params;
  if (!isExerciseId(exercise)) notFound();
  return <ExerciseScreen id={exercise} />;
}
