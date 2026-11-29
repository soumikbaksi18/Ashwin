Build a working web prototype of "Ashwin", a voice-first medical interpreter for Indian hospital OPDs. It has two screens that sync live. The Device screen (phone or tablet on the doctor's desk) has two large hold-to-talk buttons: blue "Nasatya – Doctor" and orange "Dasra – Patient", plus a status ring (listening / thinking / speaking). The Doctor Dashboard runs on a laptop. Don't store any audio.

Your users and their languages:
- Patients are often elderly, may not read, and have no smartphone. They speak Hindi, Bengali, Tamil, Telugu or Marathi, often mixed with English ("BP", "sugar", "tablet") or a dialect such as Bhojpuri-flavoured Hindi. They never read or type anything.
- Doctors speak English or Hinglish and have about 3 minutes per patient.
- Support Hindi, Bengali, Tamil and English at minimum. Detect the patient's language from their first sentence and confirm it by voice. If that fails, show language tiles that say their own name aloud when tapped.

The voice flow, step by step:
1. Consent. In the patient's language: "Your voice only helps the doctor understand you. Nothing is saved. Shall we start?" The patient holds Dasra and says yes.
2. Intake. The patient holds Dasra and speaks. Ashwin asks one follow-up at a time, at most 7: main problem, since when, how bad (mild / medium / severe), other symptoms, current medicines, allergies, and pregnancy (women aged 15–49 only). It skips anything already answered.
3. Read-back. After each answer: "You said stomach burning for 3 days. Is that right?" If yes, it moves on. If no, it asks again.
4. Summary. A structured English note (chief complaint, history, medicines, allergies, red flags, the patient's own words in quotes) appears on the dashboard before the patient walks in.
5. Consultation. When the doctor holds Nasatya, their speech is spoken back in the patient's language. When the patient holds Dasra, their speech appears as English text. Every turn is logged in the transcript.
6. Prescription. The doctor dictates, for example "Pantoprazole 40 mg once daily before breakfast for 14 days". Ashwin fills a table (drug, dose, frequency, duration, food timing). After the doctor taps Confirm, the device reads it slowly in the patient's language, twice, and shows a printable slip in their script. The slip has icons (sun and moon for timing, a plate for food) and a QR code that replays the audio.

What the product says or shows back:
- Device: short, warm sentences of 15 words or fewer, using respectful forms ("aap", "neenga", "apni"). Example: "Namaste, main Ashwin hoon. Aapko kya takleef hai?"
- Dashboard: a patient queue with red-flag badges, the intake card, the live bilingual transcript and the prescription table with Confirm and Edit buttons. Low-confidence words are underlined in amber, each with an "Ask again" button that makes the device re-ask.
- Red flags: chest pain with sweating, breathlessness, bleeding in pregnancy, one-sided weakness or slurred speech, fainting, high fever in an infant, suicidal thoughts. Any of these triggers a red banner and a chime, and moves the patient to the top of the queue. Ashwin never tells the patient a diagnosis; it only interprets and takes notes.

Noise, accents, mixed languages and misheard input:
- Push-to-talk only, never always-on. The button pressed tells Ashwin who is speaking and in which language, so it never guesses the speaker in a crowded OPD.
- Use browser noise suppression, ignore clips under half a second, and if audio is too quiet say "Please come a little closer and speak again."
- Transcribe code-mixed speech exactly as spoken. Keep English medical words as they are.
- Use a colloquial symptom lexicon: "pet mein jalan" → epigastric burning, "chakkar aana" → dizziness, "gaa gulono" (Bengali) → nausea, "thalai suthuthu" (Tamil) → dizziness. Show the original phrase next to the clinical term.
- When confidence is low, don't guess. Re-ask with a simple choice ("Is the pain in your chest or your stomach?"). After two failed tries, mark the answer "Unclear – please ask directly" on the dashboard.
- Never translate drug names. Speak numbers in the patient's language and also show them as digits. If a dose, frequency or duration is missing or ambiguous, ask the doctor. Never fill it in.
- After 8 seconds of silence, gently prompt the patient. A Repeat button replays the last line. The doctor can tap any line to correct it, and the fix is re-spoken.

Tech: React frontend, small WebSocket backend, browser microphone, speech-to-text and text-to-speech that handle Indian languages and code-mixing, and an LLM returning strict JSON for translation, intake extraction and red flags. Seed three demo patients.
