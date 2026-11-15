import type { Metadata } from "next";
import { Suspense } from "react";
import { PasswordResetScreen } from "@/components/auth/password-reset-screen";
import { Skeleton } from "@/components/ui/misc";

export const metadata: Metadata = { title: "Promjena lozinke", robots: { index: false } };

// The link's uid/token are read on the client (useSearchParams), inside Suspense as Cache Components require.
export default function PasswordResetPage() {
  return (
    <Suspense fallback={<Skeleton className="mx-auto mt-24 h-72 w-full max-w-[520px]" />}>
      <PasswordResetScreen />
    </Suspense>
  );
}
