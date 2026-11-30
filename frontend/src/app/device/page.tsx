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

/*
 * Hands-free conversation, the TarangAI way: tap a button once and talk. Ashwin hears when you
 * stop (a pause), answers, and as soon as it has finished speaking opens the mic again for
 * whoever speaks next: the patient during intake, and the other person during the consultation.
 * Tap the lit (listening) button to pause; tap the other one to hand over.
 */
const RELISTEN_DELAY_MS = 600;
/** How long a pause ends a turn. Patients get a little longer: elderly speakers pause mid-sentence. */
const SILENCE_MS: Record<Who, number> = { patient: 1800, doctor: 1500 };
/** Mic open, nobody talking: the patient gets a gentle prompt; otherwise the conversation pauses. */
const PATIENT_WAIT_MS = 9000;
const CONSULT_WAIT_MS = 20000;
/** Not live yet: after Ashwin's question, remind the patient to tap the button. */
const SILENCE_NUDGE_MS = 8000;
const MAX_NUDGES = 2;
/** Someone murmured but never got loud enough to count as speech: ask them to come closer. */
const QUIET_PEAK = 0.05;
const MAX_TURN_MS = 45_000;

const INTAKE_STAGES: Stage[] = ["language", "consent", "intake"];

/** Whose mic opens next in hands-free mode (null: wait for a tap). */
function nextSpeaker(stage: Stage, lastHuman: Who | null): Who | null {
  if (INTAKE_STAGES.includes(stage)) return "patient";
  if (stage === "consult") return lastHuman === "doctor" ? "patient" : "doctor";
  return null; // intake finished (the doctor starts the consultation) or visit done
}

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
  // The device is the interpreter between both people: it speaks to the patient and to the doctor
  const { session, messages, apply, mergeMessage, queue, speaking, replay } = useLiveSession(sessionId, "device", {
    backlogWindow: 25,
  });

  /** Whose mic is open right now. */
  const [listening, setListening] = useState<Who | null>(null);
  /** Hands-free is on: the mic reopens by itself after every reply until paused. */
  const [live, setLiveState] = useState(false);
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState<Step | null>(null);
  const [level, setLevel] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [devToggle, setDev] = useState<boolean | null>(null);
  const dev = devToggle ?? devParam;
  const [typed, setTyped] = useState("");
  const [starting, setStarting] = useState(false);

  const liveRef = useRef(false);
  const recRef = useRef<Recorder | null>(null);
  const whoRef = useRef<Who | null>(null);
  const openingRef = useRef(false);
  const sessionRef = useRef<SessionState | null>(null);
  const anchorRef = useRef<number | null>(null);
  const deskRef = useRef<string | null>(null);
  const stopRef = useRef<() => void>(() => {});
  const idleRef = useRef<() => void>(() => {});
  const tapRef = useRef<(who: Who) => void>(() => {});
  const nudges = useRef(new Map<number, number>());

  const setLive = useCallback((on: boolean) => {
    liveRef.current = on;
    setLiveState(on);
  }, []);

  useEffect(() => {
    sessionRef.current = session;
  }, [session]);

  /** Close the mic without sending anything. */
  const dropMic = useCallback(() => {
    recRef.current?.cancel();
    recRef.current = null;
    whoRef.current = null;
    setListening(null);
    setLevel(0);
  }, []);

  // Follow whichever patient the dashboard sends to the desk
  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      try {
        const q = await api.queue();
        if (alive) {
          if (q.desk !== deskRef.current) {
            // A new patient at the desk: end the previous conversation
            deskRef.current = q.desk;
            dropMic();
            setLive(false);
          }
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
  }, [dropMic, setLive]);

  // Ask for the microphone once up front, so the first tap records from the first word
  useEffect(() => {
    navigator.mediaDevices
      ?.getUserMedia({ audio: true })
      .then((s) => s.getTracks().forEach((t) => t.stop()))
      .catch(() => {});
  }, []);

  const onEvent = useCallback(
    (e: TurnEvent) => {
      const s = sessionRef.current;
      if (!s) return;
      switch (e.type) {
        case "step":
          setStep(e.step);
          break;
        case "message":
        case "red_flag":
          mergeMessage(e.message);
          break;
        case "audio":
          queue.enqueue(`${e.message_id}:${e.lang}`, audioUrl(s.id, e.message_id, e.lang));
          break;
        case "error":
          setError(e.message);
          setLive(false); // don't loop on a broken turn
          break;
        case "done":
          apply(e.session);
          break;
      }
    },
    [mergeMessage, queue, apply, setLive],
  );

  const send = useCallback(
    async (speaker: Who, input: { audio?: Blob; text?: string }) => {
      const s = sessionRef.current;
      if (!s) return;
      setBusy(true);
      setError(null);
      setStep(input.audio ? "hearing" : "understanding");
      try {
        await streamTurn(s.id, { speaker, ...input }, onEvent);
      } catch (e) {
        setError(errMsg(e));
        setLive(false);
      } finally {
        setBusy(false);
        setStep(null);
      }
    },
    [onEvent, setLive],
  );

  /** Open the mic for one person. `auto`: the hands-free loop (not a tap). */
  const begin = useCallback(
    async (who: Who, auto = false) => {
      if (recRef.current || openingRef.current || !sessionRef.current) return;
      if (!auto) queue.stop(); // barge in: a tap always silences Ashwin
      setError(null);
      const consult = !INTAKE_STAGES.includes(sessionRef.current.stage);
      const rec = new Recorder({
        onLevel: setLevel,
        onAutoStop: () => stopRef.current(),
        onNoSpeech: () => idleRef.current(),
        silenceMs: SILENCE_MS[who],
        noSpeechMs: who === "patient" && !consult ? PATIENT_WAIT_MS : CONSULT_WAIT_MS,
        maxMs: MAX_TURN_MS,
      });
      openingRef.current = true;
      try {
        await rec.start();
      } catch (e) {
        setLive(false);
        setError(`Microphone: ${errMsg(e)}`);
        return;
      } finally {
        openingRef.current = false;
      }
      // Paused (or someone else's mic opened) while this one was starting
      if ((auto && !liveRef.current) || recRef.current) return void rec.cancel();
      recRef.current = rec;
      whoRef.current = who;
      setListening(who);
    },
    [queue, setLive],
  );

  /** Close the mic and send what was said. */
  const stopAndSend = useCallback(async () => {
    const rec = recRef.current;
    const who = whoRef.current;
    if (!rec || !who) return;
    recRef.current = null;
    whoRef.current = null;
    setListening(null);
    setLevel(0);
    setBusy(true); // hold off the hands-free loop while the clip is encoded
    const blob = await rec.stop().catch(() => null);
    if (!blob) {
      setBusy(false); // a bump, not speech: the loop simply listens again
      return;
    }
    await send(who, { audio: blob });
  }, [send]);

  /** Mic open but nobody spoke. */
  const onNoSpeech = useCallback(async () => {
    const who = whoRef.current;
    const peak = recRef.current?.peak ?? 0;
    dropMic();
    const s = sessionRef.current;
    if (!s || who !== "patient" || !INTAKE_STAGES.includes(s.stage)) {
      setLive(false); // the doctor may be examining: pause until someone taps
      return;
    }
    const anchor = anchorRef.current ?? -1;
    const n = nudges.current.get(anchor) ?? 0;
    if (n >= MAX_NUDGES) {
      setLive(false); // asked twice; wait for a tap
      return;
    }
    nudges.current.set(anchor, n + 1);
    setBusy(true); // keep the mic closed until the prompt has been said
    try {
      const { message } = await api.prompt(s.id, peak >= QUIET_PEAK ? "closer" : "listening");
      if (message) {
        mergeMessage(message);
        for (const l of message.audio_langs) queue.enqueue(`${message.id}:${l}`, audioUrl(s.id, message.id, l));
      }
    } catch {
      setLive(false);
    } finally {
      setBusy(false);
    }
  }, [dropMic, mergeMessage, queue, setLive]);

  useEffect(() => {
    stopRef.current = () => void stopAndSend();
    idleRef.current = () => void onNoSpeech();
  }, [stopAndSend, onNoSpeech]);

  useEffect(() => () => recRef.current?.cancel(), []);

  /** A button (or D / P / Space) was tapped. */
  const tap = useCallback(
    (who: Who) => {
      const s = sessionRef.current;
      if (!s) return;
      if (whoRef.current === who) {
        // Tapping the lit button pauses: send what was said, then stay off
        setLive(false);
        if (recRef.current?.heardSpeech) void stopAndSend();
        else dropMic();
        return;
      }
      if (busy || openingRef.current) return;
      if (who === "patient" && s.show_tiles) return;
      queue.stop();
      queue.unlock();
      setLive(true);
      if (recRef.current) {
        // The other person was mid-sentence: send their words; otherwise hand the mic over now
        if (recRef.current.heardSpeech) return void stopAndSend();
        dropMic();
      }
      void begin(who);
    },
    [busy, begin, dropMic, queue, setLive, stopAndSend],
  );

  useEffect(() => {
    tapRef.current = tap;
  }, [tap]);

  // Keyboard stand-ins for the two buttons (and USB arcade encoders): D = doctor, P or Space = patient
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA")) return;
      const who: Who | null =
        e.key === "d" || e.key === "D" ? "doctor" : e.key === "p" || e.key === "P" || e.key === " " ? "patient" : null;
      if (!who || e.repeat) return;
      e.preventDefault();
      tapRef.current(who);
    };
    window.addEventListener("keydown", down);
    return () => window.removeEventListener("keydown", down);
  }, []);

  const last = messages[messages.length - 1];
  const lastToPatient = useMemo(
    () => [...messages].reverse().find((m) => m.to === "patient" || m.to === "both"),
    [messages],
  );
  const lastFromPatient = useMemo(() => [...messages].reverse().find((m) => m.speaker === "patient"), [messages]);
  const lastHuman = useMemo(
    () => ([...messages].reverse().find((m) => m.speaker === "patient" || m.speaker === "doctor")?.speaker ?? null) as Who | null,
    [messages],
  );

  // The question Ashwin is waiting on (nudges are counted per question)
  const anchorId = useMemo(
    () => [...messages].reverse().find((m) => m.speaker === "ashwin" && m.to === "patient" && m.kind !== "speech")?.id ?? null,
    [messages],
  );
  useEffect(() => {
    anchorRef.current = anchorId;
  }, [anchorId]);

  // ---------------------------------------------------------- the hands-free loop
  const stage = session?.stage ?? null;
  const upNext = live && stage ? nextSpeaker(stage, lastHuman) : null;
  const canAutoListen = !!upNext && !listening && !busy && !speaking && !starting && !session?.show_tiles;
  useEffect(() => {
    if (!canAutoListen || !upNext) return;
    const t = setTimeout(() => void begin(upNext, true), RELISTEN_DELAY_MS);
    return () => clearTimeout(t);
  }, [canAutoListen, upNext, begin]);

  // Ashwin started speaking (a dashboard action, a late line) before anyone spoke:
  // close the mic so it doesn't record the speaker; the loop reopens it when playback ends.
  useEffect(() => {
    if (speaking && listening && recRef.current && !recRef.current.heardSpeech) dropMic();
  }, [speaking, listening, dropMic]);

  // Not live yet: 8 s after one of Ashwin's questions, remind the patient to tap the button
  const waitingForTap =
    !!session &&
    !live &&
    INTAKE_STAGES.includes(session.stage) &&
    !!last &&
    last.speaker === "ashwin" &&
    last.to === "patient" &&
    !speaking &&
    !busy &&
    !session.show_tiles;
  const lastId = last?.id ?? 0;
  const sid = session?.id ?? null;
  useEffect(() => {
    if (!waitingForTap || !sid || anchorId === null) return;
    const count = nudges.current.get(anchorId) ?? 0;
    if (count >= MAX_NUDGES) return;
    const t = setTimeout(() => {
      nudges.current.set(anchorId, count + 1);
      void api.prompt(sid, "nudge").catch(() => {});
    }, SILENCE_NUDGE_MS);
    return () => clearTimeout(t);
  }, [waitingForTap, sid, anchorId, lastId]);

  const repeat = () => {
    if (!session || !lastToPatient) return;
    const pl = session.patient_lang ?? lastToPatient.lang;
    const l = lastToPatient.audio_langs.includes(pl) ? pl : lastToPatient.audio_langs[0];
    if (l) replay(lastToPatient.id, l);
  };

  const pickLanguage = async (code: string) => {
    if (!session) return;
    queue.playOnce(languageNameUrl(code));
    setLive(true);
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
    setLive(false);
    dropMic();
    await send(speaker, { text });
  };

  // ------------------------------------------------------------ render

  const P = lang(session?.patient_lang);
  const orbState: OrbState = listening ? "listening" : busy ? "thinking" : speaking ? "speaking" : "idle";
  // Red flags go to the doctor only: the device never alarms the patient
  const orbTone: OrbTone = listening ?? "brand";

  let status = "Ready";
  let tone: "live" | "off" | "warn" | "good" = "off";
  if (listening) {
    status = listening === "doctor" ? "Listening to the doctor" : "Listening to the patient";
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
  // One line under the ring saying what happens next
  const flow = !session
    ? null
    : live
      ? upNext
        ? "Conversation on · tap the lit button to pause"
        : session.stage === "ready"
          ? "Intake done · doctor, tap Nasatya to begin"
          : null
      : session.stage === "done"
        ? null
        : "Tap a button once and speak";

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
              hint={listening === "doctor" ? "Listening… tap to pause" : upNext === "doctor" ? "Your turn next" : "Tap and speak"}
              keyHint="D"
              listening={listening === "doctor"}
              next={upNext === "doctor" && listening !== "doctor"}
              disabled={busy && listening !== "doctor"}
              onTap={() => tap("doctor")}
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
            {flow && <p className="text-[13px] font-medium text-subtle">{flow}</p>}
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
              hint={listening === "patient" ? P.labels.listening : P.labels.tap}
              keyHint="P"
              listening={listening === "patient"}
              next={upNext === "patient" && listening !== "patient"}
              disabled={(busy && listening !== "patient") || session.show_tiles}
              onTap={() => tap("patient")}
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
