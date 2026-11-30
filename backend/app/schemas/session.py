from typing import Literal

from pydantic import BaseModel, Field


class CreateSession(BaseModel):
    name: str = "Patient"
    age: int | None = Field(default=None, ge=0, le=120)
    sex: Literal["F", "M", "O"] | None = None
    patient_lang: str | None = None  # None = detect from the first sentence
    doctor_lang: str | None = None
    greet: bool = True
    desk: bool = True  # send the desk device to this patient


class UpdateSession(BaseModel):
    patient_lang: str | None = None
    doctor_lang: str | None = None
    stage: Literal["ready", "consult", "done"] | None = None


class TextTurn(BaseModel):
    speaker: Literal["patient", "doctor"] = "patient"
    text: str


class SetLanguage(BaseModel):
    lang: str


class AskAgain(BaseModel):
    field: str


class Prompt(BaseModel):
    key: Literal["nudge", "listening", "closer"]


class Correction(BaseModel):
    text_en: str


class RxText(BaseModel):
    text: str


class RxUpdate(BaseModel):
    items: list[dict]
    advice: list[str] = []
