"use client";

import { FlaskConical, Lock, Scale, Shapes, Timer } from "lucide-react";
import Link from "next/link";
import { CATEGORY_CLASSES, CategoryEmblem } from "@/components/training/category";
import { Shape } from "@/components/training/stimuli/shape";
import { Logo } from "@/components/shell/logo";
import { ButtonLink } from "@/components/ui/button";
import { useAppState, useAuth, useMessages } from "@/data/hooks";
import { CATEGORIES } from "@/domain/exercises";
import type { ExerciseCategory } from "@/domain/types";
import { cn } from "@/lib/utils";

/** A real stimulus from each category, drawn small — the product shown, not described. */
function Sample({ category }: { category: ExerciseCategory }) {
  const m = useMessages();
  if (category === "attention") {
    return (
      <span className="font-display text-[1.9rem] font-extrabold tracking-tight" style={{ color: "var(--stroop-red)" }}>
        {m.welcome.samples.stroop}
      </span>
    );
  }
  if (category === "memory") {
    return (
      <span className="grid grid-cols-4 gap-1">
        {Array.from({ length: 16 }, (_, i) => (
          <span key={i} className={cn("size-4 rounded-[4px] md:size-5", [2, 5, 11, 12].includes(i) ? "bg-cat-memory" : "bg-surface")} />
        ))}
      </span>
    );
  }
  if (category === "control") {
    return (
      <span className="flex items-center gap-3">
        <span className="size-11 rounded-full bg-cat-control md:size-12" />
        <span className="size-10 rounded-[8px] border-[3px] border-ink/70 md:size-11" />
      </span>
    );
  }
  return (
    <span className="flex items-center gap-2">
      <span className="flex gap-1 rounded-[10px] bg-surface p-1.5">
        <Shape kind="hexagon" tone={2} patterns={false} size={20} />
        <Shape kind="star" tone={1} patterns={false} size={20} />
      </span>
      <span className="text-xs font-semibold text-ink-muted">{m.welcome.samples.same}</span>
      <span className="flex gap-1 rounded-[10px] bg-surface p-1.5">
        <Shape kind="hexagon" tone={2} patterns={false} size={20} />
        <Shape kind="star" tone={0} patterns={false} size={20} />
      </span>
    </span>
  );
}

export function WelcomeScreen() {
  const m = useMessages();
  const { ready, data } = useAppState();
  const onboarded = ready && !!data.profile.onboardedAt;
  const { status, email } = useAuth();
  // Offer sign-in only once the session check has answered, so signed-in users never see it flash.
  const guest = status === "anonymous" || status === "unavailable";
  const signedIn = status === "signed-in" || status === "offline";
  const areaIcons = [
    { Icon: Shapes, cls: "bg-cat-memory-soft text-cat-memory-ink" },
    { Icon: Timer, cls: "bg-accent-soft text-accent-hover dark:text-accent" },
    { Icon: Scale, cls: "bg-cat-control-soft text-cat-control-ink" },
  ];

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[1200px] flex-col px-4 md:px-10">
      <header className="flex h-20 items-center justify-between">
        <Logo />
        <nav className="flex items-center gap-1">
          {guest ? (
            <Link href="/account" className="rounded-full px-3 py-2 text-sm font-semibold text-ink hover:bg-surface-2" data-testid="welcome-sign-in">
              {m.welcome.signIn}
            </Link>
          ) : null}
          {onboarded ? (
            <Link href="/dashboard" className="rounded-full px-3 py-2 text-sm font-semibold text-accent-hover hover:bg-accent-soft dark:text-accent">
              {m.welcome.resume}
            </Link>
          ) : null}
        </nav>
      </header>

      <main id="main" className="flex flex-1 flex-col gap-20 pb-16 pt-6 md:pt-12">
        <section className="grid items-center gap-12 lg:grid-cols-[1.05fr_1fr] lg:gap-16">
          <div className="flex max-w-[580px] flex-col gap-8">
            <h1 className="text-[2.4rem] font-extrabold leading-[1.04] md:text-[3.4rem]">{m.welcome.headline}</h1>
            <p className="max-w-[52ch] text-lg leading-relaxed text-ink-muted">{m.welcome.lead}</p>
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
                    {guest ? (
                      <ButtonLink href="/account" size="lg" variant="secondary">
                        {m.welcome.signIn}
                      </ButtonLink>
                    ) : null}
                  </>
                ) : (
                  <>
                    <ButtonLink href="/onboarding" size="lg">
                      {m.welcome.start}
                    </ButtonLink>
                    {guest ? (
                      <ButtonLink href="/account" size="lg" variant="secondary">
                        {m.welcome.signIn}
                      </ButtonLink>
                    ) : (
                      <ButtonLink href="/training" size="lg" variant="secondary">
                        {m.welcome.browse}
                      </ButtonLink>
                    )}
                  </>
                )}
              </div>
              <p className="flex items-center gap-2 text-sm text-ink-muted">
                <Lock className="size-4" aria-hidden strokeWidth={1.75} />
                {signedIn && email ? m.welcome.privacyAccount(email) : guest ? m.welcome.privacyGuest : m.welcome.privacyLine}
              </p>
            </div>
          </div>

          <ul className="grid grid-cols-2 gap-3 md:gap-4" aria-label={m.welcome.benchLabel}>
            {CATEGORIES.map((c, i) => {
              const k = CATEGORY_CLASSES[c];
              return (
                <li
                  key={c}
                  className={cn(
                    "relative flex min-h-[170px] flex-col justify-between overflow-hidden rounded-[var(--radius-xl)] p-4 md:min-h-[200px] md:p-5",
                    k.soft,
                    i % 2 === 1 && "translate-y-6",
                  )}
                >
                  <span aria-hidden className="lab-grid absolute inset-0 opacity-60" />
                  <span className="relative flex items-start justify-between gap-2">
                    <span className={cn("max-w-[11ch] text-sm font-bold leading-tight md:text-base", k.ink)}>{m.training.categories[c].title}</span>
                    <CategoryEmblem category={c} className="size-9 md:size-10" />
                  </span>
                  <span className="relative flex min-h-16 items-end">
                    <Sample category={c} />
                  </span>
                </li>
              );
            })}
          </ul>
        </section>

        <section aria-labelledby="areas" className="flex flex-col gap-8">
          <h2 id="areas" className="text-[1.6rem] font-bold md:text-[2rem]">
            {m.welcome.areasTitle}
          </h2>
          <ul className="grid gap-8 md:grid-cols-3 md:gap-10">
            {m.welcome.areas.map((a, i) => {
              const { Icon, cls } = areaIcons[i];
              return (
                <li key={a.title} className="flex flex-col gap-3">
                  <span className={cn("flex size-12 items-center justify-center rounded-2xl", cls)}>
                    <Icon className="size-6" strokeWidth={1.75} aria-hidden />
                  </span>
                  <h3 className="text-lg font-semibold">{a.title}</h3>
                  <p className="leading-relaxed text-ink-muted">{a.body}</p>
                </li>
              );
            })}
          </ul>
        </section>

        <section className="flex flex-col gap-4 rounded-[var(--radius-xl)] border border-line bg-surface p-6 md:flex-row md:items-center md:justify-between md:p-8">
          <div className="flex max-w-[62ch] gap-4">
            <FlaskConical className="mt-1 size-6 shrink-0 text-accent" aria-hidden strokeWidth={1.75} />
            <div className="flex flex-col gap-1.5">
              <h2 className="text-lg font-bold">{m.welcome.scienceTitle}</h2>
              <p className="text-ink-muted">{m.welcome.scienceBody}</p>
            </div>
          </div>
          <ButtonLink href="/science" variant="secondary" className="shrink-0 self-start md:self-auto">
            {m.welcome.scienceLink}
          </ButtonLink>
        </section>
      </main>

      <footer className="border-t border-line py-6 text-sm text-ink-muted">{m.common.notMedical}</footer>
    </div>
  );
}
