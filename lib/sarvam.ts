// Sarvam speech helpers (server only — the key never reaches the browser).
// Docs read 29 Nov 2026:
//   STT: https://docs.sarvam.ai/api-reference/speech-to-text/transcribe
//   TTS: https://docs.sarvam.ai/api-reference/text-to-speech/convert
//   Voices: https://docs.sarvam.ai/api/api-guides-tutorials/text-to-speech/bulbul-v3-best-practices

export const SARVAM_STT_URL = "https://api.sarvam.ai/speech-to-text";
export const SARVAM_TTS_URL = "https://api.sarvam.ai/text-to-speech";
export const STT_MODEL = "saaras:v4"; // "default, recommended, latest"
export const TTS_MODEL = "bulbul:v3";
export const SARVAM_TIMEOUT_MS = 10_000;

// Translation: https://docs.sarvam.ai/api-reference/text/translate-text
// sarvam-translate:v1 (formal) chosen after comparing on our lines (29 Nov 2026): it kept the meaning of
// the safety lines (e.g. "फ़ोन न लगे" → "if you can't get through") and used no English words, while
// mayura:v1 mixed in English and turned it into "if you don't have a phone".
export const SARVAM_TRANSLATE_URL = "https://api.sarvam.ai/translate";
export const TRANSLATE_MODEL = "sarvam-translate:v1";
export const MAX_TRANSLATE_CHARS = 1000;

/** Languages MANJU can reply in (Sarvam's voice speaks these). Hindi is the source language. */
export const REPLY_LANGS = ["hi-IN", "bn-IN", "od-IN", "ta-IN", "te-IN", "kn-IN", "ml-IN", "mr-IN", "gu-IN", "pa-IN", "en-IN"] as const;
export type ReplyLang = (typeof REPLY_LANGS)[number];
export const isReplyLang = (x: unknown): x is ReplyLang => typeof x === "string" && (REPLY_LANGS as readonly string[]).includes(x);

// Sarvam's recommended female bulbul:v3 voice per language (bulbul-v3-best-practices page).
const SPEAKERS: Record<ReplyLang, string> = {
  "hi-IN": "priya",
  "bn-IN": "roopa",
  "od-IN": "ritu",
  "ta-IN": "ishita",
  "te-IN": "neha",
  "kn-IN": "neha",
  "ml-IN": "pooja",
  "mr-IN": "priya",
  "gu-IN": "priya",
  "pa-IN": "roopa",
  "en-IN": "ishita",
};
export const speakerFor = (lang: ReplyLang) => SPEAKERS[lang];
// Sarvam's REST speech-to-text takes at most 30 s of audio. ~30 s of browser Opus audio is well under 1 MB.
export const MAX_AUDIO_BYTES = 2_000_000;
export const MAX_TTS_CHARS = 500; // our longest Hindi line is ~200 characters; protects the credits

export function sarvamKey(): string {
  return (process.env.SARVAM_API_KEY ?? "").trim();
}

/** Log a Sarvam failure without the key (and without her words). */
export function logSarvamError(what: string, detail: string): void {
  console.warn(`[sarvam] ${what} failed (${detail.slice(0, 200)}); browser speech is used instead`);
}
