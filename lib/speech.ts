// Speech helpers. Default (no keys): the browser's own speech.
// - speak(): window.speechSynthesis with a hi-IN voice. The text is always shown on screen too.
// - startListening(): webkitSpeechRecognition, hi-IN, live (interim) transcript.
// Upgrade when SARVAM_API_KEY is set on the server (the key stays on the server):
// - speak() plays Sarvam's Hindi voice (/api/tts), cached per line; any failure → browser voice.
// - startListening({ sarvam: true }) also records the audio; when she stops, Sarvam (/api/stt)
//   writes down her words in whatever language she spoke (Hindi, Bengali, Odia, ... auto-detected).
//   Chrome's live transcript is still shown while she speaks. Any failure → Chrome's text.
// - App language (lib/lang.ts): chosen on setup / Home, or the language Sarvam heard her speak.
//   English uses MANJU's own English lines (works with no key: browser voice + Chrome en-IN).
//   Other languages: each fixed Hindi line translated by Sarvam, spoken with Sarvam's voice for it.
//   The mic (Chrome) listens in the app language. Any failure → Hindi.

import { ENGLISH, getReplyLang, HINDI, setReplyLang, translate, type ReplyLang } from "./lang";
import { keysOff } from "./keysOff";
import { timingEnd, timingMark, timingStart } from "./timing";

/** Something to say: a Hindi line, optionally with MANJU's own English for it. */
export type Say = string | { hi: string; en?: string };
type SayLine = { hi: string; en?: string };

// ---------- Is the Sarvam upgrade on? ----------

let sarvamOn = false; // set once /api/health answers
let sarvamCheck: Promise<boolean> | null = null;

/** True once /api/health said the Sarvam key is set (false until then). */
export const sarvamReady = () => sarvamOn;

export function checkSarvam(): Promise<boolean> {
  if (!sarvamCheck) {
    // Demo switch "keys off on this phone" (lib/keysOff.ts): act as if the key were not set.
    const fromServer: Promise<boolean> = keysOff()
      ? Promise.resolve(false)
      : fetch("/api/health")
          .then((r) => (r.ok ? r.json() : null))
          .then((d: { sarvam?: boolean } | null) => (sarvamOn = d?.sarvam === true))
          .catch(() => false);
    sarvamCheck = fromServer.then((on) => {
        // No Sarvam (e.g. key removed): only Hindi and English work, so other languages go back to Hindi.
        const lang = getReplyLang();
        if (!on && lang !== HINDI && lang !== ENGLISH) setReplyLang(HINDI);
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
let pending: { lines: SayLine[]; onDone?: () => void; gen: number } | null = null;
let gestureListenerAttached = false;
// Goes up on every speak() / stopSpeaking(). An onDone only fires if nothing newer has started,
// so a cancelled line never triggers what was meant to follow it.
let generation = 0;
// The speak() that is still going (from its start, incl. fetching Sarvam's audio, until its last line ends).
let speakingGen = -1;

/** Is MANJU talking right now? (For the ⏹ stop button.) */
export function isSpeaking(): boolean {
  if (typeof window === "undefined") return false;
  if (speakingGen !== -1 && speakingGen === generation) return true;
  if (currentAudio && !currentAudio.paused && !currentAudio.ended) return true;
  return ttsSupported() && window.speechSynthesis.speaking;
}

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

/** A browser voice for the language (e.g. "hi-IN", "en-IN"): exact match first, then same language. */
function pickVoice(voices: SpeechSynthesisVoice[], lang: string): SpeechSynthesisVoice | null {
  const code = lang.toLowerCase();
  const base = code.split("-")[0];
  const norm = (v: SpeechSynthesisVoice) => v.lang.toLowerCase().replace("_", "-");
  const same = voices.filter((v) => norm(v).startsWith(base));
  return same.find((v) => norm(v) === code) ?? same[0] ?? null;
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

/**
 * Play Sarvam's voice. Resolves true if it started playing (finish() runs when the last line ends).
 * One audio per line: each line is cached on its own (fixed lines are ready in advance, see
 * warmUpVoices), and a short first line starts sooner than one long text would.
 */
async function playSarvam(lines: string[], languageCode: ReplyLang, gen: number, finish: () => void): Promise<boolean> {
  if (!sarvamOn) return false;
  const parts = lines.filter((l) => l.trim() !== "");
  if (parts.length === 0) return false;
  if (parts.some((p) => p.length > SARVAM_TTS_MAX_CHARS)) return false;
  const urls = parts.map((p) => sarvamAudio(p, languageCode)); // fetch all parts at once
  const first = await urls[0];
  if (!first || gen !== generation) return false;

  const playPart = async (i: number): Promise<boolean> => {
    const url = await urls[i];
    if (gen !== generation) return true;
    if (!url) {
      finish();
      return true;
    }
    const audio = new Audio(url);
    audio.onended = () => (i + 1 < urls.length ? void playPart(i + 1) : finish());
    audio.onerror = finish;
    currentAudio = audio;
    try {
      await audio.play();
      if (i === 0) timingEnd("MANJU starts speaking (Sarvam voice)");
      return true;
    } catch {
      currentAudio = null;
      return false;
    }
  };
  if (!(await playPart(0))) return false;
  const chars = parts.reduce((n, p) => n + p.length, 0);
  setTimeout(finish, chars * 200 + 8000); // never leave the flow waiting
  return true;
}

/** The lines in the app language: MANJU's own English, or Sarvam's translation. Null if not available. */
async function inAppLanguage(lines: SayLine[], to: ReplyLang): Promise<string[] | null> {
  const out = await Promise.all(
    lines.map((l) => (to === ENGLISH && l.en ? Promise.resolve(l.en) : sarvamOn ? translate(l.hi, to) : Promise.resolve(null))),
  );
  return out.every((l): l is string => !!l) ? out : null;
}

/** Speak with the browser's own voice for `lang`. False if the browser has no voice for it. */
async function browserSpeak(lines: string[], lang: string, gen: number, finish: () => void): Promise<boolean> {
  if (!ttsSupported()) return false;
  const synth = window.speechSynthesis;
  const voices = await loadVoices();
  if (gen !== generation) return true; // something newer was spoken meanwhile
  const voice = pickVoice(voices, lang);
  // Voices are known but none for this language: another language's voice would garble it.
  if (voices.length > 0 && !voice) return false;
  lines.forEach((line, i) => {
    const u = new SpeechSynthesisUtterance(line);
    u.lang = lang;
    if (voice) u.voice = voice;
    u.rate = 0.9; // a little slower, easier to follow
    if (i === 0) u.onstart = () => timingEnd("MANJU starts speaking (browser voice)");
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
  return true;
}

async function speakNow(items: SayLine[], gen: number, onDone?: () => void): Promise<void> {
  stopAudio();
  if (ttsSupported()) window.speechSynthesis.cancel();
  liveUtterances = [];
  speakingGen = gen;
  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    if (speakingGen === gen) speakingGen = -1;
    if (gen === generation) onDone?.();
  };

  // The app language (Sarvam's voice, else the browser's), else Hindi (Sarvam's voice, else the browser's).
  const to = getReplyLang();
  if (to !== HINDI) {
    const lines = await inAppLanguage(items, to);
    if (gen !== generation) return;
    if (lines) {
      if (await playSarvam(lines, to, gen, finish)) return;
      if (gen !== generation) return;
      if (await browserSpeak(lines, to, gen, finish)) return;
    }
  }
  if (gen !== generation) return;
  const hindi = items.map((l) => l.hi);
  if (await playSarvam(hindi, HINDI, gen, finish)) return;
  if (gen !== generation) return;
  if (!(await browserSpeak(hindi, HINDI, gen, finish))) finish(); // no voice at all: the text is on screen
}

function hasUserActivation(): boolean {
  const ua = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
  return ua ? ua.hasBeenActive : true;
}

const SILENT_WAV = "data:audio/wav;base64,UklGRkQDAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YSADAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgA==";
let autoplayProbe: Promise<boolean> | null = null;

/**
 * May the page play sound before her first tap? Chrome allows it on sites she uses often and for an
 * installed app. Checked once by playing 0.1 s of silence (not muted: muted sound is always allowed).
 * Only Sarvam's voice (an audio file) benefits; the browser's own voice always waits for a tap.
 */
export function canAutoplay(): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  if (hasUserActivation()) return Promise.resolve(true);
  if (!autoplayProbe) {
    autoplayProbe = (async () => {
      try {
        const a = new Audio(SILENT_WAV);
        await a.play();
        a.pause();
        return true;
      } catch {
        return false;
      }
    })();
  }
  return autoplayProbe;
}

/**
 * Speak lines in order, in the app language (replaces anything currently being spoken).
 * Pass { hi, en } where MANJU has its own English for a line; a plain string is Hindi only.
 * onDone runs when the last line finishes (or at once if the browser cannot speak Hindi),
 * but not if something else is spoken or listening starts first.
 * Chrome blocks sound until the user has touched the page once, so on a fresh page
 * load the lines wait for the first tap anywhere.
 */
export function speak(lines: Say | Say[], onDone?: () => void): void {
  const gen = ++generation;
  const list = (Array.isArray(lines) ? lines : [lines])
    .map((l): SayLine => (typeof l === "string" ? { hi: l } : l))
    .filter((l) => l.hi.trim() !== "");
  if (list.length > 0) lastSpoken = list;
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
  // Sound allowed without a tap (e.g. installed app): Sarvam's voice speaks now. Else: the first tap.
  void checkSarvam()
    .then((on) => (on ? canAutoplay() : false))
    .then((ok) => {
      if (ok && pending && pending.gen === gen && gen === generation) {
        pending = null;
        void speakNow(list, gen, onDone);
      }
    });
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

/**
 * Prepare Sarvam's voice for lines that must play the instant they are needed (the red-screen
 * warnings), so there is no network wait then. Each group is what speak() would get in one call.
 * Runs quietly in the background, in the order given, a few at a time (so the first lines are
 * ready within seconds); does nothing without the Sarvam key.
 */
const WARM_UP_AT_ONCE = 3;

export async function warmUpVoices(groups: Say[][]): Promise<void> {
  if (!(await checkSarvam())) return;
  const to = getReplyLang();
  let next = 0;
  const worker = async () => {
    while (next < groups.length) {
      const group = groups[next++];
      if (getReplyLang() !== to) return; // language changed meanwhile: a new warm-up follows
      const items = group.map((l): SayLine => (typeof l === "string" ? { hi: l } : l));
      const lines = to === HINDI ? items.map((l) => l.hi) : await inAppLanguage(items, to);
      if (!lines) continue;
      for (const line of lines) if (line.length <= SARVAM_TTS_MAX_CHARS) await sarvamAudio(line, to);
    }
  };
  await Promise.all(Array.from({ length: WARM_UP_AT_ONCE }, worker));
}

/**
 * Speak several lines, each in ITS OWN language (the welcome: "hello, speak in your language" in every
 * language, so someone who cannot read hears her own). Sarvam's voice per language; without the key,
 * only Hindi/English lines are spoken (browser voice). onDone when the last one ends (not if interrupted).
 */
export function speakEach(
  items: { text: string; lang: ReplyLang }[],
  onDone?: () => void,
  onItem?: (i: number) => void, // as each line starts (to show what is being said)
): void {
  const gen = ++generation;
  stopAudio();
  if (ttsSupported()) window.speechSynthesis.cancel();
  speakingGen = gen;
  const next = async (i: number): Promise<void> => {
    if (gen !== generation) return;
    if (i >= items.length) {
      if (speakingGen === gen) speakingGen = -1;
      onDone?.();
      return;
    }
    const { text, lang } = items[i];
    onItem?.(i);
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      void next(i + 1);
    };
    if (await playSarvam([text], lang, gen, finish)) return;
    if (gen !== generation) return;
    if (lang === HINDI || lang === ENGLISH) {
      if (await browserSpeak([text], lang, gen, finish)) return;
    }
    finish(); // no voice for this language here: go on
  };
  void next(0);
}

/** Prepare the voices for speakEach in the background (so the welcome plays without gaps). */
export async function warmUpEach(items: { text: string; lang: ReplyLang }[]): Promise<void> {
  if (!(await checkSarvam())) return;
  await Promise.all(items.map(({ text, lang }) => sarvamAudio(text, lang))); // all at once: ready sooner
}

let lastSpoken: SayLine[] | null = null;

/** "फिर से बोलिए": say MANJU's last lines again (false if nothing was said yet). */
export function repeatLast(onDone?: () => void): boolean {
  if (!lastSpoken) return false;
  speak(lastSpoken, onDone);
  return true;
}

export function stopSpeaking(): void {
  generation++;
  speakingGen = -1;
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
  onaudiostart?: (() => void) | null;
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

const CHROME_LANGS = new Set<string>(["hi-IN", "en-IN", "bn-IN", "ta-IN", "te-IN", "kn-IN", "ml-IN", "mr-IN", "gu-IN"]);

export const SILENCE_STOP_MS = 2000; // stop ~2 s after she stops talking (default)
/** Shorter waits where the answer is short, so MANJU replies sooner. */
export const SILENCE_CHECKIN_MS = 1500; // a check-in: a few seconds of everyday talk
export const SILENCE_SHORT_MS = 1000; // हाँ / नहीं, a number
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
// The mic stays open for a short while between questions, so the next answer is recorded from its
// very first sound ("आकाश", not "काश"). It closes by itself after STREAM_IDLE_MS of no listening.
const STREAM_IDLE_MS = 45_000;
let sharedStream: Promise<MediaStream | null> | null = null;
let streamIdleTimer: ReturnType<typeof setTimeout> | undefined;

function micStream(): Promise<MediaStream | null> {
  clearTimeout(streamIdleTimer);
  if (sharedStream) {
    // Reuse it, unless the browser ended it (e.g. permission taken back).
    const current = sharedStream;
    return current.then((st) => (st && st.getAudioTracks().some((t) => t.readyState === "live") ? st : ((sharedStream = null), micStream())));
  }
  sharedStream = navigator.mediaDevices
    .getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } })
    .catch(() => {
      sharedStream = null;
      return null;
    });
  return sharedStream;
}

/**
 * Let go of the microphone now (she is typing — or dictating with Wispr Flow or her keyboard's mic, which
 * need the mic for themselves). MANJU's own mic button opens it again.
 */
export function releaseMic(): void {
  clearTimeout(streamIdleTimer);
  const s = sharedStream;
  sharedStream = null;
  void s?.then((st) => st?.getTracks().forEach((t) => t.stop()));
}

function releaseMicLater(): void {
  clearTimeout(streamIdleTimer);
  streamIdleTimer = setTimeout(() => {
    const s = sharedStream;
    sharedStream = null;
    void s?.then((st) => st?.getTracks().forEach((t) => t.stop()));
  }, STREAM_IDLE_MS);
}

// A short, soft beep the moment MANJU is really listening: "speak after the beep", like a phone menu.
let sharedCtx: AudioContext | null = null;
function audioContext(): AudioContext | null {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    sharedCtx ??= new Ctx();
    void sharedCtx.resume();
    return sharedCtx;
  } catch {
    return null;
  }
}
/** Loudness (RMS, 0–1) above which something was said; a quiet room is about 0.002–0.01. */
const SPEECH_LEVEL = 0.02;

function beep(): void {
  try {
    const ctx = audioContext();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = 880;
    const t = ctx.currentTime;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.18, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.18);
  } catch {
    // no sound: the red mic and "सुन रही हूँ..." still show
  }
}

function startRecorder(onRecording?: () => void): { done: () => Promise<Blob | null>; cancel: () => void } | null {
  if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia) return null;
  let recorder: MediaRecorder | null = null;
  let cancelled = false;
  const chunks: Blob[] = [];
  const release = () => releaseMicLater(); // the mic stays ready for the next question for a while

  // How loud it got while recording. Pure silence is never sent to Sarvam: its speech-to-text can
  // "hear" a word like "हाँ" in silence, and a silent moment must never answer a question for her.
  let peak = 0;
  let meter: ReturnType<typeof setInterval> | undefined;
  let source: MediaStreamAudioSourceNode | null = null;
  const stopMeter = () => {
    clearInterval(meter);
    source?.disconnect();
    source = null;
  };

  const ready = micStream()
    .then((s) => {
      if (!s) return;
      if (cancelled) return release();
      recorder = new MediaRecorder(s);
      recorder.ondataavailable = (e) => e.data.size > 0 && chunks.push(e.data);
      recorder.start();
      try {
        const ctx = audioContext();
        if (ctx) {
          source = ctx.createMediaStreamSource(s);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 1024;
          source.connect(analyser);
          const buf = new Float32Array(analyser.fftSize);
          meter = setInterval(() => {
            if (ctx.state !== "running") {
              peak = 1; // audio processing not allowed yet: cannot measure, let Sarvam decide
              return;
            }
            analyser.getFloatTimeDomainData(buf);
            let sum = 0;
            for (const v of buf) sum += v * v;
            peak = Math.max(peak, Math.sqrt(sum / buf.length));
          }, 80);
        } else {
          peak = 1; // cannot measure: let Sarvam decide
        }
      } catch {
        peak = 1;
      }
      onRecording?.();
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
      stopMeter();
      release();
      if (peak < SPEECH_LEVEL) return null; // only silence: nothing was said
      const blob = new Blob(chunks, { type: r.mimeType || "audio/webm" });
      return blob.size >= MIN_AUDIO_BYTES ? blob : null;
    },
    cancel: () => {
      cancelled = true;
      stopMeter();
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
  detectOnly = false,
  forceLanguage = false,
): Promise<{ text: string; languageCode: string | null } | null> {
  const form = new FormData();
  form.append("file", audio, "checkin.webm");
  form.append("mode", mode);
  // The language she chose wins when Sarvam is unsure — except when we are asking "which language is this?".
  if (!detectOnly) form.append("expected", getReplyLang());
  if (forceLanguage) form.append("force", "1"); // write it in her chosen language, no detection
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
  options: {
    sarvam?: boolean;
    sttMode?: SttMode;
    detectLanguage?: boolean;
    forceLanguage?: boolean;
    silenceMs?: number; // stop this long after she stops talking (default SILENCE_STOP_MS)
  } = {},
): Listener | null {
  const Ctor = getRecognitionCtor();
  if (!Ctor) return null;

  stopSpeaking(); // never listen to our own voice

  const rec = new Ctor();
  // Listen in the app language. Where we're not sure Chrome supports it (Odia, Punjabi), Chrome
  // listens in Hindi for the live preview only; Sarvam writes down her real words (needs the key).
  const lang = getReplyLang();
  rec.lang = CHROME_LANGS.has(lang) ? lang : HINDI;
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

  let beeped = false;
  const cue = () => {
    if (beeped || cancelled) return;
    beeped = true;
    beep();
  };
  const recorder = options.sarvam && sarvamOn ? startRecorder(cue) : null;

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

  if (!recorder) rec.onaudiostart = cue; // no recording (no key): beep when Chrome starts listening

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
    timingStart();
    handlers.onUpdate(finalText, interimText);
    armSilenceTimer(options.silenceMs ?? SILENCE_STOP_MS);
  };

  rec.onerror = (e) => {
    error = e.error;
  };

  rec.onend = () => {
    if (ended) return;
    ended = true;
    clearTimeout(silenceTimer);
    clearTimeout(hardTimer);
    timingMark("mic closed (silence wait + Chrome)");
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
      timingMark(`recording ready (${audio ? Math.round(audio.size / 1024) + " KB" : "none"})`);
      const sarvam = audio ? await sarvamTranscript(audio, options.sttMode ?? "transcribe", options.detectLanguage, options.forceLanguage) : null;
      timingMark("speech-to-text done (Sarvam)");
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
