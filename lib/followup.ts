// Follow-up questions between hearing her and saving (CLAUDE.md section 9):
//   temperature → "{n} डिग्री बुखार, सही है?" (always confirmed before the rules run)
//   temperature outside 95–107 → "यह नंबर ठीक नहीं लग रहा…" (asked again)
//   fever with no number → "थर्मामीटर से नाप कर बताइए…"
//   diarrhoea with no duration → "दस्त कब से हो रहे हैं?"
// Plain functions, no React, so they can be unit-tested. Every question is asked at most a
// couple of times and silence moves on, so she can never get stuck here.

import type { ParsedEntry } from "./parser/types";
import { parseKeywords, parseSince } from "./parser/keywords.ts";
import { checkWarnings, isValidTemperature } from "./rules.ts";

export type Question = "tempConfirm" | "tempInvalid" | "feverNoNumber" | "diarrhoeaSince";

/** A check-in that is not saved yet. */
export type Draft = {
  transcript: string; // what she said first, as recognised
  entry: ParsedEntry;
  tempConfirmed: boolean;
  numberTries: number; // answers she gave when asked for the thermometer number
  feverNumberAsked: boolean; // stop asking for a number after this
  sinceAsked: boolean;
};

export const MAX_NUMBER_TRIES = 2;

export function newDraft(transcript: string, entry: ParsedEntry): Draft {
  return { transcript, entry, tempConfirmed: false, numberTries: 0, feverNumberAsked: false, sinceAsked: false };
}

const has = (e: ParsedEntry, name: string) => e.symptoms.some((s) => s.name === name);

/** What to ask next, or null when the draft is ready for the readback. */
export function nextQuestion(d: Draft): Question | null {
  const e = d.entry;
  const t = e.temperatureF;
  if (t !== null) {
    if (!isValidTemperature(t)) return "tempInvalid";
    if (!d.tempConfirmed) return "tempConfirm";
  }
  // The red screen is already certain: don't delay it with more questions.
  if (checkWarnings(e).length > 0) return null;
  if (has(e, "fever") && t === null && !d.feverNumberAsked) return "feverNoNumber";
  if (has(e, "diarrhoea") && e.diarrhoeaSince === null && !d.sinceAsked) return "diarrhoeaSince";
  return null;
}

/** Keep "fever" but forget the number (she gave no usable one). */
function dropTemperature(e: ParsedEntry): ParsedEntry {
  const symptoms = has(e, "fever")
    ? e.symptoms
    : [...e.symptoms, { name: "fever" as const, count: null, words: String(e.temperatureF ?? ""), severity: null }];
  return { ...e, symptoms, temperatureF: null };
}

/** Her answer when asked for the thermometer number (empty text = she said nothing). */
export function withNumberAnswer(d: Draft, text: string): Draft {
  const n = text ? parseKeywords(text).temperatureF : null;
  const tries = d.numberTries + 1;
  if (n !== null && (isValidTemperature(n) || tries < MAX_NUMBER_TRIES)) {
    return { ...d, entry: { ...d.entry, temperatureF: n }, tempConfirmed: false, numberTries: tries };
  }
  return { ...d, entry: dropTemperature(d.entry), tempConfirmed: false, numberTries: tries, feverNumberAsked: true };
}

/** Her answer to "दस्त कब से हो रहे हैं?". Keeps her own words even if we can't read a duration from them. */
export function withSinceAnswer(d: Draft, text: string): Draft {
  const since = parseSince(text) ?? (text.trim().slice(0, 80) || null);
  return { ...d, entry: { ...d.entry, diarrhoeaSince: since }, sinceAsked: true };
}

/**
 * Fever and a temperature are all she said. Then "{n} डिग्री बुखार, सही है?" already was the
 * readback, so she is not asked the same thing twice before the warning.
 */
export function onlyTemperature(e: ParsedEntry): boolean {
  return e.temperatureF !== null && e.medicines.length === 0 && e.symptoms.every((s) => s.name === "fever");
}
