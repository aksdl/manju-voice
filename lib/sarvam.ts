// Sarvam speech helpers (server only — the key never reaches the browser).
// Docs read 29 Nov 2026:
//   STT: https://docs.sarvam.ai/api-reference/speech-to-text/transcribe
//   TTS: https://docs.sarvam.ai/api-reference/text-to-speech/convert
//   Voices: https://docs.sarvam.ai/api/api-guides-tutorials/text-to-speech/bulbul-v3-best-practices

export const SARVAM_STT_URL = "https://api.sarvam.ai/speech-to-text";
export const SARVAM_TTS_URL = "https://api.sarvam.ai/text-to-speech";
export const STT_MODEL = "saaras:v4"; // "default, recommended, latest"
export const TTS_MODEL = "bulbul:v3";
export const TTS_SPEAKER = "priya"; // Sarvam's recommended female voice for hi-IN
export const SARVAM_TIMEOUT_MS = 10_000;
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
