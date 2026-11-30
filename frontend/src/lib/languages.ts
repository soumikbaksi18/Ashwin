import type { Message } from "./types";

export interface LangInfo {
  code: string;
  name: string;
  native: string;
  greeting: string;
  /** Device labels, in the patient's own script */
  labels: { patient: string; doctor: string; tap: string; listening: string; repeat: string };
}

const L = (
  code: string,
  name: string,
  native: string,
  greeting: string,
  [patient, doctor, tap, listening, repeat]: string[],
): LangInfo => ({ code, name, native, greeting, labels: { patient, doctor, tap, listening, repeat } });

/** Patient languages. The first six have hand-written device lines on the backend. */
export const LANGS: LangInfo[] = [
  L("hi-IN", "Hindi", "हिन्दी", "नमस्ते", ["मरीज़", "डॉक्टर", "दबाइए और बोलिए", "सुन रहा हूँ…", "फिर से सुनें"]),
  L("bn-IN", "Bengali", "বাংলা", "নমস্কার", ["রোগী", "ডাক্তার", "টিপুন, তারপর বলুন", "শুনছি…", "আবার শুনুন"]),
  L("ta-IN", "Tamil", "தமிழ்", "வணக்கம்", ["நோயாளி", "டாக்டர்", "அழுத்திப் பேசுங்கள்", "கேட்கிறேன்…", "மீண்டும் கேளுங்கள்"]),
  L("te-IN", "Telugu", "తెలుగు", "నమస్కారం", ["రోగి", "డాక్టర్", "నొక్కి మాట్లాడండి", "వింటున్నాను…", "మళ్ళీ వినండి"]),
  L("mr-IN", "Marathi", "मराठी", "नमस्कार", ["रुग्ण", "डॉक्टर", "दाबा आणि बोला", "ऐकत आहे…", "पुन्हा ऐका"]),
  L("en-IN", "English", "English", "Hello", ["Patient", "Doctor", "Tap and speak", "Listening…", "Hear again"]),
  L("kn-IN", "Kannada", "ಕನ್ನಡ", "ನಮಸ್ಕಾರ", ["ರೋಗಿ", "ವೈದ್ಯರು", "ಒತ್ತಿ ಮಾತನಾಡಿ", "ಕೇಳುತ್ತಿದ್ದೇನೆ…", "ಮತ್ತೆ ಕೇಳಿ"]),
  L("ml-IN", "Malayalam", "മലയാളം", "നമസ്കാരം", ["രോഗി", "ഡോക്ടർ", "അമർത്തി സംസാരിക്കൂ", "കേൾക്കുന്നു…", "വീണ്ടും കേൾക്കൂ"]),
  L("gu-IN", "Gujarati", "ગુજરાતી", "નમસ્તે", ["દર્દી", "ડૉક્ટર", "દબાવો અને બોલો", "સાંભળું છું…", "ફરી સાંભળો"]),
  L("pa-IN", "Punjabi", "ਪੰਜਾਬੀ", "ਸਤ ਸ੍ਰੀ ਅਕਾਲ", ["ਮਰੀਜ਼", "ਡਾਕਟਰ", "ਦਬਾਓ ਤੇ ਬੋਲੋ", "ਸੁਣ ਰਿਹਾ ਹਾਂ…", "ਫਿਰ ਸੁਣੋ"]),
  L("od-IN", "Odia", "ଓଡ଼ିଆ", "ନମସ୍କାର", ["ରୋଗୀ", "ଡାକ୍ତର", "ଦବାନ୍ତୁ, କୁହନ୍ତୁ", "ଶୁଣୁଛି…", "ପୁଣି ଶୁଣନ୍ତୁ"]),
];

/** The language tiles shown when detection fails. */
export const TILE_LANGS = LANGS.slice(0, 6);
export const DOCTOR_LANGS = ["en-IN", "hi-IN"] as const;

export const LANG_BY_CODE: Record<string, LangInfo> = Object.fromEntries(LANGS.map((l) => [l.code, l]));

export const lang = (code: string | null | undefined): LangInfo =>
  LANG_BY_CODE[code ?? "hi-IN"] ?? LANG_BY_CODE["hi-IN"];

/** A message's text in the viewer's language, if we have it. */
export function textIn(m: Message, code: string): string | null {
  if (m.lang === code) return m.text;
  if (m.translations[code]) return m.translations[code];
  if (code === "en-IN" && m.text_en) return m.text_en;
  return null;
}

export const sexLabel = (s: string | null) => (s === "F" ? "F" : s === "M" ? "M" : s === "O" ? "O" : "");

export function ago(ts: number, now = Date.now() / 1000): string {
  const s = Math.max(0, Math.round(now - ts));
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  return `${Math.round(m / 60)} h ago`;
}
