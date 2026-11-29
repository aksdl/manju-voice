// "पैसों की मदद": which schemes may fit, from four yes / no / don't-know answers.
// Plain functions, no React, so they can be unit-tested. Information only — never a promise:
// the screen always says to confirm with the hospital's Ayushman Mitra or social worker.
//
// Imports use the ".ts" extension so the Node test runner can load this file directly.

import { SCHEMES, type QuestionId, type SchemeCard } from "./strings/finance.ts";
import { normalize, parseYesNo } from "./parser/keywords.ts";

export type Answer = "yes" | "no" | "unknown";
export type FinanceAnswers = Partial<Record<QuestionId, Answer>>;

const DONT_KNOW = ["पता नहीं", "मालूम नहीं", "पता नही", "नहीं पता", "pata nahi", "don't know", "dont know", "not sure", "no idea"].map(normalize);

/** Her spoken answer: हाँ / नहीं / पता नहीं (checked first, since it contains "नहीं"). Null if unclear. */
export function parseAnswer(text: string): Answer | null {
  const t = normalize(text);
  if (DONT_KNOW.some((p) => t.includes(p))) return "unknown";
  return parseYesNo(text);
}

/**
 * The SPOKEN version of a line (the screen keeps the written one): no abbreviations in brackets
 * ("(PM-JAY)" was heard as "पीएमजेआरवाई"), "(70+)" as words, helplines digit by digit, a full stop
 * at the end so the voice pauses.
 */
export function spoken(text: string, lang: "hi" | "en" = "hi"): string {
  let s = text
    .replace(/\(70\+\)/g, lang === "hi" ? " 70 साल या ज़्यादा" : " 70 or older")
    .replace(/\s*\((?:[A-Z][A-Z-]+)\)/g, "") // (PM-JAY), (CSC), (RCC)
    .replace(/\s+[—–]\s+/g, lang === "hi" ? "। " : ". ")
    .replace(/\d{5,}/g, (d) => d.split("").join(" ")); // helpline 14555 → 1 4 5 5 5 (digit by digit)
  s = s.replace(/\s+/g, " ").trim();
  return /[।.?!]$/.test(s) ? s : `${s}${lang === "hi" ? "।" : "."}`;
}

const maybe = (a: Answer | undefined) => a === "yes" || a === "unknown" || a === undefined;

/** The schemes to show, most useful first. */
export function matchSchemes(a: FinanceAnswers): SchemeCard[] {
  const out: SchemeCard[] = [];
  if (a.card === "yes") out.push(SCHEMES.ayushmanUse);
  else out.push(SCHEMES.ayushmanCheck); // no / don't know: her family may already be on the list
  if (a.age70 === "yes" || a.age70 === "unknown") out.push(SCHEMES.vayVandana); // any income; she may not know the exact age
  // Cancer Patient Fund: below poverty line (a ration card is the simple sign we can ask about);
  // not for government employees.
  if (maybe(a.ration) && a.govtJob !== "yes") out.push(SCHEMES.hmcpf);
  if (a.card !== "yes" && maybe(a.ration)) out.push(SCHEMES.stateScheme);
  out.push(SCHEMES.railway, SCHEMES.janAushadhi); // for everyone
  // A cancer charity's treatment fund (income limit stated on the card); not for government employees' families.
  if (a.govtJob !== "yes") out.push(SCHEMES.icsCureFund);
  out.push(SCHEMES.socialWorker, SCHEMES.fundraising); // her own fundraising: always, and always last
  return out;
}
