// Check-in helpers used by the Home screen: understand what she said, and build the lines
// she hears and sees (readback, follow-up questions, red screen). Only section-7 strings.

import { fill, hi, readbackLabels } from "./strings/hi";
import { enHints, enReadbackLabels, patientTermEn } from "./strings/en";
import { keysOff } from "./keysOff";
import { MAX_PARSE_CHARS, normalize, parseKeywords } from "./parser/keywords";
import type { ParsedEntry, SymptomName } from "./parser/types";
import type { Question } from "./followup";
import { LOW_TEMP_F, type WarningReason } from "./rules";
import type { Profile } from "./storage";

function looksLikeEntry(x: unknown): x is ParsedEntry {
  const e = x as ParsedEntry;
  return (
    !!e &&
    Array.isArray(e.symptoms) &&
    Array.isArray(e.medicines) &&
    typeof e.isQuestion === "boolean" &&
    typeof e.patientDied === "boolean" &&
    typeof e.unclear === "boolean"
  );
}

/** Longest wait for /api/parse. After this, the built-in parser answers instead. */
export const PARSE_TIMEOUT_MS = 8000;

/**
 * Ask the server to understand the text. If the server can't be reached, is slow (over 8 s),
 * returns something odd, or the text is too long for it, use the same keyword parser right
 * here in the browser — the flow never breaks and the screen never freezes.
 */
export async function parseText(
  text: string,
  patientTerm: string,
  previous?: { transcript: string; entry: ParsedEntry }, // a correction: the LLM (if any) merges it
): Promise<ParsedEntry> {
  if (text.length <= MAX_PARSE_CHARS) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), PARSE_TIMEOUT_MS);
    try {
      const res = await fetch("/api/parse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        // noLlm: the demo switch "keys off on this phone" (lib/keysOff.ts) → built-in parser only.
        body: JSON.stringify({ text, patientTerm, previous, noLlm: keysOff() }),
        signal: controller.signal,
      });
      if (res.ok) {
        const data: unknown = await res.json();
        if (looksLikeEntry(data)) return data;
      }
    } catch {
      // network error or timeout: fall through to the local parser
    } finally {
      clearTimeout(timer);
    }
  }
  return parseKeywords(text, { patientTerm });
}

const ASK_PREFIX = /^\s*(डॉक्टर|डाक्टर|doctor)?\s*(से|sahab|साहब)?\s*(ये|यह)?\s*(पूछना|पूछनी|पूछ)\s*(है|था|थी|हैं)?\s*(कि)?\s*|^\s*(i\s+)?(want|have|need)\s+to\s+ask\s+(the\s+)?doctor\s*(that|if|whether)?\s*/i;

/**
 * Her question as it goes on the report: her own words, without a leading "डॉक्टर से पूछना है कि"
 * ("I have to ask the doctor that"), ending with "?".
 */
export function cleanQuestion(text: string): string {
  const q = text.replace(ASK_PREFIX, "").trim().replace(/[।.]+$/, "");
  const out = q || text.trim();
  return /[?？]$/.test(out) ? out : `${out}?`;
}

/** The entry for one tap button (when speaking did not work). Her "words" are the button label. */
export function tapEntry(name: SymptomName, label: string): ParsedEntry {
  return {
    symptoms: [{ name, count: null, words: label, severity: null }],
    temperatureF: null,
    medicines: [],
    diarrhoeaSince: null,
    isQuestion: false,
    patientDied: false,
    unclear: false,
    source: "keyword",
  };
}

type Labels = Record<keyof typeof readbackLabels, string>;

/** "उल्टी (3 बार)" → "उल्टी" when there is no value for the bracket. */
const withoutBracket = (label: string) => label.replace(/\s*\(\{\w+\}\)/, "");

// One picture per item, so she can see what was understood even if reading is hard.
export const ICONS: Partial<Record<SymptomName, string>> & { missedDose: string; noProblem: string } = {
  vomiting: "🤢",
  eating: "🍽️",
  weakness: "🥱",
  pain: "🤕",
  sleep: "🌙",
  mouth_sores: "👄",
  diarrhoea: "🚽",
  fever: "🌡️",
  breathlessness: "🫁",
  bleeding: "🩸",
  confusion: "😵‍💫",
  chest_pain: "🫀",
  no_fluids: "💧",
  no_urine: "🚻",
  chills: "🥶",
  missedDose: "💊",
  noProblem: "🌤️",
};

function itemsWithIcons(entry: ParsedEntry, L: Labels): { icon: string; text: string }[] {
  const out: { icon: string; text: string }[] = [];
  const temp = entry.temperatureF;
  const push = (name: SymptomName, text: string) => out.push({ icon: ICONS[name] ?? "•", text });
  // A low reading is not a fever: "तापमान बहुत कम (95.5 डिग्री)".
  const tempLabel = (n: number) => fill(n < LOW_TEMP_F ? L.lowTemp : L.feverTemp, { n });
  for (const s of entry.symptoms) {
    switch (s.name) {
      case "vomiting":
        push("vomiting", s.count ? fill(L.vomitingCount, { n: s.count }) : L.vomiting);
        break;
      case "eating":
        push("eating", normalize(s.words).split(" ").includes("कम") ? L.eatingLess : L.eatingNone);
        break;
      case "fever":
        push("fever", temp !== null ? tempLabel(temp) : L.fever);
        break;
      case "other":
        break;
      default:
        push(s.name, L[s.name]);
    }
  }
  // A temperature said without the word "बुखार".
  if (temp !== null && !entry.symptoms.some((s) => s.name === "fever")) push("fever", tempLabel(temp));
  for (const m of entry.medicines) {
    if (m.taken) continue;
    out.push({ icon: ICONS.missedDose, text: m.reason ? fill(L.missedDose, { reason: m.reason }) : withoutBracket(L.missedDose) });
  }
  // A good day: "कोई तकलीफ़ नहीं बताई" (no problem reported) — never "everything is fine".
  if (out.length === 0 && entry.noProblem) out.push({ icon: ICONS.noProblem, text: L.noProblem });
  return out;
}

function items(entry: ParsedEntry, L: Labels): string[] {
  return itemsWithIcons(entry, L).map((i) => i.text);
}

/** The readback as picture chips: icon + Hindi + English hint. */
export function readbackChips(entry: ParsedEntry): { icon: string; hi: string; en: string }[] {
  const hiItems = itemsWithIcons(entry, readbackLabels);
  const enItems = itemsWithIcons(entry, enReadbackLabels);
  return hiItems.map((h, i) => ({ icon: h.icon, hi: h.text, en: enItems[i]?.text ?? "" }));
}

/** Anything to read back? (If not, nothing can be saved.) */
export function hasItems(entry: ParsedEntry): boolean {
  return items(entry, readbackLabels).length > 0;
}

/** "मैंने समझा: उल्टी (3 बार), कमज़ोरी। सही है?" and its English hint. */
export function readbackLine(entry: ParsedEntry): { hi: string; en: string } {
  return {
    hi: fill(hi.readback, { items: items(entry, readbackLabels).join(", ") }),
    en: fill(enHints.readback, { items: items(entry, enReadbackLabels).join(", ") }),
  };
}

/**
 * The readback as SPOKEN pieces: "मैंने समझा:", each item, "सही है?" — the same words as readbackLine,
 * split at {items}. Each piece is its own cached audio, so a readback plays at once instead of
 * waiting for a new voice for the whole sentence.
 */
export function readbackPieces(entry: ParsedEntry): { hi: string; en: string }[] {
  const hiItems = items(entry, readbackLabels);
  const enItems = items(entry, enReadbackLabels);
  return [readbackStart, ...hiItems.map((h, i) => ({ hi: h, en: enItems[i] ?? h })), readbackEnd];
}

const splitAtItems = (template: string) => {
  const [start, end] = template.split("{items}");
  return { start: start.trim(), end: end.replace(/^[।.]\s*/, "").trim() };
};
const hiParts = splitAtItems(hi.readback);
const enParts = splitAtItems(enHints.readback);
const readbackStart = { hi: hiParts.start, en: enParts.start }; // "मैंने समझा:"
const readbackEnd = { hi: hiParts.end, en: enParts.end }; // "सही है?"

/** Readback pieces worth preparing in advance: start, end and the everyday item labels (counts 1–10). */
export function readbackWarmUp(): { hi: string; en: string }[] {
  const L = readbackLabels;
  const E = enReadbackLabels;
  const out = [readbackStart, readbackEnd];
  for (const k of Object.keys(L) as (keyof typeof L)[]) {
    if (/\{\w+\}/.test(L[k])) continue; // labels with a value come below
    out.push({ hi: L[k], en: E[k] });
  }
  for (let n = 1; n <= 10; n++) out.push({ hi: fill(L.vomitingCount, { n }), en: fill(E.vomitingCount, { n }) });
  out.push({ hi: withoutBracket(L.missedDose), en: withoutBracket(E.missedDose) });
  return out;
}

export type Line = { hi: string; en: string };

function vars(profile: Profile) {
  return {
    hi: { name: profile.caregiverName, patient: profile.patientTerm },
    en: { name: profile.caregiverName, patient: patientTermEn(profile.patientTerm) },
  };
}

/** The follow-up question to show and speak. */
export function questionLine(q: Question, entry: ParsedEntry, profile: Profile): Line {
  const v = vars(profile);
  switch (q) {
    case "tempConfirm": {
      const n = entry.temperatureF;
      // A low reading is not "{n} डिग्री बुखार": confirm it as "तापमान बहुत कम ({n} डिग्री), सही है?"
      // (the approved label + the readback's "सही है?").
      if (n !== null && n < LOW_TEMP_F) {
        return { hi: `${fill(readbackLabels.lowTemp, { n })}, सही है?`, en: `${fill(enReadbackLabels.lowTemp, { n })}, is that right?` };
      }
      return { hi: fill(hi.tempConfirm, { n: n ?? "" }), en: fill(enHints.tempConfirm, { n: n ?? "" }) };
    }
    case "tempInvalid":
      return { hi: hi.tempInvalid, en: enHints.tempInvalid };
    case "feverNoNumber":
      return { hi: fill(hi.feverNoNumber[profile.patientGender], v.hi), en: fill(enHints.feverNoNumber, v.en) };
    case "diarrhoeaSince":
      return { hi: hi.diarrhoeaSince, en: enHints.diarrhoeaSince };
  }
}

/** What she hears after saving when there is no warning. */
export function savedLine(entry: ParsedEntry, profile: Profile): Line {
  const v = vars(profile);
  const thanks = { hi: fill(hi.thanks, v.hi), en: fill(enHints.thanks, v.en) };
  if (!entry.medicines.some((m) => !m.taken)) return thanks;
  // Missed dose: "ठीक है, मैंने लिख लिया।" — never a scolding word.
  return { hi: `${hi.missedDoseAck} ${thanks.hi}`, en: `${enHints.missedDoseAck} ${thanks.en}` };
}

/** Red screen headline(s): feverWarning and/or redFlagWarning. callNow is shown separately. */
export function warningHeadlines(reasons: WarningReason[], profile: Profile): Line[] {
  const v = vars(profile);
  const lines: Line[] = [];
  if (reasons.some((r) => r.kind === "fever")) {
    lines.push({ hi: fill(hi.feverWarning, v.hi), en: fill(enHints.feverWarning, v.en) });
  }
  if (reasons.some((r) => r.kind !== "fever")) lines.push({ hi: hi.redFlagWarning, en: enHints.redFlagWarning });
  return lines;
}

/** What she reported that triggered the red screen, e.g. "बुखार (101 डिग्री)", "दस्त (कल से)". */
export function warningItems(reasons: WarningReason[]): Line[] {
  return reasons.map((r) => {
    switch (r.kind) {
      case "fever":
        return { hi: fill(readbackLabels.feverTemp, { n: r.temperatureF }), en: fill(enReadbackLabels.feverTemp, { n: r.temperatureF }) };
      case "lowTemp":
        return { hi: fill(readbackLabels.lowTemp, { n: r.temperatureF }), en: fill(enReadbackLabels.lowTemp, { n: r.temperatureF }) };
      case "diarrhoea":
        return { hi: `${readbackLabels.diarrhoea} (${r.since})`, en: `${enReadbackLabels.diarrhoea} (${r.since})` };
      case "severe": {
        const key = r.name as keyof typeof readbackLabels;
        return { hi: `${readbackLabels[key] ?? r.name} (${hi.severe})`, en: `${enReadbackLabels[key] ?? r.name} (${enHints.severe})` };
      }
      case "count":
        return r.name === "vomiting"
          ? { hi: fill(readbackLabels.vomitingCount, { n: r.count }), en: fill(enReadbackLabels.vomitingCount, { n: r.count }) }
          : { hi: `${readbackLabels.diarrhoea} (${r.count})`, en: `${enReadbackLabels.diarrhoea} (${r.count} times)` };
      case "symptom": {
        const key = r.name as keyof typeof readbackLabels;
        return { hi: readbackLabels[key] ?? r.name, en: enReadbackLabels[key] ?? r.name };
      }
    }
  });
}
