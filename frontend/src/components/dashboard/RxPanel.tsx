"use client";

import { Check, FileText, Loader2, Mic, Plus, Printer, Square, Trash2, Volume2, Wand2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { btnPrimary, btnSecondary, eyebrow } from "@/components/ui";
import { api } from "@/lib/api";
import { Recorder } from "@/lib/audio";
import { lang } from "@/lib/languages";
import type { RxItem, SessionState } from "@/lib/types";

const FREQUENCIES = ["Once daily", "Twice daily", "Three times a day", "Four times a day", "Once at night", "Only when needed"];
const FOODS = ["Before food", "Before breakfast", "After food", "With food", "Empty stomach"];
const REQUIRED: (keyof RxItem)[] = ["drug", "dose", "frequency", "duration"];
const SLOTS_FOR: Record<string, RxItem["slots"]> = {
  "Once daily": ["morning"],
  "Twice daily": ["morning", "night"],
  "Three times a day": ["morning", "afternoon", "night"],
  "Four times a day": ["morning", "afternoon", "evening", "night"],
  "Once at night": ["night"],
  "Only when needed": [],
};
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));
const blank = (): RxItem => ({ drug: "", dose: "", frequency: "", duration: "", food: "", slots: [], text: "", missing: [] });

/** Dictate → check the table → Confirm. Ashwin then reads it slowly, twice, in the patient's language. */
export function RxPanel({
  session,
  onUpdated,
  onReplay,
  onError,
}: {
  session: SessionState;
  onUpdated: (s: SessionState) => void;
  onReplay: (messageId: number, lang: string) => void;
  onError: (msg: string) => void;
}) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState<"parse" | "confirm" | null>(null);
  const [recording, setRecording] = useState(false);
  const recRef = useRef<Recorder | null>(null);
  const rx = session.rx;

  const parse = async (input: { text?: string; audio?: Blob }) => {
    setBusy("parse");
    try {
      onUpdated(input.audio ? await api.rxAudio(session.id, input.audio) : await api.rxText(session.id, input.text!));
      setText("");
    } catch (e) {
      onError(errMsg(e));
    } finally {
      setBusy(null);
    }
  };

  const toggleMic = async () => {
    if (recording) {
      const rec = recRef.current;
      recRef.current = null;
      setRecording(false);
      const blob = await rec?.stop();
      if (blob) await parse({ audio: blob });
      return;
    }
    const rec = new Recorder({
      silenceMs: 2200,
      maxMs: 60_000,
      onAutoStop: () => void toggleMicRef.current(),
    });
    recRef.current = rec;
    try {
      await rec.start();
      setRecording(true);
    } catch (e) {
      recRef.current = null;
      onError(`Microphone: ${errMsg(e)}`);
    }
  };
  const toggleMicRef = useRef(toggleMic);
  useEffect(() => {
    toggleMicRef.current = toggleMic;
  });

  return (
    <section className="rounded-[22px] bg-white/85 p-5 shadow-card backdrop-blur">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className={eyebrow}>Prescription</p>
          <p className="mt-0.5 text-sm text-muted">
            Dictate in English or Hinglish. Missing doses, frequencies or durations are left blank. Ashwin never fills them in.
          </p>
        </div>
        {rx.status === "confirmed" && (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-good-soft px-3 py-1 text-xs font-semibold text-good">
            <Check className="size-3.5" /> Read to patient
          </span>
        )}
      </div>

      <form
        className="mt-3 flex items-start gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim()) void parse({ text: text.trim() });
        }}
      >
        <button
          type="button"
          onClick={() => void toggleMic()}
          disabled={busy !== null}
          className={`press grid size-12 shrink-0 place-items-center rounded-full text-white ${recording ? "bg-bad" : "bg-nasatya"}`}
          aria-label={recording ? "Stop dictation" : "Dictate prescription"}
          title={recording ? "Stop" : "Dictate"}
        >
          {recording ? <Square className="size-4" fill="currentColor" /> : <Mic className="size-5" />}
        </button>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={2}
          placeholder={
            recording
              ? "Listening… pause to finish"
              : "e.g. Pantoprazole 40 mg once daily before breakfast for 14 days, ECG today, come back if pain worsens"
          }
          className="min-h-12 flex-1 resize-none rounded-2xl bg-surface-2 px-4 py-3 text-[15px] text-ink outline-none ring-1 ring-transparent placeholder:text-subtle focus:ring-accent"
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              if (text.trim()) void parse({ text: text.trim() });
            }
          }}
        />
        <button type="submit" disabled={!text.trim() || busy !== null} className={`${btnPrimary} h-12 shrink-0 px-4 text-sm`}>
          {busy === "parse" ? <Loader2 className="size-4 animate-spin" /> : <Wand2 className="size-4" />}
          Fill table
        </button>
      </form>

      {rx.dictation && <p className="mt-2 text-[13px] text-muted">Heard: “{rx.dictation}”</p>}

      {(rx.items.length > 0 || rx.advice.length > 0) && (
        <RxEditor
          key={`${session.id}:${rx.dictation}:${rx.confirmed_at ?? ""}:${rx.items.length}`}
          session={session}
          busy={busy}
          setBusy={setBusy}
          onUpdated={onUpdated}
          onError={onError}
        />
      )}

      {rx.status === "confirmed" && (
        <div className="mt-4 rounded-2xl bg-good-soft/70 p-4">
          <p className={eyebrow}>What the patient heard ({lang(session.patient_lang).name}, slowly, twice)</p>
          <ul className="mt-2 space-y-1.5">
            {rx.items.map((i, n) => (
              <li key={n} className="text-[15px] text-ink">
                {i.text}
              </li>
            ))}
            {rx.advice_text.map((a, n) => (
              <li key={`a${n}`} className="text-[15px] text-ink">
                {a}
              </li>
            ))}
          </ul>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link href={`/slip/${session.id}`} target="_blank" className={`${btnPrimary} h-10 px-4 text-sm`}>
              <Printer className="size-4" /> Take-home slip
            </Link>
            {rx.message_id && (
              <button
                onClick={() => onReplay(rx.message_id!, session.patient_lang ?? "hi-IN")}
                className={`${btnSecondary} h-10 px-4 text-sm`}
              >
                <Volume2 className="size-4" /> Play it here
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

function RxEditor({
  session,
  busy,
  setBusy,
  onUpdated,
  onError,
}: {
  session: SessionState;
  busy: "parse" | "confirm" | null;
  setBusy: (b: "parse" | "confirm" | null) => void;
  onUpdated: (s: SessionState) => void;
  onError: (msg: string) => void;
}) {
  const [items, setItems] = useState<RxItem[]>(session.rx.items);
  const [advice, setAdvice] = useState<string[]>(session.rx.advice);
  const [dirty, setDirty] = useState(false);

  const missing = (i: RxItem) => REQUIRED.filter((k) => !String(i[k] ?? "").trim());
  const complete = items.length > 0 && items.every((i) => missing(i).length === 0);

  const edit = (n: number, k: keyof RxItem, v: string) => {
    setItems((prev) =>
      prev.map((it, i) => {
        if (i !== n) return it;
        const next = { ...it, [k]: v };
        if (k === "frequency" && SLOTS_FOR[v]) next.slots = SLOTS_FOR[v];
        return next;
      }),
    );
    setDirty(true);
  };

  const save = async () => {
    const s = await api.rxUpdate(
      session.id,
      items.map(({ drug, dose, frequency, duration, food, slots }) => ({ drug, dose, frequency, duration, food, slots })),
      advice,
    );
    setDirty(false);
    return s;
  };

  const confirm = async () => {
    setBusy("confirm");
    try {
      if (dirty || session.rx.status === "confirmed") await save();
      onUpdated(await api.rxConfirm(session.id));
    } catch (e) {
      onError(errMsg(e));
    } finally {
      setBusy(null);
    }
  };

  const cell =
    "h-10 w-full rounded-xl bg-surface-2 px-3 text-[14px] text-ink outline-none ring-1 focus:ring-accent placeholder:text-amber";

  return (
    <div className="mt-4">
      <datalist id="rx-freq">
        {FREQUENCIES.map((f) => (
          <option key={f} value={f} />
        ))}
      </datalist>
      <datalist id="rx-food">
        {FOODS.map((f) => (
          <option key={f} value={f} />
        ))}
      </datalist>
      <div className="overflow-hidden rounded-2xl ring-1 ring-line">
        <table className="w-full text-left text-[13px]">
          <thead className="bg-surface-2 text-[11px] uppercase tracking-[0.06em] text-muted">
            <tr>
              <th className="px-2 py-2 font-medium">Drug</th>
              <th className="px-2 py-2 font-medium">Dose</th>
              <th className="px-2 py-2 font-medium">Frequency</th>
              <th className="px-2 py-2 font-medium">Duration</th>
              <th className="px-2 py-2 font-medium">Food</th>
              <th className="w-10" />
            </tr>
          </thead>
          <tbody>
            {items.map((it, n) => {
              const miss = missing(it);
              const ring = (k: keyof RxItem) => (miss.includes(k) ? "ring-amber bg-warn-soft" : "ring-transparent");
              return (
                <tr key={n} className="border-t border-line">
                  <td className="px-1.5 py-1.5">
                    <input className={`${cell} font-semibold ${ring("drug")}`} value={it.drug} placeholder="Missing" onChange={(e) => edit(n, "drug", e.target.value)} />
                  </td>
                  <td className="w-[110px] px-1.5 py-1.5">
                    <input className={`${cell} ${ring("dose")}`} value={it.dose} placeholder="Missing" onChange={(e) => edit(n, "dose", e.target.value)} />
                  </td>
                  <td className="px-1.5 py-1.5">
                    <input list="rx-freq" className={`${cell} ${ring("frequency")}`} value={it.frequency} placeholder="Missing" onChange={(e) => edit(n, "frequency", e.target.value)} />
                  </td>
                  <td className="w-[120px] px-1.5 py-1.5">
                    <input className={`${cell} ${ring("duration")}`} value={it.duration} placeholder="Missing" onChange={(e) => edit(n, "duration", e.target.value)} />
                  </td>
                  <td className="px-1.5 py-1.5">
                    <input list="rx-food" className={`${cell} ring-transparent placeholder:text-subtle`} value={it.food} placeholder="—" onChange={(e) => edit(n, "food", e.target.value)} />
                  </td>
                  <td className="px-1 py-1.5">
                    <button
                      onClick={() => {
                        setItems((p) => p.filter((_, i) => i !== n));
                        setDirty(true);
                      }}
                      className="press grid size-9 place-items-center rounded-full text-subtle hover:text-bad"
                      aria-label="Remove"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <button
        onClick={() => {
          setItems((p) => [...p, blank()]);
          setDirty(true);
        }}
        className="press mt-2 inline-flex h-8 items-center gap-1 rounded-full px-3 text-[13px] font-semibold text-accent"
      >
        <Plus className="size-4" /> Add medicine
      </button>

      <div className="mt-3">
        <p className={`${eyebrow} flex items-center gap-1.5`}>
          <FileText className="size-3.5" /> Advice
        </p>
        <div className="mt-1.5 space-y-1.5">
          {advice.map((a, n) => (
            <div key={n} className="flex items-center gap-1.5">
              <input
                className={`${cell} ring-transparent`}
                value={a}
                onChange={(e) => {
                  setAdvice((p) => p.map((x, i) => (i === n ? e.target.value : x)));
                  setDirty(true);
                }}
              />
              <button
                onClick={() => {
                  setAdvice((p) => p.filter((_, i) => i !== n));
                  setDirty(true);
                }}
                className="press grid size-9 shrink-0 place-items-center rounded-full text-subtle hover:text-bad"
                aria-label="Remove advice"
              >
                <Trash2 className="size-4" />
              </button>
            </div>
          ))}
          <button
            onClick={() => {
              setAdvice((p) => [...p, ""]);
              setDirty(true);
            }}
            className="press inline-flex h-8 items-center gap-1 rounded-full px-3 text-[13px] font-semibold text-accent"
          >
            <Plus className="size-4" /> Add advice
          </button>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-end gap-3">
        {!complete && items.length > 0 && (
          <p className="mr-auto text-[13px] font-medium text-warn">Fill every amber cell before confirming.</p>
        )}
        {dirty && (
          <button
            onClick={() => void save().then(onUpdated).catch((e) => onError(errMsg(e)))}
            className={`${btnSecondary} h-11 px-4 text-sm`}
          >
            Save edits
          </button>
        )}
        <button onClick={() => void confirm()} disabled={!complete || busy !== null} className={`${btnPrimary} h-11 px-5 text-sm`}>
          {busy === "confirm" ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
          {session.rx.status === "confirmed" ? "Confirm again & re-read" : "Confirm & read to patient"}
        </button>
      </div>
    </div>
  );
}
