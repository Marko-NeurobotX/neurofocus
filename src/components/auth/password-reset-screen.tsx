"use client";

import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Logo } from "@/components/shell/logo";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { useAuthActions, useMessages } from "@/data/hooks";
import { AuthCard, PasswordInput } from "./auth-forms";
import type { PersistError } from "@/data/errors";
import type { Messages } from "@/i18n";
import { authErrorText } from "./account-screen";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** /account/reset: without link parameters asks for the email; with uid + token sets a new password. */
export function PasswordResetScreen() {
  const m = useMessages();
  const params = useSearchParams();
  const uid = params.get("uid");
  const token = params.get("token");
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[560px] flex-col gap-6 px-4 py-8">
      <header className="flex items-center justify-between">
        <Logo />
        <Link href="/account" className="inline-flex h-10 items-center gap-1 rounded-full px-3 text-sm font-semibold text-ink-muted hover:text-ink">
          <ChevronLeft className="size-4" aria-hidden />
          {m.auth.reset.toLogin}
        </Link>
      </header>
      <main id="main" className="flex flex-col gap-6">
        {uid && token ? <NewPassword uid={uid} token={token} /> : <RequestLink />}
      </main>
    </div>
  );
}

/** Reset requests are limited per hour, so the generic "wait a minute" text would be wrong. */
function resetErrorText(m: Messages, e: PersistError) {
  return e.status === 429 ? m.auth.reset.throttled : authErrorText(m, e);
}

function RequestLink() {
  const m = useMessages();
  const t = m.auth.reset;
  const auth = useAuthActions();
  const [email, setEmail] = useState("");
  const [touched, setTouched] = useState(false);
  const [state, setState] = useState<{ pending?: boolean; sent?: boolean; error?: string }>({});
  const invalid = touched && !EMAIL.test(email.trim());

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (!EMAIL.test(email.trim())) return;
    setState({ pending: true });
    const r = await auth.requestPasswordReset(email.trim());
    setState(r.ok ? { sent: true } : { error: resetErrorText(m, r.error) });
  };

  return (
    <AuthCard title={t.requestTitle} lead={t.requestLead}>
      {state.sent ? (
        <p role="status" data-testid="reset-sent" className="text-sm font-medium">
          {t.sent}
        </p>
      ) : (
        <form onSubmit={submit} noValidate className="flex flex-col gap-5">
          <Field id="reset-email" label={m.auth.email} error={invalid ? m.auth.errors.email : undefined}>
            <Input id="reset-email" type="email" inputMode="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={invalid} />
          </Field>
          {state.error ? (
            <p role="alert" className="text-sm text-danger">
              {state.error}
            </p>
          ) : null}
          <Button type="submit" size="lg" disabled={state.pending}>
            {t.submitRequest}
          </Button>
        </form>
      )}
    </AuthCard>
  );
}

function NewPassword({ uid, token }: { uid: string; token: string }) {
  const m = useMessages();
  const t = m.auth.reset;
  const auth = useAuthActions();
  const [pw, setPw] = useState("");
  const [repeat, setRepeat] = useState("");
  const [touched, setTouched] = useState(false);
  const [state, setState] = useState<{ pending?: boolean; done?: boolean; error?: string; invalidLink?: boolean }>({});
  const tooShort = touched && pw.length < 10;
  const mismatch = touched && repeat !== pw;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (pw.length < 10 || repeat !== pw) return;
    setState({ pending: true });
    const r = await auth.confirmPasswordReset(uid, token, pw);
    if (r.ok) return setState({ done: true });
    const linkProblem = !!r.error.fields && "token" in r.error.fields;
    setState({ error: linkProblem ? t.invalid : resetErrorText(m, r.error), invalidLink: linkProblem });
  };

  if (state.done) {
    return (
      <AuthCard title={t.newTitle} lead={t.newLead}>
        <p role="status" data-testid="reset-done" className="text-sm font-medium">
          {t.done}
        </p>
        <Link href="/account" className="w-fit text-sm font-semibold text-accent-hover underline-offset-4 hover:underline dark:text-accent">
          {t.toLogin}
        </Link>
      </AuthCard>
    );
  }
  return (
    <AuthCard title={t.newTitle} lead={t.newLead}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-5">
        <Field id="reset-new" label={t.newLabel} help={m.auth.passwordHelp} error={tooShort ? m.auth.errors.password : undefined}>
          <PasswordInput id="reset-new" value={pw} onChange={setPw} invalid={tooShort} autoComplete="new-password" />
        </Field>
        <Field id="reset-repeat" label={t.repeatLabel} error={mismatch ? t.mismatch : undefined}>
          <PasswordInput id="reset-repeat" value={repeat} onChange={setRepeat} invalid={mismatch} autoComplete="new-password" />
        </Field>
        {state.error ? (
          <p role="alert" data-testid="reset-error" className="text-sm text-danger">
            {state.error}
          </p>
        ) : null}
        {state.invalidLink ? (
          <Link href="/account/reset" className="w-fit text-sm font-semibold text-accent-hover underline-offset-4 hover:underline dark:text-accent">
            {t.requestAgain}
          </Link>
        ) : null}
        <Button type="submit" size="lg" disabled={state.pending}>
          {t.submitNew}
        </Button>
      </form>
    </AuthCard>
  );
}
