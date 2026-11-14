"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useActiveFocus, useMessages, useNow } from "@/data/hooks";
import { formatClock } from "@/lib/dates";
import { isPaused, remainingMs } from "@/lib/focus/timer";
import { cn } from "@/lib/utils";

/** Follows the user around the app while a focus session runs. */
export function ActiveFocusPill({ className }: { className?: string }) {
  const m = useMessages();
  const active = useActiveFocus();
  const pathname = usePathname();
  const paused = active ? isPaused(active) : true;
  const now = useNow(1000, !!active && !paused);
  if (!active || pathname === "/focus") return null;
  const label = paused ? m.nav.pausedSession : m.nav.activeSession;
  const time = formatClock(remainingMs(active, now) / 1000);
  return (
    <Link
      href="/focus"
      className={cn(
        "inline-flex h-9 items-center gap-2 rounded-full border border-line bg-surface px-3.5 text-sm font-medium text-ink shadow-lift hover:border-line-strong",
        className,
      )}
    >
      <span aria-hidden className={cn("size-2 rounded-full", paused ? "bg-ink-muted" : "bg-accent")} />
      <span>{label}</span>
      <span className="tnum text-ink-muted">{time}</span>
    </Link>
  );
}
