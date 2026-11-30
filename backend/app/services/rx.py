"""Prescriptions: dictation → table → doctor confirms → read slowly, twice, in the patient's language.

Safety rules:
- Missing or ambiguous dose / frequency / duration are left EMPTY and flagged; never filled in.
- Every drug name and dose the model returns must appear in what the doctor actually said,
  otherwise it is discarded (the model can't invent a drug or a number).
- Drug names, doses, numbers and durations are term-locked through translation.
"""

import logging
import re
import time
from collections.abc import AsyncIterator

from app.services import fallback, interpret, llm, phrases, sarvam, voice
from app.services.store import Rx, RxItem, Session

log = logging.getLogger(__name__)

SYSTEM = """You turn an Indian OPD doctor's spoken prescription (English or Hinglish) into a table.
Reply with ONE JSON object only, exactly this shape:
{"items": [{"drug": "", "dose": "", "frequency": "", "duration": "", "food": "", "slots": []}],
 "advice": ["<non-medicine instructions, e.g. 'ECG today', 'Come back if pain gets worse'>"]}

Rules:
- drug: the medicine name exactly as the doctor said it (brand or generic). Never translate or correct it.
- dose: strength exactly as said, e.g. "40 mg", "500 mg", "5 ml". Empty if not said.
- frequency: one of "Once daily", "Twice daily", "Three times a day", "Four times a day", "Once at night",
  "Only when needed", "Every N hours". Empty if not said or ambiguous.
- duration: e.g. "5 days", "2 weeks", "Continue until review". Empty if not said.
- food: "Before food", "Before breakfast", "After food", "With food", "Empty stomach", or empty.
- slots: times of day for the slip icons, from "morning", "afternoon", "evening", "night".
- NEVER fill in anything the doctor did not say. Leaving a field empty is correct; guessing is dangerous.
- Hinglish: "din mein do baar" = twice daily, "khane ke baad" = after food, "paanch din" = 5 days."""

FREQ_SPOKEN = {
    "Once daily": "once a day",
    "Twice daily": "twice a day, morning and night",
    "Three times a day": "three times a day",
    "Four times a day": "four times a day",
    "Once at night": "once at night",
    "Only when needed": "only when needed",
}


def _norm(s: str) -> str:
    return re.sub(r"\s+", "", s or "").lower()


def _validate(raw: dict, *sources: str) -> dict:
    """Drop any drug name or dose that the doctor didn't actually say."""
    said = _norm(" ".join(sources))
    items = []
    for it in raw.get("items") or []:
        if not isinstance(it, dict):
            continue
        drug, dose = str(it.get("drug") or "").strip(), str(it.get("dose") or "").strip()
        if drug and _norm(drug) not in said:
            log.warning("LLM drug %r not in dictation; blanking", drug)
            drug = ""
        if dose:
            digits = re.findall(r"\d+(?:\.\d+)?", dose)
            if not digits or not all(d in said for d in digits):
                log.warning("LLM dose %r not in dictation; blanking", dose)
                dose = ""
        slots = [s for s in it.get("slots") or [] if s in ("morning", "afternoon", "evening", "night")]
        items.append({"drug": drug, "dose": dose, "frequency": str(it.get("frequency") or "").strip(),
                      "duration": str(it.get("duration") or "").strip(), "food": str(it.get("food") or "").strip(),
                      "slots": slots})
    advice = [str(a).strip() for a in raw.get("advice") or [] if str(a).strip()]
    return {"items": items, "advice": advice}


async def parse(dictation: str, english: str = "") -> dict:
    sources = [dictation, english]
    if llm.enabled():
        try:
            user = f"Doctor said: {dictation}" + (f"\nEnglish translation: {english}" if english and english != dictation else "")
            raw = await llm.chat_json(SYSTEM, user)
            out = _validate(raw, *sources)
            if out["items"] or out["advice"]:
                return out
        except llm.LLMError as exc:
            log.warning("Rx LLM failed, using rules: %s", exc)
    return fallback.parse_rx(english or dictation)


async def dictate(session: Session, dictation: str, english: str = "") -> Rx:
    parsed = await parse(dictation, english)
    session.rx = Rx(
        dictation=dictation.strip(),
        items=[RxItem(**{k: v for k, v in it.items() if k in ("drug", "dose", "frequency", "duration", "food", "slots")})
               for it in parsed["items"]],
        advice=parsed["advice"],
    )
    session.add_message(speaker="doctor", to="doctor", lang=session.doctor_lang, text=dictation.strip(),
                        text_en=english or dictation.strip(), kind="rx")
    session.touch()
    return session.rx


def update(session: Session, items: list[dict], advice: list[str]) -> Rx:
    session.rx.items = [
        RxItem(drug=str(i.get("drug") or "").strip(), dose=str(i.get("dose") or "").strip(),
               frequency=str(i.get("frequency") or "").strip(), duration=str(i.get("duration") or "").strip(),
               food=str(i.get("food") or "").strip(),
               slots=[s for s in i.get("slots") or [] if s in ("morning", "afternoon", "evening", "night")])
        for i in items
    ]
    session.rx.advice = [a.strip() for a in advice if a and a.strip()]
    session.rx.status = "draft"
    session.touch()
    return session.rx


def sentence_en(item: RxItem) -> str:
    freq = FREQ_SPOKEN.get(item.frequency, item.frequency.lower())
    bits = [f"{item.drug} {item.dose}".strip() + ":", f"take {freq}"]
    if item.food:
        bits.append(item.food.lower())
    if item.duration:
        bits.append("continue until the doctor says to stop" if item.duration.startswith("Continue")
                    else f"for {item.duration}")
    return bits[0] + " " + ", ".join(bits[1:]) + "."


async def confirm(session: Session) -> AsyncIterator[dict]:
    """Doctor tapped Confirm: translate each line (term-locked) and read it all out slowly, twice."""
    rx = session.rx
    lang = session.lang
    drug_terms = [i.drug for i in rx.items]
    for item in rx.items:
        item.text, _ = await interpret.translate_locked(sentence_en(item), "en-IN", lang, drug_terms)
    rx.advice_text = [(await interpret.translate_locked(a, "en-IN", lang, drug_terms))[0] for a in rx.advice]

    intro = await phrases.text("rx_intro", lang)
    native = " ".join([intro, *[i.text for i in rx.items], *rx.advice_text])
    english = " ".join([phrases.en("rx_intro"), *[sentence_en(i) for i in rx.items], *rx.advice])
    msg = session.add_message(speaker="ashwin", to="patient", lang=lang, text=native, text_en=english, kind="rx")
    rx.status, rx.message_id, rx.confirmed_at = "confirmed", msg.id, time.time()
    yield {"type": "message", "message": msg.to_dict()}
    try:
        wav = await sarvam.speak(native, lang, voice.slow_pace())
    except Exception as exc:
        log.warning("Rx TTS failed: %s", exc)
        wav = None
    if wav:
        msg.audio[lang] = sarvam.repeat_wav(wav, 2)  # read twice, with a pause between
        yield {"type": "audio", "message_id": msg.id, "lang": lang}
    session.touch()
