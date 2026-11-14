import type { Metadata } from "next";
import { BalanceScreen } from "@/components/balance/balance-screen";

export const metadata: Metadata = { title: "Digitalni balans" };

export default function BalancePage() {
  return <BalanceScreen />;
}
