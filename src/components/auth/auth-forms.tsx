"use client";

import { Eye, EyeOff } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { useMessages } from "@/data/hooks";
import { cn } from "@/lib/utils";

/**
 * Presentational auth forms. They validate input and call `onSubmit`;
 * authentication happens in the caller (see components/auth/account-screen.tsx).
 */
export interface AuthFormProps {
  onSubmit?: (values: { email: string; password: string; name?: string }) => void;
  pending?: boolean;
  /** Server error to show above the submit button (e.g. "invalid credentials"). */
  error?: string;
  disabled?: boolean;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function AuthCard({ title, lead, children, className }: { title: string; lead: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn("flex w-full flex-col gap-6 rounded-[var(--radius-xl)] border border-line bg-surface p-6 shadow-lift md:p-8", className)}>
      <div className="flex flex-col gap-1.5">
        <h2 className="text-2xl font-bold">{title}</h2>
        <p className="text-sm text-ink-muted">{lead}</p>
      </div>
      {children}
    </div>
  );
}

export function PasswordInput({ id, value, onChange, invalid, autoComplete }: { id: string; value: string; onChange: (v: string) => void; invalid: boolean; autoComplete: string }) {
  const m = useMessages();
  const [shown, setShown] = useState(false);
  return (
    <div className="relative">
      <Input
        id={id}
        type={shown ? "text" : "password"}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete={autoComplete}
        aria-invalid={invalid}
        aria-describedby={invalid ? `${id}-error` : `${id}-help`}
        className="pr-12"
      />
      <button
        type="button"
        onClick={() => setShown((v) => !v)}
        aria-label={shown ? m.auth.hidePassword : m.auth.showPassword}
        className="absolute inset-y-0 right-1 my-auto flex size-10 items-center justify-center rounded-full text-ink-muted hover:text-ink"
      >
        {shown ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
      </button>
    </div>
  );
}

function useAuthForm(mode: "login" | "register", props: AuthFormProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [touched, setTouched] = useState(false);
  const emailError = touched && !EMAIL.test(email.trim());
  const passwordError = touched && password.length < 10;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (props.disabled || !EMAIL.test(email.trim()) || password.length < 10) return;
    props.onSubmit?.({ email: email.trim(), password, ...(mode === "register" && name.trim() ? { name: name.trim() } : {}) });
  };
  return { email, setEmail, password, setPassword, name, setName, emailError, passwordError, submit };
}

function Fields({ mode, f, idPrefix }: { mode: "login" | "register"; f: ReturnType<typeof useAuthForm>; idPrefix: string }) {
  const m = useMessages();
  return (
    <>
      {mode === "register" ? (
        <Field id={`${idPrefix}-name`} label={m.auth.name}>
          <Input id={`${idPrefix}-name`} value={f.name} onChange={(e) => f.setName(e.target.value)} autoComplete="given-name" />
        </Field>
      ) : null}
      <Field id={`${idPrefix}-email`} label={m.auth.email} help={m.auth.emailHelp} error={f.emailError ? m.auth.errors.email : undefined}>
        <Input
          id={`${idPrefix}-email`}
          type="email"
          inputMode="email"
          autoComplete="email"
          value={f.email}
          onChange={(e) => f.setEmail(e.target.value)}
          aria-invalid={f.emailError}
          aria-describedby={f.emailError ? `${idPrefix}-email-error` : `${idPrefix}-email-help`}
        />
      </Field>
      <Field id={`${idPrefix}-password`} label={m.auth.password} help={m.auth.passwordHelp} error={f.passwordError ? m.auth.errors.password : undefined}>
        <PasswordInput
          id={`${idPrefix}-password`}
          value={f.password}
          onChange={f.setPassword}
          invalid={f.passwordError}
          autoComplete={mode === "login" ? "current-password" : "new-password"}
        />
      </Field>
    </>
  );
}

export function LoginForm(props: AuthFormProps) {
  const m = useMessages();
  const f = useAuthForm("login", props);
  return (
    <form onSubmit={f.submit} noValidate>
      <fieldset disabled={props.disabled} className="flex flex-col gap-5 disabled:opacity-70">
        <Fields mode="login" f={f} idPrefix="login" />
        {props.error ? <p role="alert" className="text-sm text-danger">{props.error}</p> : null}
        <Button type="submit" size="lg" disabled={props.pending}>
          {m.auth.submitLogin}
        </Button>
        <Link href="/account/reset" className="w-fit text-sm font-semibold text-accent-hover underline-offset-4 hover:underline dark:text-accent">
          {m.auth.forgotLink}
        </Link>
      </fieldset>
    </form>
  );
}

export function RegisterForm(props: AuthFormProps) {
  const m = useMessages();
  const f = useAuthForm("register", props);
  return (
    <form onSubmit={f.submit} noValidate>
      <fieldset disabled={props.disabled} className="flex flex-col gap-5 disabled:opacity-70">
        <Fields mode="register" f={f} idPrefix="register" />
        <p className="text-sm text-ink-muted">{m.auth.privacy}</p>
        {props.error ? <p role="alert" className="text-sm text-danger">{props.error}</p> : null}
        <Button type="submit" size="lg" disabled={props.pending}>
          {m.auth.submitRegister}
        </Button>
      </fieldset>
    </form>
  );
}
