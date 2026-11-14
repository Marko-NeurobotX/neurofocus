import type { Metadata } from "next";
import { FocusScreen } from "@/components/focus/focus-screen";

export const metadata: Metadata = { title: "Duboki fokus" };

export default function FocusPage() {
  return <FocusScreen />;
}
