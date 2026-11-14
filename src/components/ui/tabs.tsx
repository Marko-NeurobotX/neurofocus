"use client";

import { useId, useRef, type KeyboardEvent, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Accessible tabs (WAI-ARIA tablist with arrow-key navigation). Panels stay mounted only when selected. */
export function Tabs<T extends string>({
  label,
  value,
  onChange,
  tabs,
  children,
  className,
}: {
  label: string;
  value: T;
  onChange: (v: T) => void;
  tabs: { value: T; label: string }[];
  children: ReactNode;
  className?: string;
}) {
  const id = useId();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKey = (e: KeyboardEvent) => {
    const dir = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!dir) return;
    e.preventDefault();
    const i = tabs.findIndex((t) => t.value === value);
    const next = (i + dir + tabs.length) % tabs.length;
    onChange(tabs[next].value);
    refs.current[next]?.focus();
  };
  return (
    <div className={cn("flex flex-col gap-5", className)}>
      <div role="tablist" aria-label={label} onKeyDown={onKey} className="flex gap-1 border-b border-line">
        {tabs.map((t, i) => {
          const on = t.value === value;
          return (
            <button
              key={t.value}
              ref={(el) => {
                refs.current[i] = el;
              }}
              type="button"
              role="tab"
              id={`${id}-${t.value}`}
              aria-selected={on}
              aria-controls={`${id}-panel`}
              tabIndex={on ? 0 : -1}
              onClick={() => onChange(t.value)}
              className={cn(
                "-mb-px h-11 border-b-2 px-3.5 text-[0.9375rem] font-semibold transition-colors duration-[var(--dur)]",
                on ? "border-accent text-ink" : "border-transparent text-ink-muted hover:text-ink",
              )}
            >
              {t.label}
            </button>
          );
        })}
      </div>
      <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-${value}`}>
        {children}
      </div>
    </div>
  );
}
