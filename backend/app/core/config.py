from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_name: str = "Ashwin API"
    app_env: str = "development"
    cors_origins: list[str] = ["http://localhost:3000"]

    # Where the Next.js app lives (QR codes on the take-home slip point here)
    frontend_url: str = "http://localhost:3000"

    # Clinic defaults
    clinic_name: str = "OPD Desk 3"
    doctor_name: str = "Dr. Mehta"
    doctor_language: str = "en-IN"  # en-IN or hi-IN (Hinglish is fine)

    # Sarvam AI: speech-to-text, translation, text-to-speech and the LLM (one key)
    sarvam_api_key: str = ""
    sarvam_base_url: str = "https://api.sarvam.ai"
    sarvam_stt_model: str = "saaras:v4"
    sarvam_translate_model: str = "sarvam-translate:v1"
    sarvam_tts_model: str = "bulbul:v3"
    sarvam_tts_speaker: str = "priya"
    sarvam_tts_pace: float = 0.95  # patients are often elderly: a touch slower than default
    sarvam_tts_pace_slow: float = 0.8  # prescriptions are read slowly
    # Ashwin's brain on Sarvam's V2 chat completions (strict JSON): intake extraction,
    # read-back, red flags, prescription parsing. reasoning_effort: none | low | medium | high
    sarvam_llm_model: str = "sarvam-105b"
    sarvam_llm_reasoning_effort: str = "none"

    @property
    def sarvam_enabled(self) -> bool:
        return bool(self.sarvam_api_key.strip())


@lru_cache
def get_settings() -> Settings:
    return Settings()
