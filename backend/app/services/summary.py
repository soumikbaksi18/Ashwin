"""The structured English intake note on the doctor's screen.

Built deterministically from the confirmed intake fields, so it can only contain what the
patient said and confirmed (no model can add findings). SOAP-style "S" section plus the
patient's own words in quotes.
"""

import time

from app.core.languages import language_name
from app.services.store import FIELD_LABELS, FIELDS, UNCLEAR, Session


def _sex(s: str | None) -> str:
    return {"F": "female", "M": "male"}.get(s or "", "patient")


def _lc(text: str) -> str:
    """Lower-case the first letter for mid-sentence use, but keep acronyms ("BP tablet")."""
    if len(text) > 1 and text[0].isupper() and not text[1].isupper():
        return text[0].lower() + text[1:]
    return text


def build(session: Session, declined: bool = False) -> dict:
    p = session.patient
    f = session.intake
    who = f"{p.age}-year-old {_sex(p.sex)}" if p.age is not None else _sex(p.sex).capitalize()
    if declined:
        hpi = f"{who}, speaks {language_name(session.patient_lang)}. Declined voice intake – please take history directly."
    else:
        cc = f["chief_complaint"].value
        parts = []
        if cc and cc != UNCLEAR:
            line = f"{who} presenting with {_lc(cc)}"
            dur = f["onset_duration"].value
            if dur and dur != UNCLEAR:
                line += f" {dur}" if dur.startswith("since") else f" for {dur}"
            sev = f["severity"].value
            if sev and sev != UNCLEAR:
                line += f", {sev.lower()}"
            parts.append(line + ".")
        else:
            parts.append(f"{who}; chief complaint unclear – please ask directly.")
        assoc = f["associated"].value
        if assoc and assoc not in ("None", UNCLEAR):
            parts.append(f"Also reports {_lc(assoc)}.")
        elif assoc == "None":
            parts.append("No other symptoms reported.")
        hpi = " ".join(parts)

    rows = []
    for key in FIELDS:
        if key == "pregnancy" and not session.needs_pregnancy():
            continue
        fld = f[key]
        rows.append({
            "key": key,
            "label": FIELD_LABELS[key],
            "value": fld.value or ("Not asked" if fld.status in ("pending", "skipped") else ""),
            "status": fld.status,
            "unclear": fld.status == "unclear",
            "quote": fld.quote,
            "terms": fld.terms,
        })
    terms, seen = [], set()
    for fld in f.values():
        for t in fld.terms:
            if t["clinical"] not in seen:
                seen.add(t["clinical"])
                terms.append(t)
    return {
        "hpi": hpi,
        "rows": rows,
        "red_flags": [fl["label"] for fl in session.red_flags],
        "quotes": [q for q in session.quotes if q][-4:],
        "terms": terms,
        "unclear": [r["label"] for r in rows if r["unclear"]],
        "declined": declined,
        "language": language_name(session.patient_lang),
        "built_at": time.time(),
    }
