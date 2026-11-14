"use client";

import { useState } from "react";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/field";
import { useMessages } from "@/data/hooks";
import { TRIGGERS } from "@/domain/catalog";
import type { TriggerId } from "@/domain/types";

export function DistractionDialog({
  open,
  onClose,
  onLog,
}: {
  open: boolean;
  onClose: () => void;
  onLog: (trigger: TriggerId, note: string) => void;
}) {
  const m = useMessages();
  const [note, setNote] = useState("");

  const log = (t: TriggerId) => {
    onLog(t, note);
    setNote("");
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={m.focus.distractionTitle}
      description={m.focus.distractionLead}
      closeLabel={m.common.close}
    >
      <div className="grid grid-cols-2 gap-2">
        {TRIGGERS.map((t, i) => (
          <button
            key={t.id}
            type="button"
            autoFocus={i === 0}
            onClick={() => log(t.id)}
            className="flex min-h-12 items-center gap-2.5 rounded-[12px] border border-line bg-bg px-3.5 py-2 text-left text-[0.9375rem] font-medium transition-colors duration-[var(--dur)] hover:border-reed hover:bg-reed-soft active:scale-[0.98]"
          >
            <span aria-hidden className="size-2 shrink-0 rounded-full bg-reed" />
            {m.triggers[t.id]}
          </button>
        ))}
      </div>
      <Field id="distraction-note" label={m.focus.distractionNote}>
        <Input id="distraction-note" value={note} maxLength={140} onChange={(e) => setNote(e.target.value)} />
      </Field>
    </Dialog>
  );
}
