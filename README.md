# MANJU

Voice-first web app that helps family caregivers of cancer patients in India keep a daily spoken record and share a one-page report with the doctor.

## Run

```
docker compose up
```

Then open **http://localhost:3000** in **Chrome**. Use `localhost`, not a LAN IP, because browsers only allow the microphone on `localhost` or HTTPS.

Works fully with no API keys (browser speech + built-in parser). Keys only improve accuracy and voice quality.

If the microphone is unavailable (blocked, missing, or not Chrome), the tap buttons and "Try the demo" still show the full flow.

## Optional environment variables

All optional. See `.env.example`. To use them, copy it to `.env` and fill in real values; `docker compose` picks them up automatically.

| Variable | Used for |
|---|---|
| `SARVAM_API_KEY` | LLM parsing via Sarvam (`sarvam-105b-conversations`), used first if set; Sarvam speech-to-text / text-to-speech |
| `AZURE_OPENAI_API_KEY`, `AZURE_OPENAI_ENDPOINT`, `AZURE_OPENAI_DEPLOYMENT`, `AZURE_OPENAI_API_VERSION` | LLM parsing via Azure OpenAI (if no Sarvam key) |
| `OPENAI_API_KEY`, `OPENAI_MODEL` | LLM parsing via OpenAI (if neither of the above) |

`GET /api/health` shows which optional features are active, e.g. `{"llm":false,"llmProvider":null,"sarvam":false}`.

### Languages

The first thing on the setup screen is a **🌐 language choice**; the whole app follows it (screens, voice, and the language the mic listens for). It can be changed any time from the 🌐 button on Home.

- **No keys: हिंदी or English.** Both work fully: MANJU's own Hindi and English lines, the browser's voice, Chrome's speech recognition, and the built-in parser (which knows Hindi and English words).
- **With `SARVAM_API_KEY`: 11 languages** (Hindi, English, Bengali, Odia, Tamil, Telugu, Kannada, Malayalam, Marathi, Gujarati, Punjabi). When she stops speaking, Sarvam (`saaras:v4`, auto-detect, 23 languages) writes down her words in her own language and the Sarvam LLM understands them. If she speaks a different language from the one chosen, MANJU switches to it. Lines in languages other than Hindi and English are MANJU's fixed Hindi lines machine-translated by Sarvam (`sarvam-translate:v1`) and kept in the browser: **these translations need native-speaker review before real use.** MANJU speaks with Sarvam's voices (`bulbul:v3`). Recording stops after 28 seconds (Sarvam's limit is 30). Any Sarvam error → Hindi / the browser's speech, silently.
- The warning rules are the same fixed code in every language.
- Privacy: with the Sarvam key, the audio of a check-in is sent to Sarvam to be written down; MANJU itself stores no audio.

With an LLM key, the server asks the LLM to pull out only what she said (checked against a fixed shape with zod). If the LLM fails, answers oddly, or takes more than 7 seconds, the built-in keyword parser answers instead. The warning rules are always fixed code, never the LLM.

## Tests

`npm test` runs the parser, warning-rule, demo-data and report tests (Node 22.18 or newer; no extra packages).

_Demo script, safety note and privacy note: coming in later build sessions._
