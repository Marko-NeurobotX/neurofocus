"use client";

import { Check, Download, Trash, UserRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/field";
import { PageHeader, Skeleton } from "@/components/ui/misc";
import { Segmented } from "@/components/ui/segmented";
import { Switch } from "@/components/ui/switch";
import { activeFocusStore } from "@/data/active-focus";
import { api } from "@/data/api";
import { inAccount } from "@/data/auth";
import { useActions, useAppState, useAuth, useMessages } from "@/data/hooks";
import { FOCUS_PRESETS, GOAL_IDS } from "@/domain/catalog";
import type { Locale, MotionPreference, TextSize, ThemePreference } from "@/domain/types";
import { AVAILABLE_LOCALES } from "@/i18n";
import { downloadText } from "@/lib/download";
import { cn } from "@/lib/utils";

function Section({ id, title, children, lead, badge }: { id: string; title: string; lead?: string; badge?: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-t`} className="flex scroll-mt-24 flex-col gap-6 rounded-[var(--radius-xl)] border border-line bg-surface p-5 md:p-7">
      <div className="flex flex-col gap-1.5">
        <h2 id={`${id}-t`} className="flex items-center gap-2.5 text-xl font-bold">
          {title}
          {badge ? <span className="rounded-full border border-dashed border-line-strong px-2.5 py-0.5 font-sans text-xs font-semibold text-ink-muted">{badge}</span> : null}
        </h2>
        {lead ? <p className="max-w-[60ch] text-sm text-ink-muted">{lead}</p> : null}
      </div>
      <div className="flex max-w-xl flex-col gap-7">{children}</div>
    </section>
  );
}

const SECTIONS = ["profile", "appearance", "accessibility", "focus", "language", "data", "account", "about"] as const;

export function SettingsScreen() {
  const m = useMessages();
  const router = useRouter();
  const actions = useActions();
  const { ready, data } = useAppState();
  const auth = useAuth();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [nameDraft, setNameDraft] = useState<string | null>(null);
  const [nameSaved, setNameSaved] = useState(false);

  if (!ready) {
    return (
      <div className="flex flex-col gap-8" aria-busy>
        <Skeleton className="h-10 w-60" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  const p = data.preferences;
  const name = nameDraft ?? data.profile.name;

  const exportData = async () => {
    // Signed in: the complete account copy from the server, trials included (the app itself keeps them light).
    if (auth.status === "signed-in") {
      try {
        const { data: full } = await api.request("GET", "me/export/");
        downloadText(`neurofocus-nalog-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(full, null, 2), "application/json");
        return;
      } catch {
        // fall back to what this device has
      }
    }
    const payload = {
      app: "NeuroFocus",
      exportedAt: new Date().toISOString(),
      formatVersion: 1,
      profile: data.profile,
      preferences: data.preferences,
      sessions: data.sessions,
      distractions: data.distractions,
      exerciseResults: data.exerciseResults,
      programRuns: data.programRuns,
    };
    downloadText(`neurofocus-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(payload, null, 2), "application/json");
  };

  const deleteAll = async () => {
    const result = await actions.clearAll();
    setConfirmOpen(false);
    if (!result.ok) return; // announced globally; nothing was reported as deleted
    activeFocusStore.set(null);
    router.push("/");
  };

  return (
    <div className="flex flex-col gap-8">
      <PageHeader title={m.settings.title} />

      <div className="grid gap-8 lg:grid-cols-[190px_1fr] lg:gap-10">
        <nav aria-label={m.settings.title} className="hidden lg:block">
          <ul className="sticky top-8 flex flex-col gap-0.5">
            {SECTIONS.map((id) => (
              <li key={id}>
                <a href={`#${id}`} className="flex h-10 items-center rounded-[var(--radius-md)] px-3 text-sm font-medium text-ink-muted hover:bg-surface-2 hover:text-ink">
                  {m.settings.sections[id]}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="flex min-w-0 flex-col gap-4">
        <Section id="profile" title={m.settings.profile}>
          <form
            className="flex items-end gap-3"
            onSubmit={async (e) => {
              e.preventDefault();
              const result = await actions.saveProfile({ ...data.profile, name: name.trim() });
              if (!result.ok) return;
              setNameDraft(null);
              setNameSaved(true);
              window.setTimeout(() => setNameSaved(false), 2500);
            }}
          >
            <Field id="profile-name" label={m.settings.nameLabel} className="flex-1">
              <Input id="profile-name" value={name} maxLength={40} onChange={(e) => setNameDraft(e.target.value)} />
            </Field>
            <Button type="submit" variant="secondary" disabled={nameDraft === null || nameDraft === data.profile.name}>
              {nameSaved ? <Check aria-hidden /> : null}
              {nameSaved ? m.settings.saved : m.common.save}
            </Button>
          </form>
          <fieldset className="flex flex-col gap-3">
            <legend className="mb-3 text-sm font-medium">{m.settings.goalsLabel}</legend>
            <div className="flex flex-wrap gap-2">
              {GOAL_IDS.map((g) => {
                const on = data.profile.goals.includes(g);
                return (
                  <label
                    key={g}
                    className={cn(
                      "inline-flex h-10 cursor-pointer items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors duration-[var(--dur)] has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent",
                      on ? "border-accent bg-accent-soft" : "border-line-strong bg-surface hover:border-ink-muted",
                    )}
                  >
                    <input
                      type="checkbox"
                      aria-label={m.goals[g].title}
                      className="sr-only"
                      checked={on}
                      onChange={() =>
                        actions.saveProfile({
                          ...data.profile,
                          goals: on ? data.profile.goals.filter((x) => x !== g) : [...data.profile.goals, g],
                        })
                      }
                    />
                    {on ? <Check className="size-3.5 text-accent" aria-hidden /> : null}
                    {m.goals[g].title}
                  </label>
                );
              })}
            </div>
          </fieldset>
        </Section>

        <Section id="appearance" title={m.settings.appearance}>
          <Segmented<ThemePreference>
            label={m.settings.theme}
            value={p.theme}
            onChange={(theme) => actions.updatePreferences({ theme })}
            options={(["light", "dark", "system"] as const).map((v) => ({ value: v, label: m.settings.themes[v] }))}
          />
        </Section>

        <Section id="accessibility" title={m.settings.accessibility}>
          <div className="flex flex-col gap-2">
            <Segmented<MotionPreference>
              label={m.settings.motion}
              value={p.motion}
              onChange={(motion) => actions.updatePreferences({ motion })}
              options={(["system", "reduce", "full"] as const).map((v) => ({ value: v, label: m.settings.motions[v] }))}
            />
            <p className="text-sm text-ink-muted">{m.settings.motionHelp}</p>
          </div>
          <Segmented<TextSize>
            label={m.settings.textSize}
            value={p.textSize}
            onChange={(textSize) => actions.updatePreferences({ textSize })}
            options={(["default", "large"] as const).map((v) => ({ value: v, label: m.settings.textSizes[v] }))}
          />
          <Switch
            label={m.settings.highContrast}
            description={m.settings.highContrastHelp}
            checked={p.highContrast}
            onChange={(highContrast) => actions.updatePreferences({ highContrast })}
          />
          <Switch
            label={m.settings.stimulusPatterns}
            description={m.settings.stimulusPatternsHelp}
            checked={p.stimulusPatterns}
            onChange={(stimulusPatterns) => actions.updatePreferences({ stimulusPatterns })}
          />
        </Section>

        <Section id="language" title={m.settings.language} lead={m.settings.languageHelp}>
          <Segmented<Locale>
            label={m.settings.language}
            hideLabel
            value={p.locale}
            onChange={(locale) => actions.updatePreferences({ locale })}
            options={(["me", "en"] as const).map((v) => ({
              value: v,
              label: m.settings.languages[v],
              disabled: !AVAILABLE_LOCALES.includes(v),
              hint: AVAILABLE_LOCALES.includes(v) ? undefined : m.settings.planned,
            }))}
          />
        </Section>

        <Section id="focus" title={m.settings.focus}>
          <Segmented
            label={m.settings.defaultDuration}
            value={String(p.defaultFocusMinutes)}
            onChange={(v) => actions.updatePreferences({ defaultFocusMinutes: Number(v) })}
            options={FOCUS_PRESETS.map((n) => ({ value: String(n), label: m.common.minutes(n) }))}
          />
        </Section>

        <Section id="data" title={m.settings.data} lead={inAccount(auth.status) ? m.settings.dataLeadSynced : m.settings.dataLead}>
          <Switch
            label={m.settings.showDemo}
            description={m.settings.showDemoHelp}
            checked={p.showDemoData}
            onChange={(showDemoData) => actions.updatePreferences({ showDemoData })}
          />
          <p className="text-sm text-ink-muted">
            {m.settings.counts(data.sessions.length, data.distractions.length, data.exerciseResults.length)}
          </p>
          <div className="flex flex-col gap-2">
            <Button variant="secondary" className="w-fit" onClick={() => void exportData()}>
              <Download aria-hidden />
              {m.settings.export}
            </Button>
            <p className="text-sm text-ink-muted">{m.settings.exportHelp}</p>
          </div>
          <div className="flex flex-col gap-2">
            <Button variant="secondary" className="w-fit border-danger text-danger hover:border-danger" onClick={() => setConfirmOpen(true)}>
              <Trash aria-hidden />
              {m.settings.deleteAll}
            </Button>
            <p className="text-sm text-ink-muted">{inAccount(auth.status) ? m.settings.account.deleteSignedIn : m.settings.deleteHelp}</p>
          </div>
        </Section>

        <Section
          id="account"
          title={m.settings.account.title}
          lead={
            inAccount(auth.status) && auth.email
              ? m.settings.account.signedIn(auth.email)
              : auth.status === "unavailable"
                ? m.settings.account.leadUnavailable
                : m.settings.account.leadLocal
          }
        >
          {auth.status === "anonymous" || inAccount(auth.status) ? (
            <ButtonLink href="/account" variant="secondary" className="w-fit">
              <UserRound aria-hidden />
              {inAccount(auth.status) ? m.settings.account.manage : m.settings.account.open}
            </ButtonLink>
          ) : null}
        </Section>

        <Section id="about" title={m.settings.about}>
          <p className="leading-relaxed text-ink-muted">{m.settings.aboutBody}</p>
          <p className="text-sm text-ink-muted">{m.common.notMedical}</p>
          <p className="tnum text-sm text-ink-muted">{m.settings.version}</p>
        </Section>
        </div>
      </div>

      <Dialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title={m.settings.deleteTitle}
        description={m.settings.deleteBody}
        closeLabel={m.common.close}
      >
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={() => setConfirmOpen(false)}>
            {m.common.cancel}
          </Button>
          <Button variant="danger" onClick={deleteAll}>
            {m.settings.deleteConfirm}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
