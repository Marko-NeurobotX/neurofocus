"use client";

import { ChevronLeft, Info } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Logo } from "@/components/shell/logo";
import { Tabs } from "@/components/ui/tabs";
import { useMessages } from "@/data/hooks";
import { AuthCard, LoginForm, RegisterForm } from "./auth-forms";

/** Design preview of the future account screens. Not linked from the main navigation; forms are disabled. */
export function AccountPreview() {
  const m = useMessages();
  const [tab, setTab] = useState<"login" | "register">("login");
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[520px] flex-col gap-6 px-4 py-8">
      <header className="flex items-center justify-between">
        <Logo />
        <Link href="/settings#account" className="inline-flex h-10 items-center gap-1 rounded-full px-3 text-sm font-semibold text-ink-muted hover:text-ink">
          <ChevronLeft className="size-4" aria-hidden />
          {m.auth.back}
        </Link>
      </header>
      <main id="main" className="flex flex-col gap-6">
        <h1 className="text-[1.75rem] font-extrabold">{m.auth.previewTitle}</h1>
        <p role="note" className="flex gap-2.5 rounded-[var(--radius-lg)] border border-dashed border-line-strong bg-surface px-4 py-3 text-sm">
          <Info className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />
          {m.auth.previewNotice}
        </p>
        <Tabs
          label={m.auth.previewTitle}
          value={tab}
          onChange={setTab}
          tabs={[
            { value: "login", label: m.auth.login },
            { value: "register", label: m.auth.register },
          ]}
        >
          {tab === "login" ? (
            <AuthCard title={m.auth.loginTitle} lead={m.auth.loginLead}>
              <LoginForm disabled />
            </AuthCard>
          ) : (
            <AuthCard title={m.auth.registerTitle} lead={m.auth.registerLead}>
              <RegisterForm disabled />
            </AuthCard>
          )}
        </Tabs>
      </main>
    </div>
  );
}
