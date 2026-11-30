"""The waiting-room intake: language → consent → up to 7 questions with read-back → summary.

One question at a time. Each answer is read back ("You said stomach burning for 3 days. Is that
right?"): yes moves on, no asks again. Low confidence means a simple re-ask instead of a guess;
after two failed tries the field is marked "Unclear – please ask directly" for the doctor.
"""

import json
import logging
from collections.abc import AsyncIterator

from app.core.languages import LANGUAGES, language_name
from app.services import fallback, lexicon, llm, phrases, redflags, summary, voice
from app.services.phrases import QUESTION_KEYS
from app.services.store import FIELD_LABELS, FIELDS, UNCLEAR, Message, Session

log = logging.getLogger(__name__)

MIN_CONFIDENCE = 0.6
MAX_ATTEMPTS = 2

SYSTEM = """You are the note-taking brain of Ashwin, a voice interpreter at an Indian hospital OPD desk.
A patient answers intake questions by voice in their own language, often code-mixed with English words
("BP", "sugar", "tablet") or a dialect. You never diagnose and never give advice. You only record what
the patient actually said, in short clinical English.

Reply with ONE JSON object only, exactly this shape:
{"fields": {"<field>": "<short clinical English value>"},
 "confidence": {"<field>": <0.0-1.0>},
 "unclear_spans": ["<exact words from the English text that are ambiguous>"],
 "red_flags": ["<red-flag ids clearly indicated by the patient's words>"],
 "readback_en": "<plain, lay English read-back of what they said for the current question, starting 'You said', at most 14 words, no question mark>",
 "clarify_en": "<if the CURRENT field's answer is unclear: one simple either-or question in plain English, at most 12 words; otherwise empty>"}

Fields:
- chief_complaint: the main problem in clinical English, e.g. "epigastric burning", "chest pain".
- onset_duration: e.g. "3 days", "2 weeks", "since yesterday".
- severity: "Mild" | "Moderate" | "Severe" (add "(7/10)" if they gave a number).
- associated: other symptoms, or "None".
- medications: current medicines exactly as said (never translate drug names or doses), or "None".
- allergies: what they are allergic to, or "None".
- pregnancy: "Yes" | "No" | "Unsure".

Rules:
- Include a field only if the patient actually answered it in THIS turn. You may fill fields other than the
  current one if they were clearly answered (e.g. duration mentioned with the complaint).
- Use the colloquial lexicon below to map everyday phrases to clinical terms.
- Never change drug names, doses or numbers.
- Confidence below 0.6 means you are not sure what they meant. Do not guess; ask with clarify_en.
- Red-flag ids (only these): chest_pain_sweating, breathlessness, pregnancy_bleeding, stroke_signs, fainting,
  infant_fever, suicidal.

Colloquial lexicon:
{lexicon}"""


# ---------------------------------------------------------------- helpers

def next_field(session: Session) -> str | None:
    for key in FIELDS:
        if key == "pregnancy" and not session.needs_pregnancy():
            continue
        if session.intake[key].status in ("pending", "asked"):
            return key
    return None


def script_language(text: str) -> str | None:
    """Language from the script of typed text (Devanagari → Hindi, Tamil script → Tamil …)."""
    ranges = [("hi-IN", 0x0900, 0x097F), ("bn-IN", 0x0980, 0x09FF), ("pa-IN", 0x0A00, 0x0A7F),
              ("gu-IN", 0x0A80, 0x0AFF), ("od-IN", 0x0B00, 0x0B7F), ("ta-IN", 0x0B80, 0x0BFF),
              ("te-IN", 0x0C00, 0x0C7F), ("kn-IN", 0x0C80, 0x0CFF), ("ml-IN", 0x0D00, 0x0D7F)]
    counts: dict[str, int] = {}
    for ch in text:
        cp = ord(ch)
        for code, lo, hi in ranges:
            if lo <= cp <= hi:
                counts[code] = counts.get(code, 0) + 1
    if not counts:
        return None
    best = max(counts, key=counts.get)
    if best == "hi-IN" and any(w in text for w in ("आहे", "नाही", "मला", "तुम्ही", "होय")):
        return "mr-IN"
    return best


async def _extract(session: Session, field: str, native: str, text_en: str, hits: list[dict]) -> dict:
    if llm.enabled():
        try:
            recorded = {k: f.value for k, f in session.intake.items() if f.value}
            p = session.patient
            user = (
                f"Patient: {p.age or '?'} years, sex {p.sex or '?'}. Language: {language_name(session.patient_lang)}.\n"
                f"Current question ({field}): {phrases.en(QUESTION_KEYS[field])}\n"
                f"Already recorded: {json.dumps(recorded, ensure_ascii=False)}\n"
                f"Patient said (original): {native}\n"
                f"English translation: {text_en}\n"
                f"Lexicon matches: {json.dumps([{'said': h['said'], 'clinical': h['clinical']} for h in hits], ensure_ascii=False)}"
            )
            data = await llm.chat_json(SYSTEM.replace("{lexicon}", lexicon.for_prompt(session.patient_lang)), user)
            fields = {k: str(v).strip() for k, v in (data.get("fields") or {}).items() if k in FIELDS and str(v).strip()}
            conf = {}
            for k, v in (data.get("confidence") or {}).items():
                try:
                    conf[k] = float(v)
                except (TypeError, ValueError):
                    pass
            return {
                "fields": fields,
                "confidence": conf,
                "low_conf_spans": [s for s in data.get("unclear_spans") or [] if isinstance(s, str) and s.strip()][:4],
                "red_flags": [f for f in data.get("red_flags") or [] if isinstance(f, str)],
                "clarify_en": str(data.get("clarify_en") or "").strip(),
                "readback_en": str(data.get("readback_en") or "").strip(),
            }
        except llm.LLMError as exc:
            log.warning("intake LLM failed, using rules: %s", exc)
    return fallback.extract(field, text_en, native, hits)


async def _alert_flags(session: Session, new: list[dict]) -> AsyncIterator[dict]:
    for flag in new:
        msg = session.add_message(speaker="ashwin", to="doctor", lang="en-IN", text=f"Red flag: {flag['label']}",
                                  text_en=f"Red flag: {flag['label']}", kind="alert")
        yield {"type": "red_flag", "flag": flag, "message": msg.to_dict()}


# ---------------------------------------------------------------- steps

async def greet(session: Session) -> AsyncIterator[dict]:
    """First words of a visit: consent in the patient's language, or a multilingual hello."""
    if session.lang_confirmed:
        session.stage = "consent"
        async for e in voice.phrase_to_patient(session, "consent", kind="consent"):
            yield e
    else:
        session.stage = "language"
        async for e in voice.phrase_to_patient(session, "choose_lang", kind="question"):
            yield e


async def set_language(session: Session, lang: str) -> AsyncIterator[dict]:
    """Patient tapped a language tile (it already said its own name aloud)."""
    session.patient_lang = lang
    session.lang_confirmed = True
    session.pending_lang = None
    session.show_tiles = False
    session.stage = "consent"
    async for e in voice.phrase_to_patient(session, "consent", kind="consent"):
        yield e


async def ask(session: Session, field: str) -> AsyncIterator[dict]:
    session.current_field = field
    if session.intake[field].status == "pending":
        session.intake[field].status = "asked"
    async for e in voice.phrase_to_patient(session, QUESTION_KEYS[field], kind="question", field=field):
        yield e


async def advance(session: Session) -> AsyncIterator[dict]:
    """Ask the next unanswered question, or wrap up.

    A doctor's "Ask again" (return_stage set) re-asks just that one field, then goes back.
    """
    field = None if session.return_stage else next_field(session)
    if field:
        async for e in ask(session, field):
            yield e
        return
    session.current_field = None
    session.summary = summary.build(session)
    session.stage = session.return_stage or "ready"
    session.return_stage = None
    yield {"type": "intake_complete"}
    async for e in voice.phrase_to_patient(session, "thanks_done"):
        yield e


async def reask(session: Session, field: str) -> AsyncIterator[dict]:
    """Doctor tapped "Ask again" on the dashboard: reopen a field and ask it on the device."""
    f = session.intake[field]
    f.status, f.value, f.confidence, f.attempts, f.quote, f.terms = "asked", "", 0.0, 0, "", []
    session.pending_readback = None
    if session.stage in ("ready", "consult"):
        session.return_stage = session.stage
    session.stage = "intake"
    session.current_field = field
    async for e in voice.phrase_to_patient(session, "doctor_reask"):
        yield e
    async for e in ask(session, field):
        yield e


# ---------------------------------------------------------------- patient turns by stage

async def on_language(session: Session, native: str, text_en: str, detected: str | None) -> AsyncIterator[dict]:
    if session.pending_lang:
        yn = fallback.yes_no(native, text_en)
        if yn == "yes":
            async for e in set_language(session, session.pending_lang):
                yield e
            return
        if yn == "no":
            session.pending_lang = None
            session.patient_lang = None
            session.show_tiles = True
            async for e in voice.phrase_to_patient(session, "tiles"):
                yield e
            return
    lang = detected if detected in LANGUAGES else None
    if lang:
        session.patient_lang = lang
        session.pending_lang = lang
        async for e in voice.phrase_to_patient(session, "lang_confirm", kind="question"):
            yield e
        return
    session.lang_attempts += 1
    session.show_tiles = True
    async for e in voice.phrase_to_patient(session, "tiles"):
        yield e


async def on_consent(session: Session, native: str, text_en: str) -> AsyncIterator[dict]:
    yn = fallback.yes_no(native, text_en)
    if yn == "yes":
        session.stage = "intake"
        async for e in advance(session):
            yield e
    elif yn == "no":
        for f in session.intake.values():
            f.status = "skipped"
        session.summary = summary.build(session, declined=True)
        session.stage = "ready"
        async for e in voice.phrase_to_patient(session, "consent_no"):
            yield e
    else:
        async for e in voice.phrase_to_patient(session, "consent", kind="consent"):
            yield e


async def on_answer(session: Session, pmsg: Message, native: str, text_en: str, hits: list[dict]) -> AsyncIterator[dict]:
    pending = session.pending_readback
    if pending:
        yn = fallback.yes_no(native, text_en)
        field = pending["field"]
        if yn == "yes":
            for key, value in pending["values"].items():
                f = session.intake[key]
                f.value, f.status = value, "confirmed"
                f.confidence = pending["confidence"].get(key, 0.8)
                f.quote = pending["quote"]
                f.terms = pending["terms"]
            session.pending_readback = None
            async for e in advance(session):
                yield e
            return
        session.pending_readback = None
        if yn == "no":
            f = session.intake[field]
            f.attempts += 1
            if f.attempts >= MAX_ATTEMPTS:
                async for e in _give_up(session, field):
                    yield e
                return
            async for e in voice.phrase_to_patient(session, "ask_again"):
                yield e
            async for e in ask(session, field):
                yield e
            return
        # Neither yes nor no: they corrected themselves with a fresh answer to the same question
        session.current_field = field

    field = session.current_field or next_field(session)
    if not field:
        async for e in advance(session):
            yield e
        return
    pmsg.field = field
    data = await _extract(session, field, native, text_en, hits)
    new = redflags.update(session, data.get("red_flags"))
    async for e in _alert_flags(session, new):
        yield e

    f = session.intake[field]
    value = data["fields"].get(field, "")
    conf = data["confidence"].get(field, 0.0 if not value else 0.7)
    if not value or conf < MIN_CONFIDENCE:
        pmsg.low_conf = data.get("low_conf_spans") or ([text_en or native] if (text_en or native) else [])
        f.attempts += 1
        yield {"type": "low_confidence", "message_id": pmsg.id, "field": field}
        if f.attempts >= MAX_ATTEMPTS:
            async for e in _give_up(session, field):
                yield e
            return
        if data.get("clarify_en"):
            async for e in voice.english_to_patient(session, data["clarify_en"], kind="question", field=field):
                yield e
        else:
            async for e in voice.phrase_to_patient(session, "ask_again"):
                yield e
            async for e in ask(session, field):
                yield e
        return

    # Other questions the patient already answered in the same breath are confirmed together
    values = {field: value}
    for key, v in data["fields"].items():
        if key == field or key not in session.intake or session.intake[key].status in ("confirmed", "unclear"):
            continue
        if key == "pregnancy" and not session.needs_pregnancy():
            continue
        if data["confidence"].get(key, 0.7) >= MIN_CONFIDENCE:
            values[key] = v
    if data.get("low_conf_spans"):
        pmsg.low_conf = data["low_conf_spans"]
    session.pending_readback = {
        "field": field, "values": values, "confidence": data["confidence"], "quote": native,
        "terms": [{"said": h["said"], "clinical": h["clinical"]} for h in hits],
    }
    text = data.get("readback_en") or _template_readback(session, field, value, values)
    # Medicine names in the answer are read back verbatim, never translated
    terms = [value] if field in ("medications", "allergies") and value != "None" else None
    async for e in voice.english_to_patient(session, text, kind="readback", field=field, suffix_key="readback_q",
                                            terms=terms):
        yield e


def _lay(term: str) -> str:
    """'dyspnoea (breathlessness)' → 'breathlessness': read-backs use the everyday word."""
    out = []
    for part in term.split(";"):
        part = part.strip()
        if "(" in part and part.endswith(")"):
            part = part[part.index("(") + 1:-1]
        out.append(part)
    return "; ".join(p for p in out if p)


def _template_readback(session: Session, field: str, value: str, values: dict) -> str:
    chief = _lay(values.get("chief_complaint") or session.intake["chief_complaint"].value)
    if field == "chief_complaint" and "onset_duration" in values:
        text = fallback.readback("onset_duration", values["onset_duration"], chief)
    elif field == "onset_duration":
        text = fallback.readback(field, value, chief)
    else:
        text = fallback.readback(field, _lay(value) if field in ("chief_complaint", "associated") else value)
    if field == "chief_complaint" and "severity" in values:
        text += f" It is {values['severity'].lower()}."
    return text


async def _give_up(session: Session, field: str) -> AsyncIterator[dict]:
    f = session.intake[field]
    f.status, f.value, f.confidence = "unclear", UNCLEAR, 0.0
    session.add_message(speaker="ashwin", to="doctor", lang="en-IN",
                        text=f"{FIELD_LABELS[field]}: unclear after {f.attempts} tries – please ask directly.",
                        text_en=f"{FIELD_LABELS[field]}: unclear after {f.attempts} tries – please ask directly.",
                        kind="notice", field=field)
    async for e in voice.phrase_to_patient(session, "unclear"):
        yield e
    async for e in advance(session):
        yield e
