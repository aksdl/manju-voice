// Check-in helpers used by the Home screen: understand what she said, and build the readback.

import { fill, hi, readbackLabels } from "./strings/hi";
import { enHints, enReadbackLabels } from "./strings/en";
import { MAX_PARSE_CHARS, normalize, parseKeywords } from "./parser/keywords";
import type { ParsedEntry } from "./parser/types";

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

/**
 * Ask the server to understand the text. If the server can't be reached, or the text is too
 * long for it, use the same keyword parser right here in the browser — the flow never breaks.
 */
export async function parseText(text: string, patientTerm: string): Promise<ParsedEntry> {
  if (text.length <= MAX_PARSE_CHARS) {
    try {
      const res = await fetch("/api/parse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, patientTerm }),
      });
      if (res.ok) {
        const data: unknown = await res.json();
        if (looksLikeEntry(data)) return data;
      }
    } catch {
      // fall through to the local parser
    }
  }
  return parseKeywords(text, { patientTerm });
}

type Labels = Record<keyof typeof readbackLabels, string>;

/** "उल्टी (3 बार)" → "उल्टी" when there is no value for the bracket. */
const withoutBracket = (label: string) => label.replace(/\s*\(\{\w+\}\)/, "");

function items(entry: ParsedEntry, L: Labels): string[] {
  const out: string[] = [];
  const temp = entry.temperatureF;
  for (const s of entry.symptoms) {
    switch (s.name) {
      case "vomiting":
        out.push(s.count ? fill(L.vomitingCount, { n: s.count }) : L.vomiting);
        break;
      case "eating":
        out.push(normalize(s.words).split(" ").includes("कम") ? L.eatingLess : L.eatingNone);
        break;
      case "fever":
        out.push(temp !== null ? fill(L.feverTemp, { n: temp }) : L.fever);
        break;
      case "other":
        break;
      default:
        out.push(L[s.name]);
    }
  }
  // A temperature said without the word "बुखार".
  if (temp !== null && !entry.symptoms.some((s) => s.name === "fever")) out.push(fill(L.feverTemp, { n: temp }));
  for (const m of entry.medicines) {
    if (m.taken) continue;
    out.push(m.reason ? fill(L.missedDose, { reason: m.reason }) : withoutBracket(L.missedDose));
  }
  return out;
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
