"use client";

import { CircleCheck, CircleDashed, CloudUpload, Info, TriangleAlert, XCircle } from "lucide-react";
import { useMessages, usePendingState } from "@/data/hooks";
import type { ResultValidation } from "@/domain/types";
import { cn } from "@/lib/utils";

export type VerificationState = ResultValidation["status"] | "pending" | "syncing" | "failed" | "local";

/**
 * The state of one result: still on this device (pending / syncing / failed),
 * or stored on the account with the server's technical scoring check. Waiting
 * to sync always wins over an earlier server verdict.
 */
export function verificationState(validation: ResultValidation | undefined, pending: "pending" | "syncing" | "failed" | null, signedIn: boolean): VerificationState | null {
  if (pending) return pending;
  if (validation) return validation.status;
  return signedIn ? null : "local";
}

const ICON = {
  verified: CircleCheck,
  unverified: CircleDashed,
  mismatch: TriangleAlert,
  pending: CloudUpload,
  syncing: CloudUpload,
  failed: XCircle,
  local: Info,
} as const;

export function VerificationBadge({ state, className }: { state: VerificationState; className?: string }) {
  const m = useMessages();
  const Icon = ICON[state];
  return (
    <span
      data-verification={state}
      title={m.verification.explainStatus[state]}
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium",
        state === "verified" && "border-success/40 text-success",
        state === "mismatch" && "border-line-strong text-ink",
        state === "failed" && "border-danger/50 text-danger",
        (state === "unverified" || state === "pending" || state === "syncing" || state === "local") && "border-line-strong text-ink-muted",
        className,
      )}
    >
      <Icon className="size-3.5" aria-hidden />
      {m.verification[state]}
    </span>
  );
}

/** Badge for a result id: combines its outbox state with the server's check. */
export function ResultVerification({ id, validation, signedIn, className }: { id: string; validation?: ResultValidation; signedIn: boolean; className?: string }) {
  const pending = usePendingState(id);
  const state = verificationState(validation, pending, signedIn);
  return state ? <VerificationBadge state={state} className={className} /> : null;
}

/** One-line plain explanation that verification is technical, not a judgement. */
export function VerificationNote({ state }: { state: VerificationState }) {
  const m = useMessages();
  return (
    <details className="text-sm text-ink-muted">
      <summary className="cursor-pointer select-none font-medium text-ink">{m.verification.explainTitle}</summary>
      <p className="mt-1.5 max-w-[62ch]">
        {m.verification.explainStatus[state]} {m.verification.explain}
      </p>
    </details>
  );
}
