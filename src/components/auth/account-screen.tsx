"use client";

import { ChevronLeft, CloudOff, LogOut, Upload } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Logo } from "@/components/shell/logo";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Skeleton } from "@/components/ui/misc";
import { Tabs } from "@/components/ui/tabs";
import { api } from "@/data/api";
import type { ConsentState, Me } from "@/data/auth";
import type { PersistError } from "@/data/errors";
import { useActions, useAuth, useAuthActions, useIntlLocale, useMessages, useSyncState } from "@/data/hooks";
import { type ImportReport, countImportable, importDone, importLocalData, importable, markImportDone, signature } from "@/data/import";
import { localRepository } from "@/data/store";
import type { Messages } from "@/i18n";
import { AuthCard, LoginForm, PasswordInput, RegisterForm } from "./auth-forms";

/** Turns an API error into one sentence: the server's own (Montenegrin) message where it has one. */
export function authErrorText(m: Messages, e: PersistError): string {
  if (e.code === "network" || (e.code === "server-unavailable" && e.status !== 429)) return m.auth.errors.network;
  if (e.status === 429) return m.auth.errors.throttled;
  if (e.fields) {
    const msgs = Object.values(e.fields).flatMap((v) => (Array.isArray(v) ? v : [v])).filter((v): v is string => typeof v === "string");
    if (msgs.length) return msgs.join(" ");
  }
  return e.code === "invalid" && e.message ? e.message : m.auth.errors.generic;
}

/** True when this browser has records the signed-in user has not uploaded or dismissed yet. */
async function hasPendingImport(userId: string | undefined) {
  if (!userId) return false;
  try {
    const records = importable(await localRepository.load());
    return countImportable(records).total > 0 && !importDone(userId, signature(records));
  } catch {
    return false;
  }
}

function SignedOut() {
  const m = useMessages();
  const auth = useAuthActions();
  const router = useRouter();
  const [tab, setTab] = useState<"login" | "register">("login");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();

  const run = async (op: () => ReturnType<typeof auth.login>) => {
    setPending(true);
    setError(undefined);
    const res = await op();
    setPending(false);
    if (!res.ok) return setError(authErrorText(m, res.error));
    // With records still to upload, stay here so the offer is the next thing the user sees.
    if (!(await hasPendingImport(auth.getSnapshot().user?.id))) router.push("/dashboard");
  };

  return (
    <Tabs
      label={m.auth.title}
      value={tab}
      onChange={(t) => {
        setTab(t);
        setError(undefined);
      }}
      tabs={[
        { value: "login", label: m.auth.login },
        { value: "register", label: m.auth.register },
      ]}
    >
      {tab === "login" ? (
        <AuthCard title={m.auth.loginTitle} lead={m.auth.loginLead}>
          <LoginForm pending={pending} error={error} onSubmit={(v) => run(() => auth.login(v.email, v.password))} />
        </AuthCard>
      ) : (
        <AuthCard title={m.auth.registerTitle} lead={m.auth.registerLead}>
          <RegisterForm pending={pending} error={error} onSubmit={(v) => run(() => auth.register(v.email, v.password, v.name))} />
        </AuthCard>
      )}
    </Tabs>
  );
}

function ImportCard({ user }: { user: Me }) {
  const m = useMessages();
  const t = m.auth.import;
  const actions = useActions();
  const [records, setRecords] = useState<ReturnType<typeof importable> | null>(null);
  const [hidden, setHidden] = useState(false);
  const [progress, setProgress] = useState<[number, number] | null>(null);
  const [report, setReport] = useState<ImportReport | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    localRepository
      .load()
      .then((d) => live && setRecords(importable(d)))
      .catch(() => live && setRecords(null));
    return () => {
      live = false;
    };
  }, []);

  if (!records || hidden) return null;
  const counts = countImportable(records);
  const sig = signature(records);
  if (!report && (counts.total === 0 || importDone(user.id, sig))) return null;

  const start = async () => {
    setFailed(false);
    setProgress([0, counts.total]);
    try {
      const r = await importLocalData(records, api, {
        serverOnboarded: !!user.profile.onboardedAt,
        onProgress: (done, total) => setProgress([done, total]),
      });
      setReport(r);
      markImportDone(user.id, sig);
      await actions.reload();
    } catch {
      setFailed(true);
      await actions.reload();
    } finally {
      setProgress(null);
    }
  };

  return (
    <section aria-labelledby="import-t" className="flex flex-col gap-4 rounded-[var(--radius-xl)] border border-accent/40 bg-accent-soft/40 p-5 md:p-6">
      <div className="flex flex-col gap-1.5">
        <h2 id="import-t" className="flex items-center gap-2 text-lg font-bold">
          <Upload className="size-5 text-accent" aria-hidden />
          {t.title}
        </h2>
        <p className="text-sm text-ink-muted">{t.lead}</p>
      </div>
      <p className="tnum text-sm font-semibold">{t.counts(counts.results, counts.sessions, counts.distractions, counts.programs)}</p>
      <p className="text-xs text-ink-muted">{t.demoNote}</p>
      <div aria-live="polite" className="flex flex-col gap-1 text-sm">
        {progress ? <p>{t.running(progress[0], progress[1])}</p> : null}
        {report ? <p className="font-semibold text-success">{t.done(report.sent, report.existing)}</p> : null}
        {report && report.rejected.length ? <p className="text-danger">{t.rejected(report.rejected.length)}</p> : null}
        {failed ? <p role="alert" className="text-danger">{t.failed}</p> : null}
      </div>
      {!report ? (
        <div className="flex flex-wrap gap-2">
          <Button onClick={start} disabled={!!progress}>
            {t.start}
          </Button>
          <Button
            variant="quiet"
            disabled={!!progress}
            onClick={() => {
              markImportDone(user.id, sig);
              setHidden(true);
            }}
          >
            {t.hide}
          </Button>
        </div>
      ) : null}
    </section>
  );
}

function PasswordChange() {
  const m = useMessages();
  const t = m.auth.passwordChange;
  const auth = useAuthActions();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [state, setState] = useState<{ pending?: boolean; error?: string; done?: boolean }>({});
  const tooShort = next.length > 0 && next.length < 10;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!current || next.length < 10) return;
    setState({ pending: true });
    const res = await auth.changePassword(current, next);
    if (res.ok) {
      setCurrent("");
      setNext("");
      setState({ done: true });
    } else setState({ error: authErrorText(m, res.error) });
  };

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <h2 className="text-lg font-bold">{t.title}</h2>
      <Field id="pw-current" label={t.current}>
        <PasswordInput id="pw-current" value={current} onChange={setCurrent} invalid={false} autoComplete="current-password" />
      </Field>
      <Field id="pw-next" label={t.next} help={m.auth.passwordHelp} error={tooShort ? m.auth.errors.password : undefined}>
        <PasswordInput id="pw-next" value={next} onChange={setNext} invalid={tooShort} autoComplete="new-password" />
      </Field>
      <div aria-live="polite" className="text-sm">
        {state.error ? <p role="alert" className="text-danger">{state.error}</p> : null}
        {state.done ? <p className="text-success">{t.done}</p> : null}
      </div>
      <Button type="submit" variant="secondary" className="w-fit" disabled={state.pending || !current || next.length < 10}>
        {t.submit}
      </Button>
    </form>
  );
}

function DeleteAccount() {
  const m = useMessages();
  const t = m.auth.deleteAccount;
  const auth = useAuthActions();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [state, setState] = useState<{ pending?: boolean; error?: string }>({});

  const confirm = async (e: FormEvent) => {
    e.preventDefault();
    if (!password) return;
    setState({ pending: true });
    const res = await auth.deleteAccount(password);
    if (!res.ok) return setState({ error: authErrorText(m, res.error) });
    setOpen(false);
    router.push("/");
  };

  return (
    <div className="flex flex-col gap-3">
      <h2 className="text-lg font-bold">{t.title}</h2>
      <p className="text-sm text-ink-muted">{t.lead}</p>
      <Button variant="secondary" className="w-fit border-danger text-danger hover:border-danger" onClick={() => setOpen(true)}>
        {t.button}
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} title={t.dialogTitle} description={t.dialogBody} closeLabel={m.common.close}>
        <form onSubmit={confirm} noValidate className="flex flex-col gap-4">
          <Field id="delete-pw" label={m.auth.password}>
            <PasswordInput id="delete-pw" value={password} onChange={setPassword} invalid={!!state.error} autoComplete="current-password" />
          </Field>
          {state.error ? (
            <p id="delete-pw-error" role="alert" className="text-sm text-danger">
              {state.error}
            </p>
          ) : null}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              {m.common.cancel}
            </Button>
            <Button type="submit" variant="danger" disabled={state.pending || !password}>
              {t.confirm}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}

/** What is waiting on this device for this account (and for other accounts), in plain words. */
function SyncInfo() {
  const m = useMessages();
  const { otherAccountsPending } = useAuth();
  const sync = useSyncState();
  const pending = sync?.pending ?? 0;
  const failed = sync?.failed ?? 0;
  if (!pending && !failed && !otherAccountsPending) return null;
  return (
    <div data-testid="account-sync-info" className="flex flex-col gap-1 rounded-[var(--radius-lg)] border border-line-strong bg-surface-2/50 p-3 text-sm">
      {pending ? <p className="font-medium">{m.sync.pending(pending)}</p> : null}
      {failed ? <p className="font-medium text-danger">{m.sync.failedTitle(failed)}</p> : null}
      {otherAccountsPending ? <p className="text-ink-muted">{m.sync.otherAccountPending(otherAccountsPending)}</p> : null}
    </div>
  );
}

function LogoutButton() {
  const m = useMessages();
  const auth = useAuthActions();
  const router = useRouter();
  const sync = useSyncState();
  const [busy, setBusy] = useState(false);
  const waiting = sync?.pending ?? 0;
  return (
    <div className="flex flex-col gap-1.5">
      <Button
        variant="secondary"
        className="w-fit"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          await auth.logout();
          setBusy(false);
          router.push("/dashboard");
        }}
      >
        <LogOut aria-hidden />
        {m.auth.logout}
      </Button>
      <p className="text-xs text-ink-muted">{waiting ? m.sync.logoutPending(waiting) : m.auth.logoutHint}</p>
    </div>
  );
}

function ResearchConsent() {
  const m = useMessages();
  const t = m.auth.research;
  const locale = useIntlLocale();
  const auth = useAuthActions();
  const { status } = useAuth();
  const [state, setState] = useState<ConsentState | null>(null);
  const [read, setRead] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; error?: boolean } | null>(null);

  useEffect(() => {
    if (status !== "signed-in") return;
    let live = true;
    void auth.consent().then((r) => {
      if (live && r.ok) setState(r.data);
    });
    return () => {
      live = false;
    };
  }, [auth, status]);

  const date = (iso: string) => new Date(iso).toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric" });
  const decide = async (granted: boolean) => {
    setBusy(true);
    const r = await auth.decideConsent(granted, granted ? state?.current?.version : undefined);
    setBusy(false);
    if (r.ok) {
      setState(r.data);
      setRead(false);
      setNote({ text: granted ? t.granted : t.withdrawn });
      return;
    }
    if (r.error.code === "conflict") {
      const fresh = await auth.consent();
      if (fresh.ok) setState(fresh.data);
      setRead(false);
      setNote({ text: t.outdated, error: true });
      return;
    }
    setNote({ text: t.failed, error: true });
  };

  return (
    <section data-testid="research-consent" className="flex flex-col gap-3 rounded-[var(--radius-xl)] border border-line bg-surface p-5 md:p-6">
      <h2 className="text-lg font-bold">{t.title}</h2>
      <p className="text-sm text-ink-muted">{t.lead}</p>
      {status !== "signed-in" ? (
        <p className="text-sm text-ink-muted">{t.offline}</p>
      ) : !state ? (
        <Skeleton className="h-24 w-full" />
      ) : (
        <>
          <p data-testid="consent-status" className="text-sm font-medium">
            {state.status.valid && state.status.version && state.status.grantedAt ? t.valid(state.status.version, date(state.status.grantedAt)) : t.none}
          </p>
          {state.status.needsReconfirmation ? <p className="rounded-[12px] border border-line-strong p-3 text-sm">{t.reconfirm}</p> : null}
          {state.current ? (
            <details open={!state.status.valid} className="rounded-[12px] border border-line p-3">
              <summary className="cursor-pointer text-sm font-semibold">
                {t.readFull} · {t.version(state.current.version, date(state.current.publishedAt))}
              </summary>
              <div data-testid="consent-text" className="mt-3 flex flex-col gap-2 text-sm leading-relaxed">
                <p className="font-semibold">{state.current.title}</p>
                {state.current.body.split("\n\n").map((para) => (
                  <p key={para}>{para}</p>
                ))}
              </div>
            </details>
          ) : null}
          {state.status.valid ? (
            <Button variant="secondary" className="w-fit" disabled={busy} onClick={() => void decide(false)}>
              {t.withdraw}
            </Button>
          ) : state.current ? (
            <div className="flex flex-col gap-3">
              <label className="flex items-start gap-2.5 text-sm">
                <input type="checkbox" className="mt-0.5 size-4 accent-[var(--accent)]" checked={read} onChange={(e) => setRead(e.target.checked)} />
                {t.confirmRead(state.current.version)}
              </label>
              <Button className="w-fit" disabled={!read || busy} onClick={() => void decide(true)}>
                {t.grant}
              </Button>
            </div>
          ) : null}
          <p aria-live="polite" className={note?.error ? "text-sm text-danger" : "text-sm text-ink-muted"}>
            {note?.text ?? ""}
          </p>
          {state.history.length ? (
            <details className="text-sm">
              <summary className="cursor-pointer font-medium">{t.historyTitle}</summary>
              <ul data-testid="consent-history" className="mt-2 flex flex-col gap-1 text-ink-muted">
                {state.history.map((h) => (
                  <li key={`${h.at}-${h.action}`}>
                    {new Date(h.at).toLocaleString(locale, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })} · {t.history[h.action] ?? h.action}
                    {h.version ? ` · ${h.version}` : ""}
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
        </>
      )}
    </section>
  );
}

function SignedIn({ user }: { user: Me }) {
  const m = useMessages();
  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-4 rounded-[var(--radius-xl)] border border-line bg-surface p-5 md:p-6">
        <div className="flex flex-col gap-1.5">
          <h2 className="text-lg font-bold">{m.auth.signedInAs(user.email)}</h2>
          <p className="text-sm text-ink-muted">{m.auth.syncLead}</p>
        </div>
        <SyncInfo />
        <LogoutButton />
      </section>
      <ImportCard user={user} />
      <ResearchConsent />
      <section className="flex flex-col gap-8 rounded-[var(--radius-xl)] border border-line bg-surface p-5 md:p-6">
        <PasswordChange />
        <div className="border-t border-line pt-6">
          <DeleteAccount />
        </div>
      </section>
    </div>
  );
}

export function AccountScreen() {
  const m = useMessages();
  const { status, user, email } = useAuth();
  const auth = useAuthActions();
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[560px] flex-col gap-6 px-4 py-8">
      <header className="flex items-center justify-between">
        <Logo />
        <Link href="/settings#account" className="inline-flex h-10 items-center gap-1 rounded-full px-3 text-sm font-semibold text-ink-muted hover:text-ink">
          <ChevronLeft className="size-4" aria-hidden />
          {m.auth.back}
        </Link>
      </header>
      <main id="main" className="flex flex-col gap-6">
        <h1 className="text-[1.75rem] font-extrabold">{m.auth.title}</h1>
        {status === "checking" ? (
          <div aria-busy className="flex flex-col gap-3">
            <span className="sr-only">{m.auth.checking}</span>
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-72 w-full" />
          </div>
        ) : null}
        {status === "unavailable" ? (
          <section role="status" className="flex flex-col gap-3 rounded-[var(--radius-xl)] border border-line bg-surface p-5 md:p-6">
            <h2 className="flex items-center gap-2 text-lg font-bold">
              <CloudOff className="size-5 text-ink-muted" aria-hidden />
              {m.auth.unavailableTitle}
            </h2>
            <p className="text-sm text-ink-muted">{m.auth.unavailableBody}</p>
            <Button variant="secondary" className="w-fit" onClick={() => void auth.recheck()}>
              {m.auth.retry}
            </Button>
          </section>
        ) : null}
        {status === "offline" ? (
          <section data-testid="account-offline" className="flex flex-col gap-4 rounded-[var(--radius-xl)] border border-line bg-surface p-5 md:p-6">
            <div className="flex flex-col gap-1.5">
              <h2 className="flex items-center gap-2 text-lg font-bold">
                <CloudOff className="size-5 text-ink-muted" aria-hidden />
                {m.sync.offlineTitle}
              </h2>
              <p className="text-sm text-ink-muted">{m.sync.offlineBody(email)}</p>
            </div>
            <SyncInfo />
            <Button variant="secondary" className="w-fit" onClick={() => void auth.recheck()}>
              {m.sync.retryNow}
            </Button>
            <LogoutButton />
          </section>
        ) : null}
        {status === "expired" ? (
          <>
            <section data-testid="account-expired" role="status" className="flex flex-col gap-2 rounded-[var(--radius-xl)] border border-line-strong bg-surface p-5 md:p-6">
              <h2 className="text-lg font-bold">{m.sync.expiredTitle}</h2>
              <p className="text-sm text-ink-muted">{m.sync.expiredBody}</p>
              {email ? <p className="text-sm font-medium">{m.sync.accountLabel(email)}</p> : null}
              <SyncInfo />
            </section>
            <SignedOut />
          </>
        ) : null}
        {status === "anonymous" ? (
          <>
            <SyncInfo />
            <SignedOut />
          </>
        ) : null}
        {status === "signed-in" && user ? <SignedIn user={user} /> : null}
        <p className="text-sm text-ink-muted">{m.common.notMedical}</p>
      </main>
    </div>
  );
}
