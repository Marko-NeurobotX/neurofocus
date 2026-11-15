"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Field, Textarea } from "@/components/ui/field";
import { Segmented } from "@/components/ui/segmented";
import { inAccount } from "@/data/auth";
import { useActions, useAuth, useMessages } from "@/data/hooks";
import { TRIGGERS } from "@/domain/catalog";
import type { DistractionEvent, TriggerId } from "@/domain/types";
import { cn, newId } from "@/lib/utils";

type Intensity = NonNullable<DistractionEvent["intensity"]>;
type Outcome = NonNullable<DistractionEvent["outcome"]>;

export function UrgeForm() {
  const m = useMessages();
  const signedIn = inAccount(useAuth().status);
  const actions = useActions();
  const [trigger, setTrigger] = useState<TriggerId | null>(null);
  const [intensity, setIntensity] = useState<Intensity>(3);
  const [outcome, setOutcome] = useState<Outcome | "">("");
  const [note, setNote] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [saved, setSaved] = useState<false | "saved" | "queued">(false);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (!trigger || !outcome || saving) return;
    setSaving(true);
    setFailed(false);
    const result = await actions.addDistraction({
      id: newId(),
      source: "user",
      kind: "urge",
      at: new Date().toISOString(),
      trigger,
      intensity,
      outcome,
      ...(note.trim() ? { note: note.trim() } : {}),
    });
    setSaving(false);
    // Keep the entry on screen when it was not stored, so it can be submitted again.
    if (!result.ok) {
      setFailed(true);
      return;
    }
    setTrigger(null);
    setOutcome("");
    setNote("");
    setIntensity(3);
    setSubmitted(false);
    setSaved(result.status);
    window.setTimeout(() => setSaved(false), 3500);
  };

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-7">
      <fieldset className="flex flex-col gap-3" aria-describedby={submitted && !trigger ? "trigger-error" : undefined}>
        <legend className="mb-3 text-sm font-medium">{m.balance.triggerLabel}</legend>
        <div className="flex flex-wrap gap-2">
          {TRIGGERS.map((t) => {
            const on = trigger === t.id;
            return (
              <label
                key={t.id}
                className={cn(
                  "inline-flex h-10 cursor-pointer items-center rounded-full border px-4 text-sm font-medium transition-colors duration-[var(--dur)] has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent",
                  on ? "border-accent bg-accent text-accent-ink" : "border-line-strong bg-surface hover:border-ink-muted",
                )}
              >
                <input
                  type="radio"
                  name="trigger"
                  value={t.id}
                  checked={on}
                  onChange={() => setTrigger(t.id)}
                  aria-label={m.triggers[t.id]}
                  className="sr-only"
                />
                {m.triggers[t.id]}
              </label>
            );
          })}
        </div>
        {submitted && !trigger ? (
          <p id="trigger-error" role="alert" className="text-sm text-danger">
            {m.balance.pickTrigger}
          </p>
        ) : null}
      </fieldset>

      <div className="flex flex-col gap-2">
        <Segmented<`${Intensity}`>
          label={m.balance.intensityLabel}
          value={String(intensity) as `${Intensity}`}
          onChange={(v) => setIntensity(Number(v) as Intensity)}
          options={([1, 2, 3, 4, 5] as const).map((n) => ({ value: `${n}` as const, label: String(n) }))}
        />
        <div className="flex justify-between text-xs text-ink-muted sm:max-w-[260px]" aria-hidden>
          <span>{m.balance.intensityScale[0]}</span>
          <span>{m.balance.intensityScale[4]}</span>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <Segmented<Outcome | "">
          label={m.balance.outcomeLabel}
          value={outcome}
          onChange={setOutcome}
          options={(["resisted", "gave-in"] as const).map((o) => ({ value: o, label: m.balance.outcomes[o] }))}
        />
        {submitted && !outcome ? (
          <p role="alert" className="text-sm text-danger">
            {m.balance.pickOutcome}
          </p>
        ) : null}
      </div>

      <Field id="urge-note" label={m.balance.noteLabel} help={signedIn ? m.balance.noteHelpSynced : m.balance.noteHelp}>
        <Textarea
          id="urge-note"
          rows={2}
          maxLength={200}
          value={note}
          placeholder={m.balance.notePlaceholder}
          onChange={(e) => setNote(e.target.value)}
          aria-describedby="urge-note-help"
        />
      </Field>

      <div className="flex items-center gap-4">
        <Button type="submit" size="lg" disabled={saving} aria-busy={saving}>
          {saving ? m.persistence.saving : m.balance.submit}
        </Button>
        <p role="status" className="text-sm text-accent">
          {saved === "queued" ? m.persistence.urgeQueued : saved ? m.balance.saved : failed ? <span className="text-danger">{m.persistence.notSaved}</span> : ""}
        </p>
      </div>
    </form>
  );
}
