"use client";

import { Loader2, Moon, Printer, Sun, Sunrise, Sunset, Utensils } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { use, useEffect, useState } from "react";
import { Mark } from "@/components/TopBar";
import { btnPrimary } from "@/components/ui";
import { api } from "@/lib/api";
import { lang, sexLabel } from "@/lib/languages";
import type { RxItem, SessionState } from "@/lib/types";
import { useOrigin } from "@/lib/useQueryParam";

const SLOTS: { key: RxItem["slots"][number]; Icon: typeof Sun; label: string }[] = [
  { key: "morning", Icon: Sunrise, label: "Morning" },
  { key: "afternoon", Icon: Sun, label: "Afternoon" },
  { key: "evening", Icon: Sunset, label: "Evening" },
  { key: "night", Icon: Moon, label: "Night" },
];

/** Plate with an arrow: before food (arrow points at the plate) / after food (arrow leaves it). */
function FoodIcon({ food }: { food: string }) {
  if (!food) return null;
  const before = /before|empty/i.test(food);
  return (
    <span className="inline-flex items-center gap-1 rounded-md border border-black/70 px-1.5 py-0.5 text-[11px] font-semibold">
      {before ? "→" : ""}
      <Utensils className="size-3.5" aria-hidden />
      {!before ? "→" : ""}
      <span className="sr-only">{food}</span>
    </span>
  );
}

/**
 * The take-home slip, in the patient's script, sized for a 58 mm thermal printer.
 * Icons carry the timing (sun / moon) and food (plate), digits carry the numbers,
 * and the QR code replays the spoken instructions on any phone.
 */
export function SlipView({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [s, setS] = useState<SessionState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const origin = useOrigin();

  useEffect(() => {
    api
      .session(id)
      .then(setS)
      .catch((e) => setError(String(e)));
  }, [id]);

  if (error) return <p className="p-8 text-center text-bad">{error}</p>;
  if (!s)
    return (
      <div className="grid min-h-dvh place-items-center text-muted">
        <Loader2 className="size-6 animate-spin" />
      </div>
    );

  const L = lang(s.patient_lang);
  const rx = s.rx;
  const date = new Date((rx.confirmed_at ?? s.updated_at) * 1000).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  return (
    <div className="min-h-dvh bg-surface-2 py-8">
      <div className="no-print mx-auto mb-4 flex w-[300px] items-center justify-between">
        <p className="text-sm text-muted">58 mm thermal slip</p>
        <button onClick={() => window.print()} className={`${btnPrimary} h-10 px-4 text-sm`}>
          <Printer className="size-4" /> Print
        </button>
      </div>

      <article className="slip mx-auto w-[300px] rounded-xl bg-white p-4 text-black shadow-card">
        <header className="flex items-center gap-2 border-b border-dashed border-black/40 pb-2">
          <Mark className="size-7" />
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-bold leading-tight">Ashwin</p>
            <p className="text-[11px] leading-tight">{date}</p>
          </div>
          <p className="text-right text-[11px] leading-tight">
            #{s.token}
            <br />
            {s.patient.name}, {s.patient.age ?? ""}
            {sexLabel(s.patient.sex)}
          </p>
        </header>

        {rx.status !== "confirmed" ? (
          <p className="py-6 text-center text-sm">The doctor has not confirmed a prescription yet.</p>
        ) : (
          <>
            <ol className="divide-y divide-dashed divide-black/30">
              {rx.items.map((it, n) => (
                <li key={n} className="py-2.5">
                  <p className="text-[16px] font-bold leading-tight">
                    {n + 1}. {it.drug} <span className="tabular-nums">{it.dose}</span>
                  </p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    {SLOTS.map(({ key, Icon, label }) => {
                      const on = it.slots.includes(key);
                      return (
                        <span
                          key={key}
                          title={label}
                          className={`grid size-7 place-items-center rounded-md border ${on ? "border-black bg-black text-white" : "border-black/25 text-black/25"}`}
                        >
                          <Icon className="size-4" aria-label={on ? label : undefined} aria-hidden={!on} />
                        </span>
                      );
                    })}
                    <FoodIcon food={it.food} />
                    <span className="ml-auto text-[14px] font-bold tabular-nums">{it.duration}</span>
                  </div>
                  <p className="mt-1.5 text-[14px] leading-snug">{it.text}</p>
                </li>
              ))}
            </ol>
            {rx.advice_text.length > 0 && (
              <ul className="space-y-1 border-t border-dashed border-black/40 pt-2 text-[13px] leading-snug">
                {rx.advice_text.map((a, n) => (
                  <li key={n}>• {a}</li>
                ))}
              </ul>
            )}
            <footer className="mt-3 flex items-center gap-3 border-t border-dashed border-black/40 pt-3">
              {origin && <QRCodeSVG value={`${origin}/listen/${s.id}`} size={88} level="M" marginSize={0} />}
              <p className="text-[12px] leading-snug">
                <span className="font-semibold">{L.native}</span>
                <br />
                Scan to hear your medicines again.
              </p>
            </footer>
          </>
        )}
      </article>
    </div>
  );
}
