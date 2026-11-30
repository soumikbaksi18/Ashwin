"""Languages Ashwin can listen, translate and speak in (Sarvam's 11 TTS languages).

`curated` languages have hand-written device phrases (see services/phrases.py); the rest
get their phrases translated from English by Sarvam at runtime and cached.
"""

from dataclasses import dataclass


@dataclass(frozen=True)
class Language:
    code: str
    name: str
    native: str
    greeting: str
    curated: bool = False


_L = Language

LANGUAGES: dict[str, Language] = {
    lang.code: lang
    for lang in [
        _L("hi-IN", "Hindi", "हिन्दी", "नमस्ते", True),
        _L("bn-IN", "Bengali", "বাংলা", "নমস্কার", True),
        _L("ta-IN", "Tamil", "தமிழ்", "வணக்கம்", True),
        _L("te-IN", "Telugu", "తెలుగు", "నమస్కారం", True),
        _L("mr-IN", "Marathi", "मराठी", "नमस्कार", True),
        _L("en-IN", "English", "English", "Hello", True),
        _L("kn-IN", "Kannada", "ಕನ್ನಡ", "ನಮಸ್ಕಾರ"),
        _L("ml-IN", "Malayalam", "മലയാളം", "നമസ്കാരം"),
        _L("gu-IN", "Gujarati", "ગુજરાતી", "નમસ્તે"),
        _L("pa-IN", "Punjabi", "ਪੰਜਾਬੀ", "ਸਤ ਸ੍ਰੀ ਅਕਾਲ"),
        _L("od-IN", "Odia", "ଓଡ଼ିଆ", "ନମସ୍କାର"),
    ]
}

DOCTOR_LANGS = ("en-IN", "hi-IN")


def is_supported(code: str | None) -> bool:
    return bool(code) and code in LANGUAGES


def language_name(code: str | None) -> str:
    if code and code in LANGUAGES:
        return LANGUAGES[code].name
    return "English"
