"use client";

import { ArrowRight, BookOpen, Check, ChevronLeft, Coffee, Database, EyeOff, Laptop, Shapes, Smartphone, Target, Timer, Trash, X, type LucideIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { CATEGORY_CLASSES, CategoryEmblem } from "@/components/training/category";
import { Logo } from "@/components/shell/logo";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Switch } from "@/components/ui/switch";
import { inAccount } from "@/data/auth";
import { useActions, useAppState, useAuth, useMessages } from "@/data/hooks";
import { GOAL_IDS } from "@/domain/catalog";
import { CATEGORIES } from "@/domain/exercises";
import type { GoalId } from "@/domain/types";
import { cn } from "@/lib/utils";

const TOTAL = 3;

const GOAL_ICONS: Record<GoalId, LucideIcon> = {
  study: BookOpen,
  "deep-work": Laptop,
  "less-scrolling": Smartphone,
  "attention-practice": Target,
  "better-breaks": Coffee,
};

const PRIVACY_ICONS: LucideIcon[] = [Database, EyeOff, Trash];

export function OnboardingFlow() {
  const m = useMessages();
  const o = m.onboarding;
  const router = useRouter();
  const actions = useActions();
  const { ready, data } = useAppState();
  const signedIn = inAccount(useAuth().status);
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [goals, setGoals] = useState<GoalId[]>([]);
  const [showDemo, setShowDemo] = useState(true);
  const [touched, setTouched] = useState(false);
  const [seeded, setSeeded] = useState(false);
  const [saving, setSaving] = useState(false);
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

  const toggleGoal = (g: GoalId) => setGoals((prev) => (prev.includes(g) ? prev.filter((x) => x !== g) : [...prev, g]));

  const finish = async (href: string) => {
    setSaving(true);
    const saved = await actions.saveProfile({ name: name.trim(), goals, onboardedAt: new Date().toISOString() });
    const prefs = await actions.updatePreferences({ showDemoData: showDemo });
    setSaving(false);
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
  const heading = "font-display text-[1.9rem] font-extrabold leading-tight outline-none md:text-[2.4rem]";

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[820px] flex-col px-4 md:px-8">
      <header className="flex h-20 items-center justify-between">
        <Logo />
        <span className="tnum text-sm text-ink-muted">{o.stepOf(step + 1, TOTAL)}</span>
      </header>

      <ol className="grid grid-cols-3 gap-2" aria-label={o.stepOf(step + 1, TOTAL)}>
        {o.steps.map((label, i) => (
          <li key={label} className="flex flex-col gap-2" aria-current={i === step ? "step" : undefined}>
            <span className={cn("h-1.5 rounded-full transition-colors duration-[var(--dur)]", i <= step ? "bg-accent" : "bg-line")} />
            <span className={cn("text-xs", i === step ? "font-semibold text-ink" : "text-ink-muted")}>
              {i + 1}. {label}
            </span>
          </li>
        ))}
      </ol>

      <main id="main" className="flex flex-1 flex-col py-10 md:py-12">
        <div key={step} className="flex flex-1 flex-col gap-8 animate-in">
          {step === 0 ? (
            <>
              <div className="flex flex-col gap-3">
                <h1 ref={headingRef} tabIndex={-1} className={heading}>
                  {o.intro.title}
                </h1>
                <p className="text-lg text-ink-muted">{o.intro.lead}</p>
              </div>
              <ul className="grid grid-cols-2 gap-3 md:grid-cols-4">
                {CATEGORIES.map((c) => (
                  <li key={c} className={cn("flex flex-col gap-3 rounded-[var(--radius-lg)] p-4", CATEGORY_CLASSES[c].soft)}>
                    <CategoryEmblem category={c} className="size-9" />
                    <span className={cn("text-sm font-bold leading-tight", CATEGORY_CLASSES[c].ink)}>{m.training.categories[c].title}</span>
                  </li>
                ))}
              </ul>
              <div className="grid gap-4 md:grid-cols-2">
                <section className="flex flex-col gap-3 rounded-[var(--radius-lg)] border border-line bg-surface p-5">
                  <h2 className="font-sans text-sm font-bold text-success">{o.intro.is}</h2>
                  <ul className="flex flex-col gap-2.5">
                    {o.intro.isItems.map((t) => (
                      <li key={t} className="flex gap-2.5 text-[0.9375rem] leading-snug">
                        <Check className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
                        {t}
                      </li>
                    ))}
                  </ul>
                </section>
                <section className="flex flex-col gap-3 rounded-[var(--radius-lg)] border border-line bg-surface p-5">
                  <h2 className="font-sans text-sm font-bold text-ink-muted">{o.intro.isNot}</h2>
                  <ul className="flex flex-col gap-2.5">
                    {o.intro.isNotItems.map((t) => (
                      <li key={t} className="flex gap-2.5 text-[0.9375rem] leading-snug text-ink-muted">
                        <X className="mt-0.5 size-4 shrink-0" aria-hidden />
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
                <h1 ref={headingRef} tabIndex={-1} className={heading}>
                  {o.goals.title}
                </h1>
                <p className="text-ink-muted">{o.goals.lead}</p>
              </div>
              <fieldset className="grid gap-2.5 sm:grid-cols-2" aria-describedby={goalError ? "goal-error" : undefined}>
                <legend className="sr-only">{o.goals.title}</legend>
                {GOAL_IDS.map((g) => {
                  const checked = goals.includes(g);
                  const Icon = GOAL_ICONS[g];
                  return (
                    <label
                      key={g}
                      className={cn(
                        "flex min-h-[72px] cursor-pointer items-center gap-3.5 rounded-[var(--radius-lg)] border-2 bg-surface px-4 py-3 transition-colors duration-[var(--dur)] has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent",
                        checked ? "border-accent bg-accent-soft/60" : "border-line hover:border-line-strong",
                      )}
                    >
                      <input type="checkbox" className="sr-only" aria-label={m.goals[g].title} checked={checked} onChange={() => toggleGoal(g)} />
                      <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-xl", checked ? "bg-accent text-accent-ink" : "bg-surface-2 text-ink-muted")}>
                        {checked ? <Check className="size-5" strokeWidth={2.5} aria-hidden /> : <Icon className="size-5" strokeWidth={1.75} aria-hidden />}
                      </span>
                      <span className="flex flex-col">
                        <span className="font-semibold">{m.goals[g].title}</span>
                        <span className="text-sm text-ink-muted">{m.goals[g].body}</span>
                      </span>
                    </label>
                  );
                })}
              </fieldset>
              {goalError ? (
                <p id="goal-error" role="alert" className="-mt-4 text-sm text-danger">
                  {o.goals.pickOne}
                </p>
              ) : null}
              <Field id="name" label={o.goals.nameLabel} help={o.goals.nameHelp} className="max-w-sm">
                <Input
                  id="name"
                  value={name}
                  maxLength={40}
                  autoComplete="given-name"
                  placeholder={o.goals.namePlaceholder}
                  onChange={(e) => setName(e.target.value)}
                  aria-describedby="name-help"
                />
              </Field>
            </>
          ) : null}

          {step === 2 ? (
            <>
              <h1 ref={headingRef} tabIndex={-1} className={heading}>
                {signedIn ? o.privacy.titleSynced : o.privacy.title}
              </h1>
              <ul className="grid gap-3 md:grid-cols-3">
                {(signedIn ? o.privacy.pointsSynced : o.privacy.points).map((p, i) => {
                  const Icon = PRIVACY_ICONS[i];
                  return (
                    <li key={p.title} className="flex flex-col gap-2 rounded-[var(--radius-lg)] border border-line bg-surface p-5">
                      <Icon className="size-5 text-accent" strokeWidth={1.75} aria-hidden />
                      <span className="font-semibold">{p.title}</span>
                      <span className="text-sm leading-relaxed text-ink-muted">{p.body}</span>
                    </li>
                  );
                })}
              </ul>
              <Switch
                label={o.privacy.demoTitle}
                description={o.privacy.demoBody}
                checked={showDemo}
                onChange={setShowDemo}
                className="rounded-[var(--radius-lg)] border border-line bg-surface p-5"
              />
              <section aria-labelledby="ready" className="flex flex-col gap-4 border-t border-line pt-8">
                <h2 id="ready" className="text-xl font-bold">
                  {o.ready.title(name.trim())}
                </h2>
                <div className="grid gap-3 sm:grid-cols-3">
                  {[
                    { href: "/training/stroop", label: o.ready.startExercise, hint: o.ready.startExerciseHint, icon: Shapes, primary: true },
                    { href: "/focus", label: o.ready.startFocus, hint: o.ready.startFocusHint, icon: Timer, primary: false },
                    { href: "/dashboard", label: o.ready.toDashboard, hint: o.ready.toDashboardHint, icon: ArrowRight, primary: false },
                  ].map((a) => (
                    <button
                      key={a.href}
                      type="button"
                      disabled={saving}
                      onClick={() => void finish(a.href)}
                      className={cn(
                        "flex min-h-[84px] items-center justify-between gap-3 rounded-[var(--radius-lg)] px-5 py-4 text-left font-semibold transition-[background-color,transform] duration-[var(--dur)] active:scale-[0.98] disabled:opacity-60",
                        a.primary ? "bg-accent text-accent-ink hover:bg-accent-hover" : "border-2 border-line bg-surface hover:border-line-strong",
                      )}
                    >
                      <span className="flex flex-col">
                        {a.label}
                        <span className={cn("text-sm font-normal", a.primary ? "text-accent-ink/80" : "text-ink-muted")}>{a.hint}</span>
                      </span>
                      <a.icon className="size-5 shrink-0" aria-hidden />
                    </button>
                  ))}
                </div>
                <p className="text-sm text-ink-muted">{m.common.notMedical}</p>
              </section>
            </>
          ) : null}
        </div>

        <div className="mt-10 flex items-center justify-between border-t border-line pt-6">
          {step > 0 ? (
            <Button variant="ghost" onClick={() => setStep((s) => s - 1)}>
              <ChevronLeft aria-hidden />
              {m.common.back}
            </Button>
          ) : (
            <span />
          )}
          {step < TOTAL - 1 ? <Button onClick={next}>{m.common.continue}</Button> : null}
        </div>
      </main>
    </div>
  );
}
