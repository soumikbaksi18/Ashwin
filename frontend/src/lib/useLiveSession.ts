"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, audioUrl } from "./api";
import { AudioQueue } from "./audio";
import type { Message, SessionState } from "./types";

/**
 * Who is listening on this screen:
 * - "patient": lines for the patient, in their language
 * - "doctor": the doctor's laptop (the patient's words in the doctor's language)
 * - "device": the desk device, an interpreter between the two, so both of the above
 *   (but never Ashwin's notes to the doctor, such as red flags)
 */
export type Audience = "patient" | "doctor" | "device";

/**
 * Keeps one visit in sync with the backend (polling `?after=N`), merges message updates,
 * and plays new spoken lines meant for this screen's audience.
 */
export function useLiveSession(
  sessionId: string | null,
  audience: Audience,
  opts: {
    /** play this screen's audio at all (the dashboard's "voice on" toggle) */
    voice?: boolean;
    /** on first load, still play lines newer than this many seconds (a patient just sent to the desk) */
    backlogWindow?: number;
  } = {},
) {
  const [session, setSession] = useState<SessionState | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [speaking, setSpeaking] = useState(false);
  const lastId = useRef(0);
  const primed = useRef<string | null>(null); // session whose backlog we've marked as heard
  const voiceRef = useRef(opts.voice ?? true);
  const backlogWindow = opts.backlogWindow ?? 0;
  useEffect(() => {
    voiceRef.current = opts.voice ?? true;
  }, [opts.voice]);
  const queue = useMemo(() => new AudioQueue(setSpeaking), []);

  const playable = useCallback(
    (m: Message, s: SessionState): string[] => {
      if (audience !== "doctor" && (m.to === "patient" || m.to === "both")) {
        // Ashwin's own lines are in the patient's language; the doctor's carry a translation
        return m.audio_langs.filter((l) => l === (s.patient_lang ?? m.lang) || l === m.lang);
      }
      if (audience === "device" && m.speaker === "patient") {
        return m.audio_langs.filter((l) => l === s.doctor_lang);
      }
      if (audience === "doctor" && (m.to === "doctor" || m.to === "both")) {
        return m.audio_langs.filter((l) => l === s.doctor_lang);
      }
      return [];
    },
    [audience],
  );

  const apply = useCallback(
    (next: SessionState, o: { autoplay?: boolean; silentBacklog?: boolean } = {}) => {
      const { autoplay = true, silentBacklog = true } = o;
      const firstLoad = primed.current !== next.id;
      primed.current = next.id;
      setSession(next);
      if (firstLoad) {
        setMessages([...next.messages].sort((a, b) => a.id - b.id));
        lastId.current = next.last_message_id;
      } else {
        if (next.messages.length) {
          setMessages((prev) => {
            const map = new Map(prev.map((m) => [m.id, m]));
            for (const m of next.messages) map.set(m.id, m);
            return [...map.values()].sort((a, b) => a.id - b.id);
          });
        }
        lastId.current = Math.max(lastId.current, next.last_message_id);
      }
      const now = Date.now() / 1000;
      for (const m of next.messages) {
        for (const l of playable(m, next)) {
          const key = `${m.id}:${l}`;
          const oldBacklog = firstLoad && silentBacklog && now - m.ts > backlogWindow;
          if (oldBacklog || !autoplay || !voiceRef.current) queue.markSeen(key);
          else queue.enqueue(key, audioUrl(next.id, m.id, l));
        }
      }
    },
    [playable, queue, backlogWindow],
  );

  // Reset when switching sessions
  useEffect(() => {
    if (primed.current === sessionId) return;
    queue.stop();
    setMessages([]);
    setSession(null);
    lastId.current = 0;
  }, [sessionId, queue]);

  // Poll. Re-fetch a few recent messages too, so late translations / audio show up.
  useEffect(() => {
    if (!sessionId) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      try {
        const s = await api.session(sessionId, Math.max(0, lastId.current - 6));
        if (alive) apply(s);
      } catch {}
      if (alive) timer = setTimeout(tick, 1500);
    };
    void tick();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [sessionId, apply]);

  /** Play a line now, even if it was already heard (Repeat / replay buttons). */
  const replay = useCallback(
    (messageId: number, l: string) => {
      if (!sessionId) return;
      queue.replay(audioUrl(sessionId, messageId, l));
    },
    [queue, sessionId],
  );

  const mergeMessage = useCallback((m: Message) => {
    setMessages((prev) => {
      const map = new Map(prev.map((x) => [x.id, x]));
      map.set(m.id, m);
      return [...map.values()].sort((a, b) => a.id - b.id);
    });
  }, []);

  return { session, messages, apply, replay, mergeMessage, queue, speaking };
}
