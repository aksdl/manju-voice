// localStorage helpers. Every read and write is wrapped in try/catch:
// private mode, full storage or bad JSON must never crash the app.

import type { Gender } from "./strings/hi";
import type { ParsedEntry } from "./parser/types";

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

/** Today's date as YYYY-MM-DD in the phone's local time zone. */
export function todayKey(): string {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

/** True the first time it is called on a given day; records that the daily question was asked. */
export function takeDailyQuestionDue(): boolean {
  const today = todayKey();
  if (read<string>(KEYS.lastDailyQuestion, "") === today) return false;
  write(KEYS.lastDailyQuestion, today);
  return true;
}

// ---------- Check-ins (saved only after she confirms the readback) ----------

export type CheckIn = {
  id: string;
  at: string; // ISO date and time it was saved
  transcript: string; // what she said, as recognised
  entry: ParsedEntry;
};

export function loadCheckIns(): CheckIn[] {
  const list = read<unknown>(KEYS.checkIns, []);
  return Array.isArray(list) ? (list as CheckIn[]) : [];
}

export function addCheckIn(transcript: string, entry: ParsedEntry): CheckIn {
  const checkIn: CheckIn = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    at: new Date().toISOString(),
    transcript,
    entry,
  };
  write(KEYS.checkIns, [...loadCheckIns(), checkIn]);
  return checkIn;
}
