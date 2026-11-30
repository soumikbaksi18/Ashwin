"""Ashwin speaking: add a line to the transcript, then synthesise it for its listener.

Text goes out first (the screens show it immediately),
audio follows. Streaming callers use the async generators and forward the events; plain
endpoints await `say_*` and the other screen picks the audio up by polling.
"""

import logging
from collections.abc import AsyncIterator

from app.core.config import get_settings
from app.services import interpret, phrases, sarvam
from app.services.store import Message, Session

log = logging.getLogger(__name__)


async def _tts(msg: Message, lang: str, *, phrase: str | None = None, pace: float | None = None,
               repeat: int = 1) -> bool:
    try:
        if phrase:
            wav = await phrases.audio(phrase, lang, pace)
        else:
            wav = await sarvam.speak(msg.text_in(lang), lang, pace)
    except Exception as exc:
        log.warning("TTS failed: %s", exc)
        return False
    if not wav:
        return False
    msg.audio[lang] = sarvam.repeat_wav(wav, repeat) if repeat > 1 else wav
    return True


async def phrase_to_patient(session: Session, key: str, *, kind: str = "speech", field: str | None = None,
                            prefix_en: str = "", prefix: str = "") -> AsyncIterator[dict]:
    """A fixed device line, in the patient's language. Yields `message` then `audio` events."""
    lang = session.lang
    native = await phrases.text(key, lang)
    english = phrases.en(key, lang)
    msg = session.add_message(speaker="ashwin", to="patient", lang=lang,
                              text=f"{prefix} {native}".strip(), text_en=f"{prefix_en} {english}".strip(),
                              kind=kind, field=field)
    yield {"type": "message", "message": msg.to_dict()}
    if prefix:
        ok = await _tts(msg, phrases.tts_lang(key, lang))
    else:
        ok = await _tts(msg, phrases.tts_lang(key, lang), phrase=key)
    if ok:
        yield {"type": "audio", "message_id": msg.id, "lang": phrases.tts_lang(key, lang)}


async def english_to_patient(session: Session, text_en: str, *, kind: str = "speech", field: str | None = None,
                             suffix_key: str | None = None, pace: float | None = None, repeat: int = 1,
                             terms: list[str] | None = None, speaker: str = "ashwin") -> AsyncIterator[dict]:
    """A dynamic English line (read-back, correction) translated with term locking and spoken."""
    lang = session.lang
    native, _ = await interpret.translate_locked(text_en, "en-IN", lang, terms)
    english = text_en
    if suffix_key:
        native = f"{native} {await phrases.text(suffix_key, lang)}"
        english = f"{text_en} {phrases.en(suffix_key)}"
    msg = session.add_message(speaker=speaker, to="patient", lang=lang, text=native, text_en=english,
                              kind=kind, field=field)
    yield {"type": "message", "message": msg.to_dict()}
    if await _tts(msg, lang, pace=pace, repeat=repeat):
        yield {"type": "audio", "message_id": msg.id, "lang": lang}


async def drain(gen: AsyncIterator[dict]) -> list[dict]:
    """Run a speaking generator to completion outside a stream."""
    return [e async for e in gen]


async def speak_for_doctor(session: Session, msg: Message) -> str | None:
    """The patient's words as speech for the doctor, in the doctor's language. Returns that language
    when audio was made. Skipped when both speak the same language: the doctor already understood."""
    lang = session.doctor_lang
    if lang == session.lang:
        return None
    text = msg.text_in(lang) if lang != "en-IN" else msg.text_en
    if not text:
        return None
    if lang != "en-IN" and lang not in msg.translations:
        try:
            msg.translations[lang] = await sarvam.translate(msg.text_en, "en-IN", lang)
        except Exception as exc:
            log.warning("doctor translation failed: %s", exc)
            return None
        text = msg.translations[lang]
    try:
        wav = await sarvam.speak(text, lang)
    except Exception as exc:
        log.warning("doctor TTS failed: %s", exc)
        return None
    if not wav:
        return None
    msg.audio[lang] = wav
    session.touch()
    return lang


def slow_pace() -> float:
    return get_settings().sarvam_tts_pace_slow
