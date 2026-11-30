"use client";

import { CheckCircle2, ClipboardList, Loader2, MonitorSmartphone, Pill, Stethoscope, Volume2, VolumeX } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Flames } from "@/components/DeviceFrame";
import { TopBar } from "@/components/TopBar";
import { IntakeCard, RedFlagBanner } from "@/components/dashboard/IntakeCard";
import { NewPatientSheet } from "@/components/dashboard/NewPatientSheet";
import { Queue } from "@/components/dashboard/Queue";
import { RxPanel } from "@/components/dashboard/RxPanel";
import { Transcript } from "@/components/dashboard/Transcript";
import { chime } from "@/components/dashboard/chime";
import { Segmented, btnPrimary, btnSecondary, iconBtn } from "@/components/ui";
import { api } from "@/lib/api";
import type { FieldKey, Message, Queue as QueueT, SessionState } from "@/lib/types";
import { useLiveSession } from "@/lib/useLiveSession";
import { usePersistent } from "@/lib/usePersistent";

const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));

export default function DashboardPage() {
  const [queue, setQueue] = useState<QueueT | null>(null);
  const [pinned, setPinned] = useState<string | null>(null);
  const [voice, setVoice] = usePersistent("ashwin.doctorVoice", false);
  const [tab, setTab] = useState<"intake" | "rx">("intake");
  const [newOpen, setNewOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [acting, setActing] = useState(false);
  const seenFlags = useRef<Set<string> | null>(null);

  const auto = queue ? (queue.desk ?? queue.queue.find((q) => q.stage !== "done")?.id ?? null) : null;
  const selected = pinned ?? auto;
  const { session, messages, apply, replay, queue: audio } = useLiveSession(selected, "doctor", { voice });

  // The queue: red flags first. Chime when a new red flag appears for anyone.
  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      try {
        const q = await api.queue();
        if (!alive) return;
        setQueue(q);
        const keys = q.queue.flatMap((i) => i.red_flags.map((f) => `${i.id}:${f}`));
        if (seenFlags.current === null) {
          seenFlags.current = new Set(keys);
        } else {
          const fresh = keys.filter((k) => !seenFlags.current!.has(k));
          fresh.forEach((k) => seenFlags.current!.add(k));
          if (fresh.length) chime();
        }
      } catch {}
      if (alive) timer = setTimeout(tick, 2500);
    };
    void tick();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, []);

  const run = useCallback(
    async (fn: () => Promise<SessionState | void>) => {
      setActing(true);
      try {
        const s = await fn();
        if (s) apply(s);
      } catch (e) {
        setError(errMsg(e));
      } finally {
        setActing(false);
      }
    },
    [apply],
  );

  const askAgain = useCallback(
    async (field: FieldKey) => {
      if (!session) return;
      await run(() => api.askAgain(session.id, field));
    },
    [session, run],
  );

  const correct = useCallback(
    async (m: Message, text: string) => {
      if (!session) return;
      await run(() => api.correct(session.id, m.id, text));
    },
    [session, run],
  );

  const toggleVoice = () => {
    audio.unlock();
    if (voice) audio.stop();
    setVoice(!voice);
  };

  const atDesk = !!session && queue?.desk === session.id;

  return (
    <div className="app-bg relative flex h-dvh min-w-[1180px] flex-col overflow-hidden">
      <Flames />
      <TopBar
        center={
          <span className="flex items-center gap-2 text-sm font-medium text-ink">
            <Stethoscope className="size-4 text-nasatya" /> Doctor dashboard
          </span>
        }
        actions={
          <button
            onClick={toggleVoice}
            className={`${iconBtn} ${voice ? "!bg-nasatya !text-white" : ""}`}
            aria-label={voice ? "Mute patient voice" : "Hear the patient in your language"}
            title={voice ? "Voice on: you hear the patient's words in your language" : "Voice off: read only"}
          >
            {voice ? <Volume2 className="size-5" /> : <VolumeX className="size-5" />}
          </button>
        }
      />

      <main className="relative z-10 grid min-h-0 flex-1 grid-cols-[300px_minmax(0,1fr)_minmax(360px,420px)] gap-4 p-4">
        <Queue
          items={queue?.queue ?? []}
          selected={selected}
          desk={queue?.desk ?? null}
          onSelect={(id) => {
            setPinned(id);
            setTab("intake");
          }}
          onNew={() => setNewOpen(true)}
        />

        <div className="scroll-thin min-h-0 space-y-3 overflow-y-auto pr-1">
          {!session ? (
            <div className="grid h-full place-items-center text-muted">
              {queue ? "Select a patient, or add a new one." : <Loader2 className="size-6 animate-spin" />}
            </div>
          ) : (
            <>
              <RedFlagBanner session={session} />
              <div className="flex flex-wrap items-center gap-2">
                <Segmented
                  className="w-[300px]"
                  value={tab}
                  onChange={setTab}
                  options={[
                    {
                      value: "intake",
                      label: (
                        <>
                          <ClipboardList className="size-4" /> Intake
                        </>
                      ),
                    },
                    {
                      value: "rx",
                      label: (
                        <>
                          <Pill className="size-4" /> Prescription
                        </>
                      ),
                    },
                  ]}
                />
                <Segmented
                  className="w-[220px]"
                  value={session.doctor_lang as "en-IN" | "hi-IN"}
                  onChange={(v) => void run(() => api.updateSession(session.id, { doctor_lang: v }))}
                  options={[
                    { value: "en-IN", label: "English" },
                    { value: "hi-IN", label: "Hinglish" },
                  ]}
                />
                <div className="ml-auto flex items-center gap-2">
                  {!atDesk && session.stage !== "done" && (
                    <button
                      onClick={() =>
                        void run(async () => {
                          await api.sendToDesk(session.id);
                          setQueue(await api.queue());
                        })
                      }
                      className={`${btnSecondary} h-10 px-4 text-sm`}
                      disabled={acting}
                    >
                      <MonitorSmartphone className="size-4" /> Send to desk
                    </button>
                  )}
                  {session.stage === "ready" && (
                    <button
                      onClick={() => void run(() => api.updateSession(session.id, { stage: "consult" }))}
                      className={`${btnPrimary} h-10 px-4 text-sm`}
                      disabled={acting}
                    >
                      <Stethoscope className="size-4" /> Start consultation
                    </button>
                  )}
                  {session.stage === "consult" && (
                    <button
                      onClick={() => void run(() => api.updateSession(session.id, { stage: "done" }))}
                      className={`${btnSecondary} h-10 px-4 text-sm`}
                      disabled={acting}
                    >
                      <CheckCircle2 className="size-4" /> End visit
                    </button>
                  )}
                </div>
              </div>
              {tab === "intake" ? (
                <IntakeCard session={session} onAskAgain={askAgain} />
              ) : (
                <RxPanel session={session} onUpdated={(s) => apply(s)} onReplay={replay} onError={setError} />
              )}
            </>
          )}
        </div>

        {session ? (
          <Transcript
            session={session}
            messages={messages}
            onReplay={(m, l) => {
              audio.unlock();
              replay(m.id, l);
            }}
            onCorrect={correct}
            onAskAgain={askAgain}
          />
        ) : (
          <div />
        )}
      </main>

      <NewPatientSheet
        open={newOpen}
        onClose={() => setNewOpen(false)}
        onCreated={(s) => {
          setNewOpen(false);
          setPinned(s.id);
          setTab("intake");
          apply(s);
          void api.queue().then(setQueue).catch(() => {});
        }}
      />

      {error && (
        <button
          onClick={() => setError(null)}
          className="fixed left-1/2 top-20 z-50 max-w-[70%] -translate-x-1/2 rounded-2xl bg-bad-soft px-4 py-2.5 text-sm font-medium text-bad shadow-pop"
        >
          {error}
        </button>
      )}
    </div>
  );
}
