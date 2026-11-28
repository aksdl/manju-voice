# MANJU — Round 2 Build Spec (Scaler × Wispr Flow, "India Runs on Voice")

> Put this file at the root of the project as `CLAUDE.md`. Claude Code reads it every session.
> It replaces any earlier MANJU CLAUDE.md. The old Expo prototype rules ("no AI, no voice, nothing leaves the device") do NOT apply here.

---

## 0. The hard rules from the hackathon (read first, never break)

The judges will clone the public GitHub repo, run `docker compose up`, and open the app in a browser. If it does not start, the build is rejected. So:

1. **`docker compose up` must start the app with no `.env` file and no API keys**, and show the main screen at **http://localhost:3000**.
2. **The core voice flow must work with no keys at all** (browser speech + built-in keyword parser). Paid APIs are optional upgrades.
3. A feature that truly needs a key shows a small, calm **"key not set"** badge. It never crashes or blocks the core flow.
4. **`.env.example`** lists every environment variable with placeholder values. **Never commit a real key.** `.env` is in `.gitignore`.
5. **All API keys stay on the server.** Never use `NEXT_PUBLIC_` for a key. The browser never sees a key.
6. This is **one core flow that works end to end, not a full product.** Do not add anything outside section 4.
7. Deadline: **30 Nov, 11:59 pm.** Prefer finished and working over clever.

---

## 1. What we are building

**MANJU** (Making A Nurturing Journey Understandable) — a voice-first web app for family caregivers of cancer patients in India.

Between hospital visits, nothing is written down. The caregiver gets nervous in front of the doctor and remembers only part of three weeks. MANJU lets her **speak** a few seconds a day; it turns that into a dated record, warns her about danger signs, and produces a **one-page report for the doctor**.

**Theme:** Healthcare access. This extends the team's Round 1 idea.

---

## 2. The user

**Sunita**, 32, Class 8 educated, village near Gorakhpur. Caring for her mother on chemotherapy at a hospital three hours away.

- Reads Hindi slowly, **cannot type**. Budget Android phone, Chrome, noisy home.
- Speaks everyday Hindi mixed with Bhojpuri and English words ("chemo", "report").
- Is frightened and already blames herself. **No guilt, ever.**

Every design decision is settled by: **"Can Sunita do this at 2 a.m. while frightened?"**

---

## 3. Stack

- **Next.js (App Router) + TypeScript**, one service, `output: "standalone"`.
- Styling: Tailwind is fine. Large text (min 18px body, 22px+ for questions), big buttons (min 64px tall), high contrast.
- **Storage: browser `localStorage`** (one caregiver, one patient, no login, no database). Wrap every read/write in try/catch.
- **Speech-to-text (default, no key):** browser Web Speech API (`webkitSpeechRecognition`), `lang` = `hi-IN`, `interimResults: true` for a live transcript.
- **Text-to-speech (default, no key):** `window.speechSynthesis` with a `hi-IN` voice. If no Hindi voice exists, still show the text.
- **Understanding (default, no key):** built-in keyword parser (section 6).
- **Optional upgrades, only if keys are set on the server:**
  - LLM parsing via the `openai` npm package. If `AZURE_OPENAI_*` vars are set, use the Azure client; else if `OPENAI_API_KEY` is set, use OpenAI. Default model: a small, cheap one, configurable by env.
  - Sarvam speech-to-text / text-to-speech if `SARVAM_API_KEY` is set. **Read Sarvam's current API docs before writing this code. Do not guess endpoints or parameters.**
- `GET /api/health` returns which optional features are active, e.g. `{ llm: false, sarvam: false }`. The UI shows a small, unobtrusive status line from it.

**Browser note for the README:** use **Chrome** and open **http://localhost:3000** (not a LAN IP). Browsers only allow the microphone on `localhost` or HTTPS.

---

## 4. Scope

### IN (build these)
- Setup screen (once): caregiver's name, what she calls the patient (Amma / Mummy / Papa / other), patient's gender (for Hindi grammar), hospital name, hospital phone.
- **A clear "Try the demo / डेमो देखें" button on the setup screen** (judges will open the app cold and may not read Hindi). One tap: fills a demo profile (Sunita, अम्मा, female, "Demo Cancer Hospital", phone `0000000000`), loads the 21 days of demo data (section 11), turns on English hints, and goes to Home. Until session 5 adds the demo data, the button only fills the profile.
- **English hints:** in demo mode, show a small grey English line under each main Hindi line (e.g. under `बटन दबाकर बोलिए।` show "Tap the button and speak."). A small toggle on Home turns them on or off. Claude Code may write the English hints; it may **not** invent Hindi.
- Home screen with one large mic button, an always-visible **"अस्पताल को फ़ोन" (Call hospital)** button, "Report for doctor", and "Load demo data".
- Daily question, voice check-in, readback, confirm, save.
- Missed doses with her reason.
- Fever and red-flag warnings (fixed rules).
- Silence / noise / unclear handling, tap-button fallback.
- Doctor report page with Print / Save as PDF.
- Demo data (21 days).
- Death-case rule.

### OUT (do not build; these are "next" in the pitch deck)
- Day-3 financial help flow, the 15 stored answers, login, accounts, backend database, multiple patients, notifications, analytics, settings beyond setup, dark mode, animations, onboarding tours.

### STRETCH (only after everything IN works and is committed)
- Kannada mode (`kn-IN`), with all Kannada strings marked **draft — needs native-speaker review**.
- Sarvam STT/TTS upgrade.
- Deploy a public live link.

---

## 5. The voice flow, step by step

All screen text is short, large, Devanagari Hindi, and is also spoken aloud.

1. **First ever open:** setup screen. After setup, once only, speak: `कीमो के दौरान घर में एक थर्मामीटर ज़रूर रखिए।`
2. **Home:** speak `बटन दबाकर बोलिए।` Show the mic button, the Call hospital button, "Report for doctor", "Load demo data".
3. **First open each day:** speak the daily question (gendered, see section 7). **The daily question never blocks the mic.** If she taps the mic for something else, just listen.
4. **She taps the mic and speaks.** Show `सुन रही हूँ...` and the live transcript. Stop on a second tap or after ~2 seconds of silence. **Hard stop after 60 seconds** of recording, then continue with what was heard (a check-in is a few seconds; never fail on a long one).
5. **Understand:** show `समझ रही हूँ...` while waiting, never a frozen screen. Send the final transcript to `POST /api/parse`. The server uses the LLM if a key is set, otherwise the keyword parser. Both return the same `ParsedEntry` shape (section 6). If the LLM fails, returns invalid JSON, or takes **more than 8 seconds**, fall back to the keyword parser. `/api/parse` accepts at most 500 characters of text (protects any key on a live link).
6. **Readback:** speak and show `मैंने समझा: {items}। सही है?` with big **हाँ** / **नहीं** buttons. A spoken "हाँ" / "नहीं" also works.
   - **हाँ:** save each item with date and time, run the rules (section 8), then say `धन्यवाद। {patient} का ख़्याल रखिए।`
   - **नहीं:** say `क्या ग़लत है, बताइए।` and listen again. With an LLM key, merge the correction; without one, replace the entry with the new parse. Read back again.
7. **Missed dose:** e.g. `अम्मा ने सुबह की गोली नहीं ली, जी मचला रहा था` → read back → saved as a missed dose with her reason in her own words → say `ठीक है, मैंने लिख लिया।` **Never scold.**
8. **Question instead of a report** (no symptoms found, starts with a question word): say `यह मुझे नहीं पता। डॉक्टर से ज़रूर पूछिए।` **Never name or suggest a medicine.**

**Nothing is saved until she confirms the readback.**

---

## 6. Understanding: the `ParsedEntry` shape and the keyword parser

```ts
type SymptomName =
  | 'vomiting' | 'eating' | 'weakness' | 'pain' | 'sleep' | 'mouth_sores'
  | 'diarrhoea' | 'fever' | 'breathlessness' | 'bleeding' | 'confusion' | 'other'

type ParsedEntry = {
  symptoms: { name: SymptomName; count: number | null; words: string; severity: 'mild' | 'moderate' | 'severe' | null }[]
  temperatureF: number | null
  medicines: { taken: boolean; reason: string | null }[]
  diarrhoeaSince: string | null      // her words, e.g. "कल से"
  isQuestion: boolean
  patientDied: boolean
  unclear: boolean
  source: 'keyword' | 'llm'
}
```

**The LLM must never add anything she did not say.** Validate its output (e.g. with zod); on any failure, use the keyword parser.

### Keyword parser (`lib/parser/keywords.ts`)

Chrome's `hi-IN` recognition returns **Devanagari**, so match Devanagari first, then romanized as a backup.

**Normalize before matching:** remove the nukta (U+093C), map chandrabindu (ँ) to anusvara (ं), lowercase romanized text, collapse spaces. Store keywords in normalized form too.

| Symptom | Keywords (normalized forms) |
|---|---|
| vomiting | उल्टी, उलटी, ulti, vomit |
| eating (poor) | खाना नहीं, कुछ नहीं खाया, भूख नहीं, khana nahi, bhookh nahi |
| weakness | कमजोरी, कमजोर, थकान, kamzori, weakness |
| pain | दर्द, dard, pain |
| sleep (poor) | नींद नहीं, neend nahi |
| mouth_sores | छाले, chhale |
| diarrhoea | दस्त, loose motion, dast |
| fever | बुखार, bukhar, fever |
| breathlessness | सांस फूल, सांस की तकलीफ, सांस नहीं, saans, breathless |
| bleeding | खून, khoon, blood |
| confusion | बेहोश, होश नहीं, पहचान नहीं, बहुत नींद में |

**Counts:** digits, or Hindi number words एक दो तीन चार पांच छह सात आठ नौ दस (also छः), usually near बार. Example: `तीन बार उल्टी` → vomiting, count 3.

**Temperature:** a number between 90 and 110, optionally with a decimal; treat `पॉइंट` / `point` as a decimal point. Accept 95–107 °F; anything else → ask again (section 9).

**Medicines:** गोली / दवा / दवाई followed within a few words by नहीं ली / नहीं दी / नहीं खाई, or भूल गई → `taken: false`, `reason` = the rest of her sentence.

**Death:** नहीं रहीं, नहीं रही, गुजर गई, गुजर गईं, देहांत, मर गई, मर गए, nahi rahi, guzar gayi → `patientDied: true`.

**Question:** no symptoms found and the text starts with क्या / कैसे / कब / कौन / क्यों / kya / kaise → `isQuestion: true`.

**Unclear:** nothing matched and not a question → `unclear: true`.

Write unit tests for the parser using these sentences (at least):
- `आज कुछ नहीं खाया, रात में तीन बार उल्टी हुई, बहुत कमजोरी है` → eating, vomiting (3), weakness
- `बुखार है 101 डिग्री` → fever, temperatureF 101
- `अम्मा ने सुबह की गोली नहीं ली, जी मचला रहा था` → medicine taken false, reason present
- `कल से दस्त हो रहे हैं` → diarrhoea, diarrhoeaSince "कल से"
- `सांस लेने में तकलीफ हो रही है` → breathlessness
- `अम्मा नहीं रहीं` → patientDied

---

## 7. Strings (`lib/strings/hi.ts`) — Devanagari, exactly as written

Text-to-speech must receive **Devanagari**; romanized Hindi sounds wrong. `{name}` = caregiver's name, `{patient}` = what she calls the patient. Gendered lines have a feminine (f) and masculine (m) form, chosen from setup.

| Key | Text |
|---|---|
| pressAndSpeak | बटन दबाकर बोलिए। |
| thermometerTip | कीमो के दौरान घर में एक थर्मामीटर ज़रूर रखिए। |
| dailyQuestion (f) | नमस्ते {name} जी। {patient} आज कैसी हैं? |
| dailyQuestion (m) | नमस्ते {name} जी। {patient} आज कैसे हैं? |
| listening | सुन रही हूँ... |
| thinking | समझ रही हूँ... |
| tryDemo | डेमो देखें |
| readback | मैंने समझा: {items}। सही है? |
| yes / no | हाँ / नहीं |
| thanks | धन्यवाद। {patient} का ख़्याल रखिए। |
| whatIsWrong | क्या ग़लत है, बताइए। |
| missedDoseAck | ठीक है, मैंने लिख लिया। |
| feverWarning | {patient} को बुखार है। कीमो के दौरान यह इमरजेंसी है। |
| redFlagWarning | यह ख़तरे की निशानी हो सकती है। |
| callNow | अभी अस्पताल को फ़ोन कीजिए। फ़ोन न लगे तो सबसे पास के अस्पताल जाइए। |
| callHospitalButton | अस्पताल को फ़ोन |
| dontKnow | यह मुझे नहीं पता। डॉक्टर से ज़रूर पूछिए। |
| notHeard | मुझे सुनाई नहीं दिया। फ़ोन पास रखकर दोबारा बोलिए। |
| tempConfirm | {n} डिग्री बुखार, सही है? |
| tempInvalid | यह नंबर ठीक नहीं लग रहा। थर्मामीटर में जो नंबर है, वो दोबारा बताइए। |
| feverNoNumber (f) | थर्मामीटर से नाप कर बताइए। थर्मामीटर न हो तो पड़ोसी या आशा दीदी से नपवा लीजिए। अगर {patient} का बदन बहुत गरम है या वो कांप रही हैं, तो इंतज़ार मत कीजिए, अभी अस्पताल को फ़ोन कीजिए। |
| feverNoNumber (m) | (same, with "कांप रहे हैं") |
| diarrhoeaSince | दस्त कब से हो रहे हैं? |
| sorry | मुझे बहुत दुख है। |

**Readback item labels:** उल्टी ({n} बार), खाना नहीं खाया / कम खाया, कमज़ोरी, दर्द, नींद नहीं आई, मुँह में छाले, दस्त, बुखार ({n} डिग्री), साँस की तकलीफ़, ख़ून आना, बहुत नींद या बेहोशी, गोली नहीं ली ({reason}).

**Tap buttons (fallback):** उल्टी, बुखार, कमज़ोरी, दर्द, साँस की तकलीफ़.

**Never invent new Hindi strings.** If one is needed and missing, add a `TODO` and ask.

---

## 8. Warning rules (`lib/rules.ts`) — fixed code, never the LLM

```ts
// PROTOTYPE — based on CDC and NCI patient guidance; must be reviewed by an oncologist before real use.
// CDC: "Call your doctor immediately if you have a temperature of 100.4ºF (38ºC) or higher."
export const FEVER_F = 100.4
export const RED_FLAGS: SymptomName[] = ['breathlessness', 'bleeding', 'confusion']
export const DIARRHOEA_RED_FLAG_HOURS = 24
```

Run after she confirms:
- `temperatureF >= FEVER_F` → **red screen**, speak `feverWarning` then `callNow`.
- any symptom in `RED_FLAGS`, or diarrhoea lasting over 24 hours (from `diarrhoeaSince`, e.g. "कल से", "दो दिन से") → **red screen** showing what she reported, speak `redFlagWarning` then `callNow`.
- The red screen has a huge **Call hospital** button: `tel:{hospitalPhone}`.
- Log every warning shown and every Call-button tap (with time) in localStorage.

**Never say or show that everything is fine.** The always-visible Call hospital button on Home is part of the safety design.

---

## 9. When things go wrong

- **Silence or only noise** (no transcript or very short): speak `notHeard`. After **two** failures in a row, show the tap buttons so she is never stuck.
- **Browser has no speech recognition** (not Chrome): show a short message and the tap buttons. Never a blank screen.
- **Microphone permission denied:** show a clear, large message explaining how to allow the mic, plus the tap buttons.
- **Mixed language / accents:** treat English and dialect words as normal input. Readback uses everyday words.
- **Unclear (`unclear: true`):** save nothing; ask one short question about the unclear part, or show the tap buttons.
- **Temperature:** always confirm with `tempConfirm` before running the rules. Outside 95–107 → `tempInvalid`. Fever mentioned with no number → `feverNoNumber`.
- **Diarrhoea without a duration:** ask `diarrhoeaSince`.
- **Patient died (`patientDied: true`):** stop all prompts and daily questions, and only say `sorry`. Show nothing else asking for input.
- **LLM or Sarvam error / timeout:** silently fall back to the keyword parser / browser speech. The flow never breaks because of an API.

---

## 10. Doctor report (`/report`)

One A4 page, **English**, printable (`@media print`: white background, black text, no buttons). A **"Print / Save as PDF"** button calls `window.print()`.

**Start with a short summary block, so the doctor understands it in about 10 seconds:** for each symptom, the number of days out of the total and the highest count, e.g. "Vomiting: 4 of 21 days, up to 3 times a day", "Poor eating: 9 of 21 days", "Fever: 1 day, highest 101.2°F", "Missed doses: 6". Counts only, no judgement words.

Then: patient term + date range; a table of symptoms by day (with counts and temperatures); warnings shown (date, reason, whether Call was tapped); missed doses with **her reasons in her own words** (keep the original Hindi quote). If demo data is loaded, show **"DEMO DATA"** at the top.

Footer, always: **"Caregiver-reported. Not a medical opinion."**

No grades, no scores, no interpretation, no advice.

---

## 11. Demo data (`lib/demo.ts`)

"Try the demo" (setup screen) and "Load demo data" (Home) both wipe entries and fill **21 days**, marked as demo, ending today:

| Days | Entries |
|---|---|
| 2–5 | vomiting, 3 times a day; poor eating |
| 6 | temperature 101.2°F → fever warning logged, Call tapped |
| 1–21 | poor eating on 9 days in total |
| 8–14 | missed doses with reasons such as `अम्मा ने मना कर दिया, जी मचला रहा था` and `भूल गई` |
| 15–21 | gradual improvement |

Every day has at least one entry.

---

## 12. Project files

```
/app/page.tsx                 — single-page state machine (setup → home → listen → readback → saved / warning)
/app/report/page.tsx          — doctor report
/app/api/health/route.ts      — which optional keys are set
/app/api/parse/route.ts       — LLM if key, else keyword parser
/app/api/tts/route.ts         — Sarvam TTS if key, else 501 (client uses browser voice)
/app/api/stt/route.ts         — Sarvam STT if key, else 501 (client uses browser speech)
/lib/parser/keywords.ts       — normalization + keyword parser
/lib/parser/keywords.test.ts  — parser tests (section 6)
/lib/rules.ts                 — section 8
/lib/storage.ts               — localStorage with try/catch
/lib/speech.ts                — browser STT/TTS helpers, with Sarvam upgrade if available
/lib/strings/hi.ts            — section 7
/lib/demo.ts                  — section 11
/Dockerfile
/docker-compose.yml
/.env.example
/.gitignore                   — includes .env, node_modules, .next
/README.md
```

---

## 13. Docker (must work from a fresh clone)

**`next.config`:** `output: "standalone"`.

**`Dockerfile`:** multi-stage on `node:20-alpine`: install with `npm ci`, `npm run build`, then copy `.next/standalone`, `.next/static` and `public` into the runner. Set `ENV PORT=3000` and **`ENV HOSTNAME=0.0.0.0`** (without this, the server may not be reachable from outside the container). `CMD ["node", "server.js"]`. Commit `package-lock.json`.

**`docker-compose.yml`:** do **not** use `env_file: .env` (it fails when `.env` is missing). Use variable substitution with empty defaults instead:

```yaml
services:
  app:
    build: .
    ports:
      - "3000:3000"
    environment:
      OPENAI_API_KEY: ${OPENAI_API_KEY:-}
      OPENAI_MODEL: ${OPENAI_MODEL:-}
      AZURE_OPENAI_API_KEY: ${AZURE_OPENAI_API_KEY:-}
      AZURE_OPENAI_ENDPOINT: ${AZURE_OPENAI_ENDPOINT:-}
      AZURE_OPENAI_DEPLOYMENT: ${AZURE_OPENAI_DEPLOYMENT:-}
      AZURE_OPENAI_API_VERSION: ${AZURE_OPENAI_API_VERSION:-}
      SARVAM_API_KEY: ${SARVAM_API_KEY:-}
```

**`.env.example`:** every variable above, with placeholder values like `your-key-here`, and one comment line: "All optional. The app works fully without any of these."

---

## 14. README (judges read this)

Short. Include: one-line description; **"Run: `docker compose up`, then open http://localhost:3000 in Chrome"**; "Works fully with no API keys (browser speech + built-in parser); keys only improve accuracy and voice quality"; a 5-step demo script (Try the demo → speak a check-in → confirm → say a fever → open Report); the optional env vars; the safety note (rules are fixed code from CDC/NCI guidance, pending oncologist review; not a medical device); the privacy note ("MANJU stores no audio. Only the text she confirms is saved, in her own browser. In the default mode, Chrome's built-in speech recognition may send audio to Google's servers."). State in one line that if the mic is unavailable, the tap buttons and "Try the demo" still show the full flow.

---

## 15. Build order — one row per session, commit and push after each

| # | Session | Done when |
|---|---|---|
| 1 | Scaffold Next.js + TS, `/api/health`, Dockerfile, compose, `.env.example`, `.gitignore`, README stub. **Push to a public GitHub repo.** | A **fresh clone** + `docker compose up` shows the app at localhost:3000 with no `.env` |
| 2 | Strings, setup screen with "Try the demo" button (profile only for now), English hints toggle, home screen, browser TTS helper, mic with live transcript and 60-second stop | Tapping the mic in Chrome shows her words live, and the app speaks Hindi |
| 3 | `ParsedEntry`, keyword parser + tests, `/api/parse`, readback screen, हाँ/नहीं, save to localStorage | The six test sentences pass; a spoken check-in is read back and saved |
| 4 | Rules, red screen, Call button (`tel:`), temperature confirm/invalid/no-number, diarrhoea duration, death rule, missed doses | Saying "101 डिग्री बुखार" ends on the red screen with the reason and a working Call button |
| 5 | Demo data (wired to "Try the demo" and "Load demo data") + `/report` with the counts summary + print CSS | One tap loads 21 days; Report starts with the counts and prints as a clean one-page PDF |
| 6 | Failure handling: silence, two-failure tap buttons, no speech support, mic denied, `समझ रही हूँ...` state, 8-second parse timeout, 500-character limit, API fallback | Every case in section 9 behaves as written |
| 7 | Optional LLM path (OpenAI / Azure) with validation and fallback | With a key, parsing uses the LLM; with none, nothing breaks |
| 8 | STRETCH: Sarvam, Kannada (draft strings), live deploy | Only after 1–7 are committed and pushed |

---

## 16. How to work with me (rules for Claude Code)

1. **One row of section 15 per session.** Do not run ahead.
2. **Do not add anything not asked for.** If something seems missing, say so and wait.
3. **Ask before adding any npm package** beyond Next.js, React, TypeScript, Tailwind, `openai`, `zod`, and a test runner.
4. **Do not change `lib/rules.ts` thresholds** unless explicitly told.
5. **Never put a key in client code or in git.**
6. After each session, tell me **exactly what to click and say in Chrome** to test it.
7. Keep code simple and readable; this is a 3-day build.
8. **This is a demo, not production.** Never deploy anywhere, force-push, rewrite git history, or delete files without my explicit yes.
9. Commit after each session with a clear message, so we can always go back to the last working version.

---

## 17. Final checklist before submitting

- [ ] Repo is **public**; `.env` is not committed; no real keys anywhere in history
- [ ] **Fresh clone on a different machine** → `docker compose up` → app at http://localhost:3000, no `.env`
- [ ] Core voice flow works in Chrome with **no keys**
- [ ] Fever warning, Call button, "Try the demo" and the PDF report (with the counts summary) all work
- [ ] Chrome DevTools → Network tab: no API key visible in any request or page source
- [ ] A second AI has reviewed the repo for bugs and leaked keys
- [ ] README explains how to run it and how to demo it
- [ ] Well over 300 lines of code written during the hackathon
