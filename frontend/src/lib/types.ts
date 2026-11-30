export type Stage = "language" | "consent" | "intake" | "ready" | "consult" | "done";
export type Speaker = "patient" | "doctor" | "ashwin";
export type FieldKey =
  | "chief_complaint"
  | "onset_duration"
  | "severity"
  | "associated"
  | "medications"
  | "allergies"
  | "pregnancy";

export interface Language {
  code: string;
  name: string;
  native: string;
  greeting: string;
  curated: boolean;
}

export interface LexiconHit {
  said: string;
  clinical: string;
}

export interface Message {
  id: number;
  speaker: Speaker;
  to: "patient" | "doctor" | "both";
  lang: string;
  text: string;
  text_en: string;
  translations: Record<string, string>;
  audio_langs: string[];
  /** speech | question | readback | consent | notice | alert | rx */
  kind: string;
  field: FieldKey | null;
  /** English phrases the doctor should re-check (amber underline) */
  low_conf: string[];
  lexicon: LexiconHit[];
  corrected: boolean;
  ts: number;
}

export interface IntakeField {
  key: FieldKey;
  label: string;
  value: string;
  status: "pending" | "asked" | "confirmed" | "unclear" | "skipped";
  quote: string;
  confidence: number;
  attempts: number;
  terms: LexiconHit[];
}

export interface RedFlag {
  id: string;
  label: string;
  evidence: string;
  ts: number;
}

export interface Summary {
  hpi: string;
  rows: { key: FieldKey; label: string; value: string; status: string; unclear: boolean; quote: string; terms: LexiconHit[] }[];
  red_flags: string[];
  quotes: string[];
  terms: LexiconHit[];
  unclear: string[];
  declined: boolean;
  language: string;
  built_at: number;
}

export interface RxItem {
  drug: string;
  dose: string;
  frequency: string;
  duration: string;
  food: string;
  slots: ("morning" | "afternoon" | "evening" | "night")[];
  /** the instruction in the patient's language (after Confirm) */
  text: string;
  missing: string[];
}

export interface Rx {
  dictation: string;
  items: RxItem[];
  advice: string[];
  advice_text: string[];
  status: "draft" | "confirmed";
  complete: boolean;
  message_id: number | null;
  confirmed_at: number | null;
}

export interface Patient {
  name: string;
  age: number | null;
  sex: "F" | "M" | "O" | null;
}

export interface SessionState {
  id: string;
  token: number;
  patient: Patient;
  patient_lang: string | null;
  doctor_lang: string;
  lang_confirmed: boolean;
  stage: Stage;
  show_tiles: boolean;
  current_field: FieldKey | null;
  awaiting_confirm: boolean;
  intake: IntakeField[];
  intake_done: number;
  intake_total: number;
  red_flags: RedFlag[];
  priority: boolean;
  summary: Summary | null;
  rx: Rx;
  quotes: string[];
  messages: Message[];
  last_message_id: number;
  created_at: number;
  updated_at: number;
}

export interface QueueItem {
  id: string;
  token: number;
  patient: Patient;
  patient_lang: string | null;
  stage: Stage;
  priority: boolean;
  red_flags: string[];
  chief_complaint: string;
  intake_done: number;
  intake_total: number;
  rx_status: "draft" | "confirmed" | null;
  created_at: number;
  updated_at: number;
}

export interface Queue {
  desk: string | null;
  queue: QueueItem[];
}

export interface Status {
  clinic: { name: string; doctor: string; doctor_lang: string };
  frontend_url: string;
  integrations: { sarvam: boolean; llm: boolean; llm_model?: string; stt_model?: string; tts_model?: string };
}

export type TurnEvent =
  | { type: "step"; step: "hearing" | "understanding" | "thinking" | "speaking" }
  | { type: "message"; message: Message }
  | { type: "audio"; message_id: number; lang: string }
  | { type: "red_flag"; flag: RedFlag; message: Message }
  | { type: "low_confidence"; message_id: number; field: FieldKey | null }
  | { type: "intake_complete" }
  | { type: "ignored"; reason: "short" | "empty" }
  | { type: "error"; message: string }
  | { type: "done"; session: SessionState };
