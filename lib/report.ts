// Doctor report data (CLAUDE.md section 10): counts only — no grades, scores, interpretation or advice.
//
// Imports use the ".ts" extension so the Node test runner can load this file directly.

import type { SymptomName } from "./parser/types";
import { LOW_TEMP_F, type WarningReason } from "./rules.ts";
import { dayKey, type CheckIn, type DoctorNote, type DoctorQuestion, type Profile, type WarningLog } from "./storage.ts";

export type ReportSymptom = Exclude<SymptomName, "other">;

// English names for the doctor. Order = order in the summary and the table.
export const REPORT_LABELS: Record<ReportSymptom, string> = {
  vomiting: "Vomiting",
  eating: "Poor eating",
  fever: "Fever",
  weakness: "Weakness",
  pain: "Pain",
  sleep: "Poor sleep",
  mouth_sores: "Mouth sores",
  diarrhoea: "Diarrhoea",
  breathlessness: "Breathlessness",
  bleeding: "Bleeding",
  confusion: "Confusion / drowsiness",
  chest_pain: "Chest pain",
  no_fluids: "Not able to drink",
  no_urine: "Little or no urine",
  chills: "Shivering / chills",
};
const ORDER = Object.keys(REPORT_LABELS) as ReportSymptom[];

// The standard medical term doctors use for each (NCI CTCAE v5 / PRO-CTCAE term names), shown in the
// day-by-day grid so an oncologist recognises them at once. Names only — no grading is done here.
// https://ctep.cancer.gov/protocoldevelopment/electronic_applications/ctc.htm · https://healthcaredelivery.cancer.gov/pro-ctcae/
export const REPORT_TERMS: Partial<Record<ReportSymptom, string>> = {
  eating: "decreased appetite",
  weakness: "fatigue",
  sleep: "insomnia",
  mouth_sores: "oral mucositis",
  breathlessness: "dyspnea",
  confusion: "confusion / somnolence",
  no_urine: "oliguria",
  chills: "chills",
};

export type DayRow = {
  day: string; // YYYY-MM-DD
  checkedIn: boolean;
  symptoms: Partial<Record<ReportSymptom, { count: number | null }>>; // count = highest said that day
  maxTempF: number | null;
  lowTempF?: number | null; // lowest reading below LOW_TEMP_F that day (not a fever)
  missedDoses: number;
  noProblem: boolean; // she said it was a good day ("कोई तकलीफ़ नहीं बताई")
};

export type Report = {
  firstDay: string | null;
  lastDay: string | null;
  rangeDays: number; // calendar days from first to last check-in
  checkInDays: number; // days with at least one check-in
  columns: ReportSymptom[]; // symptoms reported at least once
  rows: DayRow[]; // every calendar day in the range, so gaps are visible
  summary: string[];
  missedDoses: { at: string; reason: string | null }[];
  warnings: { at: string; reasons: string[]; callTappedAt: string[]; level: "red" | "amber" }[];
  questions: { at: string; text: string }[]; // her questions for the doctor, in her words
  doctorNotes: { at: string; text: string }[]; // the doctor's own spoken instructions, as recorded
  isDemo: boolean;
};

const maxOrNull = (a: number | null, b: number | null) => (a === null ? b : b === null ? a : Math.max(a, b));

/** "2026-11-28" → a local Date at midnight. */
export function fromDayKey(key: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function warningReasonText(r: WarningReason): string {
  switch (r.kind) {
    case "fever":
      return `Fever ${r.temperatureF}°F`;
    case "lowTemp":
      return `Low temperature ${r.temperatureF}°F`;
    case "symptom":
      return REPORT_LABELS[r.name as ReportSymptom] ?? r.name;
    case "diarrhoea":
      return `Diarrhoea, since: “${r.since}”`;
    case "count":
      return `${r.name === "vomiting" ? "Vomiting" : "Diarrhoea"} ${r.count} times`;
    case "severe":
      return `Severe ${(REPORT_LABELS[r.name as ReportSymptom] ?? r.name).toLowerCase()}`;
  }
}

export function buildReport(
  checkIns: CheckIn[],
  warnings: WarningLog[],
  questions: DoctorQuestion[] = [],
  doctorNotes: DoctorNote[] = [],
): Report {
  const sorted = [...checkIns].sort((a, b) => a.at.localeCompare(b.at));

  // One row per day that has check-ins.
  const byDay = new Map<string, DayRow>();
  for (const c of sorted) {
    const day = dayKey(new Date(c.at));
    const row = byDay.get(day) ?? { day, checkedIn: true, symptoms: {}, maxTempF: null, missedDoses: 0, noProblem: false };
    if (c.entry.noProblem) row.noProblem = true;
    for (const s of c.entry.symptoms) {
      if (s.name === "other") continue;
      const prev = row.symptoms[s.name];
      row.symptoms[s.name] = { count: maxOrNull(prev?.count ?? null, s.count) };
    }
    const t = c.entry.temperatureF;
    if (t !== null && t < LOW_TEMP_F) {
      row.lowTempF = row.lowTempF == null ? t : Math.min(row.lowTempF, t); // too low: not a fever day
    } else if (c.entry.temperatureF !== null) {
      row.maxTempF = maxOrNull(row.maxTempF, c.entry.temperatureF);
      row.symptoms.fever ??= { count: null }; // a temperature reading counts as a fever day
    }
    row.missedDoses += c.entry.medicines.filter((m) => !m.taken).length;
    byDay.set(day, row);
  }

  // Fill every calendar day from first to last, so days without a check-in show up.
  const days = [...byDay.keys()];
  const firstDay = days[0] ?? null;
  const lastDay = days[days.length - 1] ?? null;
  const rows: DayRow[] = [];
  if (firstDay && lastDay) {
    for (let d = fromDayKey(firstDay); dayKey(d) <= lastDay; d.setDate(d.getDate() + 1)) {
      const key = dayKey(d);
      rows.push(byDay.get(key) ?? { day: key, checkedIn: false, symptoms: {}, maxTempF: null, missedDoses: 0, noProblem: false });
    }
  }
  const checkInDays = byDay.size;

  // Summary: for each symptom, days out of the days with a check-in, and the highest count.
  const ofDays = (n: number) => `${n} of ${checkInDays} day${checkInDays === 1 ? "" : "s"}`;
  const columns: ReportSymptom[] = [];
  const summary: string[] = [];
  for (const name of ORDER) {
    const withIt = rows.filter((r) => r.symptoms[name]);
    if (withIt.length === 0) continue;
    columns.push(name);
    let line = `${REPORT_LABELS[name]}: ${ofDays(withIt.length)}`;
    if (name === "fever") {
      const highest = withIt.reduce<number | null>((m, r) => maxOrNull(m, r.maxTempF), null);
      if (highest !== null) line += `, highest ${highest}°F`;
    } else {
      const most = withIt.reduce<number | null>((m, r) => maxOrNull(m, r.symptoms[name]!.count), null);
      if (most !== null) line += `, up to ${most} time${most === 1 ? "" : "s"} a day`;
    }
    summary.push(line);
  }
  const lowDays = rows.filter((r) => r.lowTempF != null);
  if (lowDays.length > 0) {
    const lowest = Math.min(...lowDays.map((r) => r.lowTempF!));
    summary.push(`Low temperature (below ${LOW_TEMP_F}°F): ${ofDays(lowDays.length)}, lowest ${lowest}°F`);
  }

  // Days she called good and reported nothing else that day. Counts only, no judgement words.
  const goodDays = rows.filter(
    (r) => r.noProblem && Object.keys(r.symptoms).length === 0 && r.missedDoses === 0 && r.maxTempF === null && r.lowTempF == null,
  ).length;
  if (goodDays > 0) summary.push(`No problems reported: ${ofDays(goodDays)}`);

  const missedDoses = sorted.flatMap((c) =>
    c.entry.medicines.filter((m) => !m.taken).map((m) => ({ at: c.at, reason: m.reason })),
  );
  if (missedDoses.length > 0) summary.push(`Missed doses: ${missedDoses.length}`);

  return {
    firstDay,
    lastDay,
    rangeDays: rows.length,
    checkInDays,
    columns,
    rows,
    summary,
    missedDoses,
    warnings: [...warnings]
      .sort((a, b) => a.at.localeCompare(b.at))
      .map((w) => ({
        at: w.at,
        reasons: w.reasons.map(warningReasonText),
        callTappedAt: w.callTappedAt ?? [],
        level: w.level ?? "red",
      })),
    questions: [...questions].sort((a, b) => a.at.localeCompare(b.at)).map((q) => ({ at: q.at, text: q.text })),
    doctorNotes: [...doctorNotes].sort((a, b) => a.at.localeCompare(b.at)).map((n) => ({ at: n.at, text: n.text })),
    isDemo: sorted.some((c) => c.demo === true) || doctorNotes.some((n) => n.demo === true),
  };
}

// ---------- Plain-text version, to share on WhatsApp (no printer in the village) ----------

const fmtShort = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
const fmtDayKey = (key: string) =>
  fromDayKey(key).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

/** The report as a short text message. Same facts as the printed page: counts and her words, no advice. */
export function reportText(report: Report, profile: Profile | null, patientEn: string): string {
  const lines: string[] = [];
  if (report.isDemo) lines.push("DEMO DATA");
  lines.push("*MANJU — caregiver report for the doctor*");
  if (profile) {
    lines.push(
      `Patient: ${patientEn} · Reported by: ${profile.caregiverName}` +
        (profile.hospitalName ? ` · Hospital: ${profile.hospitalName}` : ""),
    );
  }
  if (report.firstDay && report.lastDay) {
    lines.push(
      `Period: ${fmtDayKey(report.firstDay)} – ${fmtDayKey(report.lastDay)} (${report.rangeDays} days, check-ins on ${report.checkInDays})`,
    );
  }
  const reds = report.warnings.filter((w) => w.level === "red").length;
  const ambers = report.warnings.length - reds;
  lines.push("", "*Summary*", ...report.summary.map((l) => `• ${l}`), `• Warnings shown: ${reds} red (urgent), ${ambers} amber (call today)`);
  if (report.warnings.length > 0) {
    lines.push("", "*Warnings shown*");
    for (const w of report.warnings) {
      const tapped = w.callTappedAt.length > 0 ? " (Call hospital tapped)" : "";
      lines.push(`• ${fmtShort(w.at)} [${w.level === "red" ? "RED" : "AMBER"}]: ${w.reasons.join(", ")}${tapped}`);
    }
  }
  if (report.questions.length > 0) {
    lines.push("", "*Her questions for the doctor (her words)*");
    for (const q of report.questions) lines.push(`• ${fmtShort(q.at)}: “${q.text}”`);
  }
  if (report.doctorNotes.length > 0) {
    lines.push("", "*Doctor's instructions, recorded by the caregiver*");
    for (const n of report.doctorNotes) lines.push(`• ${fmtShort(n.at)}: “${n.text}”`);
  }
  const reasons = report.missedDoses.filter((m) => m.reason);
  if (reasons.length > 0) {
    lines.push("", "*Missed doses — her reasons*");
    for (const m of reasons) lines.push(`• ${fmtShort(m.at)}: “${m.reason}”`);
  }
  lines.push("", "_Caregiver-reported. Not a medical opinion._");
  return lines.join("\n");
}
