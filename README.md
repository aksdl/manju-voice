# MANJU — a voice diary for families caring for someone on chemotherapy

**MANJU** (Making A Nurturing Journey Understandable) lets a caregiver who cannot type **speak a few seconds a day in her own language**. MANJU writes it down, reads it back, warns her about danger signs with fixed medical rules, and turns three weeks into **one page the doctor can read in a minute**.

**Live link (all 11 languages, Sarvam on): https://manju-948261566688.asia-south1.run.app** — open it in Chrome and allow the microphone. Running it locally with `docker compose up` needs no keys, but then only Hindi and English are available (see [Languages and the Sarvam key](#languages-and-the-sarvam-key)).

Theme: healthcare access. Built for the Scaler × Wispr Flow "India Runs on Voice" hackathon (Round 2, extending our Round 1 idea).

## Run it

```
docker compose up
```

Then open **http://localhost:3000** in **Chrome**. Use `localhost`, not a LAN IP: browsers only allow the microphone on `localhost` or HTTPS.

- **Works fully with no API keys:** the browser's own speech recognition and voice, plus MANJU's built-in Hindi/English keyword parser. Keys only add more languages, better understanding and a more natural voice.
- **No microphone?** Tap **⌨️ लिखकर बताइए** (type instead), or use the tap buttons. **Try the demo** still shows the whole flow.

## Demo in five steps

1. Tap the screen, then **▶ Try the demo** (fills a demo profile and 21 days of sample data).
2. Tap the big mic and say **"रात में तीन बार उल्टी हुई, बहुत कमजोरी है"** (or type it).
3. MANJU reads it back: *मैंने समझा: उल्टी (3 बार), कमज़ोरी। सही है?* Say or tap **हाँ**. Nothing is saved before this.
4. Now say **"बुखार है 101 डिग्री"** → confirm the temperature → the **red screen** with a one-tap **Call hospital** button.
5. Open **डॉक्टर के लिए रिपोर्ट** (Report for doctor): the counts summary first, then a day-by-day grid, warnings, missed doses in her own words and her questions. **Print / Save as PDF** gives one A4 page.

Also try: a question (*"क्या अम्मा अंडा खा सकती हैं?"* → "डॉक्टर से ज़रूर पूछिए", and it is written down for the doctor), a missed dose (*"अम्मा ने सुबह की गोली नहीं ली, जी मचला रहा था"*), and **पैसों की मदद** (help with treatment costs: four yes/no questions → schemes that may fit, with helpline buttons).

## What it does

- **Voice first:** big mic, live transcript, a spoken readback with pictures, हाँ / नहीं by voice or tap. A spoken guide explains Home the first time.
- **Safety:** fever and red-flag rules run only after she confirms. Red = call the hospital now; yellow = tell the hospital today. The **Call hospital** button is on every screen.
- **Never stuck:** silence, noise, a blocked mic or a browser without speech recognition all lead to tap buttons or typing, never a blank screen.
- **Doctor report:** one page, English, printable, shareable on WhatsApp; a 🔊 button reads it to her in her language before the visit.
- **Help with costs:** Ayushman Bharat, the Health Minister's Cancer Patient Fund, state schemes, train fare concession, Jan Aushadhi, the Indian Cancer Society's fund and online fundraising, each with its official source.
- **No guilt, ever:** a missed dose is written down with her reason ("ठीक है, मैंने लिख लिया।"), never scolded. MANJU never names or suggests a medicine.

## Languages and the Sarvam key

- **No key: हिंदी and English**, fully working.
- **With `SARVAM_API_KEY`: 11 languages** (Hindi, English, Bengali, Odia, Tamil, Telugu, Kannada, Malayalam, Marathi, Gujarati, Punjabi). Sarvam writes down her words in her own language (`saaras:v4`), the Sarvam LLM understands them (`sarvam-105b-conversations`), and MANJU speaks with Sarvam's Indian voices (`bulbul:v3`). The first screen is a spoken language menu, like a phone menu ("हिंदी के लिए 1 दबाएं"), for people who cannot read.
- Lines in languages other than Hindi and English are machine translations (`sarvam-translate:v1`) and **need native-speaker review before real use**.
- To try all 11 languages locally, copy `.env.example` to `.env` and add your own Sarvam key.
- Any Sarvam error or timeout falls back to Hindi / the browser's speech, silently. The flow never breaks because of an API.

## Safety note

MANJU is a **prototype, not a medical device**. It does not diagnose and gives no treatment advice. The warning rules are **fixed code** (`lib/rules.ts`), based on CDC fever guidance (100.4°F / 38°C during chemotherapy) and the UKONS 24-hour triage tool; **the AI never decides a warning**, it only writes down what she said, and she confirms it first. The rules must be reviewed by an oncologist before real use. Every rule and its source is listed on the app's **Sources & safety** page.

## Privacy note

MANJU stores no audio. Only the text she confirms is saved, in her own browser (no login, no server database). In the default mode, Chrome's built-in speech recognition may send audio to Google's servers. With the Sarvam key, the audio of a check-in is sent to Sarvam to be written down.

## Optional environment variables

All optional (see `.env.example`). API keys stay on the server; the browser never sees them.

| Variable | Used for |
|---|---|
| `SARVAM_API_KEY` | Sarvam speech-to-text, voices, translation and LLM understanding (used first if set) |
| `AZURE_OPENAI_API_KEY`, `AZURE_OPENAI_ENDPOINT`, `AZURE_OPENAI_DEPLOYMENT`, `AZURE_OPENAI_API_VERSION` | LLM understanding via Azure OpenAI (if no Sarvam key) |
| `OPENAI_API_KEY`, `OPENAI_MODEL` | LLM understanding via OpenAI (if neither of the above) |

`GET /api/health` shows which optional features are on, e.g. `{"llm":false,"llmProvider":null,"sarvam":false}`. With an LLM key, its answer is checked against a fixed shape (zod); if it fails or takes more than 7 seconds, the built-in parser answers instead.

## Tech

Next.js (App Router) + TypeScript + Tailwind, one service, `localStorage` for data. Docker: multi-stage `node:20-alpine`, `output: "standalone"`. The live link runs the same Dockerfile on Google Cloud Run (Mumbai); the Sarvam key is kept in Google Secret Manager, never in the code.

`npm test` runs the parser, warning-rule, demo-data, report, setup-voice and cost-help tests (Node 22.18 or newer, no extra packages).
