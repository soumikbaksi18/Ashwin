"use client";

import { Loader2, Sparkles } from "lucide-react";
import { useState } from "react";
import { Sheet } from "@/components/Sheet";
import { Segmented, btnPrimary, eyebrow } from "@/components/ui";
import { api } from "@/lib/api";
import { LANGS } from "@/lib/languages";
import type { SessionState } from "@/lib/types";

const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Register a patient at the desk. Language can be left on Auto: Ashwin detects it from their first sentence. */
export function NewPatientSheet({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (s: SessionState) => void;
}) {
  const [name, setName] = useState("");
  const [age, setAge] = useState("");
  const [sex, setSex] = useState<"F" | "M" | "O">("F");
  const [plang, setPlang] = useState<string>("auto");
  const [dlang, setDlang] = useState<"en-IN" | "hi-IN">("en-IN");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setSaving(true);
    setError(null);
    try {
      const n = parseInt(age, 10);
      const s = await api.createSession({
        name: name.trim() || "Patient",
        age: Number.isFinite(n) ? n : null,
        sex,
        patient_lang: plang === "auto" ? null : plang,
        doctor_lang: dlang,
      });
      setName("");
      setAge("");
      setPlang("auto");
      onCreated(s);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setSaving(false);
    }
  };

  const field = "h-12 w-full rounded-2xl bg-surface-2 px-4 text-[15px] text-ink outline-none ring-1 ring-transparent focus:ring-accent";

  return (
    <Sheet open={open} onClose={onClose} title="New patient" width={560}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <div className="grid grid-cols-[1fr_110px] gap-3">
          <label className="block">
            <span className={eyebrow}>Name</span>
            <input className={`${field} mt-1.5`} value={name} onChange={(e) => setName(e.target.value)} placeholder="Kamala S." autoFocus />
          </label>
          <label className="block">
            <span className={eyebrow}>Age</span>
            <input className={`${field} mt-1.5`} value={age} onChange={(e) => setAge(e.target.value.replace(/\D/g, "").slice(0, 3))} inputMode="numeric" placeholder="68" />
          </label>
        </div>
        <div>
          <span className={eyebrow}>Sex</span>
          <Segmented
            className="mt-1.5"
            value={sex}
            onChange={setSex}
            options={[
              { value: "F", label: "Female" },
              { value: "M", label: "Male" },
              { value: "O", label: "Other" },
            ]}
          />
          <p className="mt-1 text-xs text-muted">Women aged 15–49 are asked about pregnancy.</p>
        </div>
        <div>
          <span className={eyebrow}>Patient speaks</span>
          <div className="mt-1.5 grid grid-cols-4 gap-2">
            <button
              type="button"
              onClick={() => setPlang("auto")}
              className={`press flex h-14 flex-col items-center justify-center rounded-2xl text-sm ${
                plang === "auto" ? "bg-ink text-white" : "bg-surface-2 text-ink"
              }`}
            >
              <Sparkles className="size-4" />
              Auto-detect
            </button>
            {LANGS.slice(0, 11).map((l) => (
              <button
                type="button"
                key={l.code}
                onClick={() => setPlang(l.code)}
                className={`press flex h-14 flex-col items-center justify-center rounded-2xl ${
                  plang === l.code ? "bg-dasra text-white" : "bg-surface-2 text-ink"
                }`}
              >
                <span className="text-[16px] font-semibold leading-tight">{l.native}</span>
                <span className={`text-[11px] ${plang === l.code ? "text-white/80" : "text-muted"}`}>{l.name}</span>
              </button>
            ))}
          </div>
        </div>
        <div>
          <span className={eyebrow}>Doctor speaks</span>
          <Segmented
            className="mt-1.5"
            value={dlang}
            onChange={setDlang}
            options={[
              { value: "en-IN", label: "English" },
              { value: "hi-IN", label: "Hindi / Hinglish" },
            ]}
          />
        </div>
        {error && <p className="rounded-xl bg-bad-soft px-3 py-2 text-sm text-bad">{error}</p>}
        <button type="submit" disabled={saving} className={`${btnPrimary} h-12 w-full text-[15px]`}>
          {saving && <Loader2 className="size-4 animate-spin" />}
          Add to queue and send to the desk
        </button>
      </form>
    </Sheet>
  );
}
