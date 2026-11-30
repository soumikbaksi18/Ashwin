# Ashwin frontend

Next.js 16 (App Router, Turbopack) + React 19 + Tailwind 4. No UI library: the primitives live in `src/components/ui.tsx` and the design tokens in `src/app/globals.css`.

| Route | Screen |
|---|---|
| `/` | Product page, with a three.js model of the device |
| `/device` | The desk device: Nasatya and Dasra tap-once buttons with a hands-free loop (pause detection, auto turn-taking), status ring, captions. Keys: `D` = doctor, `P`/`Space` = patient. `?dev=1` opens a text box; `?session=<id>` pins a visit. |
| `/dashboard` | The doctor: queue, intake note, red flags, bilingual transcript, Rx table |
| `/slip/[id]` | Take-home slip, printable on 58 mm thermal paper |
| `/listen/[id]` | What the slip's QR code opens: replays the prescription audio |

Key modules:
- `src/lib/audio.ts`: `Recorder` (16 kHz mono WAV, noise suppression, peak level) and `AudioQueue` (sequential playback).
- `src/lib/api.ts`: the REST client and `streamTurn` (the NDJSON reader).
- `src/lib/useLiveSession.ts`: keeps a visit in sync by polling `?after=N`, and plays new lines meant for this screen.

```bash
npm install
npm run dev     # http://localhost:3000, expects the backend on :8000 (NEXT_PUBLIC_API_URL)
npm run lint && npm run build
npm test        # kiosk Wi-Fi parsing
```
