import type { FieldKey, Language, Message, Queue, RxItem, SessionState, Status, TurnEvent } from "./types";

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const isForm = init?.body instanceof FormData;
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: isForm ? init?.headers : { "Content-Type": "application/json", ...init?.headers },
  });
  if (!res.ok) {
    let detail = await res.text();
    try {
      detail = JSON.parse(detail).detail ?? detail;
    } catch {}
    throw new Error(typeof detail === "string" ? detail : `API ${res.status}`);
  }
  return res.json() as Promise<T>;
}

const post = (body?: unknown): RequestInit => ({
  method: "POST",
  body: body === undefined ? undefined : JSON.stringify(body),
});
const patch = (body: unknown): RequestInit => ({ method: "PATCH", body: JSON.stringify(body) });

export const api = {
  status: () => apiFetch<Status>("/status"),
  languages: () => apiFetch<Language[]>("/languages"),

  // queue
  queue: () => apiFetch<Queue>("/sessions"),
  createSession: (body: {
    name: string;
    age?: number | null;
    sex?: "F" | "M" | "O" | null;
    patient_lang?: string | null;
    doctor_lang?: string | null;
  }) => apiFetch<SessionState>("/sessions", post(body)),
  session: (id: string, after = 0) => apiFetch<SessionState>(`/sessions/${id}?after=${after}`),
  updateSession: (id: string, body: { patient_lang?: string; doctor_lang?: string; stage?: "ready" | "consult" | "done" }) =>
    apiFetch<SessionState>(`/sessions/${id}`, patch(body)),
  sendToDesk: (id: string) => apiFetch<{ desk: string }>(`/sessions/${id}/desk`, post()),

  // device
  setLanguage: (id: string, lang: string) => apiFetch<SessionState>(`/sessions/${id}/language`, post({ lang })),
  prompt: (id: string, key: "nudge" | "listening" | "closer") =>
    apiFetch<{ message: Message | null }>(`/sessions/${id}/prompt`, post({ key })),

  // dashboard
  askAgain: (id: string, field: FieldKey) => apiFetch<SessionState>(`/sessions/${id}/ask-again`, post({ field })),
  correct: (id: string, messageId: number, text_en: string) =>
    apiFetch<SessionState>(`/sessions/${id}/messages/${messageId}`, patch({ text_en })),
  rxText: (id: string, text: string) => apiFetch<SessionState>(`/sessions/${id}/rx/text`, post({ text })),
  rxAudio: (id: string, audio: Blob) => {
    const form = new FormData();
    form.append("audio", audio, "speech.wav");
    return apiFetch<SessionState>(`/sessions/${id}/rx/dictate`, { method: "POST", body: form });
  },
  rxUpdate: (id: string, items: Partial<RxItem>[], advice: string[]) =>
    apiFetch<SessionState>(`/sessions/${id}/rx`, patch({ items, advice })),
  rxConfirm: (id: string) => apiFetch<SessionState>(`/sessions/${id}/rx/confirm`, post()),
};

export function audioUrl(sessionId: string, messageId: number, lang: string) {
  return `${API_URL}/sessions/${sessionId}/audio/${messageId}?lang=${encodeURIComponent(lang)}`;
}

export function languageNameUrl(lang: string) {
  return `${API_URL}/phrases/${lang}/name/audio`;
}

/**
 * One push-to-talk turn. `speaker` is the button that was held: Nasatya = doctor, Dasra = patient.
 * The backend streams NDJSON events: steps, transcript lines, audio-ready, red flags, done.
 */
export async function streamTurn(
  sessionId: string,
  input: { speaker: "patient" | "doctor"; audio?: Blob; text?: string },
  onEvent: (event: TurnEvent) => void,
): Promise<void> {
  const form = new FormData();
  form.append("speaker", input.speaker);
  if (input.audio) form.append("audio", input.audio, "speech.wav");
  if (input.text) form.append("text", input.text);
  const res = await fetch(`${API_URL}/sessions/${sessionId}/turn`, { method: "POST", body: form });
  if (!res.ok || !res.body) {
    throw new Error(`Turn failed (${res.status}): ${await res.text()}`);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let nl: number;
    while ((nl = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, nl).trim();
      buffer = buffer.slice(nl + 1);
      if (line) onEvent(JSON.parse(line) as TurnEvent);
    }
  }
  if (buffer.trim()) onEvent(JSON.parse(buffer) as TurnEvent);
}
