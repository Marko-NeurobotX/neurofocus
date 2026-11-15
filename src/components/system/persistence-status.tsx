"use client";

import { AlertTriangle, Download, X } from "lucide-react";
import Link from "next/link";
import { useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { activeFocusStore } from "@/data/active-focus";
import { useActions, useAppState, useMessages } from "@/data/hooks";
import { downloadText } from "@/lib/download";

/**
 * Global, polite announcement of persistence problems. Shown on every screen:
 * unreadable data (blocks writes until resolved), blocked storage, and the
 * latest failed write. Nothing here deletes data without an explicit choice.
 */
export function PersistenceStatus() {
  const m = useMessages();
  const p = m.persistence;
  const state = useAppState();
  const actions = useActions();
  const focusError = useSyncExternalStore(activeFocusStore.subscribe, activeFocusStore.getError, () => null);

  if (state.status === "corrupt") {
    return (
      <Region>
        <div className="flex flex-col gap-3">
          <p className="flex items-start gap-2 font-semibold">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden />
            {p.corruptTitle}
          </p>
          <p className="text-sm text-ink-muted">{p.corruptBody}</p>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => downloadText(`neurofocus-osteceni-podaci-${new Date().toISOString().slice(0, 10)}.json`, actions.corruptRaw() ?? "", "application/json")}
            >
              <Download aria-hidden />
              {p.corruptDownload}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                if (window.confirm(p.corruptFreshConfirm)) void actions.startFresh();
              }}
            >
              {p.corruptFresh}
            </Button>
          </div>
          <p className="text-xs text-ink-muted">{p.corruptFreshHelp}</p>
        </div>
      </Region>
    );
  }

  const error = state.lastWriteError ?? (state.loadError?.code === "storage-unavailable" ? state.loadError : null);
  if (!error && !focusError) return null;
  const shown = error ?? focusError!;
  return (
    <Region>
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden />
        <div className="flex flex-1 flex-col gap-2">
          <p className="text-sm font-medium">{error ? p.errors[shown.code] : p.focusTimerNotSaved}</p>
          {shown.code === "quota" ? <p className="text-sm text-ink-muted">{p.quotaHelp}</p> : null}
          {error?.notQueued ? <p className="text-sm text-ink-muted">{p.notQueuedHelp}</p> : null}
          <div className="flex flex-wrap gap-2">
            {shown.code === "quota" ? (
              <Link href="/settings" className="text-sm font-medium text-ink underline underline-offset-4">
                {p.toSettings}
              </Link>
            ) : null}
          </div>
        </div>
        {state.lastWriteError ? (
          <button type="button" aria-label={p.dismiss} onClick={actions.dismissWriteError} className="-m-1 rounded-full p-1 text-ink-muted hover:text-ink">
            <X className="size-4" aria-hidden />
          </button>
        ) : null}
      </div>
    </Region>
  );
}

function Region({ children }: { children: React.ReactNode }) {
  return (
    <div
      role="alert"
      className="fixed inset-x-3 top-3 z-50 mx-auto max-w-lg rounded-[var(--radius-lg)] border border-danger/40 bg-surface p-4 text-ink shadow-lift md:inset-x-auto md:right-6 md:top-6"
    >
      {children}
    </div>
  );
}
