// Browser speech helpers (no keys needed).
// - speak(): window.speechSynthesis with a hi-IN voice. The text is always shown on screen too.
// - startListening(): webkitSpeechRecognition, hi-IN, live (interim) transcript.
// The Sarvam upgrade arrives in a later session.

// ---------- Text-to-speech ----------

let voicesReady: Promise<SpeechSynthesisVoice[]> | null = null;
let liveUtterances: SpeechSynthesisUtterance[] = []; // keep references (Chrome may drop unreferenced ones)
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

async function speakNow(lines: string[], gen: number, onDone?: () => void): Promise<void> {
  const synth = window.speechSynthesis;
  synth.cancel();
  liveUtterances = [];
  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    if (gen === generation) onDone?.();
  };
  const voices = await loadVoices();
  if (gen !== generation) return; // something newer was spoken meanwhile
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
 * Chrome blocks speech until the user has touched the page once, so on a fresh page
 * load the lines wait for the first tap anywhere.
 */
export function speak(lines: string | string[], onDone?: () => void): void {
  const gen = ++generation;
  const list = (Array.isArray(lines) ? lines : [lines]).filter((l) => l.trim() !== "");
  if (!ttsSupported() || list.length === 0) {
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
const NO_SPEECH_STOP_MS = 8000; // nothing at all heard

export type ListenResult = {
  text: string; // everything heard (may be empty)
  error: string | null; // e.g. "not-allowed", "no-speech", "network"
  hitTimeLimit: boolean;
};

export type ListenHandlers = {
  onUpdate: (finalText: string, interimText: string) => void;
  onEnd: (result: ListenResult) => void;
};

function tidy(s: string): string {
  return s.replace(/\s+/g, " ").trim();
}

/** Start listening. Returns a stop() function, or null if the browser has no speech recognition. */
export function startListening(handlers: ListenHandlers): { stop: () => void } | null {
  const Ctor = getRecognitionCtor();
  if (!Ctor) return null;

  stopSpeaking(); // never listen to our own voice

  const rec = new Ctor();
  rec.lang = "hi-IN";
  rec.interimResults = true;
  rec.continuous = true; // we decide when to stop (silence / tap / 60 s)
  rec.maxAlternatives = 1;

  let finalText = "";
  let interimText = "";
  let error: string | null = null;
  let hitTimeLimit = false;
  let ended = false;
  let silenceTimer: ReturnType<typeof setTimeout> | undefined;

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

  const hardTimer = setTimeout(() => {
    hitTimeLimit = true;
    stop();
  }, HARD_STOP_MS);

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
    handlers.onEnd({ text: tidy(`${finalText} ${interimText}`), error, hitTimeLimit });
  };

  try {
    rec.start();
  } catch {
    clearTimeout(hardTimer);
    return null;
  }
  armSilenceTimer(NO_SPEECH_STOP_MS);
  return { stop };
}
