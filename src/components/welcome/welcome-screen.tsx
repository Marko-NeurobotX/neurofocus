"use client";

import { Lock } from "lucide-react";
import { AttentionRing } from "@/components/attention/attention-ring";
import { Logo } from "@/components/shell/logo";
import { ButtonLink } from "@/components/ui/button";
import { useAppState, useMessages } from "@/data/hooks";

export function WelcomeScreen() {
  const m = useMessages();
  const { ready, data } = useAppState();
  const onboarded = ready && !!data.profile.onboardedAt;

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[1180px] flex-col px-4 md:px-10">
      <header className="flex h-20 items-center">
        <Logo />
      </header>

      <main id="main" className="grid flex-1 items-center gap-12 py-8 md:py-14 lg:grid-cols-[1.15fr_1fr] lg:gap-20">
        <div className="flex max-w-[600px] flex-col gap-10">
          <div className="flex flex-col gap-6">
            <h1 className="text-[2.5rem] font-semibold leading-[1.05] tracking-[-0.03em] md:text-[3.5rem]">
              {m.welcome.headline}
            </h1>
            <p className="max-w-[52ch] text-lg leading-relaxed text-ink-muted">{m.welcome.lead}</p>
          </div>

          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center gap-3">
              {onboarded ? (
                <>
                  <ButtonLink href="/dashboard" size="lg">
                    {m.welcome.resume}
                  </ButtonLink>
                  <ButtonLink href="/onboarding" size="lg" variant="ghost">
                    {m.welcome.restart}
                  </ButtonLink>
                </>
              ) : (
                <ButtonLink href="/onboarding" size="lg">
                  {m.welcome.start}
                </ButtonLink>
              )}
            </div>
            <p className="flex items-center gap-2 text-sm text-ink-muted">
              <Lock className="size-4" aria-hidden strokeWidth={1.75} />
              {m.welcome.privacyLine}
            </p>
          </div>

          <dl className="flex flex-col divide-y divide-line border-y border-line">
            {m.welcome.pillars.map((p) => (
              <div key={p.title} className="grid gap-1.5 py-5 md:grid-cols-[180px_1fr] md:gap-6">
                <dt className="font-semibold">{p.title}</dt>
                <dd className="leading-relaxed text-ink-muted">{p.body}</dd>
              </div>
            ))}
          </dl>
        </div>

        <figure className="mx-auto flex w-full max-w-[420px] flex-col items-center gap-5 lg:max-w-none">
          <AttentionRing elapsed={0.62} markers={[0.21, 0.47]} label={m.welcome.ringCaption} className="max-w-[440px]">
            <span className="tnum text-[3.25rem] font-semibold leading-none tracking-tight md:text-[4rem]">9:30</span>
            <span className="mt-2 text-sm text-ink-muted">{m.focus.remaining}</span>
          </AttentionRing>
          <figcaption className="max-w-[34ch] text-center text-sm text-ink-muted">{m.welcome.ringCaption}</figcaption>
        </figure>
      </main>

      <footer className="border-t border-line py-6 text-sm text-ink-muted">{m.common.notMedical}</footer>
    </div>
  );
}
