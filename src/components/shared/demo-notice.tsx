"use client";

import { Info } from "lucide-react";
import { useActions, useAppState, useMessages } from "@/data/hooks";
import { cn } from "@/lib/utils";

/** Explains demo data where it appears and lets the user hide it in place. */
export function DemoNotice({ className }: { className?: string }) {
  const m = useMessages();
  const { ready, data } = useAppState();
  const actions = useActions();
  if (!ready) return null;
  const on = data.preferences.showDemoData;
  return (
    <div
      className={cn(
        "flex flex-col items-start gap-1.5 rounded-[14px] border border-dashed border-line-strong px-4 py-3 text-sm text-ink-muted",
        className,
      )}
    >
      <p className="flex gap-2.5">
        <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
        {on ? m.demoNotice.body : m.demoNotice.hiddenBody}
      </p>
      <button
        type="button"
        onClick={() => actions.updatePreferences({ showDemoData: !on })}
        className="-ml-0.5 h-8 rounded-full pl-6 font-medium text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink"
      >
        {on ? m.demoNotice.hide : m.demoNotice.show}
      </button>
    </div>
  );
}
