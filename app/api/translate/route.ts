// POST /api/translate  { text, target }  →  { text }
// Translates one of MANJU's fixed Hindi lines into the language she speaks (Sarvam sarvam-translate:v1,
// formal mode — the only one it has). Only the wording is translated; the rules stay fixed code.
// Machine translation: needs native-speaker review before real use.
// No key → 501, and the browser keeps the Hindi line.

import {
  isReplyLang,
  logSarvamError,
  MAX_TRANSLATE_CHARS,
  SARVAM_TIMEOUT_MS,
  SARVAM_TRANSLATE_URL,
  sarvamKey,
  TRANSLATE_MODEL,
} from "@/lib/sarvam";

export const dynamic = "force-dynamic";

// The same lines are asked for again and again: keep answers in memory (saves credits).
const cache = new Map<string, string>();
const MAX_CACHE = 3000;

export async function POST(req: Request) {
  const key = sarvamKey();
  if (!key) return Response.json({ error: "key not set" }, { status: 501 });

  let body: { text?: unknown; target?: unknown };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Body must be JSON: { text, target }" }, { status: 400 });
  }
  const text = typeof body?.text === "string" ? body.text.trim() : "";
  if (text === "") return Response.json({ error: "text is required" }, { status: 400 });
  if (text.length > MAX_TRANSLATE_CHARS) return Response.json({ error: "text is too long" }, { status: 413 });
  if (!isReplyLang(body.target) || body.target === "hi-IN") {
    return Response.json({ error: "target must be one of the reply languages (not hi-IN)" }, { status: 400 });
  }
  const target = body.target;

  const cacheKey = `${target}|${text}`;
  const hit = cache.get(cacheKey);
  if (hit) return Response.json({ text: hit });

  try {
    const res = await fetch(SARVAM_TRANSLATE_URL, {
      method: "POST",
      headers: { "api-subscription-key": key, "Content-Type": "application/json" },
      body: JSON.stringify({
        input: text,
        source_language_code: "hi-IN",
        target_language_code: target,
        model: TRANSLATE_MODEL,
        mode: "formal", // the only mode sarvam-translate:v1 supports
        numerals_format: "international", // keep 101, not native digits
      }),
      signal: AbortSignal.timeout(SARVAM_TIMEOUT_MS),
    });
    if (!res.ok) {
      logSarvamError("translate", `HTTP ${res.status} ${await res.text().catch(() => "")}`);
      return Response.json({ error: "translate failed" }, { status: 502 });
    }
    const data = (await res.json()) as { translated_text?: unknown };
    const out = typeof data.translated_text === "string" ? data.translated_text.trim() : "";
    if (!out) return Response.json({ error: "translate returned nothing" }, { status: 502 });
    if (cache.size >= MAX_CACHE) cache.clear();
    cache.set(cacheKey, out);
    return Response.json({ text: out });
  } catch (err) {
    logSarvamError("translate", err instanceof Error ? `${err.name}: ${err.message}` : String(err));
    return Response.json({ error: "translate failed" }, { status: 502 });
  }
}
