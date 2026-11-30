from fastapi import APIRouter, HTTPException, Response

from app.core.config import get_settings
from app.core.languages import LANGUAGES
from app.services import lexicon, phrases, redflags

router = APIRouter(tags=["meta"])


@router.get("/status")
def status() -> dict:
    s = get_settings()
    return {
        "clinic": {"name": s.clinic_name, "doctor": s.doctor_name, "doctor_lang": s.doctor_language},
        "frontend_url": s.frontend_url,
        "integrations": {
            "sarvam": s.sarvam_enabled,
            "llm": s.sarvam_enabled,
            "llm_model": s.sarvam_llm_model,
            "stt_model": s.sarvam_stt_model,
            "tts_model": s.sarvam_tts_model,
        },
    }


@router.get("/languages")
def languages() -> list[dict]:
    return [
        {"code": lang.code, "name": lang.name, "native": lang.native, "greeting": lang.greeting,
         "curated": lang.curated}
        for lang in LANGUAGES.values()
    ]


@router.get("/lexicon")
def get_lexicon(lang: str | None = None) -> list[dict]:
    return [{k: v for k, v in e.items() if not k.startswith("_")} for e in lexicon.entries()
            if not lang or e["lang"] == lang]


@router.get("/red-flags")
def red_flags() -> dict:
    return redflags.LABELS


@router.get("/phrases/{lang}/name/audio")
async def language_name_audio(lang: str) -> Response:
    """A language tile saying its own name aloud."""
    if lang not in LANGUAGES:
        raise HTTPException(404, "Unknown language")
    wav = await phrases.name_audio(lang)
    if not wav:
        raise HTTPException(404, "No audio (Sarvam key not configured)")
    return Response(content=wav, media_type="audio/wav", headers={"Cache-Control": "max-age=86400"})
