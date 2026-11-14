import type { Metadata } from "next";
import { InsightsScreen } from "@/components/insights/insights-screen";

export const metadata: Metadata = { title: "Napredak i uvidi" };

export default function InsightsPage() {
  return <InsightsScreen />;
}
