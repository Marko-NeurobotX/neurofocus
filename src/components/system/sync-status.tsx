"use client";

import { CloudOff, Download, KeyRound, RefreshCw } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Button } from "@/components/ui/button";
import { auth } from "@/data/auth";
import { useAuth, useMessages, useSyncState } from "@/data/hooks";
import { downloadText } from "@/lib/download";

/**
 * Connection and synchronisation status of the signed-in account, on every
 * screen. States, in order of priority:
 * - offline: the server cannot be reached; new records are kept on this device;
 * - expired: the session ended; sign in again (same account) to continue sending;
 * - failed: the server refused some records; export or discard them;
 * - pending / syncing: records on their way to the account.
 * Guests never see this; their data lives in this browser only.
 */
export function SyncStatus() {
  const m = useMessages();
  const s = m.sync;
  const { status, email } = useAuth();
  const sync = useSyncState();
  const pathname = usePathname();
  const pending = sync?.pending ?? 0;
  const failed = sync?.failed ?? 0;

  if (status !== "offline" && status !== "expired" && pending === 0 && failed === 0) return null;
  if (status === "checking" || status === "anonymous" || status === "unavailable") return null;
  // The account page shows the same information inline, next to the sign-in form.
  if (pathname === "/account") return null;

  const pendingLine = pending > 0 ? <p className="text-sm font-medium">{s.pending(pending)}</p> : null;
  const exportFailed = () => {
    const handle = auth.currentSync();
    if (!handle) return;
    downloadText(`neurofocus-neposlati-zapisi-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(handle.failedPayloads(), null, 2), "application/json");
  };
  const discardFailed = () => {
    if (window.confirm(s.discardConfirm)) void auth.currentSync()?.discardFailed();
  };

  return (
    <div
      role="status"
      aria-live="polite"
      data-connection={status}
      className="fixed inset-x-3 bottom-3 z-40 mx-auto flex max-w-lg flex-col gap-3 rounded-[var(--radius-lg)] border border-line-strong bg-surface p-4 text-ink shadow-lift md:inset-x-auto md:bottom-6 md:right-6"
    >
      {status === "offline" ? (
        <div className="flex items-start gap-3">
          <CloudOff className="mt-0.5 size-4 shrink-0 text-ink-muted" aria-hidden />
          <div className="flex flex-1 flex-col gap-1.5">
            <p className="font-semibold">{s.offlineTitle}</p>
            <p className="text-sm text-ink-muted">{s.offlineBody(email)}</p>
            {sync?.storage === "unavailable" ? <p className="text-sm text-danger">{s.offlineNoStorage}</p> : null}
            {pendingLine}
            <Button size="sm" variant="secondary" className="mt-1 w-fit" onClick={() => void auth.recheck()}>
              <RefreshCw aria-hidden />
              {s.retryNow}
            </Button>
          </div>
        </div>
      ) : status === "expired" ? (
        <div className="flex items-start gap-3">
          <KeyRound className="mt-0.5 size-4 shrink-0 text-ink-muted" aria-hidden />
          <div className="flex flex-1 flex-col gap-1.5">
            <p className="font-semibold">{s.expiredTitle}</p>
            <p className="text-sm text-ink-muted">{s.expiredBody}</p>
            {pendingLine}
            <Link href="/account" className="mt-1 inline-flex h-9 w-fit items-center rounded-full bg-accent px-3.5 text-sm font-medium text-accent-ink hover:bg-accent-hover">
              {s.signInAgain}
            </Link>
          </div>
        </div>
      ) : pending > 0 ? (
        <div className="flex items-center gap-3">
          <RefreshCw className={`size-4 shrink-0 text-ink-muted ${sync?.syncing ? "animate-spin" : ""}`} aria-hidden />
          <p className="flex-1 text-sm font-medium">{sync?.syncing ? s.syncing(pending) : s.pending(pending)}</p>
          {!sync?.syncing ? (
            <Button size="sm" variant="ghost" onClick={() => void auth.currentSync()?.flushNow()}>
              {s.retryNow}
            </Button>
          ) : null}
        </div>
      ) : null}

      {failed > 0 ? (
        <div className="flex flex-col gap-1.5 border-t border-line pt-3 first:border-t-0 first:pt-0">
          <p className="text-sm font-semibold text-danger">{s.failedTitle(failed)}</p>
          <p className="text-sm text-ink-muted">{s.failedBody}</p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" onClick={exportFailed}>
              <Download aria-hidden />
              {s.download}
            </Button>
            <Button size="sm" variant="ghost" onClick={discardFailed}>
              {s.discard}
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
