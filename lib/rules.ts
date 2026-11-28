// Warning rules — fixed code, never the LLM. CLAUDE.md section 8.
// Do not change the thresholds below unless the team says so.
//
// Imports use the ".ts" extension so the Node test runner can load this file directly.

import type { ParsedEntry, SymptomName } from "./parser/types";
import { sinceHours } from "./parser/keywords.ts";

// PROTOTYPE — based on CDC and NCI patient guidance; must be reviewed by an oncologist before real use.
// CDC: "Call your doctor immediately if you have a temperature of 100.4ºF (38ºC) or higher."
export const FEVER_F = 100.4;
export const RED_FLAGS: SymptomName[] = ["breathlessness", "bleeding", "confusion"];
export const DIARRHOEA_RED_FLAG_HOURS = 24;

// Thermometer readings we accept (section 9). Anything else → "यह नंबर ठीक नहीं लग रहा…"
export const TEMP_MIN_F = 95;
export const TEMP_MAX_F = 107;

export function isValidTemperature(t: number): boolean {
  return t >= TEMP_MIN_F && t <= TEMP_MAX_F;
}

/** Why the red screen is shown. Stored in the warning log, so the report can list it later. */
export type WarningReason =
  | { kind: "fever"; temperatureF: number }
  | { kind: "symptom"; name: SymptomName }
  | { kind: "diarrhoea"; since: string };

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

/** Run after she confirms. An empty list means no red screen (it never means "all is fine"). */
export function checkWarnings(entry: ParsedEntry): WarningReason[] {
  const reasons: WarningReason[] = [];
  if (entry.temperatureF !== null && entry.temperatureF >= FEVER_F) {
    reasons.push({ kind: "fever", temperatureF: entry.temperatureF });
  }
  for (const s of entry.symptoms) {
    if (RED_FLAGS.includes(s.name)) reasons.push({ kind: "symptom", name: s.name });
  }
  if (
    entry.symptoms.some((s) => s.name === "diarrhoea") &&
    diarrhoeaTooLong(entry.diarrhoeaSince, entry.diarrhoeaSinceHi ?? null)
  ) {
    reasons.push({ kind: "diarrhoea", since: entry.diarrhoeaSince! });
  }
  return reasons;
}
