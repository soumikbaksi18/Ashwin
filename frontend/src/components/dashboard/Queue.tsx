"use client";

import { AlertTriangle, MonitorSmartphone, Plus } from "lucide-react";
import { eyebrow } from "@/components/ui";
import { ago, lang, sexLabel } from "@/lib/languages";
import type { QueueItem, Stage } from "@/lib/types";

const STAGE: Record<Stage, { label: string; cls: string }> = {
  language: { label: "Language", cls: "bg-dasra-soft text-dasra" },
  consent: { label: "Consent", cls: "bg-dasra-soft text-dasra" },
  intake: { label: "Intake", cls: "bg-dasra-soft text-dasra" },
  ready: { label: "Ready", cls: "bg-good-soft text-good" },
  consult: { label: "In consult", cls: "bg-nasatya-soft text-nasatya" },
  done: { label: "Done", cls: "bg-surface-3 text-muted" },
};

export function Queue({
  items,
  selected,
  desk,
  onSelect,
  onNew,
}: {
  items: QueueItem[];
  selected: string | null;
  desk: string | null;
  onSelect: (id: string) => void;
  onNew: () => void;
}) {
  return (
    <aside className="flex min-h-0 flex-col rounded-[22px] bg-white/80 shadow-card backdrop-blur">
      <header className="flex items-center justify-between px-4 pb-2 pt-4">
        <p className={eyebrow}>Patient queue · {items.filter((i) => i.stage !== "done").length}</p>
        <button
          onClick={onNew}
          className="press flex h-9 items-center gap-1.5 rounded-full bg-ink px-3 text-[13px] font-semibold text-white"
        >
          <Plus className="size-4" /> New patient
        </button>
      </header>
      <ul className="scroll-thin min-h-0 flex-1 space-y-2 overflow-y-auto px-3 pb-3">
        {items.map((q) => {
          const on = q.id === selected;
          const st = STAGE[q.stage];
          return (
            <li key={q.id}>
              <button
                onClick={() => onSelect(q.id)}
                className={`press w-full rounded-2xl p-3 text-left transition ${
                  on ? "bg-ink text-white shadow-pop" : "bg-surface shadow-[inset_0_0_0_1px_var(--line)] hover:bg-surface-2"
                } ${q.priority && !on ? "shadow-[inset_0_0_0_1.5px_var(--bad)]" : ""} ${q.stage === "done" ? "opacity-60" : ""}`}
              >
                <div className="flex items-center gap-2">
                  <span className={`text-xs font-semibold tabular-nums ${on ? "text-white/60" : "text-subtle"}`}>#{q.token}</span>
                  <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">{q.patient.name}</span>
                  {q.id === desk && (
                    <span title="At the desk device" className={on ? "text-white" : "text-dasra"}>
                      <MonitorSmartphone className="size-4" />
                    </span>
                  )}
                </div>
                <div className={`mt-0.5 flex items-center gap-1.5 text-xs ${on ? "text-white/70" : "text-muted"}`}>
                  <span>
                    {q.patient.age ?? "?"}
                    {sexLabel(q.patient.sex)}
                  </span>
                  <span>·</span>
                  <span>{q.patient_lang ? lang(q.patient_lang).native : "detecting…"}</span>
                  <span>·</span>
                  <span>{ago(q.created_at)}</span>
                </div>
                {q.chief_complaint && (
                  <p className={`mt-1.5 line-clamp-1 text-[13px] ${on ? "text-white/90" : "text-foreground"}`}>
                    {q.chief_complaint}
                  </p>
                )}
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  {q.priority && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-bad px-2 py-0.5 text-[11px] font-semibold text-white">
                      <AlertTriangle className="size-3" /> {q.red_flags[0]}
                      {q.red_flags.length > 1 && ` +${q.red_flags.length - 1}`}
                    </span>
                  )}
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${st.cls}`}>
                    {st.label}
                    {q.stage === "intake" && ` ${q.intake_done}/${q.intake_total}`}
                  </span>
                  {q.rx_status === "confirmed" && (
                    <span className="rounded-full bg-good-soft px-2 py-0.5 text-[11px] font-semibold text-good">Rx given</span>
                  )}
                </div>
              </button>
            </li>
          );
        })}
        {!items.length && <li className="px-2 py-8 text-center text-sm text-muted">No patients yet.</li>}
      </ul>
    </aside>
  );
}
