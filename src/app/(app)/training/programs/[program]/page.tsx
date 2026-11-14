import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProgramScreen } from "@/components/training/program-screen";
import { PROGRAM_IDS } from "@/domain/programs";
import type { ProgramId } from "@/domain/types";
import { getMessages } from "@/i18n";

export function generateStaticParams() {
  return PROGRAM_IDS.map((program) => ({ program }));
}

const isProgram = (p: string): p is ProgramId => (PROGRAM_IDS as string[]).includes(p);

export async function generateMetadata({ params }: PageProps<"/training/programs/[program]">): Promise<Metadata> {
  const { program } = await params;
  return { title: isProgram(program) ? getMessages("me").training.programs.items[program].title : "Program" };
}

export default async function ProgramPage({ params }: PageProps<"/training/programs/[program]">) {
  const { program } = await params;
  if (!isProgram(program)) notFound();
  return <ProgramScreen id={program} />;
}
