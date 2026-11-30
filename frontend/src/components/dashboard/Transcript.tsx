"use client";

import { AlertTriangle, ArrowRight, Check, Info, Pencil, RotateCcw, Volume2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { eyebrow } from "@/components/ui";
import { lang, textIn } from "@/lib/languages";
import type { FieldKey, Message, SessionState } from "@/lib/types";
import { Highlight } from "./Highlight";

const KIND_LABEL: Record<string, string> = {
  question: "Question",
  readback: "Read-back",
  consent: "Consent",
  rx: "Prescription",
};

/**
 * The live bilingual transcript: what was said, in whose language, and what the other side
 * heard. Low-confidence words are underlined in amber; tap a line to correct it.
 */
export function Transcript({
  session,
  messages,
  onReplay,
  onCorrect,
  onAskAgain,
}: {
  session: SessionState;
  messages: Message[];
  onReplay: (m: Message, lang: string) => void;
  onCorrect: (m: Message, text: string) => Promise<void>;
  onAskAgain: (field: FieldKey) => Promise<void>;
}) {
  const end = useRef<HTMLDivElement>(null);
  const [editing, setEditing] = useState<number | null>(null);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const P = lang(session.patient_lang);

  useEffect(() => {
    end.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [messages.length]);

  const save = async (m: Message) => {
    if (!draft.trim()) return;
    setSaving(true);
    try {
      await onCorrect(m, draft.trim());
      setEditing(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <aside className="flex min-h-0 flex-col rounded-[22px] bg-white/80 shadow-card backdrop-blur">
      <header className="flex items-center justify-between px-4 pb-2 pt-4">
        <p className={eyebrow}>Live transcript · {P.name} ↔ {session.doctor_lang === "hi-IN" ? "Hindi" : "English"}</p>
        <span className="flex items-center gap-3 text-[11px] text-muted">
          <span className="flex items-center gap-1">
            <span className="size-2 rounded-full bg-dasra" /> Patient
          </span>
          <span className="flex items-center gap-1">
            <span className="size-2 rounded-full bg-nasatya" /> Doctor
          </span>
        </span>
      </header>
      <div className="scroll-thin min-h-0 flex-1 space-y-2.5 overflow-y-auto px-3 pb-3">
        {messages.map((m) => {
          if (m.kind === "alert")
            return (
              <div key={m.id} className="flex items-center gap-2 rounded-xl bg-bad-soft px-3 py-2 text-[13px] font-semibold text-bad">
                <AlertTriangle className="size-4 shrink-0" /> {m.text_en}
              </div>
            );
          if (m.kind === "notice")
            return (
              <div key={m.id} className="flex items-center gap-2 rounded-xl bg-warn-soft px-3 py-2 text-[13px] text-warn">
                <Info className="size-4 shrink-0" /> {m.text_en}
              </div>
            );
          if (m.kind === "rx" && m.speaker === "doctor") return null; // dictation lives in the Rx tab

          const isPatient = m.speaker === "patient";
          const isDoctor = m.speaker === "doctor";
          const isAshwin = m.speaker === "ashwin";
          const primary = isPatient ? m.text_en || m.text : isDoctor ? m.text : m.text_en || m.text;
          const secondary = isPatient
            ? m.text
            : isDoctor
              ? textIn(m, session.patient_lang ?? "hi-IN")
              : m.text !== m.text_en
                ? m.text
                : null;
          const audioLang = m.audio_langs[0];
          const canEdit = isPatient || isDoctor;

          return (
            <div key={m.id} className={`flex ${isDoctor ? "justify-end" : "justify-start"}`}>
              <div
                className={`group relative max-w-[92%] rounded-2xl px-3.5 py-2.5 ${
                  isPatient
                    ? "rounded-bl-md bg-dasra-soft"
                    : isDoctor
                      ? "rounded-br-md bg-nasatya-soft"
                      : "bg-surface-2"
                } ${m.kind === "rx" ? "ring-1 ring-good/40" : ""}`}
              >
                <div className="mb-0.5 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.06em]">
                  <span className={isPatient ? "text-dasra" : isDoctor ? "text-nasatya" : "text-muted"}>
                    {isPatient ? "Patient" : isDoctor ? "Doctor" : "Ashwin"}
                  </span>
                  {isAshwin && KIND_LABEL[m.kind] && <span className="text-subtle">{KIND_LABEL[m.kind]}</span>}
                  {m.corrected && (
                    <span className="inline-flex items-center gap-0.5 text-good">
                      <Check className="size-3" /> corrected
                    </span>
                  )}
                </div>

                {editing === m.id ? (
                  <form
                    className="flex items-center gap-1.5"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void save(m);
                    }}
                  >
                    <input
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      autoFocus
                      className="h-9 min-w-0 flex-1 rounded-lg bg-white px-2.5 text-[14px] text-ink outline-none ring-1 ring-line-strong focus:ring-accent"
                    />
                    <button disabled={saving} className="press h-9 rounded-lg bg-ink px-3 text-[13px] font-semibold text-white">
                      {saving ? "…" : "Re-speak"}
                    </button>
                    <button type="button" onClick={() => setEditing(null)} className="press grid size-9 place-items-center rounded-lg text-muted">
                      <X className="size-4" />
                    </button>
                  </form>
                ) : (
                  <button
                    type="button"
                    disabled={!canEdit}
                    onClick={() => {
                      setDraft(isPatient ? m.text_en || m.text : m.text_en || m.text);
                      setEditing(m.id);
                    }}
                    className={`block text-left text-[15px] leading-snug text-ink ${canEdit ? "cursor-text" : "cursor-default"}`}
                    title={canEdit ? "Tap to correct; the fix is re-spoken" : undefined}
                  >
                    <Highlight text={primary} spans={isPatient ? m.low_conf : []} />
                    {canEdit && <Pencil className="ml-1.5 inline size-3 text-subtle opacity-0 group-hover:opacity-100" />}
                  </button>
                )}

                {secondary && secondary !== primary && editing !== m.id && (
                  <p className={`mt-1 text-[13px] leading-snug ${isAshwin ? "text-subtle" : "text-muted"}`}>{secondary}</p>
                )}

                {m.lexicon.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {m.lexicon.map((t) => (
                      <span key={t.clinical} className="inline-flex items-center gap-1 rounded-full bg-white/80 px-2 py-0.5 text-[11px] text-ink">
                        <span className="italic">{t.said}</span>
                        <ArrowRight className="size-2.5 text-accent" />
                        {t.clinical}
                      </span>
                    ))}
                  </div>
                )}

                {(isPatient && m.low_conf.length > 0 && m.field) || audioLang ? (
                  <div className="mt-1.5 flex items-center gap-1.5">
                    {isPatient && m.low_conf.length > 0 && m.field && (
                      <button
                        onClick={() => void onAskAgain(m.field!)}
                        className="press inline-flex h-7 items-center gap-1 rounded-full bg-amber px-2.5 text-[11px] font-semibold text-white"
                      >
                        <RotateCcw className="size-3" /> Ask again
                      </button>
                    )}
                    {audioLang && (
                      <button
                        onClick={() => onReplay(m, audioLang)}
                        className="press grid size-7 place-items-center rounded-full text-muted hover:bg-white/70"
                        aria-label="Play"
                        title="Play what the listener heard"
                      >
                        <Volume2 className="size-3.5" />
                      </button>
                    )}
                  </div>
                ) : null}
              </div>
            </div>
          );
        })}
        <div ref={end} />
      </div>
    </aside>
  );
}
