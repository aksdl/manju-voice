// POST /api/tts  { text, languageCode? }  →  audio/wav (Sarvam Bulbul, a female voice for that language; default Hindi)
// No key → 501, and the browser uses its own Hindi voice. The text is always shown on screen too.

import {
  isReplyLang,
  logSarvamError,
  MAX_TTS_CHARS,
  SARVAM_TIMEOUT_MS,
  SARVAM_TTS_URL,
  sarvamKey,
  speakerFor,
  TTS_MODEL,
} from "@/lib/sarvam";

export const dynamic = "force-dynamic";

// MANJU says the same fixed lines again and again: keep the audio in memory (faster, and no repeat cost).
const cache = new Map<string, Buffer>();
const MAX_CACHE = 300;
const wav = (audio: Buffer) =>
  new Response(new Uint8Array(audio), { headers: { "Content-Type": "audio/wav", "Cache-Control": "private, max-age=86400" } });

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
  const languageCode = isReplyLang(body.languageCode) ? body.languageCode : "hi-IN";
  const cacheKey = `${languageCode}|${text}`;
  const hit = cache.get(cacheKey);
  if (hit) return wav(hit);

  try {
    const res = await fetch(SARVAM_TTS_URL, {
      method: "POST",
      headers: { "api-subscription-key": key, "Content-Type": "application/json" },
      body: JSON.stringify({
        text,
        language_code: languageCode,
        model: TTS_MODEL,
        speaker: speakerFor(languageCode),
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
    const audio = Buffer.from(b64, "base64");
    if (cache.size >= MAX_CACHE) cache.clear();
    cache.set(cacheKey, audio);
    return wav(audio);
  } catch (err) {
    logSarvamError("text-to-speech", err instanceof Error ? `${err.name}: ${err.message}` : String(err));
    return Response.json({ error: "text-to-speech failed" }, { status: 502 });
  }
}
