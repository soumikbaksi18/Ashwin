# Ashwin backend

FastAPI, Python 3.12. Everything voice and language goes through Sarvam AI on one `SARVAM_API_KEY`:
- Saaras for speech-to-text
- Sarvam-105B in JSON mode for intake extraction and Rx parsing
- Sarvam Translate and Mayura for translation and language detection
- Bulbul for speech

Without a key, every path falls back to rules (`app/services/fallback.py`) and the whole visit still works with typed input.

```bash
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
fastapi dev app/main.py   # http://localhost:8000/docs
pytest                    # offline, no keys
```

Sessions live in memory: three demo patients are seeded on start, and a restart clears the queue. Patient audio is never stored. Only Ashwin's own synthesised speech is kept in memory so both screens can play it.
