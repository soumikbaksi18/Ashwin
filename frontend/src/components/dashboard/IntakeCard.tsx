"use client";

import { AlertTriangle, ArrowRight, Check, Loader2, Quote, RotateCcw } from "lucide-react";
import { useState } from "react";
import { eyebrow } from "@/components/ui";
import { lang, sexLabel } from "@/lib/languages";
import type { FieldKey, IntakeField, SessionState } from "@/lib/types";

const UNCLEAR = "Unclear – please ask directly";

function StatusChip({ f, current }: { f: IntakeField; current: boolean }) {
  if (f.status === "confirmed")
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-good-soft px-2 py-0.5 text-[11px] font-semibold text-good">
        <Check className="size-3" /> Confirmed
      </span>
    );
  if (f.status === "unclear")
    return <span className="rounded-full bg-warn-soft px-2 py-0.5 text-[11px] font-semibold text-warn">Ask directly</span>;
  if (current)
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-dasra-soft px-2 py-0.5 text-[11px] font-semibold text-dasra">
        <Loader2 className="size-3 animate-spin" /> Asking now
      </span>
    );
  if (f.status === "skipped")
    return <span className="rounded-full bg-surface-3 px-2 py-0.5 text-[11px] font-semibold text-muted">Skipped</span>;
  return <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-semibold text-subtle">Waiting</span>;
}

export function RedFlagBanner({ session }: { session: SessionState }) {
  if (!session.red_flags.length) return null;
  return (
    <div className="flag-banner flex items-start gap-3 rounded-2xl bg-bad px-4 py-3 text-white" role="alert">
      <AlertTriangle className="mt-0.5 size-5 shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-semibold">
          Red flag{session.red_flags.length > 1 ? "s" : ""}: {session.red_flags.map((f) => f.label).join(" · ")}
        </p>
        <p className="mt-0.5 line-clamp-2 text-[13px] text-white/85">
          Heard: {session.red_flags.map((f) => f.evidence).join("; ")}. Patient moved to the top of the queue.
        </p>
      </div>
    </div>
  );
}

export function IntakeCard({
  session,
  onAskAgain,
}: {
  session: SessionState;
  onAskAgain: (field: FieldKey) => Promise<void>;
}) {
  const [asking, setAsking] = useState<FieldKey | null>(null);
  const p = session.patient;
  const L = lang(session.patient_lang);
  const s = session.summary;
  const inIntake = ["language", "consent", "intake"].includes(session.stage);

  const ask = async (k: FieldKey) => {
    setAsking(k);
    try {
      await onAskAgain(k);
    } finally {
      setAsking(null);
    }
  };

  return (
    <section className="rounded-[22px] bg-white/85 p-5 shadow-card backdrop-blur">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className="text-[22px] font-semibold tracking-[-0.015em] text-ink">{p.name}</h2>
        <span className="text-sm text-muted">
          {p.age ?? "?"}
          {sexLabel(p.sex)} · speaks {session.patient_lang ? `${L.name} (${L.native})` : "— detecting"} · token #{session.token}
        </span>
      </div>

      <div className="mt-3 rounded-2xl bg-surface-2 p-4">
        <p className={eyebrow}>History of present illness</p>
        {s ? (
          <p className="mt-1.5 text-[15px] leading-relaxed text-ink">{s.hpi}</p>
        ) : (
          <p className="mt-1.5 flex items-center gap-2 text-[15px] text-muted">
            {inIntake && <Loader2 className="size-4 animate-spin" />}
            {inIntake
              ? `Intake in progress · ${session.intake_done} of ${session.intake_total} answered. The note builds as the patient confirms each answer.`
              : "No intake recorded."}
          </p>
        )}
      </div>

      <table className="mt-4 w-full border-separate border-spacing-y-1 text-left">
        <tbody>
          {session.intake.map((f) => {
            const current = session.current_field === f.key && session.stage === "intake";
            return (
              <tr key={f.key} className="align-top">
                <th className="w-[170px] py-2 pr-3 text-[13px] font-medium text-muted">{f.label}</th>
                <td className="py-2 pr-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`text-[15px] ${
                        f.value === UNCLEAR ? "font-semibold text-warn" : f.value ? "font-medium text-ink" : "text-subtle"
                      }`}
                    >
                      {f.value || "—"}
                    </span>
                    <StatusChip f={f} current={current} />
                  </div>
                  {f.quote && f.status !== "unclear" && (
                    <p className="mt-1 text-[13px] text-muted">“{f.quote}”</p>
                  )}
                  {f.terms.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {f.terms.map((t) => (
                        <span
                          key={t.clinical}
                          className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2 py-0.5 text-[12px] text-ink"
                          title="Colloquial phrase → clinical term"
                        >
                          <span className="italic">{t.said}</span>
                          <ArrowRight className="size-3 text-accent" />
                          <span className="font-medium">{t.clinical}</span>
                        </span>
                      ))}
                    </div>
                  )}
                </td>
                <td className="w-[110px] py-1.5 text-right">
                  {(f.status === "confirmed" || f.status === "unclear" || f.status === "skipped") && (
                    <button
                      onClick={() => void ask(f.key)}
                      disabled={asking !== null}
                      className="press inline-flex h-8 items-center gap-1 rounded-full bg-surface px-3 text-[12px] font-semibold text-ink shadow-[inset_0_0_0_1px_var(--line-strong)] disabled:opacity-40"
                      title="Make the device ask this again"
                    >
                      {asking === f.key ? <Loader2 className="size-3.5 animate-spin" /> : <RotateCcw className="size-3.5" />}
                      Ask again
                    </button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {session.quotes.length > 0 && (
        <div className="mt-3 rounded-2xl bg-dasra-soft/60 p-4">
          <p className={`${eyebrow} flex items-center gap-1.5`}>
            <Quote className="size-3.5" /> In the patient&apos;s own words
          </p>
          <ul className="mt-1.5 space-y-1">
            {session.quotes.map((q, i) => (
              <li key={i} className="text-[15px] text-ink">
                “{q}”
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="mt-3 text-[11px] text-subtle">
        Built only from answers the patient confirmed by voice. Ashwin interprets and takes notes; it does not diagnose.
      </p>
    </section>
  );
}
