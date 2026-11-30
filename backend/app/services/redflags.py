"""Red-flag detection: rule-based over English text, lexicon hits and intake answers.

Rules always run (they are the safety net); the LLM can add flags too, but only from this
fixed list. Ashwin never tells the patient a diagnosis: flags only go to the doctor.
"""

import re
import time

from app.services.store import Session

_I = re.IGNORECASE

CHEST = re.compile(r"chest (pain|tightness|heaviness|discomfort|pressure)|pain in (the |my |his |her )?chest|heart pain|"
                   r"angina|chest hurts", _I)
SWEAT = re.compile(r"sweat|diaphoresis|perspir|clammy", _I)
BREATH = re.compile(r"breathless|short(ness)? of breath|difficulty (in )?breathing|trouble breathing|can'?t breathe|"
                    r"cannot breathe|dyspn(o)?ea|breathing (problem|difficulty)|gasping|out of breath|breath(ing)? fast", _I)
BLEED = re.compile(r"bleed|blood|spotting|haemorrhage|hemorrhage", _I)
PREG = re.compile(r"(?<!not )(?<!no )pregnan|gravid|expecting a baby|missed (my |her )?period", _I)
NOT_PREG = re.compile(r"\b(not|no|never)\b[^.]{0,20}pregnan", _I)
STROKE = re.compile(r"one[- ]sided|one side of (the |my |his |her )?(body|face)|unilateral|half (of )?(my |the |his |her )?body|"
                    r"paralys|facial droop|face (is )?droop|slurr|dysarthria|can'?t speak properly|speech (is )?(slurred|unclear)|"
                    r"weakness (in|of) (one|the left|the right|left|right) (arm|leg|side)", _I)
FAINT = re.compile(r"faint|syncope|unconscious|passed out|blacked out|collaps|lost consciousness|loss of consciousness", _I)
FEVER = re.compile(r"fever|pyrexia|temperature|febrile", _I)
HIGH = re.compile(r"high|very|burning up|10[2-6]|39|40|41", _I)
INFANT = re.compile(r"\b(baby|infant|newborn|\d{1,2} ?months? old)\b", _I)
SUICIDE = re.compile(r"suicid|kill (my|him|her)self|end (my|this|his|her) life|want(s)? to die|don'?t want to live|"
                     r"no reason to live|self[- ]harm|hurt (my|him|her)self", _I)

LABELS = {
    "chest_pain_sweating": "Chest pain with sweating",
    "breathlessness": "Breathlessness",
    "pregnancy_bleeding": "Bleeding in pregnancy",
    "stroke_signs": "One-sided weakness / slurred speech",
    "fainting": "Fainting",
    "infant_fever": "High fever in an infant",
    "suicidal": "Suicidal thoughts",
}


def _corpus(session: Session) -> str:
    parts = []
    for m in session.messages:
        if m.speaker == "patient":
            parts.append(m.text_en or m.text)
            parts.extend(h["clinical"] for h in m.lexicon)
    for f in session.intake.values():
        if f.key != "pregnancy" and f.value:
            parts.append(f.value)
        parts.extend(t["clinical"] for t in f.terms)
    return " . ".join(p for p in parts if p)


def _pregnant(session: Session, text: str) -> bool:
    preg = session.intake["pregnancy"]
    if preg.status == "confirmed" and preg.value.lower().startswith("yes"):
        return True
    return bool(PREG.search(text)) and not NOT_PREG.search(text)


def detect(session: Session, text: str | None = None) -> dict[str, str]:
    """All flags that apply right now: {flag_id: evidence snippet}."""
    text = text if text is not None else _corpus(session)
    found: dict[str, str] = {}

    def ev(*patterns) -> str:
        bits = []
        for p in patterns:
            m = p.search(text)
            if m:
                bits.append(m.group(0))
        return " + ".join(bits)

    if CHEST.search(text) and SWEAT.search(text):
        found["chest_pain_sweating"] = ev(CHEST, SWEAT)
    if BREATH.search(text):
        found["breathlessness"] = ev(BREATH)
    if BLEED.search(text) and _pregnant(session, text):
        found["pregnancy_bleeding"] = ev(BLEED) + " (pregnant)"
    if STROKE.search(text):
        found["stroke_signs"] = ev(STROKE)
    if FAINT.search(text):
        found["fainting"] = ev(FAINT)
    age = session.patient.age
    infant = (age is not None and age < 1) or bool(INFANT.search(text))
    if infant and FEVER.search(text) and HIGH.search(text):
        found["infant_fever"] = ev(FEVER, HIGH)
    if SUICIDE.search(text):
        found["suicidal"] = ev(SUICIDE)
    return found


def update(session: Session, extra: list[str] | None = None) -> list[dict]:
    """Re-check the whole visit; add new flags (rules + any LLM-suggested ids). Returns new flags."""
    found = detect(session)
    for fid in extra or []:
        if fid in LABELS and fid not in found:
            found[fid] = "flagged by language model"
    have = {f["id"] for f in session.red_flags}
    new = []
    for fid, evidence in found.items():
        if fid in have:
            continue
        flag = {"id": fid, "label": LABELS[fid], "evidence": evidence[:120], "ts": time.time()}
        session.red_flags.append(flag)
        new.append(flag)
    if new:
        session.touch()
    return new
