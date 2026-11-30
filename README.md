<div align="center">

# Ashwin

<img width="1280" height="711" alt="image" src="https://github.com/user-attachments/assets/02136dc1-3e79-4948-9ef1-604c42eb0ba9" />


**A voice interpreter that sits on the doctor's desk.**
**NOTE : Will be building the Hardware AI voice box for final round.**

The patient speaks in their own language, the doctor hears clinical English (or Hindi), and both leave with the right information.

<sub>Named after the Ashwini Kumaras, the twin physicians of the Vedas. Two buttons, one device: **Nasatya** (blue) for the doctor, **Dasra** (orange) for the patient.</sub>

</div>

---

The product thinking lives in [plan.MD](plan.MD), [prompt.md](prompt.md), [impact.md](impact.md) and [submission.md](submission.md). This README covers the build.

<img width="1280" height="711" alt="image" src="https://github.com/user-attachments/assets/bb47f5ac-42fb-475b-afe0-ac2c4d317f10" />


## What it does

| Moment | What happens |
|---|---|
| **1. Waiting-room intake** | The patient taps **Dasra** once and speaks. From then on the conversation is hands-free: Ashwin hears when they pause, replies, and opens the mic again by itself. Ashwin detects their language from the first sentence, confirms it by voice and asks for consent. It then asks up to 7 questions one at a time, reading each answer back (*"You said stomach burning for 3 days. Is that right?"*). The questions cover main problem, since when, severity, other symptoms, medicines, allergies, and pregnancy for women aged 15–49. |
| **2. The note** | A structured English summary appears on the doctor's dashboard: HPI, a confirmed table, colloquial → clinical terms, and the patient's own words in quotes. Red flags show as a banner with a chime, and the patient jumps the queue. |
| **3. Consultation** | The doctor taps **Nasatya** once and speaks English or Hinglish; the patient hears it in their language. The mic then passes to the patient automatically, and their reply is spoken back in English (and shown on the dashboard), then back to the doctor, turn by turn. Tap the lit button to pause, or the other one to hand over. Every turn goes into a bilingual transcript. |
| **4. Prescription** | The doctor dictates. Ashwin fills a table (drug, dose, frequency, duration, food), leaving missing values blank. After the doctor taps **Confirm**, Ashwin reads it slowly, twice, in the patient's language. The slip prints in the patient's script with sun/moon/plate icons and a QR code that replays the audio. |

<img width="1280" height="711" alt="image" src="https://github.com/user-attachments/assets/c4804864-3b29-457f-97ce-fc1e03a0998e" />


### Safety rules, in code

- **Read-back.** Every intake answer is confirmed by the patient before it reaches the note. The note is built deterministically from confirmed answers only.
- **Term locking.** Drug names, doses, numbers and durations are masked before translation and restored after it, then verified. If a mask is mangled, Ashwin translates only the text between the locked terms ([interpret.py](backend/app/services/interpret.py)).
- **Never fills gaps.** A missing dose, frequency or duration stays empty and blocks Confirm. Any drug or dose the LLM returns must appear in what the doctor actually said ([rx.py](backend/app/services/rx.py)).
- **Low confidence means asking again, not guessing.** Ashwin re-asks once. After two failed tries the field reads *"Unclear – please ask directly"*. The amber underline on the dashboard has an **Ask again** button.
- **Red flags.** Rule-based detectors always run; the LLM can add flags only from a fixed list. They go to the doctor only, never to the patient ([redflags.py](backend/app/services/redflags.py)).
- **Privacy.** Push-to-talk only. Patient audio is transcribed and dropped, never stored, and sessions live in memory.

## Architecture

```mermaid
flowchart LR
    subgraph Desk["Desk device · /device"]
        N["Nasatya (doctor)<br/>tap once, hands-free"]
        D["Dasra (patient)<br/>tap once, hands-free"]
    end
    subgraph Laptop["Doctor's laptop · /dashboard"]
        Q["Queue + red flags"]
        I["Intake note"]
        T["Bilingual transcript"]
        R["Rx table → slip"]
    end
    subgraph API["FastAPI backend"]
        AG["agent.py<br/>turn pipeline"]
        IN["intake.py<br/>state machine + read-back"]
        IP["interpret.py<br/>term-locked translation"]
        RX["rx.py<br/>parse · confirm · read twice"]
        RF["redflags.py · lexicon.py"]
        ST[("in-memory sessions<br/>no audio kept")]
    end
    SV["Sarvam AI<br/>Saaras STT · Sarvam-105B JSON<br/>Translate · Mayura · Bulbul TTS"]

    N & D -- "WAV + speaker (NDJSON stream back)" --> AG
    AG --> IN & IP
    IN --> RF
    R --> RX
    Q & I & T -- "poll ?after=N (1.5 s)" --> ST
    AG & IN & IP & RX <--> SV
```

The button that was held tells the backend who is speaking and in which language, so there is no speaker diarisation and no guessing the doctor's language.

The conversation loop is TarangAI's: tap once, voice-activity detection ends each turn on a pause, and the mic reopens for whoever speaks next once Ashwin has finished talking (the patient during intake; alternating during the consultation). Ashwin's own voice is never recorded: the mic is closed while it speaks.

The transport is plain HTTP:
- A push-to-talk turn is one `POST` that streams NDJSON events back: steps, transcript lines, audio-ready, red flags, done.
- Both screens stay in sync by polling `GET /sessions/{id}?after=N`.
- Synthesised audio is fetched per message.

```
Ashwin/
├── backend/                    FastAPI (Python 3.12)
│   ├── app/services/
│   │   ├── agent.py            one push-to-talk turn: hear → understand → route by stage → speak
│   │   ├── intake.py           language → consent → 7 questions with read-back → summary
│   │   ├── interpret.py        translation with term locking
│   │   ├── rx.py               dictation → table → confirm → read slowly, twice
│   │   ├── redflags.py         rule-based red flags (+ LLM suggestions from a fixed list)
│   │   ├── lexicon.py          colloquial → clinical (data/lexicon.json, 133 phrases)
│   │   ├── phrases.py          hand-written device lines in 6 languages, TTS cached
│   │   ├── fallback.py         rule-based understanding when there's no LLM
│   │   ├── summary.py          the SOAP-style note, from confirmed answers only
│   │   ├── sarvam.py / llm.py  Sarvam STT, translate, TTS, chat (JSON mode)
│   │   ├── store.py            in-memory sessions and messages
│   │   └── seed.py             three demo patients
│   └── tests/                  offline pytest suite (no keys needed)
├── frontend/                   Next.js 16 + React 19 + Tailwind 4
│   └── src/app/                / landing · /device · /dashboard · /slip/[id] · /listen/[id]
└── kiosk/                      Raspberry Pi launcher + setup guide
```

## Run it locally

**Requirements:** Python 3.12+ and Node 20+.

```bash
# backend (terminal 1)
cd backend
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env            # add SARVAM_API_KEY
fastapi dev app/main.py         # http://localhost:8000  (API docs at /docs)

# frontend (terminal 2)
cd frontend
npm install
npm run dev                     # http://localhost:3000
```

Open **http://localhost:3000/device** (the desk device) and **http://localhost:3000/dashboard** (the doctor) side by side.

**Without a Sarvam key** everything still runs:
- Open `/device?dev=1` (or tap the keyboard icon) and type what each side says.
- Understanding falls back to rules plus the lexicon. Translation passes text through, and there is no speech.

The test suite runs with no keys at all.

### Configuration (`backend/.env`)

| Variable | What it's for | Default |
|---|---|---|
| `SARVAM_API_KEY` | Speech, translation, TTS and the LLM (one key) | none (offline mode) |
| `SARVAM_LLM_MODEL` | Intake extraction and Rx parsing (strict JSON) | `sarvam-105b` |
| `SARVAM_STT_MODEL` | Speech-to-text | `saaras:v4` |
| `SARVAM_TTS_SPEAKER` / `SARVAM_TTS_PACE` / `SARVAM_TTS_PACE_SLOW` | Voice, normal pace, prescription pace | `priya` / `0.95` / `0.8` |
| `DOCTOR_LANGUAGE` | Default doctor language: `en-IN` or `hi-IN` | `en-IN` |
| `CORS_ORIGINS` / `FRONTEND_URL` | Running the frontend elsewhere | `http://localhost:3000` |

For the frontend, set `NEXT_PUBLIC_API_URL` if the backend isn't on `http://localhost:8000`.

## Demo script (3 minutes)

1. **Dashboard:** three seeded patients are in the queue. Kamala (Tamil) has a red flag and is already at the top.
2. **New patient:** add *Lakshmi, 34, F*, language *Auto-detect*. The device greets her in Hindi, Tamil and Bengali.
3. **Device:** tap **Dasra** once and say *"நெஞ்சு வலிக்குது, மூணு நாளா… வியர்வை வருது"* (chest pain for 3 days, sweating).
   - Ashwin confirms the language, asks consent, and reads the answer back in Tamil.
   - The dashboard fills in, the **red-flag banner fires** with a chime, and she jumps the queue.
4. **Consult:** tap **Start consultation**, then tap **Nasatya** once: *"Since when is the pain worse when you walk?"* The patient hears Tamil, and the mic opens for their reply by itself. Point out the bilingual transcript and any amber underline with **Ask again**.
5. **Rx:** on the Prescription tab, dictate *"Aspirin 75 mg once daily, ECG today, come back if pain worsens"*.
   - The duration is missing: the cell is amber and Confirm is blocked. Fill it in, then tap **Confirm & read to patient**.
   - The device reads it slowly, twice, in Tamil. Open the **take-home slip** and print it.

## API reference

<details>
<summary>Backend endpoints (FastAPI, interactive docs at <code>/docs</code>)</summary>

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/status`, `/languages`, `/lexicon`, `/red-flags` | Clinic info, integrations, languages, lexicon, red-flag list |
| `GET` | `/phrases/{lang}/name/audio` | A language tile saying its own name |
| `GET` | `/sessions` | `{desk, queue}`: red flags first, then by arrival |
| `POST` | `/sessions` | New patient `{name, age, sex, patient_lang \| null, doctor_lang}`. Speaks consent (or a multilingual hello). |
| `GET` / `PATCH` | `/sessions/{id}?after=N` | Visit state + messages after N / change languages or stage |
| `POST` | `/sessions/{id}/desk` | Send this patient to the desk device |
| `POST` | `/sessions/{id}/turn` | Push-to-talk: multipart `speaker` + `audio` (or `text`). NDJSON stream back. |
| `POST` | `/sessions/{id}/text` | Typed turn `{speaker, text}`, same stream |
| `POST` | `/sessions/{id}/language` | Patient tapped a language tile |
| `POST` | `/sessions/{id}/prompt` | Device asks Ashwin to say `nudge` (press the button), `listening` (mic open, patient quiet) or `closer` (too quiet) |
| `POST` | `/sessions/{id}/ask-again` | Doctor: re-ask one intake field on the device |
| `PATCH` | `/sessions/{id}/messages/{mid}` | Doctor corrects a line; the fix is re-spoken |
| `POST` | `/sessions/{id}/rx/dictate`, `/rx/text` | Dictation (audio or text) → Rx table |
| `PATCH` | `/sessions/{id}/rx` | Edit the table |
| `POST` | `/sessions/{id}/rx/confirm` | Confirm → read slowly, twice. Returns 400 while anything is missing. |
| `GET` | `/sessions/{id}/audio/{mid}?lang=` | Synthesised speech (WAV) for a line |

Stream events: `step`, `message`, `audio`, `red_flag`, `low_confidence`, `intake_complete`, `ignored`, `error`, `done`.

</details>

## Tests

```bash
cd backend && pytest            # 29 offline tests: intake, read-back, red flags, Rx, term locking, API
cd frontend && npm run lint && npm run build
```
