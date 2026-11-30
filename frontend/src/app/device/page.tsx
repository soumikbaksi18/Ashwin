"use client";

import { Keyboard, Loader2, RotateCcw, SendHorizontal, UserPlus, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Orb, type OrbState, type OrbTone } from "@/components/Orb";
import { PushToTalk } from "@/components/PushToTalk";
import { TopBar } from "@/components/TopBar";
import { StatusPill, btnPrimary, iconBtn } from "@/components/ui";
import { api, audioUrl, languageNameUrl, streamTurn } from "@/lib/api";
import { Recorder } from "@/lib/audio";
import { TILE_LANGS, lang, textIn } from "@/lib/languages";
import type { Message, SessionState, Stage, TurnEvent } from "@/lib/types";
import { useLiveSession } from "@/lib/useLiveSession";
import { useQueryParam } from "@/lib/useQueryParam";

type Who = "doctor" | "patient";
type Step = "hearing" | "understanding" | "thinking" | "speaking";

/** Gently prompt the patient after this long without an answer (twice at most per question). */
const SILENCE_NUDGE_MS = 8000;
const MAX_NUDGES = 2;
/** Too quiet to be speech: ask them to come closer instead of sending noise. */
const QUIET_PEAK = 0.05;

const STEP_LABEL: Record<Step, string> = {
  hearing: "Hearing",
  understanding: "Understanding",
  thinking: "Thinking",
  speaking: "Speaking",
};

const STAGE_LABEL: Record<Stage, string> = {
  language: "Finding the patient's language",
  consent: "Asking consent",
  intake: "Intake",
  ready: "Waiting for the doctor",
  consult: "Consultation",
  done: "Visit complete",
};

const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** The line a patient should see: in their script, with digits kept as digits. */
function patientText(m: Message, s: SessionState): string {
  const pl = s.patient_lang ?? m.lang;
  return textIn(m, pl) ?? m.text;
}

export default function DevicePage() {
  const [deskId, setDeskId] = useState<string | null>(null);
  // ?session=<id> pins one visit; ?dev=1 opens the text box for typing turns (no microphone needed)
  const pinned = useQueryParam("session");
  const devParam = useQueryParam("dev") === "1";
  const [loaded, setLoaded] = useState(false);
  const sessionId = pinned ?? deskId;
  const { session, messages, apply, mergeMessage, queue, speaking, replay } = useLiveSession(sessionId, "patient", {
    backlogWindow: 25,
  });

  const [held, setHeld] = useState<Who | null>(null);
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState<Step | null>(null);
  const [level, setLevel] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [devToggle, setDev] = useState<boolean | null>(null);
  const dev = devToggle ?? devParam;
  const [typed, setTyped] = useState("");
  const [starting, setStarting] = useState(false);
  const recRef = useRef<Recorder | null>(null);
  const heldRef = useRef<Who | null>(null);
  const nudges = useRef(new Map<number, number>());

  // Follow whichever patient the dashboard sends to the desk
  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      try {
        const q = await api.queue();
        if (alive) {
          setDeskId(q.desk);
          setLoaded(true);
        }
      } catch {
        if (alive) setLoaded(true);
      }
      if (alive) timer = setTimeout(tick, 2000);
    };
    void tick();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, []);

  // Ask for the microphone once up front, so the first press records from the first word
  useEffect(() => {
    navigator.mediaDevices
      ?.getUserMedia({ audio: true })
      .then((s) => s.getTracks().forEach((t) => t.stop()))
      .catch(() => {});
  }, []);

  const onEvent = useCallback(
    (e: TurnEvent) => {
      if (!session) return;
      switch (e.type) {
        case "step":
          setStep(e.step);
          break;
        case "message":
        case "red_flag":
          mergeMessage(e.message);
          break;
        case "audio":
          queue.enqueue(`${e.message_id}:${e.lang}`, audioUrl(session.id, e.message_id, e.lang));
          break;
        case "error":
          setError(e.message);
          break;
        case "done":
          apply(e.session);
          break;
      }
    },
    [session, mergeMessage, queue, apply],
  );

  const send = useCallback(
    async (speaker: Who, input: { audio?: Blob; text?: string }) => {
      if (!session) return;
      setBusy(true);
      setError(null);
      try {
        await streamTurn(session.id, { speaker, ...input }, onEvent);
      } catch (e) {
        setError(errMsg(e));
      } finally {
        setBusy(false);
        setStep(null);
      }
    },
    [session, onEvent],
  );

  const start = useCallback(
    async (who: Who) => {
      if (!session || busy || heldRef.current) return;
      queue.stop(); // barge-in: pressing a button always silences Ashwin
      heldRef.current = who;
      setHeld(who);
      setError(null);
      const rec = new Recorder({
        onLevel: setLevel,
        silenceMs: 600_000, // push-to-talk: the button decides when to stop, not silence
        maxMs: 60_000,
      });
      recRef.current = rec;
      try {
        await rec.start();
      } catch (e) {
        recRef.current = null;
        heldRef.current = null;
        setHeld(null);
        setError(`Microphone: ${errMsg(e)}`);
        return;
      }
      // Released before the mic even opened
      if (heldRef.current !== who) rec.cancel();
    },
    [session, busy, queue],
  );

  const stop = useCallback(async () => {
    const who = heldRef.current;
    if (!who) return;
    heldRef.current = null;
    setHeld(null);
    const rec = recRef.current;
    recRef.current = null;
    if (!rec) return;
    const peak = rec.peak;
    const heard = rec.heardSpeech;
    const blob = await rec.stop().catch(() => null);
    if (!blob) return; // under half a second: a bump, not speech
    if (who === "patient" && !heard && peak < QUIET_PEAK && session) {
      void api.prompt(session.id, "closer").catch(() => {});
      return;
    }
    await send(who, { audio: blob });
  }, [send, session]);

  // Keyboard stand-ins for the two buttons (the laptop fallback): D = doctor, P or Space = patient
  useEffect(() => {
    const target = (e: KeyboardEvent): Who | null => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA")) return null;
      if (e.key === "d" || e.key === "D") return "doctor";
      if (e.key === "p" || e.key === "P" || e.key === " ") return "patient";
      return null;
    };
    const down = (e: KeyboardEvent) => {
      const who = target(e);
      if (!who || e.repeat) return;
      e.preventDefault();
      void start(who);
    };
    const up = (e: KeyboardEvent) => {
      const who = target(e);
      if (!who || heldRef.current !== who) return;
      e.preventDefault();
      void stop();
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, [start, stop]);

  const last = messages[messages.length - 1];
  const lastToPatient = useMemo(
    () => [...messages].reverse().find((m) => m.to === "patient" || m.to === "both"),
    [messages],
  );
  const lastFromPatient = useMemo(() => [...messages].reverse().find((m) => m.speaker === "patient"), [messages]);

  // After 8 s of silence following one of Ashwin's questions, gently prompt the patient
  const anchorId = useMemo(
    () => [...messages].reverse().find((m) => m.speaker === "ashwin" && m.to === "patient" && m.kind !== "speech")?.id ?? null,
    [messages],
  );
  const waitingForPatient =
    !!session &&
    ["language", "consent", "intake"].includes(session.stage) &&
    !!last &&
    last.speaker === "ashwin" &&
    last.to === "patient" &&
    !speaking &&
    !held &&
    !busy &&
    !session.show_tiles;
  const lastId = last?.id ?? 0;
  const sid = session?.id ?? null;
  useEffect(() => {
    if (!waitingForPatient || !sid || anchorId === null) return;
    const count = nudges.current.get(anchorId) ?? 0;
    if (count >= MAX_NUDGES) return;
    const t = setTimeout(() => {
      nudges.current.set(anchorId, count + 1);
      void api.prompt(sid, "nudge").catch(() => {});
    }, SILENCE_NUDGE_MS);
    return () => clearTimeout(t);
  }, [waitingForPatient, sid, anchorId, lastId]);

  const repeat = () => {
    if (!session || !lastToPatient) return;
    const pl = session.patient_lang ?? lastToPatient.lang;
    const l = lastToPatient.audio_langs.includes(pl) ? pl : lastToPatient.audio_langs[0];
    if (l) replay(lastToPatient.id, l);
  };

  const pickLanguage = async (code: string) => {
    if (!session) return;
    queue.playOnce(languageNameUrl(code));
    try {
      apply(await api.setLanguage(session.id, code), { autoplay: true });
    } catch (e) {
      setError(errMsg(e));
    }
  };

  const walkIn = async () => {
    setStarting(true);
    queue.unlock();
    try {
      const s = await api.createSession({ name: "Walk-in patient", patient_lang: null });
      setDeskId(s.id);
      apply(s, { silentBacklog: false });
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setStarting(false);
    }
  };

  const typeTurn = async (speaker: Who) => {
    const text = typed.trim();
    if (!text) return;
    setTyped("");
    queue.unlock();
    await send(speaker, { text });
  };

  // ------------------------------------------------------------ render

  const P = lang(session?.patient_lang);
  const orbState: OrbState = held ? "listening" : busy ? "thinking" : speaking ? "speaking" : "idle";
  // Red flags go to the doctor only: the device never alarms the patient
  const orbTone: OrbTone = held ? held : "brand";

  let status = "Ready";
  let tone: "live" | "off" | "warn" | "good" = "off";
  if (held) {
    status = held === "doctor" ? "Listening to the doctor" : "Listening to the patient";
    tone = "live";
  } else if (busy) {
    status = step ? STEP_LABEL[step] : "Working";
    tone = "live";
  } else if (speaking) {
    status = "Speaking";
    tone = "live";
  } else if (session) {
    status =
      session.stage === "intake"
        ? `Intake · ${Math.min(session.intake_done + 1, session.intake_total)} of ${session.intake_total}`
        : STAGE_LABEL[session.stage];
    tone = session.stage === "done" ? "good" : "off";
  }

  return (
    <>
      <TopBar
        center={
          session ? (
            <span className="flex min-w-0 items-center gap-2 text-sm">
              <span className="rounded-full bg-ink px-2.5 py-1 text-xs font-semibold text-white">#{session.token}</span>
              <span className="truncate font-medium text-ink">{session.patient.name}</span>
              <span className="text-muted">· {session.patient_lang ? P.native : "language?"}</span>
            </span>
          ) : null
        }
        actions={
          <>
            {session && (
              <button onClick={repeat} className={iconBtn} aria-label={P.labels.repeat} title={P.labels.repeat}>
                <RotateCcw className="size-5" />
              </button>
            )}
            <button
              onClick={() => setDev(!dev)}
              className={iconBtn}
              aria-label="Type a turn (dev)"
              title="Type a turn instead of speaking"
            >
              <Keyboard className="size-5" />
            </button>
          </>
        }
      />

      {!session ? (
        <main className="relative z-10 flex flex-1 flex-col items-center justify-center gap-5 px-8 text-center">
          <Orb state="idle" size={150} />
          {!loaded ? (
            <Loader2 className="size-5 animate-spin text-muted" />
          ) : (
            <>
              <div>
                <h1 className="text-[30px] font-medium tracking-[-0.02em] text-ink">No patient at the desk</h1>
                <p className="mt-1 text-[15px] text-muted">
                  The doctor sends the next patient from the dashboard, or start a walk-in here.
                </p>
              </div>
              <button onClick={walkIn} disabled={starting} className={`${btnPrimary} h-12 px-6 text-[15px]`}>
                {starting ? <Loader2 className="size-5 animate-spin" /> : <UserPlus className="size-5" />}
                New walk-in patient
              </button>
            </>
          )}
        </main>
      ) : (
        <main className="relative z-10 grid flex-1 grid-cols-[1fr_auto_1fr] items-center gap-6 px-8 pb-6">
          <div className="flex justify-center">
            <PushToTalk
              who="doctor"
              name="Nasatya"
              role="Doctor"
              hint="Hold and speak"
              keyHint="D"
              held={held === "doctor"}
              disabled={busy && held !== "doctor"}
              onStart={() => void start("doctor")}
              onStop={() => void stop()}
            />
          </div>

          <section className="flex w-[380px] flex-col items-center gap-3 text-center" aria-live="polite">
            <Orb state={orbState} level={level} size={150} tone={orbTone} />
            <StatusPill tone={tone}>
              {status}
              {busy && (
                <span className="dots" aria-hidden>
                  <i>.</i>
                  <i>.</i>
                  <i>.</i>
                </span>
              )}
            </StatusPill>
            {session.stage === "intake" && (
              <div className="flex gap-1.5" aria-hidden>
                {Array.from({ length: session.intake_total }, (_, i) => (
                  <span
                    key={i}
                    className={`h-1.5 w-6 rounded-full ${i < session.intake_done ? "bg-dasra" : i === session.intake_done ? "bg-dasra/40" : "bg-surface-3"}`}
                  />
                ))}
              </div>
            )}
            {lastFromPatient && (
              <p className="line-clamp-1 max-w-full text-[14px] text-muted">“{lastFromPatient.text}”</p>
            )}
            {lastToPatient && (
              <p className="line-clamp-4 text-[22px] font-semibold leading-[1.35] tracking-[-0.01em] text-ink">
                {patientText(lastToPatient, session)}
              </p>
            )}
            {lastToPatient && session.patient_lang !== "en-IN" && (
              <p className="line-clamp-2 text-[13px] text-subtle">{lastToPatient.text_en || lastToPatient.text}</p>
            )}
          </section>

          <div className="flex justify-center">
            <PushToTalk
              who="patient"
              name="Dasra"
              role={session.patient_lang ? `${P.labels.patient} · Patient` : "Patient"}
              hint={P.labels.hold}
              keyHint="P"
              held={held === "patient"}
              disabled={(busy && held !== "patient") || session.show_tiles}
              onStart={() => void start("patient")}
              onStop={() => void stop()}
            />
          </div>
        </main>
      )}

      {session?.show_tiles && (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-5 bg-white/75 px-10 backdrop-blur-md">
          <p className="text-lg font-medium text-ink">अपनी भाषा चुनिए · Tap your language</p>
          <div className="grid w-full max-w-[760px] grid-cols-3 gap-4">
            {TILE_LANGS.map((l) => (
              <button
                key={l.code}
                onClick={() => void pickLanguage(l.code)}
                className="press flex h-[120px] flex-col items-center justify-center gap-1 rounded-3xl bg-surface shadow-card active:bg-dasra-soft"
              >
                <span className="text-[34px] font-semibold leading-none text-ink">{l.native}</span>
                <span className="text-sm text-muted">{l.name}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {dev && session && (
        <form
          className="absolute inset-x-6 bottom-4 z-40 flex items-center gap-2 rounded-full bg-white/95 p-1.5 pl-4 shadow-pop"
          onSubmit={(e) => {
            e.preventDefault();
            void typeTurn("patient");
          }}
        >
          <input
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            placeholder="Type what someone says (e.g. “pet mein jalan 3 din se”, “haan”)"
            className="min-w-0 flex-1 bg-transparent text-[15px] text-ink outline-none placeholder:text-subtle"
            autoFocus
          />
          <button
            type="button"
            onClick={() => void typeTurn("doctor")}
            disabled={busy || !typed.trim()}
            className="press h-10 rounded-full bg-nasatya px-4 text-sm font-semibold text-white disabled:opacity-40"
          >
            As doctor
          </button>
          <button
            type="submit"
            disabled={busy || !typed.trim()}
            className="press flex h-10 items-center gap-1.5 rounded-full bg-dasra px-4 text-sm font-semibold text-white disabled:opacity-40"
          >
            <SendHorizontal className="size-4" /> As patient
          </button>
          <button type="button" onClick={() => setDev(false)} className={`${iconBtn} size-10`} aria-label="Close">
            <X className="size-4" />
          </button>
        </form>
      )}

      {error && (
        <button
          onClick={() => setError(null)}
          className="absolute left-1/2 top-[76px] z-50 max-w-[80%] -translate-x-1/2 rounded-2xl bg-bad-soft px-4 py-2 text-sm font-medium text-bad shadow-pop"
        >
          {error}
        </button>
      )}
    </>
  );
}
