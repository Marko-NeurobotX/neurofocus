"use client";

import { useId } from "react";
import { cn } from "@/lib/utils";

export function Switch({
  label,
  description,
  checked,
  onChange,
  className,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  className?: string;
}) {
  const id = useId();
  return (
    <div className={cn("flex items-start justify-between gap-6", className)}>
      <div className="flex flex-col gap-1">
        <label htmlFor={id} className="text-[0.9375rem] font-medium text-ink">
          {label}
        </label>
        {description ? (
          <p id={`${id}-d`} className="max-w-[56ch] text-sm text-ink-muted">
            {description}
          </p>
        ) : null}
      </div>
      {/* 44 px hit area around a 28 px track. */}
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-describedby={description ? `${id}-d` : undefined}
        onClick={() => onChange(!checked)}
        className="-my-2 -mr-1 inline-flex h-11 w-14 shrink-0 items-center justify-center rounded-full"
      >
        <span
          aria-hidden
          className={cn(
            "relative inline-flex h-7 w-12 items-center rounded-full border transition-colors duration-[var(--dur)]",
            checked ? "border-accent bg-accent" : "border-line-strong bg-surface-2",
          )}
        >
          <span
            className={cn(
              "inline-block size-5 rounded-full bg-surface shadow-sm transition-transform duration-[var(--dur)] ease-[var(--ease-out)]",
              checked ? "translate-x-[22px]" : "translate-x-[3px]",
            )}
          />
        </span>
      </button>
    </div>
  );
}
