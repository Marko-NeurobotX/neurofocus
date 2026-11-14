import type { Metadata } from "next";
import { DashboardScreen } from "@/components/dashboard/dashboard-screen";

export const metadata: Metadata = { title: "Početna" };

export default function DashboardPage() {
  return <DashboardScreen />;
}
