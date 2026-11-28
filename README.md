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
| `OPENAI_API_KEY`, `OPENAI_MODEL` | LLM parsing via OpenAI |
| `AZURE_OPENAI_API_KEY`, `AZURE_OPENAI_ENDPOINT`, `AZURE_OPENAI_DEPLOYMENT`, `AZURE_OPENAI_API_VERSION` | LLM parsing via Azure OpenAI |
| `SARVAM_API_KEY` | Sarvam speech-to-text / text-to-speech |

`GET /api/health` shows which optional features are active, e.g. `{"llm":false,"sarvam":false}`.

## Tests

`npm test` runs the parser, warning-rule, demo-data and report tests (Node 22.18 or newer; no extra packages).

_Demo script, safety note and privacy note: coming in later build sessions._
