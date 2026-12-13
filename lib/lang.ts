"use client";

// Reply language (CLAUDE.md stretch: other languages).
// MANJU's lines are written once, in fixed Hindi (lib/strings/hi.ts). When Sarvam hears her speak
// another language it can voice (Bengali, Odia, Tamil, ...), each line is translated into that
// language by Sarvam (/api/translate) the first time it is needed, then kept in this browser.
// The rules never change; only the wording does. Any failure → the Hindi line.
// Without a Sarvam key the reply language never changes from Hindi.

import { useEffect, useState, useSyncExternalStore } from "react";
import { keysOff } from "./keysOff";

export const REPLY_LANGS = ["hi-IN", "bn-IN", "od-IN", "ta-IN", "te-IN", "kn-IN", "ml-IN", "mr-IN", "gu-IN", "pa-IN", "en-IN"] as const;
export type ReplyLang = (typeof REPLY_LANGS)[number];
export const HINDI: ReplyLang = "hi-IN";
export const ENGLISH: ReplyLang = "en-IN";
/** Languages that work with no key: Hindi and English (MANJU's own lines, browser speech). */
export const NO_KEY_LANGS: ReplyLang[] = [HINDI, ENGLISH];
const isReplyLang = (x: unknown): x is ReplyLang => typeof x === "string" && (REPLY_LANGS as readonly string[]).includes(x);

/** Name of each language in itself, for the small "replying in …" line. */
export const LANG_NAMES: Record<ReplyLang, string> = {
  "hi-IN": "हिंदी",
  "bn-IN": "বাংলা",
  "od-IN": "ଓଡ଼ିଆ",
  "ta-IN": "தமிழ்",
  "te-IN": "తెలుగు",
  "kn-IN": "ಕನ್ನಡ",
  "ml-IN": "മലയാളം",
  "mr-IN": "मराठी",
  "gu-IN": "ગુજરાતી",
  "pa-IN": "ਪੰਜਾਬੀ",
  "en-IN": "English",
};

const LANG_KEY = "manju.replyLang";
const CACHE_KEY = "manju.translations";

// ---------- The reply language (a tiny store React can subscribe to) ----------

let lang: ReplyLang = HINDI;
let loaded = false;
const listeners = new Set<() => void>();

function load(): void {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    const saved = JSON.parse(window.localStorage.getItem(LANG_KEY) ?? "null");
    if (isReplyLang(saved)) lang = saved;
  } catch {
    // keep Hindi
  }
}

export function getReplyLang(): ReplyLang {
  load();
  return lang;
}

/** Switch the reply language, e.g. to what Sarvam heard her speak. Unknown languages → Hindi. */
export function setReplyLang(code: string | null): void {
  load();
  const next = isReplyLang(code) ? code : HINDI;
  if (next === lang) return;
  lang = next;
  try {
    window.localStorage.setItem(LANG_KEY, JSON.stringify(next));
  } catch {
    // storage unavailable: still works for this visit
  }
  listeners.forEach((l) => l());
}

export function useReplyLang(): ReplyLang {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    getReplyLang,
    () => HINDI, // server render
  );
}

// ---------- Translations (cached in memory and in this browser) ----------

let cache: Record<string, string> | null = null;
const inflight = new Map<string, Promise<string | null>>();
const cacheListeners = new Set<() => void>();

function cacheObj(): Record<string, string> {
  if (cache) return cache;
  cache = {};
  try {
    const saved = JSON.parse(window.localStorage.getItem(CACHE_KEY) ?? "{}");
    if (saved && typeof saved === "object") cache = saved as Record<string, string>;
  } catch {
    // start empty
  }
  return cache;
}

function remember(key: string, text: string): void {
  const c = cacheObj();
  c[key] = text;
  try {
    window.localStorage.setItem(CACHE_KEY, JSON.stringify(c));
  } catch {
    // too big or unavailable: memory only
  }
  cacheListeners.forEach((l) => l());
}

const keyOf = (hi: string, to: ReplyLang) => `${to}|${hi}`;

/** Already-translated text, or null. Hindi needs no translation. */
export function cachedTranslation(hi: string, to: ReplyLang): string | null {
  if (to === HINDI || typeof window === "undefined") return hi;
  return cacheObj()[keyOf(hi, to)] ?? null;
}

const failedAt = new Map<string, number>(); // don't ask again for a minute after a failure
const RETRY_AFTER_MS = 60_000;

/** Translate a Hindi line into `to`. Null on any failure (the caller keeps the Hindi). */
export function translate(hi: string, to: ReplyLang): Promise<string | null> {
  const cached = cachedTranslation(hi, to);
  if (cached !== null) return Promise.resolve(cached);
  if (keysOff()) return Promise.resolve(null); // demo switch "keys off on this phone": no Sarvam
  const key = keyOf(hi, to);
  if (Date.now() - (failedAt.get(key) ?? 0) < RETRY_AFTER_MS) return Promise.resolve(null);
  let p = inflight.get(key);
  if (!p) {
    p = fetch("/api/translate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: hi, target: to }),
      signal: AbortSignal.timeout(8000),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { text?: unknown } | null) => {
        const out = typeof d?.text === "string" && d.text.trim() ? d.text.trim() : null;
        if (out) remember(key, out);
        else failedAt.set(key, Date.now());
        return out;
      })
      .catch(() => {
        failedAt.set(key, Date.now());
        return null;
      })
      .finally(() => inflight.delete(key));
    inflight.set(key, p);
  }
  return p;
}

/** Translate lines in the background, one after another (Sarvam allows 60 requests a minute). */
export async function prefetch(lines: string[], to: ReplyLang): Promise<void> {
  if (to === HINDI || to === ENGLISH) return; // English uses MANJU's own English lines
  for (const l of lines) {
    if (getReplyLang() !== to) return; // she switched language meanwhile
    await translate(l, to);
  }
}

/**
 * For screens: t(hindiLine) → the line in her reply language if it is ready, else the Hindi line
 * (and the translation is fetched; the screen updates when it arrives).
 */
export function useT(): { t: (hi: string) => string; lang: ReplyLang } {
  const to = useReplyLang();
  const [, setTick] = useState(0);
  useEffect(() => {
    const bump = () => setTick((n) => n + 1);
    cacheListeners.add(bump);
    return () => {
      cacheListeners.delete(bump);
    };
  }, []);
  const t = (hi: string) => {
    const done = cachedTranslation(hi, to);
    if (done !== null) return done;
    void translate(hi, to);
    return hi;
  };
  return { t, lang: to };
}
