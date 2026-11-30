"""Rule-based understanding for when there's no LLM (no key, or the call fails).

The whole visit still works offline and in tests. It is
deliberately conservative: when it can't tell, it reports low confidence so Ashwin asks
again instead of guessing.
"""

import json
import re
from functools import lru_cache
from pathlib import Path

from app.services import lexicon

_DATA = Path(__file__).resolve().parent.parent / "data"

# ---------------------------------------------------------------- yes / no

YES = {
    # English, Hinglish, romanised Indic
    "yes", "yeah", "yep", "yup", "correct", "right", "true", "ok", "okay", "sure", "haan", "han", "haa", "ha", "ji",
    "jee", "theek", "thik", "sahi", "bilkul", "hoy", "ho", "barobar", "hya", "hyan", "aama", "aamaa", "aam", "sari",
    "seri", "avunu", "sare", "achha", "acha", "absolutely", "exactly",
    # native scripts
    "हाँ", "हां", "जी", "हा", "ठीक", "सही", "बिल्कुल", "होय", "हो", "बरोबर", "হ্যাঁ", "হ্যা", "হাঁ", "ঠিক", "আছে",
    "ஆமா", "ஆம்", "ஆமாம்", "சரி", "అవును", "సరే", "అవునండి",
}
NO = {
    "no", "nope", "not", "wrong", "incorrect", "nahi", "nahin", "nai", "na", "naa", "galat", "illa", "illai", "ledu",
    "kaadu", "nako", "nahee", "never", "none",
    "नहीं", "नही", "ना", "गलत", "ग़लत", "नाही", "नको", "चूक", "না", "নাহ", "ভুল", "இல்லை", "இல்ல", "தப்பு", "లేదు",
    "కాదు",
}
_TOKEN = re.compile(r"[^\s,.!?।॥;:'\"()-]+")


def tokens(text: str) -> list[str]:
    return [t.lower() for t in _TOKEN.findall(text or "")]


def yes_no(*texts: str) -> str | None:
    """'yes', 'no' or None for a short confirmation like "haan ji" / "இல்லை" / "No, 5 days"."""
    toks = [t for text in texts for t in tokens(text)]
    if not toks:
        return None
    first = toks[0]
    if len(toks) > 4:
        # A long sentence is an answer, not a confirmation ("dard ho raha hai" contains "ho"):
        # only an explicit leading yes/no counts.
        return "yes" if first in YES else "no" if first in NO else None
    has_yes = any(t in YES for t in toks)
    has_no = any(t in NO for t in toks)
    if has_no and not has_yes:
        return "no"
    if has_yes and not has_no:
        return "yes"
    if has_yes and has_no:  # "no no, yes" / "haan, nahi..." — trust the first word
        return "yes" if first in YES else "no" if first in NO else None
    return None


def is_short(text: str, limit: int = 4) -> bool:
    return len(tokens(text)) <= limit


# ---------------------------------------------------------------- intake fields

_NUM_WORDS = {
    "one": 1, "a": 1, "an": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "seven": 7, "eight": 8,
    "nine": 9, "ten": 10, "eleven": 11, "twelve": 12, "fourteen": 14, "fifteen": 15, "twenty": 20, "few": 3,
    "couple": 2, "ek": 1, "do": 2, "teen": 3, "char": 4, "chaar": 4, "paanch": 5, "panch": 5, "chhe": 6, "che": 6,
    "saat": 7, "aath": 8, "nau": 9, "das": 10, "pandrah": 15, "bees": 20, "onnu": 1, "rendu": 2, "moonu": 3,
    "naalu": 4, "anju": 5, "pathu": 10, "dui": 2, "tin": 3,
}
_UNIT = {
    "hour": "hours", "hours": "hours", "hr": "hours", "hrs": "hours", "ghanta": "hours", "ghante": "hours",
    "day": "days", "days": "days", "din": "days", "dino": "days", "naal": "days", "naala": "days", "naalaa": "days",
    "dina": "days", "roju": "days", "rojulu": "days", "divas": "days", "week": "weeks", "weeks": "weeks",
    "hafta": "weeks", "hafte": "weeks", "haftay": "weeks", "month": "months", "months": "months", "mahina": "months",
    "mahine": "months", "masam": "months", "year": "years", "years": "years", "saal": "years", "varsham": "years",
}
_DURATION = re.compile(
    r"(\d+(?:\.\d+)?|" + "|".join(sorted(_NUM_WORDS, key=len, reverse=True)) + r")\s*(?:of\s+)?("
    + "|".join(sorted(_UNIT, key=len, reverse=True)) + r")\b",
    re.IGNORECASE,
)
_SINCE = re.compile(
    r"\b(since (yesterday|last night|this morning|morning|today|last week|last month)|yesterday|last night|"
    r"this morning|today|kal se|kal raat|aaj subah|aaj se|parso|parson|nethu|innaiku|kaal theke|gotokal)\b",
    re.IGNORECASE,
)

_SEV = [
    ("Moderate", r"\b(medium|moderate|moderately|madhyam|thoda zyada|majhari|majhamajhi|nadutharam|madhyastham|"
                 r"so so|not too bad)\b|मध्यम|মাঝারি|நடுத்தர|మధ్యస్థ"),
    ("Severe", r"\b(severe|very|a lot|too much|unbearable|terrible|worst|bahut|zyada|jyada|tez|romba|rombo|khub|"
               r"bhishon|chala|khup|extreme|strong|bad)\b|बहुत|ज़्यादा|ज्यादा|असहनीय|খুব|ভীষণ|বেশি|ரொம்ப|அதிகம்|చాలా|खूप"),
    ("Mild", r"\b(mild|little|slight|slightly|halka|halki|thoda|thodi|kam|konjam|lesa|alpo|olpo|koncham|"
             r"thoda thoda|not much)\b|हल्की|हल्का|थोड़ा|थोड़ी|अल्प|অল্প|একটু|லேசா|கொஞ்சம்|కొంచెం|थोडा"),
]
_SCALE = re.compile(r"\b(10|[0-9])\s*(?:/|out of|by)\s*10\b", re.IGNORECASE)
_NONE = re.compile(
    r"^\s*(no|none|nothing|nope|nil|not any|no medicines?|no medication|no allerg\w*|no other|nothing else|"
    r"koi nahi|kuch nahi|kuchh nahi|kichu na|kichhu na|onnum illa|ethuvum illa|emi ledu|kahi nahi|"
    r"कोई नहीं|कुछ नहीं|কিছু না|কোনো না|ஒன்றும் இல்லை|எதுவும் இல்லை|ఏమీ లేదు|काही नाही)\b",
    re.IGNORECASE,
)
_UNSURE = re.compile(r"\b(not sure|don'?t know|maybe|pata nahi|malum nahi|theriyala|jani na|teliyadu|mahit nahi)\b",
                     re.IGNORECASE)


_FILLER_WORDS = {"hmm", "hm", "hmmm", "umm", "um", "uh", "uhh", "ah", "aah", "er", "erm", "ok", "okay", "accha", "acha",
                 "haan", "ha", "ji", "na", "yes", "no", "what", "kya", "enna", "ki", "emi", "kay", "sorry"}


def is_filler(text: str) -> bool:
    """Nothing that answers a question: 'hmm', 'uh… ok', 'kya?'."""
    toks = tokens(text)
    return not toks or all(t in _FILLER_WORDS for t in toks)


def _clean(text: str, limit: int = 140) -> str:
    text = re.sub(r"\s+", " ", (text or "").strip()).strip(" .,")
    return text[:limit]


def _duration(text: str) -> str | None:
    m = _DURATION.search(text)
    if m:
        n, unit = m.group(1).lower(), _UNIT[m.group(2).lower()]
        num = _NUM_WORDS.get(n, n)
        try:
            num = int(float(num)) if float(num).is_integer() else float(num)
        except (TypeError, ValueError):
            pass
        if num == 1:
            unit = unit[:-1]
        return f"{num} {unit}"
    m = _SINCE.search(text)
    if m:
        word = m.group(0).lower()
        mapping = {"kal se": "since yesterday", "kal raat": "since last night", "aaj subah": "since this morning",
                   "aaj se": "since today", "parso": "2 days", "parson": "2 days", "nethu": "since yesterday",
                   "innaiku": "since today", "kaal theke": "since yesterday", "gotokal": "since yesterday",
                   "yesterday": "since yesterday", "last night": "since last night", "this morning": "since this morning",
                   "today": "since today"}
        return mapping.get(word, word)
    return None


def _severity(text: str) -> str | None:
    m = _SCALE.search(text)
    if m:
        n = int(m.group(1))
        return f"{'Severe' if n >= 7 else 'Moderate' if n >= 4 else 'Mild'} ({n}/10)"
    for label, pattern in _SEV:
        if re.search(pattern, text, re.IGNORECASE):
            return label
    return None


def _english_or_terms(text_en: str, native: str, hits: list[dict]) -> str:
    """Offline, typed romanised text comes back untranslated: prefer the clinical terms then."""
    untranslated = text_en.strip().lower() == native.strip().lower() or not text_en.strip()
    if hits and untranslated:
        return "; ".join(h["clinical"] for h in hits)
    if hits:
        extra = [h["clinical"] for h in hits if h["clinical"].split(" (")[0].lower() not in text_en.lower()]
        return _clean(text_en) + (f" ({'; '.join(extra)})" if extra else "")
    return _clean(text_en or native)


def extract(field: str, text_en: str, native: str, hits: list[dict]) -> dict:
    """Same shape as the LLM's intake JSON (see intake.py)."""
    both = f"{text_en} {native}"
    value, conf = "", 0.0
    if is_filler(native) and is_filler(text_en) and field != "pregnancy":
        return _result({}, {field: 0.0})
    if field == "chief_complaint":
        value = _english_or_terms(text_en, native, hits)
        words = len(tokens(text_en or native))
        conf = 0.85 if hits else (0.75 if words >= 2 else 0.45 if words else 0.0)
        # The patient often answers the next questions too ("pet mein jalan, 3 din se")
        extra = {}
        d = _duration(both)
        if d:
            extra["onset_duration"] = d
        s = _severity(both)
        if s:
            extra["severity"] = s
        out = _result({field: value, **extra}, {field: conf, **{k: 0.8 for k in extra}})
        return out
    if field == "onset_duration":
        d = _duration(both)
        value, conf = (d, 0.85) if d else (_clean(text_en or native), 0.35)
    elif field == "severity":
        s = _severity(both)
        value, conf = (s, 0.85) if s else (_clean(text_en or native), 0.35)
    elif field in ("associated", "medications", "allergies"):
        if _NONE.search(text_en) or _NONE.search(native) or yes_no(text_en, native) == "no" and is_short(both, 3):
            value, conf = "None", 0.9
        elif text_en.strip() or native.strip():
            value = _english_or_terms(text_en, native, hits) if field == "associated" else _clean(text_en or native)
            conf = 0.75
    elif field == "pregnancy":
        yn = yes_no(text_en, native)
        if _UNSURE.search(both):
            value, conf = "Unsure", 0.8
        elif yn == "yes":
            value, conf = "Yes", 0.85
        elif yn == "no":
            value, conf = "No", 0.85
        else:
            value, conf = _clean(text_en or native), 0.3
    return _result({field: value}, {field: conf})


def _result(fields: dict, confidence: dict) -> dict:
    return {"fields": {k: v for k, v in fields.items() if v}, "confidence": confidence, "low_conf_spans": [],
            "red_flags": [], "clarify_en": ""}


def readback(field: str, value: str, chief: str = "") -> str:
    v = value.rstrip(".")
    if field == "chief_complaint":
        return f"You said: {v}."
    if field == "onset_duration":
        return f"You said: {chief}, for {v}." if chief and not v.startswith("since") else f"You said: {chief}, {v}." if chief else f"You said: {v}."
    if field == "severity":
        return f"You said it is {v.lower()}."
    if field == "associated":
        return "You said there is no other problem." if v == "None" else f"You said you also have: {v}."
    if field == "medications":
        return "You said you take no medicines." if v == "None" else f"You said you take: {v}."
    if field == "allergies":
        return "You said you have no allergies." if v == "None" else f"You said you are allergic to: {v}."
    if field == "pregnancy":
        return {"Yes": "You said you are pregnant.", "No": "You said you are not pregnant."}.get(v, f"You said: {v}.")
    return f"You said: {v}."


# ---------------------------------------------------------------- prescriptions

@lru_cache
def drug_names() -> tuple[list[str], list[str]]:
    data = json.loads((_DATA / "drugs.json").read_text())
    return data["single"], data["multi"]


def find_drugs(text: str, extra: list[str] | None = None) -> list[tuple[int, int]]:
    """Spans of known drug names (plus `extra`, e.g. drugs already in this Rx)."""
    single, multi = drug_names()
    spans: list[tuple[int, int]] = []
    names = sorted({*multi, *(e.lower() for e in extra or [] if e.strip())}, key=len, reverse=True)
    for name in names:
        for m in re.finditer(r"(?<![A-Za-z])" + re.escape(name) + r"(?![A-Za-z])", text, re.IGNORECASE):
            if not any(a <= m.start() < b for a, b in spans):
                spans.append((m.start(), m.end()))
    for m in re.finditer(r"[A-Za-z][A-Za-z-]+", text):
        if m.group(0).lower() in single and not any(a <= m.start() < b for a, b in spans):
            spans.append((m.start(), m.end()))
    return sorted(spans)


DOSE = re.compile(r"\b\d+(?:\.\d+)?\s*(?:mg|mcg|µg|g|gm|grams?|ml|iu|units?|%|tablets?|tabs?|caps?|puffs?|drops?)\b",
                  re.IGNORECASE)
_FREQ = [
    (r"\b(four times|qid|qds|char baar)\b", "Four times a day", ["morning", "afternoon", "evening", "night"]),
    (r"\b(three times|thrice|tds|tid|teen baar)\b", "Three times a day", ["morning", "afternoon", "night"]),
    (r"\b(twice|two times|bd|bid|do baar|subah sham|subah shaam|morning and (night|evening))\b", "Twice daily",
     ["morning", "night"]),
    (r"\bevery (\d+|six|eight|twelve) hours?\b", None, []),
    (r"\b(sos|when needed|as needed|if needed|if required|zarurat)\b", "Only when needed", []),
    (r"\b(at night|at bedtime|bedtime|hs|raat ko|before sleep|after dinner|night only|once at night)\b",
     "Once at night", ["night"]),
    (r"\b(once (a |per )?day|once daily|od|qd|daily|every day|everyday|ek baar|din mein ek baar|once in the morning|"
     r"in the morning|subah)\b", "Once daily", ["morning"]),
]
_DUR = re.compile(
    r"\b(?:for\s+)?(\d+|one|two|three|four|five|six|seven|eight|nine|ten|fourteen|fifteen|thirty|ek|do|teen|paanch|"
    r"saat|das|pandrah)\s*(days?|weeks?|months?|din|hafte|hafta|mahine)\b",
    re.IGNORECASE,
)
_ONGOING = re.compile(r"\b(continue|lifelong|long term|ongoing|regularly|till next visit|until review)\b", re.IGNORECASE)
_FOOD = [
    (r"\b(empty stomach|khali pet)\b", "Empty stomach"),
    (r"\bbefore (breakfast)\b", "Before breakfast"),
    (r"\b(before (food|meals?|lunch|dinner|eating)|khane se pehle|khana khane se pehle|ac)\b", "Before food"),
    (r"\b(after (food|meals?|breakfast|lunch|dinner|eating)|khane ke baad|khana khane ke baad|pc)\b", "After food"),
    (r"\bwith (food|meals?|milk)\b", "With food"),
]
_FILLER = re.compile(r"^\s*(and|then|also|plus|give|take|start|tab\.?|tablet|cap\.?|capsule|syrup|syp|inj\.?|injection|"
                     r"i am giving|i'?m giving|prescribe|prescribing|rx|aur|bhi)\b\s*", re.IGNORECASE)
_SPLIT = re.compile(r"(?<!\d)[.;\n,]+(?!\d)|\s+(?:and then|then|also|aur|plus)\s+", re.IGNORECASE)
_RX_DETAIL = re.compile(
    r"\b(once|twice|thrice|daily|times|od|bd|tds|tid|qid|sos|night|bedtime|morning|before|after|with|empty|"
    r"for \d+|\d+ (?:days?|weeks?|months?)|din|baar|khane|continue|days?|weeks?)\b", re.IGNORECASE)


def _num(word: str) -> str:
    return str(_NUM_WORDS.get(word.lower(), word))


def _parse_item(seg: str, known: list[str] | None) -> dict:
    drugs = find_drugs(seg, known)
    dose = DOSE.search(seg)
    if drugs:
        a, b = drugs[0]
        drug = seg[a:b]
    else:  # unknown drug name: the words right before the dose
        head = _FILLER.sub("", seg[: dose.start()] if dose else seg).strip(" ,")
        drug = " ".join(head.split()[-3:])
    drug = drug[:1].upper() + drug[1:] if drug else ""
    freq, slots = "", []
    for pattern, label, sl in _FREQ:
        m = re.search(pattern, seg, re.IGNORECASE)
        if m:
            if label is None:
                freq, slots = f"Every {_num(m.group(1))} hours", []
            else:
                freq, slots = label, list(sl)
            break
    food = next((label for pattern, label in _FOOD if re.search(pattern, seg, re.IGNORECASE)), "")
    if freq == "Once daily" and re.search(r"\b(night|dinner|bedtime|raat)\b", seg, re.IGNORECASE):
        freq, slots = "Once at night", ["night"]
    m = _DUR.search(seg)
    if m:
        n, unit = _num(m.group(1)), m.group(2).lower()
        unit = {"din": "days", "hafte": "weeks", "hafta": "weeks", "mahine": "months"}.get(unit, unit)
        if not unit.endswith("s"):
            unit += "s"
        if n == "1":
            unit = unit[:-1]
        duration = f"{n} {unit}"
    elif _ONGOING.search(seg):
        duration = "Continue until review"
    else:
        duration = ""
    return {"drug": drug, "dose": dose.group(0) if dose else "", "frequency": freq, "duration": duration,
            "food": food, "slots": slots}


def parse_rx(dictation: str, known: list[str] | None = None) -> dict:
    """Doctor's dictation → {"items": [...], "advice": [...]} with missing fields left EMPTY.

    Clauses with a drug name or dose start a new medicine; clauses with only timing / duration
    ("twice daily", "for 5 days") belong to the medicine before them; anything else is advice.
    """
    groups: list[str] = []
    advice: list[str] = []
    for seg in [s.strip(" ,") for s in _SPLIT.split(dictation or "") if s and s.strip(" ,")]:
        if find_drugs(seg, known) or DOSE.search(seg):
            groups.append(seg)
        elif groups and _RX_DETAIL.search(seg) and not advice:
            groups[-1] += " " + seg
        else:
            advice.append(seg[0].upper() + seg[1:])
    return {"items": [_parse_item(g, known) for g in groups], "advice": advice}


def lexicon_hits(native: str, text_en: str, lang: str | None) -> list[dict]:
    return lexicon.match(native, text_en, lang=lang)
