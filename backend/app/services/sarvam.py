"""Sarvam AI client: speech-to-text, translation, text-to-speech, language ID.

Every function degrades gracefully without a key:
translate() passes text through, speak() returns None, transcribe() raises SarvamError.
"""

import array
import asyncio
import base64
import io
import logging
import math
import re
import wave

import httpx

from app.core.config import get_settings

log = logging.getLogger(__name__)

TTS_LANGS = {"bn-IN", "en-IN", "gu-IN", "hi-IN", "kn-IN", "ml-IN", "mr-IN", "od-IN", "pa-IN", "ta-IN", "te-IN"}


class SarvamError(RuntimeError):
    pass


def enabled() -> bool:
    return get_settings().sarvam_enabled


def _headers() -> dict[str, str]:
    return {"api-subscription-key": get_settings().sarvam_api_key}


def _url(path: str) -> str:
    return f"{get_settings().sarvam_base_url.rstrip('/')}{path}"


_RETRY_STATUS = {429, 502, 503, 504}
_RETRIES = 3


async def _post(client: httpx.AsyncClient, path: str, **kwargs) -> dict:
    """POST with a short backoff on rate limits and gateway blips (honours Retry-After)."""
    for attempt in range(_RETRIES + 1):
        res = await client.post(_url(path), headers=_headers(), **kwargs)
        if res.status_code in _RETRY_STATUS and attempt < _RETRIES:
            try:
                wait = float(res.headers.get("retry-after", ""))
            except ValueError:
                wait = 0.6 * 2**attempt
            await asyncio.sleep(min(max(wait, 0.2), 6.0))
            continue
        if res.status_code >= 400:
            raise SarvamError(f"{path} -> {res.status_code}: {res.text[:300]}")
        return res.json()
    raise SarvamError(f"{path} -> retries exhausted")


# ---------------------------------------------------------------- speech to text

async def transcribe(
    audio: bytes,
    filename: str = "audio.wav",
    content_type: str = "audio/wav",
    language_code: str | None = None,
    mode: str = "transcribe",
) -> tuple[str, str | None]:
    """Returns (transcript, detected language code). mode='translate' returns English."""
    if not enabled():
        raise SarvamError("Sarvam API key not configured")
    s = get_settings()
    data = {"model": s.sarvam_stt_model, "language_code": language_code or "unknown", "mode": mode}
    files = {"file": (filename, audio, content_type)}
    async with httpx.AsyncClient(timeout=45) as client:
        body = await _post(client, "/speech-to-text", data=data, files=files)
    return (body.get("transcript") or "").strip(), body.get("language_code")


async def transcribe_both(
    audio: bytes, filename: str, content_type: str, hint: str | None
) -> tuple[str, str, str | None]:
    """Native transcript and English translation in parallel (two calls, one round trip).

    Returns (native, english, detected_lang). Raises SarvamError if the native call fails.
    """
    native_res, en_res = await asyncio.gather(
        transcribe(audio, filename, content_type, hint, mode="transcribe"),
        transcribe(audio, filename, content_type, hint, mode="translate"),
        return_exceptions=True,
    )
    if isinstance(native_res, BaseException):
        raise SarvamError(str(native_res))
    native, detected = native_res
    english = en_res[0] if not isinstance(en_res, BaseException) else ""
    return native, english, detected


# ---------------------------------------------------------------- translation

async def translate(text: str, source: str | None, target: str) -> str:
    text = (text or "").strip()
    if not text or (source and source == target):
        return text
    if not enabled():
        return text
    s = get_settings()
    chunks = _chunk(text, 900)  # mayura caps input at 1000 chars
    out = []
    async with httpx.AsyncClient(timeout=30) as client:
        for chunk in chunks:
            # sarvam-translate gives the most natural native text but needs a known source;
            # mayura can auto-detect the source language.
            model = s.sarvam_translate_model if source and source != "auto" else "mayura:v1"
            payload = {
                "input": chunk,
                "source_language_code": source or "auto",
                "target_language_code": target,
                "model": model,
            }
            if model.startswith("mayura"):
                payload["mode"] = "formal"
            try:
                body = await _post(client, "/translate", json=payload)
            except SarvamError:
                payload.pop("mode", None)  # retry with defaults
                body = await _post(client, "/translate", json=payload)
            out.append(body.get("translated_text") or chunk)
    return " ".join(out).strip()


async def translate_detect(text: str, target: str = "en-IN") -> tuple[str, str | None]:
    """Translate from an unknown language; returns (translation, detected source language).

    One call instead of language-ID + translate. Handles romanised input ("pet mein jalan").
    """
    text = (text or "").strip()
    if not text or not enabled():
        return text, None
    payload = {"input": text[:1000], "source_language_code": "auto", "target_language_code": target,
               "model": "mayura:v1", "mode": "formal"}
    async with httpx.AsyncClient(timeout=30) as client:
        body = await _post(client, "/translate", json=payload)
    return (body.get("translated_text") or text).strip(), body.get("source_language_code")


async def detect_language(text: str) -> str | None:
    if not enabled() or not text.strip():
        return None
    async with httpx.AsyncClient(timeout=15) as client:
        body = await _post(client, "/text-lid", json={"input": text[:1000]})
    return body.get("language_code")


# ---------------------------------------------------------------- text to speech

_SENTENCE_END = re.compile(r"(?<=[.!?।॥])\s+")


async def speak(text: str, lang: str, pace: float | None = None) -> bytes | None:
    """Text to speech. Returns WAV bytes, or None if unavailable.

    Sentences are synthesised in parallel and stitched together, so a two-sentence
    reply costs about as long as its longest sentence.
    """
    text = (text or "").strip()
    if not text or not enabled() or lang not in TTS_LANGS:
        return None
    parts = [p for p in _SENTENCE_END.split(text) if p.strip()]
    if len(parts) <= 1:
        return await _speak_one(text, lang, pace)
    clips = await asyncio.gather(*(_speak_one(p, lang, pace) for p in parts))
    clips = [c for c in clips if c]
    try:
        return join_wavs(clips) if clips else None
    except (wave.Error, EOFError) as exc:  # unexpected format: fall back to one request
        log.info("could not join wav clips (%s); synthesising in one go", exc)
        return await _speak_one(text, lang, pace)


async def _speak_one(text: str, lang: str, pace: float | None = None) -> bytes | None:
    s = get_settings()
    payload = {
        "text": text[:2400],
        "language_code": lang,
        "speaker": s.sarvam_tts_speaker,
        "model": s.sarvam_tts_model,
        "pace": pace or s.sarvam_tts_pace,
    }
    async with httpx.AsyncClient(timeout=45) as client:
        try:
            body = await _post(client, "/text-to-speech", json=payload)
        except SarvamError as exc:
            # Older API revisions call the field target_language_code
            log.info("TTS retry with target_language_code: %s", exc)
            payload["target_language_code"] = payload.pop("language_code")
            body = await _post(client, "/text-to-speech", json=payload)
    audios = body.get("audios") or []
    if not audios:
        return None
    return base64.b64decode("".join(audios[:1]))


# ---------------------------------------------------------------- wav helpers

def join_wavs(clips: list[bytes], gap_ms: int = 0) -> bytes:
    """Concatenate WAV clips of the same format, optionally with silence between them."""
    if len(clips) == 1 and not gap_ms:
        return clips[0]
    out = io.BytesIO()
    with wave.open(io.BytesIO(clips[0])) as first:
        params = first.getparams()
    nch, width, rate = params[:3]
    silence = b"\x00" * (int(rate * gap_ms / 1000) * nch * width)
    with wave.open(out, "wb") as w:
        w.setparams(params)
        for i, clip in enumerate(clips):
            with wave.open(io.BytesIO(clip)) as r:
                if (r.getnchannels(), r.getsampwidth(), r.getframerate()) != (nch, width, rate):
                    raise wave.Error("mismatched wav formats")
                if i and silence:
                    w.writeframes(silence)
                w.writeframes(r.readframes(r.getnframes()))
    return out.getvalue()


def repeat_wav(clip: bytes, times: int = 2, gap_ms: int = 1200) -> bytes:
    """Play the same clip `times` times with a pause between (prescriptions are read twice)."""
    try:
        return join_wavs([clip] * times, gap_ms=gap_ms)
    except (wave.Error, EOFError):
        return clip


def wav_stats(audio: bytes) -> tuple[float, float] | None:
    """(duration in seconds, RMS loudness 0..1) for 16-bit PCM WAV, or None if not parseable."""
    try:
        with wave.open(io.BytesIO(audio)) as r:
            if r.getsampwidth() != 2:
                return None
            frames = r.readframes(r.getnframes())
            duration = r.getnframes() / float(r.getframerate() or 1)
    except (wave.Error, EOFError):
        return None
    samples = array.array("h")
    samples.frombytes(frames[: len(frames) - len(frames) % 2])
    if not samples:
        return duration, 0.0
    # Loudest 100 ms window: a quiet speaker in a long clip still counts as speech
    win = max(1, int(len(samples) / max(duration, 0.001) * 0.1))
    peak = 0.0
    for start in range(0, len(samples), win):
        chunk = samples[start:start + win]
        rms = math.sqrt(sum(x * x for x in chunk) / len(chunk)) / 32768
        peak = max(peak, rms)
    return duration, peak


def _chunk(text: str, size: int) -> list[str]:
    if len(text) <= size:
        return [text]
    parts, cur = [], ""
    for sentence in text.replace("\n", " ").split(". "):
        piece = sentence if sentence.endswith(".") else sentence + ". "
        if len(cur) + len(piece) > size and cur:
            parts.append(cur.strip())
            cur = ""
        cur += piece
    if cur.strip():
        parts.append(cur.strip())
    return parts
