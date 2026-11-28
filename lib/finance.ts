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
  out.push(SCHEMES.railway, SCHEMES.janAushadhi, SCHEMES.socialWorker); // for everyone
  return out;
}
