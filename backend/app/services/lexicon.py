"""Colloquial symptom lexicon: everyday phrases → clinical terms.

"pet mein jalan" → epigastric burning, "gaa gulono" → nausea, "thalai suthuthu" → dizziness.
Generic translators miss these. Hits are shown on the dashboard next to the clinical term
and injected into the LLM prompt so extraction uses the right clinical words.
"""

import json
import re
from functools import lru_cache
from pathlib import Path

_PATH = Path(__file__).resolve().parent.parent / "data" / "lexicon.json"
_LATIN = re.compile(r"^[\x00-\x7f]+$")


@lru_cache
def entries() -> list[dict]:
    data = json.loads(_PATH.read_text(encoding="utf-8"))
    for e in data:
        pats = []
        for v in e["variants"]:
            v = v.lower().strip()
            if _LATIN.match(v):
                # Romanised variants must match whole words ("jor" must not hit "major")
                pats.append(re.compile(r"(?<![a-z])" + re.escape(v) + r"(?![a-z])"))
            else:
                # Native script: must start a word (so "जर" can't hit "बजर"); the end stays open
                # because Tamil and Telugu glue suffixes on ("நெஞ்சு வலிக்குது").
                pats.append(re.compile(r"(?<![\u0900-\u0DFF])" + re.escape(v)))
        e["_patterns"] = pats
    return data


def match(*texts: str, lang: str | None = None) -> list[dict]:
    """Lexicon hits in any of the given texts (native transcript, romanised, English)."""
    blob = "  ".join(t.lower() for t in texts if t)
    if not blob.strip():
        return []
    hits, seen = [], set()
    for e in entries():
        if e["clinical"] in seen:
            continue
        for pat in e["_patterns"]:
            m = pat.search(blob)
            if m:
                seen.add(e["clinical"])
                hits.append({"phrase": e["phrase"], "said": m.group(0), "clinical": e["clinical"], "lang": e["lang"]})
                break
    # The patient's own language first: those are the most likely meanings
    if lang:
        hits.sort(key=lambda h: h["lang"] != lang)
    return hits


def for_prompt(lang: str | None, limit: int = 60) -> str:
    """Compact lexicon lines for the LLM prompt, patient's language first."""
    rows = sorted(entries(), key=lambda e: e["lang"] != lang)
    return "\n".join(f'- "{e["phrase"]}" ({e["lang"][:2]}) = {e["clinical"]}' for e in rows[:limit])


def clinical_text(hits: list[dict]) -> str:
    return "; ".join(h["clinical"] for h in hits)
