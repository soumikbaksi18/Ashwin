"""Run fully offline: no Sarvam key, so rule-based understanding, pass-through translation, no TTS."""

import os

os.environ["SARVAM_API_KEY"] = ""
