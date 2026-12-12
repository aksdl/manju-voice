// "डॉक्टर से मिलने से पहले सुनिए": the doctor report, read aloud to her in her language.
// The printed report is English (for the doctor); this is how she hears what it says.
// Counts only, same facts as the report — no judgement words, no advice.
//
// Imports use the ".ts" extension so the Node test runner can load this file directly.

import type { Report, ReportSymptom } from "./report.ts";
import { readbackLabels } from "./strings/hi.ts";
import { enReadbackLabels } from "./strings/en.ts";

export type Line = { hi: string; en: string };

// Hindi readback label for each report symptom ("खाना नहीं खाया" for poor eating).
const LABEL_KEY: Record<ReportSymptom, keyof typeof readbackLabels> = {
  vomiting: "vomiting",
  eating: "eatingNone",
  fever: "fever",
  weakness: "weakness",
  pain: "pain",
  sleep: "sleep",
  mouth_sores: "mouth_sores",
  diarrhoea: "diarrhoea",
  breathlessness: "breathlessness",
  bleeding: "bleeding",
  confusion: "confusion",
  chest_pain: "chest_pain",
  no_fluids: "no_fluids",
  no_urine: "no_urine",
  chills: "chills",
};

const days = (n: number) => ({ hi: `${n} दिन`, en: `${n} day${n === 1 ? "" : "s"}` });
const times = (n: number) => ({ hi: `${n} बार`, en: `${n} time${n === 1 ? "" : "s"}` });

/** The summary as short spoken lines. Empty when there is nothing saved yet. */
export function briefingLines(report: Report): Line[] {
  if (report.checkInDays === 0) return [];
  const lines: Line[] = [{ hi: `पिछले ${report.rangeDays} दिनों में:`, en: `In the last ${report.rangeDays} days:` }];

  for (const c of report.columns) {
    const withIt = report.rows.filter((r) => r.symptoms[c]);
    const d = days(withIt.length);
    const label = { hi: readbackLabels[LABEL_KEY[c]], en: enReadbackLabels[LABEL_KEY[c]] };
    let extra: Line = { hi: "", en: "" };
    if (c === "fever") {
      const highest = withIt.reduce<number | null>((m, r) => (r.maxTempF !== null && (m === null || r.maxTempF > m) ? r.maxTempF : m), null);
      if (highest !== null) extra = { hi: `, सबसे ज़्यादा ${highest} डिग्री`, en: `, highest ${highest}°F` };
    } else {
      const most = withIt.reduce<number | null>((m, r) => {
        const n = r.symptoms[c]?.count ?? null;
        return n !== null && (m === null || n > m) ? n : m;
      }, null);
      if (most !== null) extra = { hi: `, एक दिन में ${most} बार तक`, en: `, up to ${most} times a day` };
    }
    lines.push({ hi: `${label.hi}: ${d.hi}${extra.hi}।`, en: `${label.en}: ${d.en}${extra.en}.` });
  }

  const missed = report.missedDoses.length;
  if (missed > 0) lines.push({ hi: `गोली नहीं ली: ${times(missed).hi}।`, en: `Missed doses: ${times(missed).en}.` });

  const goodDays = report.rows.filter(
    (r) => r.noProblem && Object.keys(r.symptoms).length === 0 && r.missedDoses === 0 && r.maxTempF === null && r.lowTempF == null,
  ).length;
  if (goodDays > 0) lines.push({ hi: `कोई तकलीफ़ नहीं बताई: ${days(goodDays).hi}।`, en: `No problem reported: ${days(goodDays).en}.` });

  const red = report.warnings.filter((w) => w.level === "red").length;
  const amber = report.warnings.length - red;
  if (red > 0) lines.push({ hi: `लाल चेतावनी: ${times(red).hi}।`, en: `Red warnings: ${times(red).en}.` });
  if (amber > 0) lines.push({ hi: `पीली चेतावनी: ${times(amber).hi}।`, en: `Yellow warnings: ${times(amber).en}.` });

  const q = report.questions.length;
  if (q > 0) lines.push({ hi: `डॉक्टर के लिए आपके ${q} सवाल लिखे हैं।`, en: `${q} of your questions are written down for the doctor.` });

  lines.push({ hi: "यह रिपोर्ट डॉक्टर को दिखाइए।", en: "Show this report to the doctor." });
  return lines;
}
