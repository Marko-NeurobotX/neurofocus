"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { useActiveFocus, useMessages } from "@/data/hooks";
import { cn } from "@/lib/utils";
import { ActiveFocusPill } from "./active-focus-pill";
import { Logo } from "./logo";
import { NAV_ITEMS, SETTINGS_ITEM, isActive } from "./nav-items";

export function AppShell({ children }: { children: ReactNode }) {
  const m = useMessages();
  const pathname = usePathname();
  const SettingsIcon = SETTINGS_ITEM.icon;
  const activeFocus = useActiveFocus();

  // While a focus session is open, the screen drops all navigation: nothing to tap but the task.
  if (pathname === "/focus" && activeFocus) {
    return (
      <div className="flex min-h-dvh flex-col bg-bg">
        <header className="flex h-16 items-center px-4 md:px-8">
          <Link href="/dashboard" className="rounded-md opacity-70 transition-opacity hover:opacity-100" aria-label={m.nav.dashboard}>
            <Logo />
          </Link>
        </header>
        <main id="main" className="flex flex-1 flex-col px-4 pb-10 md:px-8">
          <div className="mx-auto w-full max-w-[960px]">{children}</div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[248px_1fr]">
      {/* Desktop rail */}
      <aside className="sticky top-0 hidden h-dvh flex-col justify-between border-r border-line bg-surface px-5 py-7 lg:flex">
        <div className="flex flex-col gap-10">
          <Link href="/dashboard" className="w-fit rounded-md px-2">
            <Logo />
          </Link>
          <nav aria-label={m.nav.primary}>
            <ul className="flex flex-col gap-0.5">
              {NAV_ITEMS.map((item) => {
                const active = isActive(pathname, item.href);
                const Icon = item.icon;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex h-11 items-center gap-3 rounded-[12px] px-3 text-[0.9375rem] font-medium transition-colors duration-[var(--dur)]",
                        active ? "bg-accent-soft font-semibold text-ink" : "text-ink-muted hover:bg-surface-2 hover:text-ink",
                      )}
                    >
                      <Icon className={cn("size-[1.15rem]", active && "text-accent")} strokeWidth={1.75} aria-hidden />
                      {item.long(m)}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        </div>
        <div className="flex flex-col gap-4">
          <ActiveFocusPill className="w-fit" />
          <Link
            href={SETTINGS_ITEM.href}
            aria-current={isActive(pathname, SETTINGS_ITEM.href) ? "page" : undefined}
            className={cn(
              "flex h-11 items-center gap-3 rounded-[12px] px-3 text-[0.9375rem] font-medium transition-colors duration-[var(--dur)]",
              isActive(pathname, SETTINGS_ITEM.href)
                ? "bg-accent-soft font-semibold text-ink"
                : "text-ink-muted hover:bg-surface-2 hover:text-ink",
            )}
          >
            <SettingsIcon className="size-[1.15rem]" strokeWidth={1.75} aria-hidden />
            {m.nav.settings}
          </Link>
        </div>
      </aside>

      {/* Mobile / tablet top bar */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-surface/95 px-4 backdrop-blur-md md:px-8 lg:hidden">
        <Link href="/dashboard" className="rounded-md">
          <Logo />
        </Link>
        <div className="flex items-center gap-1">
          <ActiveFocusPill />
          <Link
            href={SETTINGS_ITEM.href}
            aria-label={m.nav.settings}
            aria-current={isActive(pathname, SETTINGS_ITEM.href) ? "page" : undefined}
            className={cn(
              "inline-flex size-11 items-center justify-center rounded-full hover:bg-surface-2",
              isActive(pathname, SETTINGS_ITEM.href) ? "text-accent" : "text-ink-muted",
            )}
          >
            <SettingsIcon className="size-5" strokeWidth={1.75} aria-hidden />
          </Link>
        </div>
      </header>

      <main id="main" className="min-w-0 px-4 pb-28 pt-6 md:px-8 md:pt-10 lg:px-14 lg:pb-16 lg:pt-14">
        <div className="mx-auto w-full max-w-[1080px]">{children}</div>
      </main>

      {/* Mobile / tablet bottom bar */}
      <nav
        aria-label={m.nav.primary}
        className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 backdrop-blur-md pb-safe lg:hidden"
      >
        <ul className="mx-auto grid max-w-xl grid-cols-5">
          {NAV_ITEMS.map((item) => {
            const active = isActive(pathname, item.href);
            const Icon = item.icon;
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex h-16 flex-col items-center justify-center gap-1 text-[0.6875rem] font-medium",
                    active ? "text-ink" : "text-ink-muted",
                  )}
                >
                  <span
                    className={cn(
                      "flex h-7 w-12 items-center justify-center rounded-full transition-colors duration-[var(--dur)]",
                      active && "bg-accent-soft text-accent-hover dark:text-accent",
                    )}
                  >
                    <Icon className="size-5" strokeWidth={1.75} aria-hidden />
                  </span>
                  {item.short(m)}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
