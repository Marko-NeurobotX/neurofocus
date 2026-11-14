import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ProgramScreen } from "@/components/training/program-screen";
import { Skeleton } from "@/components/ui/misc";
import { PROGRAM_IDS } from "@/domain/programs";
import type { ProgramId } from "@/domain/types";
import { DEFAULT_LOCALE, getMessages } from "@/i18n";

export function generateStaticParams() {
  return PROGRAM_IDS.map((program) => ({ program }));
}

const isProgram = (p: string): p is ProgramId => (PROGRAM_IDS as string[]).includes(p);

export async function generateMetadata({ params }: PageProps<"/training/programs/[program]">): Promise<Metadata> {
  const { program } = await params;
  return { title: isProgram(program) ? getMessages(DEFAULT_LOCALE).training.programs.items[program].title : "Program" };
}

// The URL param is read inside Suspense so the route's shell stays URL-independent (instant navigation).
export default function ProgramPage({ params }: PageProps<"/training/programs/[program]">) {
  return (
    <Suspense fallback={<Skeleton className="h-80 w-full" />}>
      <Program params={params} />
    </Suspense>
  );
}

async function Program({ params }: { params: PageProps<"/training/programs/[program]">["params"] }) {
  const { program } = await params;
  if (!isProgram(program)) notFound();
  return <ProgramScreen id={program} />;
}
