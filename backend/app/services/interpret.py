"""Translation with term locking.

Drug names, doses, numbers and durations are never translated: they're masked before the
call and restored after it, then verified. If the model mangles a mask, we fall back to
translating only the text *between* the locked terms, which can't lose them.
Digits stay digits in the display text; the TTS voice reads them in the patient's language.
"""

import logging
import re

from app.services import fallback, sarvam

log = logging.getLogger(__name__)

_NUMBER = re.compile(r"\b\d+(?:[.:/]\d+)?\s*(?:mg|mcg|µg|g|gm|ml|iu|units?|%|tablets?|tabs?|days?|weeks?|months?|"
                     r"hours?|years?|times?)?\b", re.IGNORECASE)
_MASK = "XQ{}Z"
_MASK_RE = re.compile(r"XQ\s*([A-J])\s*Z", re.IGNORECASE)


def locked_spans(text: str, extra_terms: list[str] | None = None) -> list[tuple[int, int]]:
    """Spans of text that must come through translation unchanged."""
    spans = list(fallback.find_drugs(text, extra_terms))
    for m in _NUMBER.finditer(text):
        a, b = m.start(), m.end()
        if not any(x <= a < y or x < b <= y for x, y in spans):
            spans.append((a, b))
    return sorted(spans)


def _letter(i: int) -> str:
    return "ABCDEFGHIJ"[i]


async def translate_locked(text: str, source: str | None, target: str,
                           extra_terms: list[str] | None = None) -> tuple[str, list[str]]:
    """Translate `text`, keeping locked terms verbatim. Returns (translation, locked terms)."""
    text = (text or "").strip()
    if not text or source == target:
        return text, []
    spans = locked_spans(text, extra_terms)[:10]
    terms = [text[a:b].strip() for a, b in spans]
    if not spans or not sarvam.enabled():
        return await sarvam.translate(text, source, target), terms

    masked, last = [], 0
    for i, (a, b) in enumerate(spans):
        masked.append(text[last:a])
        masked.append(_MASK.format(_letter(i)))
        last = b
    masked.append(text[last:])
    try:
        out = await sarvam.translate("".join(masked), source, target)
    except sarvam.SarvamError as exc:
        log.warning("locked translate failed: %s", exc)
        out = ""
    found = _MASK_RE.findall(out)
    if out and sorted(f.upper() for f in found) == [_letter(i) for i in range(len(spans))]:
        restored = _MASK_RE.sub(lambda m: terms["ABCDEFGHIJ".index(m.group(1).upper())], out)
        return restored, terms

    # Masks were mangled: translate the pieces between locked terms instead (word order may
    # be a little stiff, but the terms are guaranteed intact).
    log.info("term-lock masks lost; translating segments")
    pieces, last = [], 0
    for (a, b), term in zip(spans, terms):
        between = text[last:a].strip()
        if between:
            pieces.append(await sarvam.translate(between, source, target))
        pieces.append(term)
        last = b
    tail = text[last:].strip()
    if tail:
        pieces.append(await sarvam.translate(tail, source, target))
    return " ".join(p for p in pieces if p), terms


def terms_intact(source: str, translated: str, extra_terms: list[str] | None = None) -> bool:
    """Every locked term in `source` appears verbatim in `translated`."""
    return all(source[a:b].strip() in translated for a, b in locked_spans(source, extra_terms))
