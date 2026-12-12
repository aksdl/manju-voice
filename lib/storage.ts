// localStorage helpers. Every read and write is wrapped in try/catch:
// private mode, full storage or bad JSON must never crash the app.

import type { Gender } from "./strings/hi";
import type { ParsedEntry } from "./parser/types";
import type { WarningReason } from "./rules";

export type Profile = {
  caregiverName: string;
  patientTerm: string; // what she calls the patient, in Devanagari (used in speech)
  patientGender: Gender;
  hospitalName: string;
  hospitalPhone: string;
  isDemo: boolean;
};

export type Settings = {
  englishHints: boolean;
};

const KEYS = {
  profile: "manju.profile",
  settings: "manju.settings",
  thermometerTipDone: "manju.thermometerTipDone",
  lastDailyQuestion: "manju.lastDailyQuestion",
  checkIns: "manju.checkIns",
  warnings: "manju.warnings",
  calls: "manju.calls",
  patientDied: "manju.patientDied",
  questions: "manju.questions",
  doctorNotes: "manju.doctorNotes",
  nextVisit: "manju.nextVisit",
  prescriptions: "manju.prescriptions",
  finance: "manju.finance",
  financeOfferClosed: "manju.financeOfferClosed",
  carerCheckAt: "manju.carerCheckAt",
  guideDone: "manju.guideDone",
} as const;

function read<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage unavailable or full — keep going; the screen still works for this session.
  }
}

export function loadProfile(): Profile | null {
  const p = read<Partial<Profile> | null>(KEYS.profile, null);
  if (!p || typeof p.caregiverName !== "string" || typeof p.patientTerm !== "string") return null;
  return {
    caregiverName: p.caregiverName,
    patientTerm: p.patientTerm,
    patientGender: p.patientGender === "m" ? "m" : "f",
    hospitalName: typeof p.hospitalName === "string" ? p.hospitalName : "",
    hospitalPhone: typeof p.hospitalPhone === "string" ? p.hospitalPhone : "",
    isDemo: p.isDemo === true,
  };
}

export function saveProfile(profile: Profile): void {
  write(KEYS.profile, profile);
}

export function loadSettings(): Settings {
  const s = read<Partial<Settings>>(KEYS.settings, {});
  return { englishHints: s.englishHints === true };
}

export function saveSettings(settings: Settings): void {
  write(KEYS.settings, settings);
}

export function isThermometerTipDone(): boolean {
  return read<boolean>(KEYS.thermometerTipDone, false) === true;
}

export function markThermometerTipDone(): void {
  write(KEYS.thermometerTipDone, true);
}

/** A date as YYYY-MM-DD in the phone's local time zone. */
export function dayKey(d: Date): string {
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

/** Today's date as YYYY-MM-DD in the phone's local time zone. */
export function todayKey(): string {
  return dayKey(new Date());
}

/** True the first time it is called on a given day; records that the daily question was asked. */
export function takeDailyQuestionDue(): boolean {
  const today = todayKey();
  if (read<string>(KEYS.lastDailyQuestion, "") === today) return false;
  write(KEYS.lastDailyQuestion, today);
  return true;
}

// ---------- Check-ins (saved only after she confirms the readback) ----------

const newId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

export type CheckIn = {
  id: string;
  at: string; // ISO date and time it was saved
  transcript: string; // what she said, as recognised
  entry: ParsedEntry;
  demo?: boolean; // made by "Try the demo" / "Load demo data"; the report then says DEMO DATA
};

export function loadCheckIns(): CheckIn[] {
  const list = read<unknown>(KEYS.checkIns, []);
  return Array.isArray(list) ? (list as CheckIn[]) : [];
}

export function addCheckIn(transcript: string, entry: ParsedEntry): CheckIn {
  const checkIn: CheckIn = {
    id: newId(),
    at: new Date().toISOString(),
    transcript,
    entry,
  };
  write(KEYS.checkIns, [...loadCheckIns(), checkIn]);
  return checkIn;
}

// ---------- Warnings and Call-button taps (section 8: log every one, with time) ----------

export type WarningLog = {
  id: string;
  at: string; // when the red screen was shown
  checkInId: string;
  reasons: WarningReason[];
  callTappedAt: string[]; // every tap of the Call button on this red screen
  level?: "red" | "amber"; // missing in older records = red
};

export type CallLog = {
  at: string;
  from: "home" | "warning";
  warningId: string | null;
};

export function loadWarnings(): WarningLog[] {
  const list = read<unknown>(KEYS.warnings, []);
  return Array.isArray(list) ? (list as WarningLog[]) : [];
}

export function logWarning(checkInId: string, reasons: WarningReason[], level: "red" | "amber" = "red"): WarningLog {
  const log: WarningLog = { id: newId(), at: new Date().toISOString(), checkInId, reasons, callTappedAt: [], level };
  write(KEYS.warnings, [...loadWarnings(), log]);
  return log;
}

export function loadCalls(): CallLog[] {
  const list = read<unknown>(KEYS.calls, []);
  return Array.isArray(list) ? (list as CallLog[]) : [];
}

export function logCallTap(from: CallLog["from"], warningId: string | null = null): void {
  const at = new Date().toISOString();
  write(KEYS.calls, [...loadCalls(), { at, from, warningId }]);
  if (warningId) {
    write(
      KEYS.warnings,
      loadWarnings().map((w) => (w.id === warningId ? { ...w, callTappedAt: [...(w.callTappedAt ?? []), at] } : w)),
    );
  }
}

/** Wipe all check-ins, warnings, Call taps and questions and put these in their place (demo data). */
export function replaceRecords(records: {
  checkIns: CheckIn[];
  warnings: WarningLog[];
  calls: CallLog[];
  questions?: DoctorQuestion[];
  doctorNotes?: DoctorNote[];
}): void {
  write(KEYS.checkIns, records.checkIns);
  write(KEYS.warnings, records.warnings);
  write(KEYS.calls, records.calls);
  write(KEYS.questions, records.questions ?? []);
  write(KEYS.doctorNotes, records.doctorNotes ?? []);
}

// ---------- Her questions for the doctor ----------
// MANJU never answers a medical question. It offers to write it down (saved only after she says हाँ),
// and the doctor report lists the questions in her own words, so nothing is forgotten at the visit.

export type DoctorQuestion = {
  id: string;
  at: string; // when she asked
  text: string; // her words, as recognised
  demo?: boolean;
};

export function loadQuestions(): DoctorQuestion[] {
  const list = read<unknown>(KEYS.questions, []);
  return Array.isArray(list) ? (list as DoctorQuestion[]) : [];
}

export function addQuestion(text: string): DoctorQuestion {
  const q: DoctorQuestion = { id: newId(), at: new Date().toISOString(), text };
  write(KEYS.questions, [...loadQuestions(), q]);
  return q;
}

/** After the doctor visit: the questions were asked. */
export function clearQuestions(): void {
  write(KEYS.questions, []);
}

// ---------- The doctor's own spoken instructions, recorded at the hospital ----------
// The caregiver records what the doctor says ("if there is swelling or fever, come at once").
// MANJU only stores and replays it in her language and prints it on the report. It never
// interprets it, decides anything from it, or names a medicine. Saved only after she confirms.

export type DoctorNote = {
  id: string;
  at: string; // when it was recorded
  text: string; // the doctor's words, as recognised
  demo?: boolean;
};

export function loadDoctorNotes(): DoctorNote[] {
  const list = read<unknown>(KEYS.doctorNotes, []);
  return Array.isArray(list) ? (list as DoctorNote[]) : [];
}

export function addDoctorNote(text: string): DoctorNote {
  const note: DoctorNote = { id: newId(), at: new Date().toISOString(), text };
  write(KEYS.doctorNotes, [...loadDoctorNotes(), note]);
  return note;
}

export function clearDoctorNotes(): void {
  write(KEYS.doctorNotes, []);
}

// ---------- Next hospital visit (a date she must not miss: follow-up, stent/IUD removal, next chemo) ----------
// Generic across conditions. MANJU just remembers the date and reminds her in her language; it decides nothing.

export type NextVisit = {
  date: string; // YYYY-MM-DD (local) of the visit
  setAt: string; // ISO time it was saved
};

export function loadNextVisit(): NextVisit | null {
  const v = read<NextVisit | null>(KEYS.nextVisit, null);
  return v && typeof v === "object" && typeof v.date === "string" ? v : null;
}

export function saveNextVisit(date: string): void {
  write(KEYS.nextVisit, { date, setAt: new Date().toISOString() });
}

export function clearNextVisit(): void {
  write(KEYS.nextVisit, null);
}

// ---------- Prescription / pharmacy-bill photos: "the paper that never gets lost" ----------
// MANJU only keeps the picture on this phone. It never reads it (no OCR): a misread medicine
// name would be a safety risk. Photos stay off the QR/doctor link (too big for a QR).

export type Prescription = {
  id: string;
  at: string; // when the photo was added
  image: string; // compressed JPEG data URL
};

const MAX_PRESCRIPTIONS = 6; // localStorage is small; keep the newest few

export function loadPrescriptions(): Prescription[] {
  const list = read<unknown>(KEYS.prescriptions, []);
  return Array.isArray(list) ? (list as Prescription[]).filter((p) => p && typeof p.image === "string") : [];
}

/** Save a photo. False if the phone's storage is full (nothing is lost; she is told). */
export function addPrescription(image: string): boolean {
  const p: Prescription = { id: newId(), at: new Date().toISOString(), image };
  const next = [...loadPrescriptions(), p].slice(-MAX_PRESCRIPTIONS);
  write(KEYS.prescriptions, next);
  return loadPrescriptions().some((x) => x.id === p.id);
}

export function removePrescription(id: string): void {
  write(
    KEYS.prescriptions,
    loadPrescriptions().filter((p) => p.id !== id),
  );
}

// ---------- Death rule (section 9): stop all prompts and daily questions ----------

export function isPatientDied(): boolean {
  return read<unknown>(KEYS.patientDied, null) !== null;
}

export function markPatientDied(transcript: string): void {
  write(KEYS.patientDied, { at: new Date().toISOString(), transcript });
}

export function clearPatientDied(): void {
  try {
    window.localStorage.removeItem(KEYS.patientDied);
  } catch {
    // ignore
  }
}

/**
 * Demo only ("↩ Start over"): forget the demo family and everything saved, so the app opens on the
 * language menu again. Keeps only how the laptop shows it (phone frame) and the translation cache.
 */
export function clearAllForStartOver(): void {
  try {
    const keep = new Set(["manju.view", "manju.translations"]);
    const ls = window.localStorage;
    const all = Array.from({ length: ls.length }, (_, i) => ls.key(i)).filter((k): k is string => !!k);
    for (const k of all) if (k.startsWith("manju.") && !keep.has(k)) ls.removeItem(k);
  } catch {
    // storage unavailable: nothing saved to clear
  }
}

// ---------- Help with costs (her answers stay on this phone only) ----------

export type FinanceRecord = { at: string; answers: Record<string, "yes" | "no" | "unknown"> };

export function loadFinance(): FinanceRecord | null {
  const r = read<FinanceRecord | null>(KEYS.finance, null);
  return r && typeof r === "object" && r.answers ? r : null;
}

export function saveFinance(answers: FinanceRecord["answers"]): void {
  write(KEYS.finance, { at: new Date().toISOString(), answers });
}

export function clearFinance(): void {
  write(KEYS.finance, null);
}

/**
 * From her third day with MANJU, Home offers "help with costs" once (the team's Round-1 "day 3" idea),
 * until she opens it or taps "बाद में".
 */
export function isFinanceOfferDue(now: Date = new Date()): boolean {
  if (read<boolean>(KEYS.financeOfferClosed, false) || loadFinance()) return false;
  const first = loadCheckIns().reduce<string | null>((m, c) => (m === null || c.at < m ? c.at : m), null);
  if (!first) return false;
  const days = (now.getTime() - new Date(first).getTime()) / 86_400_000;
  return days >= 2;
}

export function closeFinanceOffer(): void {
  write(KEYS.financeOfferClosed, true);
}

/** Demo data: start the "help with costs" part fresh too. */
export function resetFinance(): void {
  write(KEYS.finance, null);
  write(KEYS.financeOfferClosed, false);
  write(KEYS.carerCheckAt, null); // demo: the weekly "how are you?" shows again too
  write(KEYS.guideDone, false); // demo: the spoken Home guide plays again too
}

// ---------- "How are you?" for the caregiver (private: never on the doctor report) ----------

const WEEK_MS = 7 * 86_400_000;

/** Once a week, from her third day with MANJU. */
export function isCarerCheckDue(now: Date = new Date()): boolean {
  const last = read<string | null>(KEYS.carerCheckAt, null);
  if (last && now.getTime() - new Date(last).getTime() < WEEK_MS) return false;
  const first = loadCheckIns().reduce<string | null>((m, c) => (m === null || c.at < m ? c.at : m), null);
  return !!first && (now.getTime() - new Date(first).getTime()) / 86_400_000 >= 2;
}

/** Asked (answered or put off): ask again in a week. Only the date is kept, not her answer. */
export function markCarerCheckDone(): void {
  write(KEYS.carerCheckAt, new Date().toISOString());
}

// ---------- Spoken Home guide: once after setup ----------

export function isGuideDone(): boolean {
  return read<boolean>(KEYS.guideDone, false) === true;
}

export function markGuideDone(): void {
  write(KEYS.guideDone, true);
}
