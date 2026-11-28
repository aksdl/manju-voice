// POST /api/tts  { text }  →  audio/wav (Sarvam Bulbul, Hindi female voice)
// No key → 501, and the browser uses its own Hindi voice. The text is always shown on screen too.

import {
  logSarvamError,
  MAX_TTS_CHARS,
  SARVAM_TIMEOUT_MS,
  SARVAM_TTS_URL,
  sarvamKey,
  TTS_MODEL,
  TTS_SPEAKER,
} from "@/lib/sarvam";

export const dynamic = "force-dynamic";

const LANGS = new Set(["hi-IN", "bn-IN", "od-IN", "en-IN", "gu-IN", "kn-IN", "ml-IN", "mr-IN", "pa-IN", "ta-IN", "te-IN"]);

export async function POST(req: Request) {
  const key = sarvamKey();
  if (!key) return Response.json({ error: "key not set" }, { status: 501 });

  let body: { text?: unknown; languageCode?: unknown };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Body must be JSON: { text }" }, { status: 400 });
  }
  const text = typeof body?.text === "string" ? body.text.trim() : "";
  if (text === "") return Response.json({ error: "text is required" }, { status: 400 });
  if (text.length > MAX_TTS_CHARS) return Response.json({ error: "text is too long" }, { status: 413 });
  const languageCode = typeof body.languageCode === "string" && LANGS.has(body.languageCode) ? body.languageCode : "hi-IN";

  try {
    const res = await fetch(SARVAM_TTS_URL, {
      method: "POST",
      headers: { "api-subscription-key": key, "Content-Type": "application/json" },
      body: JSON.stringify({
        text,
        language_code: languageCode,
        model: TTS_MODEL,
        speaker: TTS_SPEAKER,
        pace: 0.9, // a little slower, easier to follow (same as the browser voice)
        speech_sample_rate: 22050,
        output_audio_codec: "wav",
      }),
      signal: AbortSignal.timeout(SARVAM_TIMEOUT_MS),
    });
    if (!res.ok) {
      logSarvamError("text-to-speech", `HTTP ${res.status} ${await res.text().catch(() => "")}`);
      return Response.json({ error: "text-to-speech failed" }, { status: 502 });
    }
    const data = (await res.json()) as { audios?: unknown };
    const b64 = Array.isArray(data.audios) && typeof data.audios[0] === "string" ? data.audios[0] : "";
    if (!b64) return Response.json({ error: "text-to-speech returned no audio" }, { status: 502 });
    return new Response(Buffer.from(b64, "base64"), {
      headers: { "Content-Type": "audio/wav", "Cache-Control": "private, max-age=86400" },
    });
  } catch (err) {
    logSarvamError("text-to-speech", err instanceof Error ? `${err.name}: ${err.message}` : String(err));
    return Response.json({ error: "text-to-speech failed" }, { status: 502 });
  }
}
