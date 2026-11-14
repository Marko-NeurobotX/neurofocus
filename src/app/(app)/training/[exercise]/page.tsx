import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ExerciseScreen } from "@/components/training/journey/exercise-screen";
import { Skeleton } from "@/components/ui/misc";
import { EXERCISE_META, isExerciseId } from "@/domain/exercises";
import { DEFAULT_LOCALE, getExerciseCopy } from "@/i18n";

export function generateStaticParams() {
  return EXERCISE_META.map((e) => ({ exercise: e.id }));
}

export async function generateMetadata({ params }: PageProps<"/training/[exercise]">): Promise<Metadata> {
  const { exercise } = await params;
  return { title: isExerciseId(exercise) ? getExerciseCopy(DEFAULT_LOCALE, exercise).title : "Vježba" };
}

// The URL param is read inside Suspense so the route's shell stays URL-independent (instant navigation).
export default function ExercisePage({ params }: PageProps<"/training/[exercise]">) {
  return (
    <Suspense fallback={<Skeleton className="h-72 w-full" />}>
      <Exercise params={params} />
    </Suspense>
  );
}

async function Exercise({ params }: { params: PageProps<"/training/[exercise]">["params"] }) {
  const { exercise } = await params;
  if (!isExerciseId(exercise)) notFound();
  return <ExerciseScreen id={exercise} />;
}
