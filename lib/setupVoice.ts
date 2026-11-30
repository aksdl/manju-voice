// Setup by voice (for someone who cannot read or write): read the useful part out of her spoken answer.
//   "मेरा नाम सुनीता है" → "सुनीता"      "मैं उन्हें अम्मा बुलाती हूँ" → "अम्मा"
//   "औरत" / "महिला" → "f"                "नौ आठ सात…" / "98765…" → digits
// Plain functions, no React, so they can be unit-tested. A family member can always type instead.
//
// Imports use the ".ts" extension so the Node test runner can load this file directly.

import { normalize } from "./parser/keywords.ts";

const clean = (w: string) => normalize(w).replace(/^[^\p{L}\p{N}\p{M}]+|[^\p{L}\p{N}\p{M}]+$/gu, "");
const words = (text: string) => text.split(/[\s,।॥.!?]+/).filter(Boolean);

/**
 * She said it twice, or the start was cut off: "काश आकाश" → "आकाश", "आकाश आकाश" → "आकाश".
 * A word is dropped when the next word repeats it or ends with it (a clipped first try).
 */
export function dropRepeats(ws: string[]): string[] {
  const out: string[] = [];
  ws.forEach((w, i) => {
    const next = ws[i + 1];
    const a = clean(w);
    const b = next ? clean(next) : "";
    if (b && (a === b || (a.length >= 2 && b.length > a.length && (b.endsWith(a) || b.startsWith(a))))) return;
    out.push(w);
  });
  return out;
}

/** Drop filler words; keep her words in their original spelling. */
function strip(text: string, fillers: Set<string>, max: number): string {
  const kept = dropRepeats(words(text).filter((w) => !fillers.has(clean(w)) && clean(w) !== ""));
  return kept.slice(0, max).join(" ").trim();
}

// Words people say while thinking or agreeing — never a name: "अच्छा", "हाँ", "ठीक है", "ओके".
const FILLER_ANSWERS = set([
  "अच्छा", "अच्छी", "हाँ", "हां", "हा", "ठीक", "है", "ओके", "हम्म", "हम", "हूँ", "जी", "अरे", "हेलो", "हैलो", "नमस्ते",
  "ok", "okay", "yes", "yeah", "hmm", "hello", "acha", "accha", "achha", "haan", "theek",
]);
/** True when the answer is only filler words (then MANJU asks again instead of writing it down). */
export function isFillerAnswer(text: string): boolean {
  const ws = words(text).map(clean).filter(Boolean);
  return ws.length > 0 && ws.every((w) => FILLER_ANSWERS.has(w));
}

// What families call the patient, with the patient's gender (so MANJU need not ask "महिला या पुरुष?").
const FEMALE_RELATIONS = set([
  "अम्मा", "अम्मी", "माँ", "मां", "माता", "माताजी", "मम्मी", "मम्मा", "माई", "मैया", "दादी", "नानी", "चाची", "मामी", "बुआ", "मौसी",
  "ताई", "दीदी", "बहन", "भाभी", "सास", "पत्नी", "बीवी", "बेटी", "बिटिया",
  "amma", "ammi", "maa", "maataji", "mummy", "mom", "mother", "dadi", "nani", "chachi", "mami", "bua", "mausi", "didi", "bhabhi",
  "wife", "daughter", "sister", "grandma", "grandmother", "aunty", "auntie",
]);
const MALE_RELATIONS = set([
  "पापा", "पिता", "पिताजी", "बाबा", "बाबूजी", "अब्बा", "अब्बू", "दादा", "नाना", "चाचा", "मामा", "फूफा", "मौसा", "ताऊ", "भैया",
  "भाई", "पति", "ससुर", "बेटा",
  "papa", "pitaji", "baba", "babuji", "abba", "abbu", "dad", "daddy", "father", "dada", "nana", "chacha", "fufa", "mausa", "tau",
  "bhaiya", "husband", "son", "brother", "grandpa", "grandfather", "uncle",
]);

/** "चाचा" → "m", "अम्मा" → "f", "पापाजी" → "m"; null if it is not a family word MANJU knows. */
export function relationGender(term: string): "f" | "m" | null {
  for (const w of words(term).map(clean)) {
    const base = w.replace(/(जी|ji)$/u, "") || w;
    if (FEMALE_RELATIONS.has(w) || FEMALE_RELATIONS.has(base)) return "f";
    if (MALE_RELATIONS.has(w) || MALE_RELATIONS.has(base)) return "m";
  }
  return null;
}
function set(list: string[]): Set<string> {
  return new Set(list.map(normalize));
}

// "my name is …" in the languages MANJU speaks, plus polite words.
const NAME_FILLERS = set([
  "मेरा", "मेरी", "नाम", "है", "हूँ", "हूं", "मैं", "जी", "तो", "बस",
  "my", "name", "is", "i", "am", "i'm", "it's", "its", "this",
  "আমার", "নাম", "আমি", // Bengali
  "ମୋର", "ମୋ", "ନାମ", // Odia
  "என்", "என்னுடைய", "பெயர்", // Tamil
  "నా", "పేరు", // Telugu
  "ನನ್ನ", "ಹೆಸರು", // Kannada
  "എന്റെ", "പേര്", // Malayalam
  "माझे", "माझं", "माझा", "नाव", "आहे", // Marathi
  "મારું", "મારુ", "નામ", "છે", // Gujarati
  "ਮੇਰਾ", "ਨਾਮ", "ਹੈ", // Punjabi
]);

export function extractName(text: string): string {
  return strip(text, NAME_FILLERS, 3);
}

const TERM_FILLERS = set([
  "मैं", "हम", "उन्हें", "उनको", "इन्हें", "बुलाती", "बुलाता", "बुलाते", "कहती", "कहता", "कहते", "हूँ", "हूं", "हैं", "है",
  "उनका", "नाम", "जी", "घर", "में", "को",
  "i", "we", "call", "her", "him", "them", "she", "he", "is", "my",
]);

/** What she calls the patient ("अम्मा", "माँ", "Mom"). */
export function extractTerm(text: string): string {
  return strip(text, TERM_FILLERS, 2);
}

const FEMALE = set(["महिला", "औरत", "स्त्री", "लड़की", "लेडी", "माँ", "मां", "female", "woman", "lady", "mother", "she"]);
const MALE = set(["पुरुष", "आदमी", "मर्द", "लड़का", "पिता", "पापा", "male", "man", "father", "he"]);

export function parseGender(text: string): "f" | "m" | null {
  const ws = words(text).map(clean);
  if (ws.some((w) => FEMALE.has(w))) return "f";
  if (ws.some((w) => MALE.has(w))) return "m";
  return null;
}

const DIGIT_WORDS: Record<string, string> = Object.fromEntries(
  Object.entries({
    शून्य: "0", ज़ीरो: "0", जीरो: "0", zero: "0", एक: "1", one: "1", दो: "2", two: "2", तीन: "3", three: "3",
    चार: "4", four: "4", पांच: "5", पाँच: "5", five: "5", छह: "6", छः: "6", six: "6", सात: "7", seven: "7",
    आठ: "8", eight: "8", नौ: "9", nine: "9",
  }).map(([w, d]) => [normalize(w), d]),
);

/** A phone number from digits or spoken digit words ("नौ आठ सात…"). */
export function extractPhone(text: string): string {
  let out = "";
  for (const w of words(text)) {
    const n = clean(w);
    if (/^\d+$/.test(n)) out += n;
    else if (DIGIT_WORDS[n]) out += DIGIT_WORDS[n];
  }
  return out;
}

const HOSPITAL_FILLERS = set(["अस्पताल", "का", "नाम", "है", "हॉस्पिटल", "the", "hospital", "name", "is", "it's"]);

/** The hospital's name: keeps "अस्पताल" when it is part of the name ("टाटा मेमोरियल अस्पताल"). */
export function extractHospital(text: string): string {
  const ws = words(text);
  // Only drop a leading "अस्पताल का नाम …" / "the hospital is …" and a trailing "है".
  let i = 0;
  while (i < ws.length && HOSPITAL_FILLERS.has(clean(ws[i]))) i++;
  let j = ws.length;
  while (j > i && ["है", "is", "हैं"].includes(clean(ws[j - 1]))) j--;
  return ws.slice(i, j).slice(0, 6).join(" ");
}

/** Phone digits spaced out, so a voice reads them one by one ("9 8 7 6…"). */
export const spokenDigits = (phone: string) => phone.replace(/\D/g, "").split("").join(" ");
