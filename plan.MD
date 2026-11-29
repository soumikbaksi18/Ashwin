# Ashwin — a voice interpreter that sits on the doctor's desk

**Track:** Healthcare: *symptom intake in regional languages → care for patients who think in their mother tongue*
**One-liner:** A ₹2,500 device for the OPD desk. The patient speaks in their own language, the doctor hears clinical English (or Hindi), and both leave with the right information.

### Why "Ashwin"
The **Ashwini Kumaras** (अश्विनी कुमार) are the twin divine physicians of the Vedas, the doctors of the gods. Rig Vedic hymns credit them with healing the sick, restoring sight and giving the aged sage Chyavana back his youth. They always appear as a **pair that works as one**, and that's this product too: one device, two voices, doctor and patient.

- **Product name:** **Ashwin**. Tagline: *"Divine doctors spoke every tongue. Now yours can too."*
- **The two buttons are named after the twins:**
  - **Nasatya** (blue, doctor): traditionally read as *na-asatya*, "the one who is never untrue". It stands for accuracy: term locking and read-back.
  - **Dasra** (orange, patient): "the wonder-worker, the one who brings help". It stands for the patient being heard.
- **Logo idea:** two horse heads facing each other, forming a speech bubble or a stethoscope loop. The twins are "the horsemen" (*ashva* = horse).

---

## 1. The problem (pitch framing)

- Census 2011 recorded **19,500+ mother tongues**, and only about **10.6% of Indians speak any English**.
- Doctors often work outside their home state. Examples: a Bengali resident at AIIMS Delhi, a Malayali nurse in Bihar, a Hindi-speaking doctor at a Tamil Nadu PHC.
- Government OPD consults last **2–5 minutes**. When language gets in the way, history-taking is the first thing that suffers, which leads to misdiagnosis, wrong dosing and poor adherence.
- Today the gap is filled by an attendant or relative acting as interpreter, who filters, edits or skips what the patient says. Embarrassing symptoms (gynae, sexual health, mental health) don't get said at all.
- The patient usually has no smartphone, may not read well, and is elderly. **App-based solutions don't reach the people who need this.**

**Why hardware (judges will ask):**
1. The patient needs **no phone, app, literacy or login**. They press a button and talk.
2. It's a shared device on the desk. It works in a noisy, crowded OPD with a directional mic, and the doctor doesn't have to hand over their personal phone.
3. **Two physical buttons** (one for the doctor, one for the patient) tell the system who is speaking and in which language. That removes speaker diarization and language detection, the two least reliable parts of voice AI in a noisy OPD.
4. It's cheap and easy to replicate, so it can scale across about 1.7 lakh sub-centres and PHCs.

---

## 2. Product: three moments in a patient visit

### A. Waiting-room intake (core: this is what the track asks for)
The patient presses the button and speaks in Bengali, Tamil, Bhojpuri-flavoured Hindi, or whatever they speak. Ashwin runs a **guided history** with them, using voice-only follow-up questions:
onset → duration → severity → associated symptoms → current medicines → allergies → pregnancy (if relevant).

Output: a **structured English summary** that's waiting on the doctor's screen before the patient walks in.

### B. Consultation: live two-way interpretation
- The doctor holds the blue button and speaks English or Hinglish. The patient hears it in their own language through the speaker.
- The patient holds the orange button and replies. The doctor hears or reads it in English.
- A live transcript on the doctor dashboard shows both languages side by side.

### C. Take-home instructions
- The doctor dictates the prescription and advice the way they'd dictate in Wispr Flow (Hinglish is fine).
- Ashwin **reads it back in the patient's language** ("Take the white tablet twice a day after food, for 5 days").
- It prints a slip from a 58 mm thermal printer in the patient's script, with a QR code that links to a voice note (or sends a WhatsApp voice note).

---

## 3. Differentiators (what makes this more than "Google Translate in a box")

| Feature | Why it matters |
|---|---|
| **Colloquial symptom lexicon** | Maps everyday idioms to clinical terms: *"pet mein jalan"* → epigastric burning, *"chakkar aana"* → dizziness/vertigo, *"badan toot raha hai"* → myalgia, *"ghabrahat"* → anxiety/palpitations, Bengali *"gaa gulono"* → nausea, Tamil *"thalai suthuthu"* → dizziness. Generic translators miss these. |
| **Read-back confirmation** | Before anything reaches the doctor, Ashwin repeats it to the patient in their language: "You said chest pain for 3 days, right?" Mistranslations get caught at the source. |
| **Term locking** | Drug names, doses, numbers and durations are never "translated". They're extracted, checked and spoken verbatim. "500 mg twice daily" must never become something else. |
| **Red-flag alerts** | Chest pain + sweating, breathlessness, bleeding in pregnancy, suicidal thoughts, stroke signs: the doctor's screen shows a red banner and the patient can be prioritised in the queue. |
| **Confidence highlighting** | Low-confidence phrases are underlined on the doctor's screen. The doctor knows exactly where to ask again. |
| **Privacy by default** | Audio is processed and then discarded, and the patient gives consent by voice. This aligns with India's DPDP Act. ABHA/ABDM record push goes on the roadmap slide. |

---

## 4. Architecture

```
┌─────────── ASHWIN DEVICE (desk) ───────────┐
│  [NASATYA: Doctor]   [DASRA: Patient]      │
│  Mic array → I2S        Speaker ← I2S amp   │
│  LED ring (listening / thinking / speaking) │
│  Optional: thermal printer, small OLED      │
└───────────────┬─────────────────────────────┘
                │ WebSocket (16 kHz PCM / Opus) + button events
                ▼
┌──────────────── BACKEND (FastAPI / Node) ───────────────────┐
│ 1. STT        Sarvam Saaras / Saarika (Indic, code-mixed)   │
│               or Bhashini ASR / AI4Bharat IndicConformer    │
│ 2. LLM layer  Claude (Haiku 5.5 for fast turns,             │
│               Sonnet 5.5 for the final clinical note):      │
│               · translate with medical context + lexicon    │
│               · extract symptoms → structured JSON          │
│               · red-flag check · next intake question       │
│ 3. TTS        Sarvam Bulbul / Bhashini TTS / Indic Parler   │
│ 4. Store      session state (Redis / SQLite), no raw audio  │
└───────────────┬─────────────────────────────────────────────┘
                │ WebSocket
                ▼
┌──── DOCTOR DASHBOARD (Next.js / React, on laptop/tablet) ───┐
│ Queue + red flags · Intake summary (SOAP-style)             │
│ Live bilingual transcript · Low-confidence highlights       │
│ "Dictate Rx" → read back + print slip / WhatsApp voice note │
└─────────────────────────────────────────────────────────────┘
```

**Latency budget per turn (target: under 2.5 s from button release to speech out):**
STT ~0.5 s → LLM ~0.8 s (Haiku, short prompt, streamed) → TTS first audio ~0.5 s → network ~0.3 s.
Use streaming STT, stream LLM output into TTS sentence by sentence, and play a short "thinking" chime so the silence never feels broken.

**Note on STT choice:** Sarvam's speech-to-text has a `translate` mode that goes straight from Indic speech to English text in one call. That's handy for the patient → doctor direction. Check current model names (`saaras:v3` vs `v4`) in their docs on the day, because their docs disagree.

---

## 5. Hardware options

| Option | Parts | Approx. cost | Pros | Cons |
|---|---|---|---|---|
| **A. Raspberry Pi (recommended for the hackathon)** | Pi 4/5 + ReSpeaker 2-Mic/4-Mic HAT (has mics, buttons, LEDs) + 3 W speaker | ₹6–9k | Python everywhere, built-in LEDs and button, fastest to build | Pricier BOM story |
| **B. ESP32-S3 (best for the pitch)** | ESP32-S3 (e.g. XIAO ESP32S3 / S3-Box) + INMP441 mic + MAX98357A amp + speaker + 2 arcade buttons + WS2812 ring | ₹1.5–2.5k | "₹2,000 device" headline, low power, battery-friendly | Audio streaming firmware takes longer to get right |
| Add-on | 58 mm TTL thermal printer | ₹2–3k | Memorable demo moment | Indic fonts: **render the slip as an image on the server**, then print the bitmap |

**Advice:** build the demo on whatever you can get working fastest (usually the Pi). Put the ESP32 bill of materials on the scale slide.
**Fallback:** if hardware breaks on the day, a laptop with a USB mic and two keyboard keys standing in for the buttons runs the exact same backend. Build this path first.

---

## 6. Scope: what to build vs. what to fake

**Must have (the demo fails without these):**
- [ ] Button-to-talk → STT → translate → TTS loop, in both directions
- [ ] 2 patient languages working well (e.g. **Bengali + Tamil**, with Hindi/English on the doctor side)
- [ ] Guided intake (5–7 questions) → English structured summary on the dashboard
- [ ] Red-flag detection, with at least one red-flag scenario in the demo
- [ ] Prescription read-back in the patient's language

**Nice to have:**
- [ ] Read-back confirmation loop
- [ ] Thermal-printed slip / QR voice note
- [ ] Confidence highlighting
- [ ] Colloquial lexicon with 30–50 entries per demo language (hand-curated JSON injected into the prompt)

**Roadmap slide only (don't build):** ABHA/ABDM push, offline on-device models, ASHA-worker field mode, dialect fine-tuning, multi-device hospital deployment.

---

## 7. Hackathon timeline (assumes ~30 hours; scale to your actual length)

| Hours | Hardware person | AI/backend person | Frontend person | Pitch/clinical person |
|---|---|---|---|---|
| 0–2 | Flash the Pi, test mic and speaker | API keys (Sarvam/Bhashini, Claude), hello-world STT and TTS | Scaffold dashboard | Lock the demo story, languages and patient persona |
| 2–8 | Button → record → upload; play returned audio | **End-to-end loop on a laptop mic** (the fallback) | Live transcript view over WebSocket | Build the symptom lexicon and red-flag list |
| 8–14 | Stream over WebSocket, LED states | Intake state machine + structured JSON extraction | Intake summary card + red-flag banner | Write intake question scripts per language |
| 14–20 | Enclosure (a cardboard or 3D-printed box is fine), printer | Rx dictation → patient-language TTS; latency tuning | Rx screen, print/QR flow | Get native speakers to test; log failures |
| 20–26 | Integration testing on real Wi-Fi/hotspot | Fix failures, cache common TTS phrases | Polish UI | Deck + backup demo video |
| 26–end | **Freeze features.** Rehearse the demo 5+ times. Record a backup video. ||||

**Rule:** get the full loop working end to end on a laptop by hour 8, then add hardware. Never let the hardware block the AI pipeline.

---

## 8. Demo script (3 minutes)

1. **Hook (20 s):** "Kamala-amma is 68. She speaks only Tamil. Her doctor in Bengaluru grew up in Lucknow. Today her granddaughter interprets, and leaves out the part about the chest pain because she's embarrassed."
2. **Intake (50 s):** A teammate plays Kamala and presses the orange button: *"நெஞ்சு வலிக்குது, மூணு நாளா… வியர்வை வருது"* (chest pain for 3 days, sweating). Ashwin asks follow-ups in Tamil. The dashboard fills in the English summary and **a red-flag banner fires**.
3. **Consult (50 s):** The doctor asks in Hindi/English and the patient hears Tamil. The patient replies and the doctor sees English. Point out the side-by-side transcript and a low-confidence highlight.
4. **Rx (30 s):** The doctor dictates "Aspirin 75 mg once daily, ECG today, come back if pain worsens". Ashwin speaks it in Tamil, and the printer prints a Tamil slip with a QR voice note.
5. **Close (30 s):** "No app. No smartphone. No interpreter. ₹2,000 per desk. Works in 22 languages." Then the scale and roadmap slide.

Rehearse in a noisy room. Judges will be standing in one.

---

## 9. Risks and mitigations

| Risk | Mitigation |
|---|---|
| Venue Wi-Fi dies | Bring a phone hotspot; device and backend both on it |
| STT fails on accent or noise | Push-to-talk with a close mic, plus keyterm/glossary hints; pick demo lines you've tested 10 times |
| Latency feels slow | Stream everything, add a thinking chime, pre-generate TTS for fixed intake questions |
| Medical safety questions from judges | Position it as an **interpreter and scribe, not a diagnostician**: the doctor stays in the loop, plus read-back confirmation and term locking |
| Hardware failure on stage | Laptop fallback path + recorded backup video |

---

## 10. Judging checklist ("Build for Bharat" lens)

- [ ] Works for someone with **no smartphone, low literacy, aged 60+**
- [ ] Handles **code-mixing** (Hinglish, Tanglish) and dialect, not just textbook language
- [ ] Clear cost per unit and deployment story (PHCs, district hospitals, ASHA workers)
- [ ] A live demo with real native-speaker voices, not text typed into a box
- [ ] One memorable moment (the red flag firing, or the Tamil slip printing)

---

## Open questions to settle before building
1. How long is the hackathon, and is the final round in person?
2. Team size and skills (who has done hardware or embedded work)?
3. What hardware can we get (Pi? ESP32? ReSpeaker? printer?)?
4. Which 2 patient languages can we test with native speakers?
5. Do the rules require Wispr Flow itself (e.g. building by voice) or any specific sponsor APIs?
