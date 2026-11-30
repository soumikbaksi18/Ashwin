"""One push-to-talk turn: hear → understand → route by stage → speak (streamed as events).

The button that was held tells us who is speaking (Nasatya = doctor, Dasra = patient), so
there's no speaker diarisation and no guessing the language of the doctor.

Event shapes (one JSON object per NDJSON line):
  {"type": "step", "step": "hearing" | "understanding" | "thinking" | "speaking"}
  {"type": "message", "message": Message}          a new transcript line (text before audio)
  {"type": "audio", "message_id": int, "lang": str} TTS ready → GET /sessions/{id}/audio/{mid}?lang=
  {"type": "red_flag", "flag": {...}, "message": Message}
  {"type": "low_confidence", "message_id": int, "field": str}
  {"type": "intake_complete"}
  {"type": "ignored", "reason": "short" | "empty"}
  {"type": "error", "message": str}
  {"type": "done", "session": Session}
"""

import logging
from collections.abc import AsyncIterator

from app.core.languages import LANGUAGES
from app.services import fallback, intake, interpret, lexicon, redflags, sarvam, voice
from app.services.store import Session

log = logging.getLogger(__name__)

MIN_SECONDS = 0.5  # ignore clips shorter than half a second (button bumps)
QUIET_RMS = 0.006  # loudest 100 ms window below this: "please come a little closer"


async def turn(
    session: Session,
    speaker: str,
    audio: bytes | None = None,
    filename: str = "audio.wav",
    content_type: str = "audio/wav",
    text: str | None = None,
) -> AsyncIterator[dict]:
    after = session._seq
    async with session.lock:
        async for event in _turn(session, speaker, audio, filename, content_type, text):
            yield event
        yield {"type": "done", "session": session.to_dict(after=after)}


async def _turn(session: Session, speaker: str, audio: bytes | None, filename: str, content_type: str,
                text: str | None) -> AsyncIterator[dict]:
    native, text_en, detected = (text or "").strip(), "", None

    # 1. Hear
    if audio:
        stats = sarvam.wav_stats(audio)
        if stats and stats[0] < MIN_SECONDS:
            yield {"type": "ignored", "reason": "short"}
            return
        if stats and stats[1] < QUIET_RMS and speaker == "patient":
            async for e in voice.phrase_to_patient(session, "closer"):
                yield e
            return
        yield {"type": "step", "step": "hearing"}
        if not sarvam.enabled():
            yield {"type": "error", "message": "Voice needs a SARVAM_API_KEY in backend/.env. Use the dev text box instead."}
            return
        if speaker == "patient":
            hint = session.patient_lang if session.lang_confirmed else None
        else:
            hint = session.doctor_lang
        try:
            native, text_en, detected = await sarvam.transcribe_both(audio, filename, content_type, hint)
        except sarvam.SarvamError as exc:
            log.warning("STT failed: %s", exc)
            yield {"type": "error", "message": "Could not hear that clearly. Please try again."}
            return
        finally:
            audio = None  # the patient's voice is never kept
        if not native.strip():
            yield {"type": "ignored", "reason": "empty"}
            if speaker == "patient":
                async for e in voice.phrase_to_patient(session, "closer"):
                    yield e
            return

    yield {"type": "step", "step": "understanding"}
    if speaker == "doctor":
        async for e in _doctor(session, native, text_en):
            yield e
    else:
        async for e in _patient(session, native, text_en, detected):
            yield e


# ---------------------------------------------------------------- patient (Dasra)

async def _patient(session: Session, native: str, text_en: str, detected: str | None) -> AsyncIterator[dict]:
    # Typed input (dev box / tests): work out the language and the English ourselves
    if not text_en:
        if session.lang_confirmed and session.patient_lang:
            text_en = await sarvam.translate(native, session.patient_lang, "en-IN")
        else:
            text_en, detected = await sarvam.translate_detect(native, "en-IN")
    if not detected or detected not in LANGUAGES:
        detected = intake.script_language(native) or detected

    hits = lexicon.match(native, text_en, lang=session.patient_lang or detected)
    in_lang = session.patient_lang or detected or "hi-IN"
    pmsg = session.add_message(speaker="patient", to="doctor", lang=in_lang, text=native, text_en=text_en,
                               lexicon=[{"said": h["said"], "clinical": h["clinical"]} for h in hits],
                               field=session.current_field if session.stage == "intake" else None)
    if session.stage in ("intake", "ready", "consult") and len(native) > 3 and not fallback.is_short(native, 2):
        session.quotes.append(native)
    yield {"type": "message", "message": pmsg.to_dict()}

    yield {"type": "step", "step": "thinking"}
    stage = session.stage
    if stage == "language":
        gen = intake.on_language(session, native, text_en, detected)
    elif stage == "consent":
        gen = intake.on_consent(session, native, text_en)
    elif stage == "intake":
        gen = intake.on_answer(session, pmsg, native, text_en, hits)
    else:
        gen = _patient_consult(session, pmsg)
    spoke = False
    async for e in gen:
        if e["type"] == "message" and not spoke:
            spoke = True
            yield {"type": "step", "step": "speaking"}
        yield e


async def _patient_consult(session: Session, pmsg) -> AsyncIterator[dict]:
    """During the consultation the patient's words go to the doctor as English text (and voice)."""
    new = redflags.update(session)
    for flag in new:
        msg = session.add_message(speaker="ashwin", to="doctor", lang="en-IN", text=f"Red flag: {flag['label']}",
                                  text_en=f"Red flag: {flag['label']}", kind="alert")
        yield {"type": "red_flag", "flag": flag, "message": msg.to_dict()}
    if not pmsg.text_en.strip():
        pmsg.low_conf = [pmsg.text]
        yield {"type": "low_confidence", "message_id": pmsg.id, "field": None}
    # Spoken inside the turn (not in the background) so the device knows when the line has been
    # said, and only then opens the doctor's mic: hands-free turn-taking without recording itself.
    yield {"type": "step", "step": "speaking"}
    lang = await voice.speak_for_doctor(session, pmsg)
    if lang:
        yield {"type": "audio", "message_id": pmsg.id, "lang": lang}


# ---------------------------------------------------------------- doctor (Nasatya)

async def _doctor(session: Session, native: str, text_en: str) -> AsyncIterator[dict]:
    """The doctor speaks English / Hinglish; the patient hears it in their language."""
    if not text_en:
        text_en = native if session.doctor_lang == "en-IN" else await sarvam.translate(native, session.doctor_lang, "en-IN")
    if session.stage == "ready":
        session.stage = "consult"
    target = session.lang
    source = session.doctor_lang
    yield {"type": "step", "step": "thinking"}
    translated, _ = await interpret.translate_locked(native, source, target, [i.drug for i in session.rx.items])
    msg = session.add_message(speaker="doctor", to="patient", lang=source, text=native, text_en=text_en,
                              translations={target: translated})
    yield {"type": "step", "step": "speaking"}
    yield {"type": "message", "message": msg.to_dict()}
    try:
        wav = await sarvam.speak(translated, target)
    except Exception as exc:
        log.warning("TTS failed: %s", exc)
        wav = None
    if wav:
        msg.audio[target] = wav
        yield {"type": "audio", "message_id": msg.id, "lang": target}


# ---------------------------------------------------------------- dashboard actions

async def correct(session: Session, mid: int, text_en: str) -> AsyncIterator[dict]:
    """The doctor fixed a line on the dashboard. The fix is re-spoken to the patient."""
    msg = session.find_message(mid)
    if not msg:
        return
    text_en = text_en.strip()
    msg.text_en = text_en
    msg.corrected = True
    msg.low_conf = []
    if msg.speaker == "patient":
        # What the doctor understood, checked with the patient
        if msg.field and msg.field in session.intake:
            f = session.intake[msg.field]
            if f.status in ("confirmed", "unclear", "asked"):
                f.value, f.status, f.confidence = text_en, "confirmed", 1.0
                if session.summary:
                    from app.services import summary
                    session.summary = summary.build(session)
        async for e in voice.english_to_patient(session, f"The doctor understood: {text_en}.", kind="readback",
                                                suffix_key="readback_q"):
            yield e
    else:
        lang = session.lang
        translated, _ = await interpret.translate_locked(text_en, "en-IN", lang, [i.drug for i in session.rx.items])
        msg.translations[lang] = translated
        msg.audio.pop(lang, None)
        async for e in voice.english_to_patient(session, text_en, kind="speech", speaker="doctor"):
            yield e
    session.touch()
