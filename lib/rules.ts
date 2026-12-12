// Warning rules — fixed code, never the LLM. CLAUDE.md section 8.
// Do not change the thresholds below unless the team says so.
//
// Imports use the ".ts" extension so the Node test runner can load this file directly.

import type { ParsedEntry, SymptomName } from "./parser/types";
import { sinceHours } from "./parser/keywords.ts";

// PROTOTYPE — based on CDC and NCI patient guidance and the UKONS triage tool; must be reviewed by an
// oncologist before real use.
// CDC (cdc.gov/cancer-preventing-infections/patients): "Call your doctor right away if you have a temperature of
// 100.4ºF (38ºC) or higher." All sources: lib/sources.ts and the /sources page.
export const FEVER_F = 100.4;
export const DIARRHOEA_RED_FLAG_HOURS = 24;

// Added 12 Dec 2026 with the team's explicit OK, after clinician feedback ("serious infections can present
// without fever"). UKONS triage tool v3, "Fever on SACT": a temperature below 36.0°C (96.8°F) needs urgent
// assessment, like a fever — a very sick patient may not be able to make a fever.
export const LOW_TEMP_F = 96.8;

// Added 29 Nov 2026 with the team's explicit OK, checked against the UK Oncology Nursing Society (UKONS)
// "Oncology/Haemato-oncology Triage Line — Triage Assessment Tool, Version 3" (Dec 2024), used by UK
// chemotherapy helplines (https://ukons.org/news/24-hour-triage-toolkit-version-3-its-here). The tool itself
// is not reproduced here (its authors do not allow that); these are our own rules, informed by its grades:
//   chest pain → "Advise URGENT ED for medical assessment";
//   vomiting 6–10 episodes in 24 hours = grade 3;  diarrhoea 7–9 episodes a day over normal = grade 3;
//   not able to eat/drink with reduced urine output, and "little or no urine output" = grade 3–4.
//
// Added 12 Dec 2026 with the team's explicit OK, after clinician feedback ("serious infections can present
// without fever"): shivering / chills. CDC lists "Chills and sweats" among infection signs and says "Call
// your doctor right away"; NCI lists "chills" and says infections during treatment "require urgent medical
// attention"; UKONS v3 asks "Any shivering, chills or shaking episodes?" and warns that patients on
// painkillers or steroids "may not present with an abnormal temperature but may still have an infection".
export const RED_FLAGS: SymptomName[] = ["breathlessness", "bleeding", "confusion", "chest_pain", "no_fluids", "no_urine", "chills"];
export const VOMITING_RED_FLAG_COUNT = 6; // times in a day
export const DIARRHOEA_RED_FLAG_COUNT = 7; // times in a day

// Thermometer readings we accept (section 9). Anything else → "यह नंबर ठीक नहीं लग रहा…"
export const TEMP_MIN_F = 95;
export const TEMP_MAX_F = 107;

export function isValidTemperature(t: number): boolean {
  return t >= TEMP_MIN_F && t <= TEMP_MAX_F;
}

/** Why the red screen is shown. Stored in the warning log, so the report can list it later. */
export type WarningReason =
  | { kind: "fever"; temperatureF: number }
  | { kind: "lowTemp"; temperatureF: number } // below LOW_TEMP_F
  | { kind: "symptom"; name: SymptomName }
  | { kind: "diarrhoea"; since: string }
  | { kind: "count"; name: "vomiting" | "diarrhoea"; count: number } // many times in a day
  | { kind: "severe"; name: SymptomName }; // she said it is very bad (amber)

// Amber — UKONS "1 amber = review within 24 hours; 2 or more amber = escalate to red" (tool v3).
// Only signs MANJU can hear reliably; very common ones (poor eating, weakness) are not amber, so the
// yellow screen keeps its meaning. Added 29 Nov 2026 with the team's OK.
export const VOMITING_AMBER_COUNT = 3; // 3–5 episodes in 24 hours = UKONS grade 2
export const DIARRHOEA_AMBER_COUNT = 4; // 4–6 episodes a day above normal = UKONS grade 2
export const AMBERS_THAT_MAKE_RED = 2;
const SEVERE_AMBER: SymptomName[] = ["pain"]; // "बहुत तेज़ दर्द" (UKONS: pain interfering with daily life)

export type Level = "red" | "amber";

/**
 * sinceHi: the LLM's simple-Hindi version of the same words (e.g. Bengali "গতকাল থেকে" → "कल से").
 * Used only when her own words can't be read (another language). The hours and the 24-hour limit
 * are still worked out here, by the same fixed code as for Hindi.
 */
export function diarrhoeaTooLong(since: string | null, sinceHi: string | null = null): boolean {
  if (!since) return false;
  const hours = sinceHours(since) ?? (sinceHi ? sinceHours(sinceHi) : null);
  return hours !== null && hours > DIARRHOEA_RED_FLAG_HOURS;
}

/** Amber signs (call the hospital today). Only checked when there is no red flag. */
export function checkAmber(entry: ParsedEntry): WarningReason[] {
  const reasons: WarningReason[] = [];
  for (const s of entry.symptoms) {
    if (s.name === "vomiting" && s.count !== null && s.count >= VOMITING_AMBER_COUNT && s.count < VOMITING_RED_FLAG_COUNT) {
      reasons.push({ kind: "count", name: "vomiting", count: s.count });
    }
    if (s.name === "diarrhoea" && s.count !== null && s.count >= DIARRHOEA_AMBER_COUNT && s.count < DIARRHOEA_RED_FLAG_COUNT) {
      reasons.push({ kind: "count", name: "diarrhoea", count: s.count });
    }
    if (SEVERE_AMBER.includes(s.name) && s.severity === "severe") reasons.push({ kind: "severe", name: s.name });
  }
  return reasons;
}

/**
 * The whole decision after she confirms: red (urgent), amber (call today), or nothing.
 * Nothing never means "all is fine" — the Call button is always on Home.
 */
export function assess(entry: ParsedEntry): { level: Level | null; reasons: WarningReason[]; escalated: boolean } {
  const red = checkWarnings(entry);
  if (red.length > 0) return { level: "red", reasons: red, escalated: false };
  const amber = checkAmber(entry);
  if (amber.length >= AMBERS_THAT_MAKE_RED) return { level: "red", reasons: amber, escalated: true };
  if (amber.length > 0) return { level: "amber", reasons: amber, escalated: false };
  return { level: null, reasons: [], escalated: false };
}

/** Run after she confirms. An empty list means no red screen (it never means "all is fine"). */
export function checkWarnings(entry: ParsedEntry): WarningReason[] {
  const reasons: WarningReason[] = [];
  if (entry.temperatureF !== null && entry.temperatureF >= FEVER_F) {
    reasons.push({ kind: "fever", temperatureF: entry.temperatureF });
  } else if (entry.temperatureF !== null && entry.temperatureF < LOW_TEMP_F) {
    reasons.push({ kind: "lowTemp", temperatureF: entry.temperatureF });
  }
  for (const s of entry.symptoms) {
    if (RED_FLAGS.includes(s.name)) reasons.push({ kind: "symptom", name: s.name });
    if (s.name === "vomiting" && s.count !== null && s.count >= VOMITING_RED_FLAG_COUNT) {
      reasons.push({ kind: "count", name: "vomiting", count: s.count });
    }
    if (s.name === "diarrhoea" && s.count !== null && s.count >= DIARRHOEA_RED_FLAG_COUNT) {
      reasons.push({ kind: "count", name: "diarrhoea", count: s.count });
    }
  }
  if (
    entry.symptoms.some((s) => s.name === "diarrhoea") &&
    diarrhoeaTooLong(entry.diarrhoeaSince, entry.diarrhoeaSinceHi ?? null)
  ) {
    reasons.push({ kind: "diarrhoea", since: entry.diarrhoeaSince! });
  }
  return reasons;
}
