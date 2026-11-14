import type { Metadata } from "next";
import { ScienceScreen } from "@/components/science/science-screen";

export const metadata: Metadata = { title: "Nauka iza vježbi" };

export default function SciencePage() {
  return <ScienceScreen />;
}
