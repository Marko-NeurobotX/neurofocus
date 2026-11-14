"use client";

import { Check, ChevronLeft, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Logo } from "@/components/shell/logo";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Switch } from "@/components/ui/switch";
import { useActions, useAppState, useMessages } from "@/data/hooks";
import { GOAL_IDS } from "@/domain/catalog";
import type { GoalId } from "@/domain/types";
import { cn } from "@/lib/utils";

const TOTAL = 4;

export function OnboardingFlow() {
  const m = useMessages();
  const router = useRouter();
  const actions = useActions();
  const { ready, data } = useAppState();
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [goals, setGoals] = useState<GoalId[]>([]);
  const [showDemo, setShowDemo] = useState(true);
  const [touched, setTouched] = useState(false);
  const [seeded, setSeeded] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);

  // Prefill when re-running onboarding (state adjusted during render, not in an effect).
  if (ready && !seeded) {
    setSeeded(true);
    setName(data.profile.name);
    setGoals(data.profile.goals);
    setShowDemo(data.preferences.showDemoData);
  }

  const movedRef = useRef(false);
  useEffect(() => {
    // Move focus to the new step's heading, but not on first load.
    if (movedRef.current) headingRef.current?.focus();
    movedRef.current = true;
  }, [step]);

  const toggleGoal = (g: GoalId) =>
    setGoals((prev) => (prev.includes(g) ? prev.filter((x) => x !== g) : [...prev, g]));

  const finish = async (href: string) => {
    const saved = await actions.saveProfile({ name: name.trim(), goals, onboardedAt: new Date().toISOString() });
    const prefs = await actions.updatePreferences({ showDemoData: showDemo });
    // On failure the global notice explains why; stay here so nothing looks saved.
    if (saved.ok && prefs.ok) router.push(href);
  };

  const next = () => {
    if (step === 1 && goals.length === 0) {
      setTouched(true);
      return;
    }
    setStep((s) => Math.min(TOTAL - 1, s + 1));
  };

  const goalError = touched && goals.length === 0;

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[760px] flex-col px-4 md:px-8">
      <header className="flex h-20 items-center justify-between">
        <Logo />
        <span className="text-sm text-ink-muted tnum">{m.onboarding.stepOf(step + 1, TOTAL)}</span>
      </header>

      <ol className="grid grid-cols-4 gap-2" aria-label={m.onboarding.stepOf(step + 1, TOTAL)}>
        {m.onboarding.steps.map((label, i) => (
          <li key={label} className="flex flex-col gap-2" aria-current={i === step ? "step" : undefined}>
            <span className={cn("h-1 rounded-full transition-colors duration-[var(--dur)]", i <= step ? "bg-accent" : "bg-line")} />
            <span className={cn("hidden text-xs sm:block", i === step ? "font-medium text-ink" : "text-ink-muted")}>
              {i + 1}. {label}
            </span>
          </li>
        ))}
      </ol>

      <main id="main" className="flex flex-1 flex-col py-10 md:py-14">
        <div key={step} className="flex flex-1 flex-col gap-8 animate-in">
          {step === 0 ? (
            <>
              <h1 ref={headingRef} tabIndex={-1} className="text-[2rem] font-semibold leading-tight outline-none md:text-[2.5rem]">
                {m.onboarding.intro.title}
              </h1>
              <div className="grid gap-8 md:grid-cols-2 md:gap-10">
                <section className="flex flex-col gap-4">
                  <h2 className="font-semibold text-accent">{m.onboarding.intro.is}</h2>
                  <ul className="flex flex-col gap-3">
                    {m.onboarding.intro.isItems.map((t) => (
                      <li key={t} className="flex gap-3 leading-relaxed">
                        <Check className="mt-1 size-4 shrink-0 text-accent" aria-hidden />
                        {t}
                      </li>
                    ))}
                  </ul>
                </section>
                <section className="flex flex-col gap-4">
                  <h2 className="font-semibold text-ink-muted">{m.onboarding.intro.isNot}</h2>
                  <ul className="flex flex-col gap-3">
                    {m.onboarding.intro.isNotItems.map((t) => (
                      <li key={t} className="flex gap-3 leading-relaxed text-ink-muted">
                        <X className="mt-1 size-4 shrink-0" aria-hidden />
                        {t}
                      </li>
                    ))}
                  </ul>
                </section>
              </div>
            </>
          ) : null}

          {step === 1 ? (
            <>
              <div className="flex flex-col gap-3">
                <h1 ref={headingRef} tabIndex={-1} className="text-[2rem] font-semibold leading-tight outline-none md:text-[2.5rem]">
                  {m.onboarding.goals.title}
                </h1>
                <p className="text-ink-muted">{m.onboarding.goals.lead}</p>
              </div>
              <fieldset className="flex flex-col gap-2" aria-describedby={goalError ? "goal-error" : undefined}>
                <legend className="sr-only">{m.onboarding.goals.title}</legend>
                {GOAL_IDS.map((g) => {
                  const checked = goals.includes(g);
                  return (
                    <label
                      key={g}
                      className={cn(
                        "flex min-h-16 cursor-pointer items-center gap-4 rounded-[14px] border px-4 py-3 transition-colors duration-[var(--dur)]",
                        checked ? "border-accent bg-accent-soft/60" : "border-line bg-surface hover:border-line-strong",
                      )}
                    >
                      <input type="checkbox" className="peer sr-only" aria-label={m.goals[g].title} checked={checked} onChange={() => toggleGoal(g)} />
                      <span
                        aria-hidden
                        className={cn(
                          "flex size-5 shrink-0 items-center justify-center rounded-[6px] border peer-focus-visible:ring-2 peer-focus-visible:ring-accent",
                          checked ? "border-accent bg-accent text-accent-ink" : "border-line-strong",
                        )}
                      >
                        {checked ? <Check className="size-3.5" strokeWidth={3} /> : null}
                      </span>
                      <span className="flex flex-col">
                        <span className="font-medium">{m.goals[g].title}</span>
                        <span className="text-sm text-ink-muted">{m.goals[g].body}</span>
                      </span>
                    </label>
                  );
                })}
              </fieldset>
              {goalError ? (
                <p id="goal-error" role="alert" className="-mt-4 text-sm text-danger">
                  {m.onboarding.goals.pickOne}
                </p>
              ) : null}
              <Field id="name" label={m.onboarding.goals.nameLabel} help={m.onboarding.goals.nameHelp} className="max-w-sm">
                <Input
                  id="name"
                  value={name}
                  maxLength={40}
                  autoComplete="given-name"
                  placeholder={m.onboarding.goals.namePlaceholder}
                  onChange={(e) => setName(e.target.value)}
                  aria-describedby="name-help"
                />
              </Field>
            </>
          ) : null}

          {step === 2 ? (
            <>
              <h1 ref={headingRef} tabIndex={-1} className="text-[2rem] font-semibold leading-tight outline-none md:text-[2.5rem]">
                {m.onboarding.privacy.title}
              </h1>
              <dl className="flex flex-col divide-y divide-line border-y border-line">
                {m.onboarding.privacy.points.map((p) => (
                  <div key={p.title} className="flex flex-col gap-1.5 py-5">
                    <dt className="font-semibold">{p.title}</dt>
                    <dd className="leading-relaxed text-ink-muted">{p.body}</dd>
                  </div>
                ))}
              </dl>
              <Switch
                label={m.onboarding.privacy.demoTitle}
                description={m.onboarding.privacy.demoBody}
                checked={showDemo}
                onChange={setShowDemo}
                className="rounded-[14px] bg-surface p-5"
              />
            </>
          ) : null}

          {step === 3 ? (
            <div className="flex flex-col gap-6">
              <h1 ref={headingRef} tabIndex={-1} className="text-[2rem] font-semibold leading-tight outline-none md:text-[2.5rem]">
                {m.onboarding.ready.title(name.trim())}
              </h1>
              <p className="max-w-[52ch] text-lg leading-relaxed text-ink-muted">{m.onboarding.ready.lead}</p>
              <div className="flex flex-wrap gap-3">
                <Button size="lg" onClick={() => finish("/focus")}>
                  {m.onboarding.ready.startFocus}
                </Button>
                <Button size="lg" variant="secondary" onClick={() => finish("/dashboard")}>
                  {m.onboarding.ready.toDashboard}
                </Button>
              </div>
              <p className="text-sm text-ink-muted">{m.common.notMedical}</p>
            </div>
          ) : null}
        </div>

        {step < TOTAL - 1 ? (
          <div className="mt-10 flex items-center justify-between border-t border-line pt-6">
            {step > 0 ? (
              <Button variant="ghost" onClick={() => setStep((s) => s - 1)}>
                <ChevronLeft aria-hidden />
                {m.common.back}
              </Button>
            ) : (
              <span />
            )}
            <Button onClick={next}>{m.common.continue}</Button>
          </div>
        ) : (
          <div className="mt-10 border-t border-line pt-6">
            <Button variant="ghost" onClick={() => setStep((s) => s - 1)}>
              <ChevronLeft aria-hidden />
              {m.common.back}
            </Button>
          </div>
        )}
      </main>
    </div>
  );
}
