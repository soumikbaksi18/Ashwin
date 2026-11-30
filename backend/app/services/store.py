"""In-memory sessions: one session = one patient visit (intake → consult → prescription).

Nothing here is persisted, and patient audio is never kept:
the routes read the uploaded clip, transcribe it and drop it. Only Ashwin's own synthesised
speech (TTS) is held in memory so both screens can play it.
"""

import asyncio
import time
import uuid
from dataclasses import dataclass
from dataclasses import field as _f
from typing import Literal

from app.core.config import get_settings
from app.core.languages import LANGUAGES

Stage = Literal["language", "consent", "intake", "ready", "consult", "done"]
FieldStatus = Literal["pending", "asked", "confirmed", "unclear", "skipped"]

FIELDS = ["chief_complaint", "onset_duration", "severity", "associated", "medications", "allergies", "pregnancy"]
FIELD_LABELS = {
    "chief_complaint": "Chief complaint",
    "onset_duration": "Onset / duration",
    "severity": "Severity",
    "associated": "Associated symptoms",
    "medications": "Current medicines",
    "allergies": "Allergies",
    "pregnancy": "Pregnancy",
}
UNCLEAR = "Unclear – please ask directly"


@dataclass
class Patient:
    name: str = "Patient"
    age: int | None = None
    sex: str | None = None  # F | M | O

    def to_dict(self) -> dict:
        return {"name": self.name, "age": self.age, "sex": self.sex}


@dataclass
class IntakeField:
    key: str
    value: str = ""
    status: FieldStatus = "pending"
    quote: str = ""  # the patient's own words, in their language
    confidence: float = 0.0
    attempts: int = 0
    terms: list[dict] = _f(default_factory=list)  # colloquial → clinical lexicon hits

    def to_dict(self) -> dict:
        return {
            "key": self.key,
            "label": FIELD_LABELS[self.key],
            "value": self.value,
            "status": self.status,
            "quote": self.quote,
            "confidence": round(self.confidence, 2),
            "attempts": self.attempts,
            "terms": self.terms,
        }


@dataclass
class RxItem:
    drug: str = ""
    dose: str = ""
    frequency: str = ""
    duration: str = ""
    food: str = ""
    slots: list[str] = _f(default_factory=list)  # morning | afternoon | night (slip icons)
    text: str = ""  # patient-language instruction (filled on confirm)

    @property
    def missing(self) -> list[str]:
        return [k for k in ("drug", "dose", "frequency", "duration") if not getattr(self, k).strip()]

    def to_dict(self) -> dict:
        return {
            "drug": self.drug, "dose": self.dose, "frequency": self.frequency, "duration": self.duration,
            "food": self.food, "slots": self.slots, "text": self.text, "missing": self.missing,
        }


@dataclass
class Rx:
    dictation: str = ""
    items: list[RxItem] = _f(default_factory=list)
    advice: list[str] = _f(default_factory=list)
    advice_text: list[str] = _f(default_factory=list)  # advice in the patient's language
    status: Literal["draft", "confirmed"] = "draft"
    message_id: int | None = None  # the spoken read-out (QR replays this)
    confirmed_at: float | None = None

    @property
    def complete(self) -> bool:
        return bool(self.items) and all(not i.missing for i in self.items)

    def to_dict(self) -> dict:
        return {
            "dictation": self.dictation,
            "items": [i.to_dict() for i in self.items],
            "advice": self.advice,
            "advice_text": self.advice_text,
            "status": self.status,
            "complete": self.complete,
            "message_id": self.message_id,
            "confirmed_at": self.confirmed_at,
        }


@dataclass
class Message:
    id: int
    speaker: str  # patient | doctor | ashwin
    to: str  # patient | doctor | both
    lang: str
    text: str
    text_en: str = ""
    translations: dict[str, str] = _f(default_factory=dict)
    audio: dict[str, bytes] = _f(default_factory=dict)
    kind: str = "speech"  # speech | question | readback | consent | notice | alert | rx
    field: str | None = None  # the intake field this line asks about / answers
    low_conf: list[str] = _f(default_factory=list)  # English spans the doctor should re-check
    lexicon: list[dict] = _f(default_factory=list)
    corrected: bool = False
    ts: float = _f(default_factory=time.time)

    def text_in(self, lang: str | None) -> str:
        if lang and lang == self.lang:
            return self.text
        if lang and lang in self.translations:
            return self.translations[lang]
        if lang == "en-IN" and self.text_en:
            return self.text_en
        return self.text

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "speaker": self.speaker,
            "to": self.to,
            "lang": self.lang,
            "text": self.text,
            "text_en": self.text_en,
            "translations": self.translations,
            "audio_langs": sorted(self.audio.keys()),
            "kind": self.kind,
            "field": self.field,
            "low_conf": self.low_conf,
            "lexicon": self.lexicon,
            "corrected": self.corrected,
            "ts": self.ts,
        }


@dataclass
class Session:
    id: str
    token: int
    patient: Patient
    patient_lang: str | None
    doctor_lang: str
    lang_confirmed: bool = False
    stage: Stage = "language"
    intake: dict[str, IntakeField] = _f(default_factory=lambda: {k: IntakeField(k) for k in FIELDS})
    current_field: str | None = None
    pending_readback: dict | None = None  # {field, value, quote, confidence, terms}
    pending_lang: str | None = None  # detected, waiting for the patient's "yes"
    show_tiles: bool = False  # language detection failed: show tappable language tiles
    lang_attempts: int = 0
    return_stage: Stage | None = None  # "Ask again" from the dashboard interrupts ready/consult
    red_flags: list[dict] = _f(default_factory=list)
    summary: dict | None = None
    rx: Rx = _f(default_factory=Rx)
    quotes: list[str] = _f(default_factory=list)  # the patient's own words, verbatim
    messages: list[Message] = _f(default_factory=list)
    created_at: float = _f(default_factory=time.time)
    updated_at: float = _f(default_factory=time.time)
    lock: asyncio.Lock = _f(default_factory=asyncio.Lock)
    _seq: int = 0

    @property
    def lang(self) -> str:
        """The language Ashwin speaks to the patient in (Hindi until it knows better)."""
        return self.patient_lang or "hi-IN"

    @property
    def priority(self) -> bool:
        return bool(self.red_flags)

    def needs_pregnancy(self) -> bool:
        p = self.patient
        return p.sex == "F" and p.age is not None and 15 <= p.age <= 49

    # ------------------------------------------------------------ messages
    def add_message(self, **kwargs) -> Message:
        self._seq += 1
        msg = Message(id=self._seq, **kwargs)
        self.messages.append(msg)
        self.touch()
        return msg

    def find_message(self, mid: int) -> Message | None:
        return next((m for m in self.messages if m.id == mid), None)

    def last_to_patient(self) -> Message | None:
        return next((m for m in reversed(self.messages) if m.to in ("patient", "both")), None)

    def touch(self) -> None:
        self.updated_at = time.time()

    # ------------------------------------------------------------ views
    def intake_progress(self) -> tuple[int, int]:
        keys = [k for k in FIELDS if k != "pregnancy" or self.needs_pregnancy()]
        done = sum(1 for k in keys if self.intake[k].status in ("confirmed", "unclear", "skipped"))
        return done, len(keys)

    def to_dict(self, after: int = 0) -> dict:
        done, total = self.intake_progress()
        return {
            "id": self.id,
            "token": self.token,
            "patient": self.patient.to_dict(),
            "patient_lang": self.patient_lang,
            "doctor_lang": self.doctor_lang,
            "lang_confirmed": self.lang_confirmed,
            "stage": self.stage,
            "show_tiles": self.show_tiles,
            "current_field": self.current_field,
            "awaiting_confirm": bool(self.pending_readback) or bool(self.pending_lang),
            "intake": [self.intake[k].to_dict() for k in FIELDS if k != "pregnancy" or self.needs_pregnancy()],
            "intake_done": done,
            "intake_total": total,
            "red_flags": self.red_flags,
            "priority": self.priority,
            "summary": self.summary,
            "rx": self.rx.to_dict(),
            "quotes": self.quotes[-6:],
            "messages": [m.to_dict() for m in self.messages if m.id > after],
            "last_message_id": self._seq,
            "created_at": self.created_at,
            "updated_at": self.updated_at,
        }

    def queue_item(self) -> dict:
        done, total = self.intake_progress()
        cc = self.intake["chief_complaint"].value
        return {
            "id": self.id,
            "token": self.token,
            "patient": self.patient.to_dict(),
            "patient_lang": self.patient_lang,
            "stage": self.stage,
            "priority": self.priority,
            "red_flags": [f["label"] for f in self.red_flags],
            "chief_complaint": cc if cc != UNCLEAR else "",
            "intake_done": done,
            "intake_total": total,
            "rx_status": self.rx.status if self.rx.items else None,
            "created_at": self.created_at,
            "updated_at": self.updated_at,
        }


_SESSIONS: dict[str, Session] = {}
_desk: dict[str, str | None] = {"id": None}  # the session the desk device is serving
_tokens = {"next": 1}

_STAGE_ORDER = {"intake": 0, "consent": 0, "language": 0, "ready": 1, "consult": 2, "done": 3}


def create(
    name: str = "Patient",
    age: int | None = None,
    sex: str | None = None,
    patient_lang: str | None = None,
    doctor_lang: str | None = None,
) -> Session:
    dlang = doctor_lang if doctor_lang in LANGUAGES else get_settings().doctor_language
    plang = patient_lang if patient_lang in LANGUAGES else None
    session = Session(
        id=uuid.uuid4().hex[:12],
        token=_tokens["next"],
        patient=Patient(name=(name or "Patient").strip()[:60], age=age, sex=(sex or None)),
        patient_lang=plang,
        doctor_lang=dlang,
        lang_confirmed=bool(plang),
        stage="consent" if plang else "language",
    )
    _tokens["next"] += 1
    _SESSIONS[session.id] = session
    return session


def get(session_id: str) -> Session | None:
    return _SESSIONS.get(session_id)


def queue() -> list[Session]:
    """Red flags first, then patients still waiting, then by arrival."""
    return sorted(
        _SESSIONS.values(),
        key=lambda s: (s.stage == "done", not s.priority, _STAGE_ORDER.get(s.stage, 0) > 2, s.created_at),
    )


def desk_id() -> str | None:
    sid = _desk["id"]
    if sid and sid in _SESSIONS:
        return sid
    # Fall back to the newest visit that isn't finished
    live = [s for s in _SESSIONS.values() if s.stage != "done"]
    return max(live, key=lambda s: s.created_at).id if live else None


def set_desk(session_id: str | None) -> None:
    _desk["id"] = session_id


def reset() -> None:
    """Tests only."""
    _SESSIONS.clear()
    _desk["id"] = None
    _tokens["next"] = 1


# Keep references to fire-and-forget tasks so they are not garbage-collected
_background: set[asyncio.Task] = set()


def spawn(coro) -> None:
    task = asyncio.create_task(coro)
    _background.add(task)
    task.add_done_callback(_background.discard)
