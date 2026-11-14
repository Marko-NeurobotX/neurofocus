"use client";

import { useId, useRef, type KeyboardEvent } from "react";
import { cn } from "@/lib/utils";

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  disabled?: boolean;
  hint?: string;
}

/** Accessible single-choice control (radiogroup with roving focus). */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  className,
  size = "md",
  hideLabel,
}: {
  label: string;
  value: T;
  options: SegmentedOption<T>[];
  onChange: (value: T) => void;
  className?: string;
  size?: "sm" | "md";
  hideLabel?: boolean;
}) {
  const id = useId();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const enabled = options.filter((o) => !o.disabled);
  // With nothing selected, the first enabled option still has to be reachable by Tab.
  const tabStop = options.some((o) => o.value === value) ? value : enabled[0]?.value;

  const onKeyDown = (e: KeyboardEvent) => {
    const dir = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!dir) return;
    e.preventDefault();
    const idx = enabled.findIndex((o) => o.value === value);
    const next = enabled[idx === -1 ? 0 : (idx + dir + enabled.length) % enabled.length];
    onChange(next.value);
    refs.current[options.indexOf(next)]?.focus();
  };

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <span id={id} className={cn("text-sm font-medium text-ink", hideLabel && "sr-only")}>
        {label}
      </span>
      <div
        role="radiogroup"
        aria-labelledby={id}
        onKeyDown={onKeyDown}
        className="inline-flex w-full flex-wrap gap-1 rounded-[14px] bg-surface-2 p-1 sm:w-auto sm:self-start"
      >
        {options.map((o, i) => {
          const checked = o.value === value;
          return (
            <button
              key={o.value}
              ref={(el) => {
                refs.current[i] = el;
              }}
              type="button"
              role="radio"
              aria-checked={checked}
              disabled={o.disabled}
              tabIndex={o.value === tabStop ? 0 : -1}
              title={o.hint}
              onClick={() => onChange(o.value)}
              className={cn(
                "flex-1 whitespace-nowrap rounded-[10px] px-2.5 font-medium sm:px-3.5 transition-[background-color,color,box-shadow] duration-[var(--dur)] sm:flex-none",
                size === "sm" ? "h-8 text-sm" : "h-10 text-[0.9375rem]",
                checked ? "bg-surface text-ink shadow-lift" : "text-ink-muted hover:text-ink",
                o.disabled && "opacity-50",
              )}
            >
              {o.label}
              {o.hint ? <span className="ml-1.5 text-xs font-normal text-ink-muted">{o.hint}</span> : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}
