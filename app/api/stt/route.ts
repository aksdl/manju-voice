// POST /api/stt  (multipart: file = her recorded audio, mode = "transcribe" | "translate")  →  { transcript, languageCode }
// Sarvam speech-to-text with automatic language detection (Hindi, Bengali, Odia, Tamil, ... 23 languages).
// transcribe (default): her words in her own language and script (check-ins).
// translate: her words in English (short answers like yes / no / a number, read by our English+Hindi word lists).
// languageCode is the language she spoke, in both modes. No key → 501, and the browser keeps Chrome's transcript.
// expected (optional) = the language she chose in the app. If Sarvam hears a different language but is not
// sure (e.g. slow, quiet Hindi guessed as Gujarati), we ask again in the chosen language and keep that.

import { logSarvamError, MAX_AUDIO_BYTES, SARVAM_STT_URL, SARVAM_TIMEOUT_MS, sarvamKey, STT_MODEL } from "@/lib/sarvam";

// Sarvam's speech-to-text language codes (docs, 29 Nov 2026).
const STT_LANGS = new Set([
  "hi-IN", "bn-IN", "kn-IN", "ml-IN", "mr-IN", "od-IN", "pa-IN", "ta-IN", "te-IN", "en-IN", "gu-IN", "as-IN", "ur-IN",
  "ne-IN", "kok-IN", "ks-IN", "sd-IN", "sa-IN", "sat-IN", "mni-IN", "brx-IN", "mai-IN", "doi-IN",
]);
// Below this, a language different from her chosen one is treated as a wrong guess.
const SURE_ENOUGH = 0.9;

type SttResult = { transcript: string; languageCode: string | null; probability: number | null };

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const key = sarvamKey();
  if (!key) return Response.json({ error: "key not set" }, { status: 501 });

  let file: FormDataEntryValue | null;
  let mode: "transcribe" | "translate" = "transcribe";
  let expected: string | null = null;
  // force: write it in the chosen language, no auto-detection (setup answers: a name alone, "आकाश",
  // carries no language clue and was detected as English → "Akash").
  let force = false;
  try {
    const form = await req.formData();
    file = form.get("file");
    if (form.get("mode") === "translate") mode = "translate";
    const e = form.get("expected");
    if (typeof e === "string" && STT_LANGS.has(e)) expected = e;
    force = form.get("force") === "1";
  } catch {
    return Response.json({ error: "Body must be multipart form data with a file" }, { status: 400 });
  }
  if (!(file instanceof Blob) || file.size === 0) {
    return Response.json({ error: "file is required" }, { status: 400 });
  }
  if (file.size > MAX_AUDIO_BYTES) {
    return Response.json({ error: "audio is too long" }, { status: 413 });
  }

  // Browsers record e.g. "audio/webm;codecs=opus"; send the plain type with a matching file name.
  const type = (file.type || "audio/webm").split(";")[0];
  const ext = type.split("/")[1] || "webm";
  const audio = new Blob([await file.arrayBuffer()], { type });

  /** One call to Sarvam. language = "unknown" auto-detects. */
  const transcribe = async (language: string): Promise<SttResult> => {
    const form = new FormData();
    form.append("file", audio, `checkin.${ext}`);
    form.append("model", STT_MODEL);
    form.append("mode", mode);
    form.append("language_code", language);
    const res = await fetch(SARVAM_STT_URL, {
      method: "POST",
      headers: { "api-subscription-key": key },
      body: form,
      signal: AbortSignal.timeout(SARVAM_TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} ${await res.text().catch(() => "")}`);
    const d = (await res.json()) as { transcript?: unknown; language_code?: unknown; language_probability?: unknown };
    return {
      transcript: typeof d.transcript === "string" ? d.transcript.trim() : "",
      languageCode: typeof d.language_code === "string" ? d.language_code : language !== "unknown" ? language : null,
      probability: typeof d.language_probability === "number" ? d.language_probability : null,
    };
  };

  try {
    if (force && expected) return Response.json(await transcribe(expected));
    let result = await transcribe("unknown"); // auto-detect: she may speak any language
    const unsure = result.probability === null || result.probability < SURE_ENOUGH;
    if (expected && result.languageCode !== expected && unsure) {
      // A different language, but Sarvam is not sure: most likely her own language, said slowly or quietly.
      console.info(`[stt] heard ${result.languageCode} (sure: ${result.probability}); asking again in ${expected}`);
      try {
        result = await transcribe(expected);
      } catch (err) {
        logSarvamError("speech-to-text (second try)", err instanceof Error ? err.message : String(err));
      }
    }
    return Response.json(result);
  } catch (err) {
    logSarvamError("speech-to-text", err instanceof Error ? `${err.name}: ${err.message}` : String(err));
    return Response.json({ error: "speech-to-text failed" }, { status: 502 });
  }
}
