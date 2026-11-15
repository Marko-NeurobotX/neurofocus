import type { Metadata } from "next";
import { AccountScreen } from "@/components/auth/account-screen";

export const metadata: Metadata = { title: "Nalog", robots: { index: false } };

export default function AccountPage() {
  return <AccountScreen />;
}
