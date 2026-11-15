"use client";

import { Play } from "lucide-react";
import { useState, type FormEvent } from "react";
import { AttentionRing } from "@/components/attention/attention-ring";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { PageHeader } from "@/components/ui/misc";
import { Segmented } from "@/components/ui/segmented";
import { useMessages, usePreferences } from "@/data/hooks";
import { focusActions } from "@/data/focus-actions";
import { FOCUS_MAX_MINUTES, FOCUS_MIN_MINUTES, FOCUS_PRESETS } from "@/domain/catalog";

type Choice = `${(typeof FOCUS_PRESETS)[number]}` | "custom";

export function FocusSetup() {
  const m = useMessages();
  const prefs = usePreferences();
  const isPreset = (FOCUS_PRESETS as readonly number[]).includes(prefs.defaultFocusMinutes);
  const [goal, setGoal] = useState("");
  const [choice, setChoice] = useState<Choice>(isPreset ? (String(prefs.defaultFocusMinutes) as Choice) : "custom");
  const [custom, setCustom] = useState(String(prefs.defaultFocusMinutes));
  const [error, setError] = useState(false);

  const customMinutes = Number(custom);
  const customValid =
    Number.isInteger(customMinutes) && customMinutes >= FOCUS_MIN_MINUTES && customMinutes <= FOCUS_MAX_MINUTES;
  const minutes = choice === "custom" ? (customValid ? customMinutes : null) : Number(choice);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (minutes === null) {
      setError(true);
      return;
    }
    focusActions.start(goal, minutes);
  };

  return (
    <div className="flex flex-col gap-10">
      <PageHeader title={m.focus.title} lead={m.focus.lead} />
      <div className="grid items-center gap-10 lg:grid-cols-[1fr_380px] lg:gap-14">
        <form onSubmit={submit} className="flex flex-col gap-8 rounded-[var(--radius-xl)] border border-line bg-surface p-5 shadow-lift md:p-8" noValidate>
          <Field id="focus-goal" label={m.focus.goalLabel} help={m.focus.goalHelp}>
            <Input
              id="focus-goal"
              value={goal}
              maxLength={120}
              placeholder={m.focus.goalPlaceholder}
              onChange={(e) => setGoal(e.target.value)}
              aria-describedby="focus-goal-help"
              autoComplete="off"
            />
          </Field>

          <div className="flex flex-col gap-4">
            <Segmented<Choice>
              label={m.focus.durationLabel}
              value={choice}
              onChange={(v) => {
                setChoice(v);
                setError(false);
              }}
              options={[
                ...FOCUS_PRESETS.map((p) => ({ value: String(p) as Choice, label: m.common.minutes(p) })),
                { value: "custom" as const, label: m.focus.custom },
              ]}
            />
            {choice === "custom" ? (
              <Field
                id="focus-custom"
                label={m.focus.customLabel}
                error={error && !customValid ? m.focus.customError : undefined}
                className="max-w-[200px]"
              >
                <Input
                  id="focus-custom"
                  type="number"
                  inputMode="numeric"
                  min={FOCUS_MIN_MINUTES}
                  max={FOCUS_MAX_MINUTES}
                  value={custom}
                  onChange={(e) => {
                    setCustom(e.target.value);
                    setError(false);
                  }}
                  aria-invalid={error && !customValid}
                  aria-describedby={error && !customValid ? "focus-custom-error" : undefined}
                />
              </Field>
            ) : null}
          </div>

          <Button type="submit" size="lg" className="w-full sm:w-fit">
            <Play aria-hidden />
            {m.focus.start}
          </Button>
        </form>

        <div className="mx-auto hidden w-full max-w-[300px] rounded-full bg-accent-soft/60 p-6 md:block lg:max-w-none" aria-hidden>
          <AttentionRing elapsed={0} label="">
            <span className="tnum text-[3.5rem] font-semibold leading-none tracking-[-0.03em]">
              {minutes ? `${minutes}:00` : "–"}
            </span>
          </AttentionRing>
        </div>
      </div>
    </div>
  );
}
