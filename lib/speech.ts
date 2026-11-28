// Speech helpers. Default (no keys): the browser's own speech.
// - speak(): window.speechSynthesis with a hi-IN voice. The text is always shown on screen too.
// - startListening(): webkitSpeechRecognition, hi-IN, live (interim) transcript.
// Upgrade when SARVAM_API_KEY is set on the server (the key stays on the server):
// - speak() plays Sarvam's Hindi voice (/api/tts), cached per line; any failure → browser voice.
// - startListening({ sarvam: true }) also records the audio; when she stops, Sarvam (/api/stt)
//   writes down her words in whatever language she spoke (Hindi, Bengali, Odia, ... auto-detected).
//   Chrome's live transcript is still shown while she speaks. Any failure → Chrome's text.
// - Reply language (lib/lang.ts): when she speaks another language, speak() translates each
//   fixed Hindi line into it and uses Sarvam's voice for that language. Any failure → Hindi.

import { getReplyLang, HINDI, setReplyLang, translate, type ReplyLang } from "./lang";

// ---------- Is the Sarvam upgrade on? ----------

let sarvamOn = false; // set once /api/health answers
let sarvamCheck: Promise<boolean> | null = null;

export function checkSarvam(): Promise<boolean> {
  if (!sarvamCheck) {
    sarvamCheck = fetch("/api/health")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { sarvam?: boolean } | null) => (sarvamOn = d?.sarvam === true))
      .catch(() => false)
      .then((on) => {
        if (!on) setReplyLang(HINDI); // no Sarvam (e.g. key removed): back to Hindi
        return on;
      });
  }
  return sarvamCheck;
}
if (typeof window !== "undefined") void checkSarvam();

// ---------- Text-to-speech ----------

let voicesReady: Promise<SpeechSynthesisVoice[]> | null = null;
let liveUtterances: SpeechSynthesisUtterance[] = []; // keep references (Chrome may drop unreferenced ones)
let currentAudio: HTMLAudioElement | null = null; // Sarvam voice playing now
let pending: { lines: string[]; onDone?: () => void; gen: number } | null = null;
let gestureListenerAttached = false;
// Goes up on every speak() / stopSpeaking(). An onDone only fires if nothing newer has started,
// so a cancelled line never triggers what was meant to follow it.
let generation = 0;

export function ttsSupported(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

function loadVoices(): Promise<SpeechSynthesisVoice[]> {
  if (voicesReady) return voicesReady;
  voicesReady = new Promise((resolve) => {
    const synth = window.speechSynthesis;
    const now = synth.getVoices();
    if (now.length > 0) return resolve(now);
    const done = () => resolve(synth.getVoices());
    synth.addEventListener("voiceschanged", done, { once: true });
    setTimeout(done, 1500); // some browsers never fire voiceschanged
  });
  return voicesReady;
}

function pickHindiVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  const hindi = voices.filter((v) => v.lang.toLowerCase().replace("_", "-").startsWith("hi"));
  return hindi.find((v) => v.lang.toLowerCase().replace("_", "-") === "hi-in") ?? hindi[0] ?? null;
}

const SARVAM_TTS_MAX_CHARS = 500; // same limit as /api/tts
const ttsCache = new Map<string, Promise<string | null>>(); // "lang|text" → object URL of the audio

/** Sarvam audio for a text (cached, so repeated lines cost nothing), or null on any failure. */
function sarvamAudio(text: string, languageCode: ReplyLang): Promise<string | null> {
  const key = `${languageCode}|${text}`;
  let p = ttsCache.get(key);
  if (!p) {
    p = fetch("/api/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, languageCode }),
      signal: AbortSignal.timeout(8000),
    })
      .then((r) => (r.ok ? r.blob() : null))
      .then((b) => (b && b.size > 0 ? URL.createObjectURL(b) : null))
      .catch(() => null);
    ttsCache.set(key, p);
    void p.then((url) => {
      if (!url) ttsCache.delete(key); // try again next time
    });
  }
  return p;
}

function stopAudio(): void {
  if (currentAudio) {
    currentAudio.onended = null;
    currentAudio.onerror = null;
    currentAudio.pause();
    currentAudio = null;
  }
}

/** Play Sarvam's voice. Resolves true if it started playing (finish() runs when it ends). */
async function playSarvam(lines: string[], languageCode: ReplyLang, gen: number, finish: () => void): Promise<boolean> {
  const text = lines.join(" ");
  if (!sarvamOn || text.length > SARVAM_TTS_MAX_CHARS) return false;
  const url = await sarvamAudio(text, languageCode);
  if (!url || gen !== generation) return false;
  const audio = new Audio(url);
  audio.onended = finish;
  audio.onerror = finish;
  currentAudio = audio;
  try {
    await audio.play();
  } catch {
    currentAudio = null;
    return false;
  }
  setTimeout(finish, text.length * 200 + 8000); // never leave the flow waiting
  return true;
}

async function speakNow(lines: string[], gen: number, onDone?: () => void): Promise<void> {
  stopAudio();
  if (ttsSupported()) window.speechSynthesis.cancel();
  liveUtterances = [];
  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    if (gen === generation) onDone?.();
  };

  // Her language (translated with Sarvam), else Sarvam's Hindi voice, else the browser's Hindi voice.
  const to = getReplyLang();
  if (sarvamOn && to !== HINDI) {
    const translated = await Promise.all(lines.map((l) => translate(l, to)));
    if (gen !== generation) return;
    if (translated.every((l): l is string => !!l) && (await playSarvam(translated, to, gen, finish))) return;
  }
  if (gen !== generation) return;
  if (await playSarvam(lines, HINDI, gen, finish)) return;
  if (gen !== generation) return; // something newer was spoken meanwhile
  if (!ttsSupported()) {
    finish();
    return;
  }

  const synth = window.speechSynthesis;
  const voices = await loadVoices();
  if (gen !== generation) return;
  const voice = pickHindiVoice(voices);
  // Voices are known but none is Hindi: an English voice would garble Devanagari. Text stays on screen.
  if (voices.length > 0 && !voice) {
    finish();
    return;
  }
  lines.forEach((line, i) => {
    const u = new SpeechSynthesisUtterance(line);
    u.lang = "hi-IN";
    if (voice) u.voice = voice;
    u.rate = 0.9; // a little slower, easier to follow
    if (i === lines.length - 1) {
      u.onend = finish;
      u.onerror = finish;
    }
    liveUtterances.push(u);
    synth.speak(u);
  });
  // Chrome sometimes never fires onend; never leave the flow waiting.
  const chars = lines.reduce((n, l) => n + l.length, 0);
  setTimeout(finish, chars * 150 + 5000);
}

function hasUserActivation(): boolean {
  const ua = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
  return ua ? ua.hasBeenActive : true;
}

/**
 * Speak Hindi lines in order (replaces anything currently being spoken).
 * onDone runs when the last line finishes (or at once if the browser cannot speak Hindi),
 * but not if something else is spoken or listening starts first.
 * Chrome blocks sound until the user has touched the page once, so on a fresh page
 * load the lines wait for the first tap anywhere.
 */
export function speak(lines: string | string[], onDone?: () => void): void {
  const gen = ++generation;
  const list = (Array.isArray(lines) ? lines : [lines]).filter((l) => l.trim() !== "");
  if (typeof window === "undefined" || list.length === 0 || (!ttsSupported() && !sarvamOn)) {
    if (onDone) setTimeout(() => gen === generation && onDone(), 0);
    return;
  }

  if (hasUserActivation()) {
    pending = null;
    void speakNow(list, gen, onDone);
    return;
  }
  pending = { lines: list, onDone, gen };
  if (!gestureListenerAttached) {
    gestureListenerAttached = true;
    document.addEventListener(
      "pointerdown",
      () => {
        gestureListenerAttached = false;
        const queued = pending;
        pending = null;
        if (queued && queued.gen === generation) void speakNow(queued.lines, queued.gen, queued.onDone);
      },
      { once: true, capture: true },
    );
  }
}

export function stopSpeaking(): void {
  generation++;
  pending = null;
  stopAudio();
  if (ttsSupported()) window.speechSynthesis.cancel();
  liveUtterances = [];
}

// ---------- Speech-to-text ----------

// Minimal types: the Web Speech API is not in TypeScript's DOM library.
type RecognitionResult = { isFinal: boolean; 0: { transcript: string } };
type RecognitionEvent = { results: { length: number; [i: number]: RecognitionResult } };
type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: RecognitionEvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
};
type RecognitionCtor = new () => Recognition;

function getRecognitionCtor(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function sttSupported(): boolean {
  return getRecognitionCtor() !== null;
}

export const SILENCE_STOP_MS = 2000; // stop ~2 s after she stops talking
export const HARD_STOP_MS = 60_000; // never record more than 60 s
const SARVAM_HARD_STOP_MS = 28_000; // Sarvam takes at most 30 s of audio per request
const NO_SPEECH_STOP_MS = 8000; // nothing at all heard
const MIN_AUDIO_BYTES = 2000; // smaller than this is silence

export type ListenResult = {
  text: string; // everything heard (may be empty)
  error: string | null; // e.g. "not-allowed", "no-speech", "network"
  hitTimeLimit: boolean;
  languageCode: string | null; // from Sarvam, e.g. "bn-IN"; null with Chrome only
};

export type ListenHandlers = {
  onUpdate: (finalText: string, interimText: string) => void;
  /** The mic closed and Sarvam is writing down her words (only with the Sarvam upgrade). */
  onTranscribing?: () => void;
  onEnd: (result: ListenResult) => void;
};

export type Listener = {
  stop: () => void; // stop and keep what was heard
  cancel: () => void; // stop and throw it away (no Sarvam call)
};

function tidy(s: string): string {
  return s.replace(/\s+/g, " ").trim();
}

/** Record the mic alongside Chrome's recognition, for Sarvam. Null if the browser can't. */
function startRecorder(): { done: () => Promise<Blob | null>; cancel: () => void } | null {
  if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia) return null;
  let recorder: MediaRecorder | null = null;
  let stream: MediaStream | null = null;
  let cancelled = false;
  const chunks: Blob[] = [];
  const release = () => stream?.getTracks().forEach((t) => t.stop());

  const ready = navigator.mediaDevices
    .getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } })
    .then((s) => {
      stream = s;
      if (cancelled) return release();
      recorder = new MediaRecorder(s);
      recorder.ondataavailable = (e) => e.data.size > 0 && chunks.push(e.data);
      recorder.start();
    })
    .catch(() => undefined); // no recording: Chrome's text is used

  return {
    done: async () => {
      await ready;
      const r = recorder;
      if (!r || r.state === "inactive") {
        release();
        return null;
      }
      const stopped = new Promise<void>((res) => (r.onstop = () => res()));
      r.stop();
      await stopped;
      release();
      const blob = new Blob(chunks, { type: r.mimeType || "audio/webm" });
      return blob.size >= MIN_AUDIO_BYTES ? blob : null;
    },
    cancel: () => {
      cancelled = true;
      void ready.then(() => {
        if (recorder && recorder.state !== "inactive") recorder.stop();
        release();
      });
    },
  };
}

/** Sarvam's transcript of the audio ({ text: "" } if it heard nothing), or null on any failure. */
async function sarvamTranscript(
  audio: Blob,
  mode: SttMode,
): Promise<{ text: string; languageCode: string | null } | null> {
  const form = new FormData();
  form.append("file", audio, "checkin.webm");
  form.append("mode", mode);
  try {
    const res = await fetch("/api/stt", { method: "POST", body: form, signal: AbortSignal.timeout(12_000) });
    if (!res.ok) return null;
    const d = (await res.json()) as { transcript?: unknown; languageCode?: unknown };
    return {
      text: typeof d.transcript === "string" ? tidy(d.transcript) : "",
      languageCode: typeof d.languageCode === "string" ? d.languageCode : null,
    };
  } catch {
    return null;
  }
}

/** transcribe: her words in her language. translate: her words in English (for short answers). */
export type SttMode = "transcribe" | "translate";

/**
 * Start listening. Returns stop/cancel, or null if the browser has no speech recognition.
 * With { sarvam: true } and the upgrade on, her audio is also recorded and Sarvam's transcript
 * (any Indian language) replaces Chrome's Hindi guess when she stops.
 */
export function startListening(
  handlers: ListenHandlers,
  options: { sarvam?: boolean; sttMode?: SttMode } = {},
): Listener | null {
  const Ctor = getRecognitionCtor();
  if (!Ctor) return null;

  stopSpeaking(); // never listen to our own voice

  const rec = new Ctor();
  rec.lang = "hi-IN";
  rec.interimResults = true;
  rec.continuous = true; // we decide when to stop (silence / tap / time limit)
  rec.maxAlternatives = 1;

  let finalText = "";
  let interimText = "";
  let error: string | null = null;
  let hitTimeLimit = false;
  let ended = false;
  let cancelled = false;
  let silenceTimer: ReturnType<typeof setTimeout> | undefined;

  const recorder = options.sarvam && sarvamOn ? startRecorder() : null;

  const stop = () => {
    try {
      rec.stop();
    } catch {
      // already stopped
    }
  };

  const armSilenceTimer = (ms: number) => {
    clearTimeout(silenceTimer);
    silenceTimer = setTimeout(stop, ms);
  };

  const hardTimer = setTimeout(
    () => {
      hitTimeLimit = true;
      stop();
    },
    recorder ? SARVAM_HARD_STOP_MS : HARD_STOP_MS,
  );

  rec.onresult = (e) => {
    // Rebuild from all results each time, so corrections from the recogniser replace earlier guesses.
    let f = "";
    let i = "";
    for (let k = 0; k < e.results.length; k++) {
      const r = e.results[k];
      if (r.isFinal) f += r[0].transcript + " ";
      else i += r[0].transcript + " ";
    }
    finalText = tidy(f);
    interimText = tidy(i);
    handlers.onUpdate(finalText, interimText);
    armSilenceTimer(SILENCE_STOP_MS);
  };

  rec.onerror = (e) => {
    error = e.error;
  };

  rec.onend = () => {
    if (ended) return;
    ended = true;
    clearTimeout(silenceTimer);
    clearTimeout(hardTimer);
    const chromeText = tidy(`${finalText} ${interimText}`);
    const finishWith = (text: string, languageCode: string | null) => {
      if (!cancelled) handlers.onEnd({ text, error, hitTimeLimit, languageCode });
    };
    if (!recorder || cancelled || error === "not-allowed") {
      recorder?.cancel();
      finishWith(chromeText, null);
      return;
    }
    handlers.onTranscribing?.();
    void (async () => {
      const audio = await recorder.done();
      const sarvam = audio ? await sarvamTranscript(audio, options.sttMode ?? "transcribe") : null;
      // Sarvam's words when it heard something; otherwise Chrome's (also when Sarvam failed).
      if (sarvam && sarvam.text) finishWith(sarvam.text, sarvam.languageCode);
      else finishWith(chromeText, null);
    })();
  };

  try {
    rec.start();
  } catch {
    clearTimeout(hardTimer);
    recorder?.cancel();
    return null;
  }
  armSilenceTimer(NO_SPEECH_STOP_MS);
  return {
    stop,
    cancel: () => {
      cancelled = true;
      recorder?.cancel();
      try {
        rec.abort();
      } catch {
        // already stopped
      }
    },
  };
}
