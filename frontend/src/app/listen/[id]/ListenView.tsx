"use client";

import { Loader2, Pause, Play } from "lucide-react";
import { use, useEffect, useMemo, useState } from "react";
import { Flames } from "@/components/DeviceFrame";
import { Logo } from "@/components/TopBar";
import { api, audioUrl } from "@/lib/api";
import { AudioQueue } from "@/lib/audio";
import { lang } from "@/lib/languages";
import type { SessionState } from "@/lib/types";

/** What opens when the patient (or their family) scans the slip's QR code: one big play button. */
export function ListenView({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [s, setS] = useState<SessionState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const queue = useMemo(() => new AudioQueue(setPlaying), []);

  useEffect(() => {
    api
      .session(id)
      .then(setS)
      .catch((e) => setError(String(e)));
    return () => queue.stop();
  }, [id, queue]);

  if (error) return <p className="p-8 text-center text-bad">{error}</p>;
  if (!s)
    return (
      <div className="grid min-h-dvh place-items-center text-muted">
        <Loader2 className="size-6 animate-spin" />
      </div>
    );

  const L = lang(s.patient_lang);
  const msgId = s.rx.message_id;
  const toggle = () => {
    if (playing) return queue.stop();
    if (msgId) queue.playOnce(audioUrl(s.id, msgId, s.patient_lang ?? "hi-IN"));
  };

  return (
    <div className="app-bg relative min-h-dvh">
      <Flames />
      <div className="relative mx-auto flex min-h-dvh w-full max-w-md flex-col items-center gap-6 p-6 text-center">
        <Logo />
        <p className="text-sm text-muted">
          {s.patient.name} · {L.native}
        </p>
        {s.rx.status === "confirmed" && msgId ? (
          <>
            <button
              onClick={toggle}
              className="ptt mt-4 grid size-48 place-items-center"
              data-who="patient"
              data-held={playing}
              aria-label={L.labels.repeat}
            >
              {playing ? <Pause className="size-16" /> : <Play className="size-16 translate-x-1" />}
            </button>
            <p className="text-xl font-semibold text-ink">{L.labels.repeat}</p>
            <ul className="w-full space-y-2 rounded-3xl bg-white/85 p-5 text-left shadow-card">
              {s.rx.items.map((it, n) => (
                <li key={n} className="text-[16px] leading-snug text-ink">
                  <span className="font-semibold">
                    {it.drug} {it.dose}
                  </span>
                  <br />
                  {it.text}
                </li>
              ))}
              {s.rx.advice_text.map((a, n) => (
                <li key={`a${n}`} className="text-[15px] text-muted">
                  {a}
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="mt-10 text-muted">No prescription yet.</p>
        )}
      </div>
    </div>
  );
}
