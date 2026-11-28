// POST /api/stt  (multipart: file = her recorded audio, mode = "transcribe" | "translate")  →  { transcript, languageCode }
// Sarvam speech-to-text with automatic language detection (Hindi, Bengali, Odia, Tamil, ... 23 languages).
// transcribe (default): her words in her own language and script (check-ins).
// translate: her words in English (short answers like yes / no / a number, read by our English+Hindi word lists).
// languageCode is the language she spoke, in both modes. No key → 501, and the browser keeps Chrome's transcript.

import { logSarvamError, MAX_AUDIO_BYTES, SARVAM_STT_URL, SARVAM_TIMEOUT_MS, sarvamKey, STT_MODEL } from "@/lib/sarvam";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const key = sarvamKey();
  if (!key) return Response.json({ error: "key not set" }, { status: 501 });

  let file: FormDataEntryValue | null;
  let mode: "transcribe" | "translate" = "transcribe";
  try {
    const form = await req.formData();
    file = form.get("file");
    if (form.get("mode") === "translate") mode = "translate";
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
  const form = new FormData();
  form.append("file", new Blob([await file.arrayBuffer()], { type }), `checkin.${ext}`);
  form.append("model", STT_MODEL);
  form.append("mode", mode);
  form.append("language_code", "unknown"); // auto-detect the language

  try {
    const res = await fetch(SARVAM_STT_URL, {
      method: "POST",
      headers: { "api-subscription-key": key },
      body: form,
      signal: AbortSignal.timeout(SARVAM_TIMEOUT_MS),
    });
    if (!res.ok) {
      logSarvamError("speech-to-text", `HTTP ${res.status} ${await res.text().catch(() => "")}`);
      return Response.json({ error: "speech-to-text failed" }, { status: 502 });
    }
    const data = (await res.json()) as { transcript?: unknown; language_code?: unknown };
    return Response.json({
      transcript: typeof data.transcript === "string" ? data.transcript.trim() : "",
      languageCode: typeof data.language_code === "string" ? data.language_code : null,
    });
  } catch (err) {
    logSarvamError("speech-to-text", err instanceof Error ? `${err.name}: ${err.message}` : String(err));
    return Response.json({ error: "speech-to-text failed" }, { status: 502 });
  }
}
