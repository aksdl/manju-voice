"use client";

// Doctor report (CLAUDE.md section 10): one A4 page, English, printable.
// Summary counts first, then the day-by-day table, warnings, missed doses with her own words.
// No grades, scores, interpretation or advice.

import { useEffect, useState } from "react";
import Link from "next/link";
import { loadCheckIns, loadProfile, loadWarnings, type Profile } from "@/lib/storage";
import { buildReport, fromDayKey, REPORT_LABELS, type Report } from "@/lib/report";
import { hiUi } from "@/lib/strings/hi";
import { patientTermEn, ui } from "@/lib/strings/en";
import { stopSpeaking } from "@/lib/speech";

const fmtDay = (key: string) =>
  fromDayKey(key).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
const fmtDate = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
const fmtDateTime = (iso: string) => {
  const d = new Date(iso);
  return `${d.toLocaleDateString("en-GB", { day: "numeric", month: "short" })}, ${d.toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
  })}`;
};
const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

const th = "border border-gray-400 px-1.5 py-0.5 text-left font-semibold";
const td = "border border-gray-400 px-1.5 py-0.5";

export default function ReportPage() {
  const [data, setData] = useState<{ profile: Profile | null; report: Report } | null>(null);

  // localStorage only exists in the browser, so read it after the first render.
  useEffect(() => {
    stopSpeaking();
    setData({ profile: loadProfile(), report: buildReport(loadCheckIns(), loadWarnings()) });
  }, []);

  if (!data) return null;
  const { profile, report } = data;
  const patient = profile ? `${patientTermEn(profile.patientTerm)} (${profile.patientTerm})` : "—";

  return (
    <main lang="en" className="mx-auto max-w-3xl p-6 text-base print:max-w-none print:p-0">
      <div className="mb-6 flex flex-wrap gap-3 print:hidden">
        <button
          type="button"
          onClick={() => window.print()}
          className="min-h-16 rounded-xl bg-blue-800 px-6 text-xl font-bold text-white"
        >
          {ui.printButton}
        </button>
        <Link
          href="/"
          className="flex min-h-16 items-center rounded-xl border-2 border-gray-400 px-6 text-xl font-semibold"
        >
          <span lang="hi">{hiUi.back}</span>
          <span className="ml-2 text-base font-normal text-gray-600">({ui.back})</span>
        </Link>
      </div>

      {report.isDemo ? (
        <p className="mb-3 border-2 border-black py-1 text-center text-xl font-bold tracking-widest">DEMO DATA</p>
      ) : null}

      <header className="mb-3 border-b-2 border-black pb-2">
        <h1 className="text-2xl font-bold">MANJU — Caregiver report for the doctor</h1>
        <p>
          <b>Patient:</b> {patient}
          {profile ? (
            <>
              {" · "}
              <b>Reported by:</b> {profile.caregiverName}
              {profile.hospitalName ? (
                <>
                  {" · "}
                  <b>Hospital:</b> {profile.hospitalName}
                </>
              ) : null}
            </>
          ) : null}
        </p>
        {report.firstDay && report.lastDay ? (
          <p>
            <b>Period:</b> {fmtDate(fromDayKey(report.firstDay))} – {fmtDate(fromDayKey(report.lastDay))} (
            {report.rangeDays} day{report.rangeDays === 1 ? "" : "s"}, check-ins on {report.checkInDays})
            {" · "}
            <b>Printed:</b> {fmtDate(new Date())}
          </p>
        ) : null}
      </header>

      {report.rows.length === 0 ? (
        <p className="my-8 text-xl">No check-ins saved yet.</p>
      ) : (
        <>
          <section className="mb-3 border-2 border-black p-2">
            <h2 className="font-bold">Summary (days with the symptom, out of days with a check-in)</h2>
            <ul className="mt-1 grid grid-cols-1 gap-x-6 sm:grid-cols-2 print:grid-cols-2">
              {report.summary.map((line) => (
                <li key={line}>{line}</li>
              ))}
              <li>Warnings shown: {report.warnings.length}</li>
            </ul>
          </section>

          <section className="mb-3">
            <h2 className="font-bold">Day by day</h2>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="bg-gray-100 print:bg-white">
                    <th className={th}>Date</th>
                    {report.columns.map((c) => (
                      <th key={c} className={th}>
                        {c === "fever" ? "Fever (°F)" : REPORT_LABELS[c]}
                      </th>
                    ))}
                    <th className={th}>Missed dose</th>
                  </tr>
                </thead>
                <tbody>
                  {report.rows.map((r) => (
                    <tr key={r.day}>
                      <td className={`${td} whitespace-nowrap`}>{fmtDay(r.day)}</td>
                      {r.checkedIn ? (
                        <>
                          {report.columns.map((c) => {
                            const s = r.symptoms[c];
                            const text = !s
                              ? ""
                              : c === "fever"
                                ? (r.maxTempF ?? "✓")
                                : s.count !== null
                                  ? `${s.count}×`
                                  : "✓";
                            return (
                              <td key={c} className={`${td} text-center`}>
                                {text}
                              </td>
                            );
                          })}
                          <td className={`${td} text-center`}>
                            {r.missedDoses > 0 ? (r.missedDoses > 1 ? `${r.missedDoses}×` : "✓") : ""}
                          </td>
                        </>
                      ) : (
                        <td className={`${td} text-gray-600`} colSpan={report.columns.length + 1}>
                          No check-in
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="mb-3">
            <h2 className="font-bold">Warnings shown</h2>
            {report.warnings.length === 0 ? (
              <p>None.</p>
            ) : (
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="bg-gray-100 print:bg-white">
                    <th className={th}>Shown</th>
                    <th className={th}>Reason</th>
                    <th className={th}>Call hospital tapped</th>
                  </tr>
                </thead>
                <tbody>
                  {report.warnings.map((w) => (
                    <tr key={w.at}>
                      <td className={`${td} whitespace-nowrap`}>{fmtDateTime(w.at)}</td>
                      <td className={td}>{w.reasons.join(", ")}</td>
                      <td className={td}>
                        {w.callTappedAt.length > 0 ? `Yes, ${w.callTappedAt.map(fmtTime).join(", ")}` : "No"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>

          <section className="mb-3">
            <h2 className="font-bold">Missed doses — reasons in the caregiver&apos;s own words</h2>
            {report.missedDoses.length === 0 ? (
              <p>None reported.</p>
            ) : (
              <table className="w-full border-collapse text-sm">
                <tbody>
                  {report.missedDoses.map((m, i) => (
                    <tr key={`${m.at}-${i}`}>
                      <td className={`${td} w-40 whitespace-nowrap`}>{fmtDateTime(m.at)}</td>
                      <td className={td}>
                        {m.reason ? <span lang="hi">“{m.reason}”</span> : <i>No reason given</i>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </>
      )}

      <footer className="mt-4 border-t border-black pt-1 text-center font-semibold">
        Caregiver-reported. Not a medical opinion.
      </footer>
    </main>
  );
}
