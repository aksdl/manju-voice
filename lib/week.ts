// The last 7 days at a glance (Home): checked in, amber, red, or nothing.
//
// Imports use the ".ts" extension so the Node test runner can load this file directly.

import { dayKey, type CheckIn, type WarningLog } from "./storage.ts";

export type DayStatus = "red" | "amber" | "done" | "none";
export type WeekDay = { key: string; date: Date; status: DayStatus; today: boolean };

export function lastDays(checkIns: CheckIn[], warnings: WarningLog[], now: Date = new Date(), n = 7): WeekDay[] {
  const checked = new Set(checkIns.map((c) => dayKey(new Date(c.at))));
  const level = new Map<string, "red" | "amber">();
  for (const w of warnings) {
    const k = dayKey(new Date(w.at));
    const lv = w.level ?? "red";
    if (level.get(k) !== "red") level.set(k, lv);
  }
  const today = dayKey(now);
  const out: WeekDay[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(now);
    d.setHours(12, 0, 0, 0);
    d.setDate(d.getDate() - i);
    const key = dayKey(d);
    out.push({ key, date: d, status: level.get(key) ?? (checked.has(key) ? "done" : "none"), today: key === today });
  }
  return out;
}
