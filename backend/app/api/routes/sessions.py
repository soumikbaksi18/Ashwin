import json
import logging

from fastapi import APIRouter, File, Form, HTTPException, Response, UploadFile
from fastapi.responses import StreamingResponse

from app.core.languages import DOCTOR_LANGS, LANGUAGES
from app.schemas.session import (
    AskAgain,
    Correction,
    CreateSession,
    Prompt,
    RxText,
    RxUpdate,
    SetLanguage,
    TextTurn,
    UpdateSession,
)
from app.services import agent, intake, rx, sarvam, store, voice
from app.services.store import FIELDS, Session

log = logging.getLogger(__name__)
router = APIRouter(prefix="/sessions", tags=["sessions"])


def _get(session_id: str) -> Session:
    session = store.get(session_id)
    if not session:
        raise HTTPException(404, "Session not found")
    return session


def _ndjson(gen):
    async def stream():
        try:
            async for event in gen:
                yield json.dumps(event, ensure_ascii=False) + "\n"
        except Exception as exc:  # surface failures to the UI instead of a dropped stream
            log.exception("turn failed")
            yield json.dumps({"type": "error", "message": f"Something went wrong: {exc}"}) + "\n"

    return StreamingResponse(stream(), media_type="application/x-ndjson", headers={"Cache-Control": "no-cache"})


# ---------------------------------------------------------------- queue

@router.post("")
async def create_session(body: CreateSession) -> dict:
    session = store.create(body.name, body.age, body.sex, body.patient_lang, body.doctor_lang)
    if body.desk:
        store.set_desk(session.id)
    if body.greet:
        async with session.lock:
            await voice.drain(intake.greet(session))
    return session.to_dict()


@router.get("")
def list_sessions() -> dict:
    return {"desk": store.desk_id(), "queue": [s.queue_item() for s in store.queue()]}


@router.get("/{session_id}")
def get_session(session_id: str, after: int = 0) -> dict:
    return _get(session_id).to_dict(after=after)


@router.patch("/{session_id}")
async def update_session(session_id: str, body: UpdateSession) -> dict:
    session = _get(session_id)
    if body.patient_lang in LANGUAGES:
        session.patient_lang = body.patient_lang
        session.lang_confirmed = True
        session.show_tiles = False
        session.pending_lang = None
        if session.stage == "language":
            async with session.lock:
                await voice.drain(intake.set_language(session, body.patient_lang))
    if body.doctor_lang in DOCTOR_LANGS:
        session.doctor_lang = body.doctor_lang
    if body.stage:
        session.stage = body.stage
        if body.stage == "done" and store.desk_id() == session.id:
            store.set_desk(None)
    session.touch()
    return session.to_dict()


@router.post("/{session_id}/desk")
def send_to_desk(session_id: str) -> dict:
    _get(session_id)
    store.set_desk(session_id)
    return {"desk": session_id}


@router.get("/{session_id}/audio/{message_id}")
def get_audio(session_id: str, message_id: int, lang: str | None = None) -> Response:
    msg = _get(session_id).find_message(message_id)
    if not msg or not msg.audio:
        raise HTTPException(404, "No audio")
    wav = msg.audio.get(lang) if lang else next(iter(msg.audio.values()))
    if not wav:
        raise HTTPException(404, "No audio in that language")
    return Response(content=wav, media_type="audio/wav", headers={"Cache-Control": "max-age=3600"})


# ---------------------------------------------------------------- the device (push-to-talk)

@router.post("/{session_id}/turn")
async def voice_turn(
    session_id: str,
    speaker: str = Form(default="patient"),
    audio: UploadFile | None = File(default=None),
    text: str | None = Form(default=None),
):
    session = _get(session_id)
    if speaker not in ("patient", "doctor"):
        raise HTTPException(400, "speaker must be patient or doctor")
    data = await audio.read() if audio else None
    if not data and not (text and text.strip()):
        raise HTTPException(400, "Send audio or text")
    return _ndjson(agent.turn(
        session,
        speaker,
        audio=data,
        filename=(audio.filename if audio else None) or "audio.wav",
        content_type=(audio.content_type if audio else None) or "audio/wav",
        text=text,
    ))


@router.post("/{session_id}/text")
async def text_turn(session_id: str, body: TextTurn):
    if not body.text.strip():
        raise HTTPException(400, "Nothing to say")
    return _ndjson(agent.turn(_get(session_id), body.speaker, text=body.text))


@router.post("/{session_id}/language")
async def set_language(session_id: str, body: SetLanguage) -> dict:
    session = _get(session_id)
    if body.lang not in LANGUAGES:
        raise HTTPException(400, "Unsupported language")
    async with session.lock:
        await voice.drain(intake.set_language(session, body.lang))
    return session.to_dict()


@router.post("/{session_id}/prompt")
async def prompt(session_id: str, body: Prompt) -> dict:
    """The device asks Ashwin to say a fixed line: a silence nudge ("press the button" / "I am listening") or "come closer"."""
    session = _get(session_id)
    async with session.lock:
        events = await voice.drain(voice.phrase_to_patient(session, body.key))
    if not events:
        return {"message": None}
    # The message event goes out before its audio exists: report the audio too, so the device can
    # play it straight away instead of waiting for the next poll.
    message = dict(events[0]["message"])
    message["audio_langs"] = sorted({*message.get("audio_langs", []), *(e["lang"] for e in events if e["type"] == "audio")})
    return {"message": message}


# ---------------------------------------------------------------- the dashboard

@router.post("/{session_id}/ask-again")
async def ask_again(session_id: str, body: AskAgain) -> dict:
    session = _get(session_id)
    if body.field not in FIELDS:
        raise HTTPException(400, "Unknown field")
    async with session.lock:
        await voice.drain(intake.reask(session, body.field))
    store.set_desk(session.id)
    return session.to_dict()


@router.patch("/{session_id}/messages/{message_id}")
async def correct_message(session_id: str, message_id: int, body: Correction) -> dict:
    session = _get(session_id)
    if not session.find_message(message_id):
        raise HTTPException(404, "Message not found")
    if not body.text_en.strip():
        raise HTTPException(400, "Empty correction")
    async with session.lock:
        await voice.drain(agent.correct(session, message_id, body.text_en))
    return session.to_dict()


@router.post("/{session_id}/rx/dictate")
async def rx_dictate(
    session_id: str,
    audio: UploadFile | None = File(default=None),
    text: str | None = Form(default=None),
) -> dict:
    session = _get(session_id)
    english = ""
    if audio:
        if not sarvam.enabled():
            raise HTTPException(400, "Voice needs a SARVAM_API_KEY. Type the prescription instead.")
        data = await audio.read()
        try:
            text, english, _ = await sarvam.transcribe_both(
                data, audio.filename or "audio.wav", audio.content_type or "audio/wav", session.doctor_lang)
        except sarvam.SarvamError as exc:
            raise HTTPException(502, f"Could not transcribe: {exc}") from exc
    if not text or not text.strip():
        raise HTTPException(400, "Nothing dictated")
    if session.doctor_lang == "en-IN" and not english:
        english = text
    async with session.lock:
        await rx.dictate(session, text, english)
    return session.to_dict()


@router.post("/{session_id}/rx/text")
async def rx_text(session_id: str, body: RxText) -> dict:
    session = _get(session_id)
    if not body.text.strip():
        raise HTTPException(400, "Nothing dictated")
    async with session.lock:
        await rx.dictate(session, body.text, body.text if session.doctor_lang == "en-IN" else "")
    return session.to_dict()


@router.patch("/{session_id}/rx")
async def rx_update(session_id: str, body: RxUpdate) -> dict:
    session = _get(session_id)
    async with session.lock:
        rx.update(session, body.items, body.advice)
    return session.to_dict()


@router.post("/{session_id}/rx/confirm")
async def rx_confirm(session_id: str) -> dict:
    session = _get(session_id)
    if not session.rx.items:
        raise HTTPException(400, "No prescription yet")
    if not session.rx.complete:
        missing = [f"{i.drug or 'item'}: {', '.join(i.missing)}" for i in session.rx.items if i.missing]
        raise HTTPException(400, "Fill in before confirming – " + "; ".join(missing))
    async with session.lock:
        await voice.drain(rx.confirm(session))
    store.set_desk(session.id)
    return session.to_dict()
