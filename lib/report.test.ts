// Demo data + report summary tests. Run: npm test

import { test } from "node:test";
import assert from "node:assert/strict";
import { buildDemoData, DEMO_DAYS } from "./demo.ts";
import { buildReport, reportText } from "./report.ts";
import { dayKey, type DoctorNote } from "./storage.ts";

const NOW = new Date(2026, 10, 28, 21, 0); // 28 Nov 2026, 9 pm local time
const demo = buildDemoData("अम्मा", NOW);
const report = buildReport(demo.checkIns, demo.warnings);

test("demo: 21 days ending today, every day has an entry, all marked demo", () => {
  assert.equal(report.rangeDays, DEMO_DAYS);
  assert.equal(report.checkInDays, DEMO_DAYS);
  assert.equal(report.lastDay, "2026-11-28");
  assert.equal(report.firstDay, "2026-11-08");
  assert.ok(report.rows.every((r) => r.checkedIn));
  assert.ok(demo.checkIns.every((c) => c.demo === true && !c.entry.unclear));
  assert.equal(report.isDemo, true);
});

test("a low reading (95.5) is shown as low temperature, never as a fever day", () => {
  const base = demo.checkIns[demo.checkIns.length - 1];
  const low = { ...base, entry: { ...base.entry, symptoms: [], temperatureF: 95.5, medicines: [], noProblem: false } };
  const r = buildReport([low], [{ ...demo.warnings[0], level: "red" as const, reasons: [{ kind: "lowTemp" as const, temperatureF: 95.5 }] }]);
  assert.ok(r.summary.includes("Low temperature (below 96.8°F): 1 of 1 day, lowest 95.5°F"));
  assert.ok(!r.summary.some((l) => l.startsWith("Fever")));
  assert.equal(r.rows[0].maxTempF, null);
  assert.ok(reportText(r, null, "Mother").includes("Low temperature 95.5°F"));
});

test("demo: days 2–5 vomiting 3 times and poor eating", () => {
  for (const row of report.rows.slice(1, 5)) {
    assert.deepEqual(row.symptoms.vomiting, { count: 3 });
    assert.ok(row.symptoms.eating);
  }
});

test("demo: day 6 fever 101.2 → one red warning, Call tapped; vomiting 3x on days 2–5 → amber", () => {
  assert.equal(report.rows[5].maxTempF, 101.2);
  const red = demo.warnings.filter((w) => w.level === "red");
  const amber = demo.warnings.filter((w) => w.level === "amber");
  assert.equal(red.length, 1);
  assert.deepEqual(red[0].reasons, [{ kind: "fever", temperatureF: 101.2 }]);
  assert.equal(red[0].callTappedAt.length, 1);
  assert.equal(amber.length, 4); // UKONS grade 2: 3–5 episodes in 24 hours → call today
  assert.ok(amber.every((w) => w.reasons.some((r) => r.kind === "count" && r.name === "vomiting" && r.count === 3)));
  assert.equal(demo.calls.length, 1);
});

test("demo: missed doses only on days 8–14, with her reasons", () => {
  const days = report.rows.map((r, i) => (r.missedDoses > 0 ? i + 1 : null)).filter((d) => d !== null);
  assert.deepEqual(days, [8, 9, 10, 11, 12, 14]);
  assert.deepEqual(
    report.missedDoses.map((m) => m.reason),
    [
      "अम्मा ने मना कर दिया, जी मचला रहा था",
      "भूल गई",
      "जी मचला रहा था",
      "अम्मा ने मना कर दिया, जी मचला रहा था",
      "भूल गई",
      "जी मचला रहा था",
    ],
  );
});

test("demo: uses what she calls the patient", () => {
  const papa = buildDemoData("पापा", NOW);
  assert.ok(papa.checkIns.some((c) => c.transcript.includes("पापा ने मना कर दिया")));
  assert.ok(papa.checkIns.every((c) => !c.transcript.includes("{p}")));
});

test("demo: today's entry is never in the future", () => {
  const morning = new Date(2026, 10, 28, 7, 15);
  const last = buildDemoData("अम्मा", morning).checkIns.at(-1)!;
  assert.ok(new Date(last.at) <= morning);
  assert.equal(dayKey(new Date(last.at)), "2026-11-28");
});

test("report summary: counts only, as in the spec", () => {
  assert.deepEqual(report.summary, [
    "Vomiting: 4 of 21 days, up to 3 times a day",
    "Poor eating: 9 of 21 days",
    "Fever: 1 of 21 days, highest 101.2°F",
    "Weakness: 14 of 21 days",
    "Pain: 3 of 21 days",
    "Poor sleep: 1 of 21 days",
    "Missed doses: 6",
  ]);
});

test("report: warnings list says the level and whether Call was tapped", () => {
  const red = report.warnings.filter((w) => w.level === "red");
  assert.equal(red.length, 1);
  assert.deepEqual(red[0].reasons, ["Fever 101.2°F"]);
  assert.equal(red[0].callTappedAt.length, 1);
  assert.equal(report.warnings.filter((w) => w.level === "amber").length, 4);
});

test("report: a day without a check-in shows as a gap and is not counted", () => {
  const withGap = demo.checkIns.filter((c) => c.id !== "demo-10");
  const r = buildReport(withGap, []);
  assert.equal(r.rangeDays, 21);
  assert.equal(r.checkInDays, 20);
  assert.equal(r.rows[9].checkedIn, false);
  assert.equal(r.summary[0], "Vomiting: 4 of 20 days, up to 3 times a day");
});

test("report: empty when there are no check-ins", () => {
  const r = buildReport([], []);
  assert.equal(r.rows.length, 0);
  assert.deepEqual(r.summary, []);
  assert.equal(r.isDemo, false);
});

test("doctor's recorded instructions: kept in order, in her words, on the report and in the text", () => {
  const notes: DoctorNote[] = [
    { id: "n2", at: "2026-11-27T10:00:00.000Z", text: "अगली जाँच सोमवार को" },
    { id: "n1", at: "2026-11-20T10:00:00.000Z", text: "सूजन या तेज़ बुखार हो तो तुरंत आइए" },
  ];
  const r = buildReport(demo.checkIns, demo.warnings, [], notes);
  // Sorted oldest first, exact words preserved (MANJU never rewrites the doctor).
  assert.deepEqual(
    r.doctorNotes.map((n) => n.text),
    ["सूजन या तेज़ बुखार हो तो तुरंत आइए", "अगली जाँच सोमवार को"],
  );
  const text = reportText(r, null, "Mother");
  assert.ok(text.includes("Doctor's instructions, recorded by the caregiver"));
  assert.ok(text.includes("सूजन या तेज़ बुखार हो तो तुरंत आइए"));
});

test("a demo doctor note marks the whole report as demo", () => {
  const r = buildReport([], [], [], [{ id: "n", at: "2026-11-20T10:00:00.000Z", text: "x", demo: true }]);
  assert.equal(r.isDemo, true);
});

test("spoken report for her (briefing): counts in Hindi, her questions, then 'show the doctor'", async () => {
  const { briefingLines } = await import("./briefing.ts");
  const lines = briefingLines(buildReport(demo.checkIns, demo.warnings, demo.questions)).map((l) => l.hi);
  assert.equal(lines[0], "पिछले 21 दिनों में:");
  assert.ok(lines.includes("उल्टी: 4 दिन, एक दिन में 3 बार तक।"));
  assert.ok(lines.includes("बुखार: 1 दिन, सबसे ज़्यादा 101.2 डिग्री।"));
  assert.ok(lines.includes("गोली नहीं ली: 6 बार।"));
  assert.ok(lines.includes("लाल चेतावनी: 1 बार।"));
  assert.ok(lines.includes("डॉक्टर के लिए आपके 3 सवाल लिखे हैं।"));
  assert.equal(lines[lines.length - 1], "यह रिपोर्ट डॉक्टर को दिखाइए।");
});
