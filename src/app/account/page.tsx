import type { Metadata } from "next";
import { AccountPreview } from "@/components/auth/account-preview";

export const metadata: Metadata = { title: "Nalog (nacrt)", robots: { index: false } };

export default function AccountPage() {
  return <AccountPreview />;
}
