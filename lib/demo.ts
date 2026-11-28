// Demo profile and 21 days of demo data (CLAUDE.md section 11).
// "Try the demo" (setup) and "Load demo data" (Home) both wipe all entries and fill 21 days ending today.
//
// Each day is a sentence she might say. It goes through the real keyword parser and the real
// warning rules, so the demo data is exactly what the app would have saved.
//
// Imports use the ".ts" extension so the Node test runner can load this file directly.

import { parseKeywords } from "./parser/keywords.ts";
import { assess } from "./rules.ts";
import {
  clearPatientDied,
  replaceRecords,
  resetFinance,
  type CallLog,
  type CheckIn,
  type DoctorQuestion,
  type Profile,
  type WarningLog,
} from "./storage.ts";

export const DEMO_PROFILE: Profile = {
  caregiverName: "Sunita",
  patientTerm: "अम्मा",
  patientGender: "f",
  hospitalName: "Demo Cancer Hospital",
  hospitalPhone: "0000000000",
  isDemo: true,
};

export const DEMO_DAYS = 21;

// What she said on day 1 (20 days ago) … day 21 (today). {p} = what she calls the patient.
// Sentences reuse the spec's examples and keyword-table words.
const SAYINGS: string[] = [
  /*  1 */ "भूख नहीं है, कमजोरी है",
  /*  2 */ "आज कुछ नहीं खाया, रात में तीन बार उल्टी हुई, बहुत कमजोरी है",
  /*  3 */ "आज कुछ नहीं खाया, रात में तीन बार उल्टी हुई, बहुत कमजोरी है",
  /*  4 */ "आज कुछ नहीं खाया, रात में तीन बार उल्टी हुई, बहुत कमजोरी है",
  /*  5 */ "आज कुछ नहीं खाया, रात में तीन बार उल्टी हुई, बहुत कमजोरी है",
  /*  6 */ "बुखार है 101.2 डिग्री", // → fever warning, Call tapped
  /*  7 */ "कमजोरी है, खाना नहीं खाया",
  /*  8 */ "{p} ने सुबह की गोली नहीं ली, {p} ने मना कर दिया, जी मचला रहा था",
  /*  9 */ "आज गोली नहीं दी, भूल गई। भूख नहीं है",
  /* 10 */ "{p} ने सुबह की गोली नहीं ली, जी मचला रहा था",
  /* 11 */ "{p} ने सुबह की गोली नहीं ली, {p} ने मना कर दिया, जी मचला रहा था। भूख नहीं है",
  /* 12 */ "आज गोली नहीं दी, भूल गई",
  /* 13 */ "कमजोरी है, दर्द है, खाना नहीं खाया",
  /* 14 */ "{p} ने सुबह की गोली नहीं ली, जी मचला रहा था",
  /* 15 */ "कमजोरी है, दर्द है", // 15–21: gradual improvement
  /* 16 */ "कमजोरी है, दर्द है",
  /* 17 */ "कमजोरी है, नींद नहीं आई",
  /* 18 */ "कमजोरी है",
  /* 19 */ "थोड़ी कमजोरी है",
  /* 20 */ "थोड़ी कमजोरी है",
  /* 21 */ "थोड़ी कमजोरी है",
];

// Questions she asked MANJU and chose to save for the doctor (day, her words). Demo content only.
const QUESTIONS: [number, string][] = [
  [7, "क्या कीमो के दौरान {p} अंडा खा सकती हैं?"],
  [12, "{p} के बाल कब तक वापस आएंगे?"],
  [18, "अगली कीमो से पहले कौन सी जाँच करानी है?"],
];

/** Build the demo records (no storage). `now` is passed in so tests get fixed dates. */
export function buildDemoData(
  patientTerm: string,
  now: Date = new Date(),
): { checkIns: CheckIn[]; warnings: WarningLog[]; calls: CallLog[]; questions: DoctorQuestion[] } {
  const checkIns: CheckIn[] = [];
  const warnings: WarningLog[] = [];
  const calls: CallLog[] = [];

  SAYINGS.forEach((saying, i) => {
    const daysAgo = DEMO_DAYS - 1 - i;
    const at = new Date(now);
    at.setDate(at.getDate() - daysAgo);
    at.setHours(19, 30 + (i % 4) * 7, 0, 0); // evening check-in, minutes vary a little
    if (at > now) at.setTime(now.getTime()); // today's entry is never in the future

    const transcript = saying.replaceAll("{p}", patientTerm);
    const entry = parseKeywords(transcript, { patientTerm });
    const checkIn: CheckIn = { id: `demo-${i + 1}`, at: at.toISOString(), transcript, entry, demo: true };
    checkIns.push(checkIn);

    const { level, reasons } = assess(entry);
    const warningId = `demo-warning-${i + 1}`;
    if (level === "red") {
      // In the demo story she tapped Call one minute after the red screen appeared.
      const tapped = new Date(Math.min(at.getTime() + 60_000, now.getTime())).toISOString();
      warnings.push({ id: warningId, at: checkIn.at, checkInId: checkIn.id, reasons, callTappedAt: [tapped], level });
      calls.push({ at: tapped, from: "warning", warningId });
    } else if (level === "amber") {
      warnings.push({ id: warningId, at: checkIn.at, checkInId: checkIn.id, reasons, callTappedAt: [], level });
    }
  });

  const questions: DoctorQuestion[] = QUESTIONS.map(([day, text], i) => {
    const at = new Date(now);
    at.setDate(at.getDate() - (DEMO_DAYS - day));
    at.setHours(20, 5, 0, 0);
    if (at > now) at.setTime(now.getTime());
    return { id: `demo-q-${i + 1}`, at: at.toISOString(), text: text.replaceAll("{p}", patientTerm), demo: true };
  });

  return { checkIns, warnings, calls, questions };
}

/** Wipe all entries and save the 21 demo days. Also clears the death rule, so the demo always starts fresh. */
export function loadDemoData(patientTerm: string): void {
  clearPatientDied();
  resetFinance();
  replaceRecords(buildDemoData(patientTerm));
}
