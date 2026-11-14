import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Marks a record as demo data. Pattern + text, never colour alone. */
export function DemoTag({ label, className }: { label: string; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-5 items-center gap-1 rounded-full border border-dashed border-line-strong px-2 text-[0.6875rem] font-medium text-ink-muted",
        className,
      )}
    >
      {label}
    </span>
  );
}

export function PageHeader({
  title,
  lead,
  actions,
  className,
}: {
  title: string;
  lead?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <header className={cn("flex flex-col gap-4 md:flex-row md:items-end md:justify-between", className)}>
      <div className="flex max-w-[62ch] flex-col gap-2.5">
        <h1 className="text-[1.75rem] font-semibold leading-tight md:text-[2.25rem]">{title}</h1>
        {lead ? <p className="text-[1.0625rem] leading-relaxed text-ink-muted">{lead}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
    </header>
  );
}

export function SectionTitle({ children, aside, id }: { children: ReactNode; aside?: ReactNode; id?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <h2 id={id} className="text-lg font-semibold">
        {children}
      </h2>
      {aside}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn("animate-pulse rounded-md bg-surface-2", className)} />;
}

export function Metric({
  value,
  label,
  className,
}: {
  value: ReactNode;
  label: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-1", className)}>
      <span className="tnum text-[1.75rem] font-semibold leading-none tracking-tight">{value}</span>
      <span className="text-sm text-ink-muted">{label}</span>
    </div>
  );
}
