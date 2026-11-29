"use client";

// Doctor report (CLAUDE.md section 10): one A4 page, English, printable.
// Summary counts first, her questions for the doctor, a day-by-day grid (standard symptom names),
// warnings, missed doses with her own words. No grades, scores, interpretation or advice.
// Share on WhatsApp: the same facts as text (a village has WhatsApp, not a printer).

import { useEffect, useState } from "react";
import Link from "next/link";
import { clearQuestions, dayKey, loadCheckIns, loadProfile, loadQuestions, loadWarnings, type Profile } from "@/lib/storage";
import { buildReport, fromDayKey, REPORT_LABELS, REPORT_TERMS, reportText, type DayRow, type Report } from "@/lib/report";
import { hiUi } from "@/lib/strings/hi";
import { patientTermEn, ui } from "@/lib/strings/en";
import { speak, stopSpeaking } from "@/lib/speech";
import { briefingLines } from "@/lib/briefing";
import { hi as hiStr } from "@/lib/strings/hi";
import { enHints } from "@/lib/strings/en";
import HindiLine, { InlineLine } from "../HindiLine";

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
const GRID_DAYS = 31; // the grid shows at most the last 31 days (fits one A4 page)

export default function ReportPage() {
  const [data, setData] = useState<{ profile: Profile | null; report: Report } | null>(null);
  const [shareNote, setShareNote] = useState<string | null>(null);
  const [briefing, setBriefing] = useState(false); // spoken summary shown + playing

  const load = () =>
    setData({ profile: loadProfile(), report: buildReport(loadCheckIns(), loadWarnings(), loadQuestions()) });

  // localStorage only exists in the browser, so read it after the first render.
  useEffect(() => {
    stopSpeaking();
    load();
  }, []);

  if (!data) return null;
  const { profile, report } = data;
  const patient = profile ? `${patientTermEn(profile.patientTerm)} (${profile.patientTerm})` : "—";

  const share = async () => {
    const text = reportText(report, profile, patient);
    // Phones: the share sheet (WhatsApp is one tap away). Elsewhere: WhatsApp directly (app or WhatsApp Web).
    const nav = navigator as Navigator & { share?: (d: { title?: string; text?: string }) => Promise<void> };
    if (nav.share && /Android|iPhone|iPad/i.test(navigator.userAgent)) {
      try {
        await nav.share({ title: "MANJU report", text });
        return;
      } catch (e) {
        if (e instanceof Error && e.name === "AbortError") return; // she closed the share sheet
      }
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(reportText(report, profile, patient));
      setShareNote("Copied. Paste it into WhatsApp or SMS.");
    } catch {
      setShareNote("Could not copy on this browser.");
    }
  };

  const visitDone = () => {
    if (!window.confirm("Doctor visit done? This clears her questions from the report.")) return;
    clearQuestions();
    load();
  };

  const gridRows = report.rows.slice(-GRID_DAYS);

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-100 to-paper pb-10 print:min-h-0 print:bg-white print:bg-none print:pb-0">
      {/* Screen only: back, listen (for her), and share / print / copy (for the family). */}
      <div className="mx-auto flex max-w-3xl flex-col gap-3 px-4 pt-4 print:hidden">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="press flex min-h-12 shrink-0 items-center gap-2 whitespace-nowrap rounded-full bg-white px-4 text-lg font-bold shadow-sm ring-1 ring-black/10"
          >
            <span aria-hidden="true">←</span>
            <InlineLine hi={hiUi.back} en={ui.back} />
          </Link>
          <p className="ml-auto flex min-w-0 items-center gap-2 text-base font-bold text-brand">
            <span aria-hidden="true">📋</span>
            <span className="truncate">
              <InlineLine hi={hiUi.reportButton} en={ui.reportButton} />
            </span>
          </p>
        </div>

        {/* For her: the report read aloud in her language before the visit (the page itself is English). */}
        {briefingLines(report).length > 0 ? (
          <section>
            <button
              type="button"
              onClick={() => {
                setBriefing(true);
                speak(briefingLines(report));
              }}
              className="press flex min-h-20 w-full items-center justify-center gap-3 rounded-3xl bg-gradient-to-br from-blue-700 to-blue-950 px-6 text-[23px] font-bold text-white shadow-[0_16px_32px_-16px_rgba(30,58,138,0.9)]"
            >
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white/15" aria-hidden="true">
                🔊
              </span>
              <HindiLine hi={hiStr.listenReport} en={enHints.listenReport} hints={false} />
            </button>
            {briefing ? (
              <div className="rise mt-3 flex flex-col gap-1.5 rounded-3xl bg-white p-4 text-[20px] shadow-sm ring-1 ring-blue-900/15">
                {briefingLines(report).map((l) => (
                  <HindiLine key={l.hi} hi={l.hi} en={l.en} hints={false} />
                ))}
              </div>
            ) : null}
          </section>
        ) : null}

        <div className="grid grid-cols-3 gap-2" lang="en">
          <button
            type="button"
            onClick={share}
            className="press flex min-h-20 flex-col items-center justify-center gap-1 rounded-2xl bg-green-700 px-2 text-center text-sm font-bold leading-tight text-white"
          >
            <WhatsAppIcon /> {ui.shareWhatsApp}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="press flex min-h-20 flex-col items-center justify-center gap-1 rounded-2xl bg-white px-2 text-center text-sm font-bold leading-tight text-ink ring-1 ring-black/10"
          >
            <span className="text-2xl" aria-hidden="true">
              🖨️
            </span>
            {ui.printButton}
          </button>
          <button
            type="button"
            onClick={copy}
            className="press flex min-h-20 flex-col items-center justify-center gap-1 rounded-2xl bg-white px-2 text-center text-sm font-bold leading-tight text-ink ring-1 ring-black/10"
          >
            <span className="text-2xl" aria-hidden="true">
              📄
            </span>
            {ui.copyText}
          </button>
        </div>
        {shareNote ? (
          <p className="text-center text-base text-gray-700" role="status">
            {shareNote}
          </p>
        ) : null}
      </div>

    <main
      lang="en"
      className="mx-auto mt-4 max-w-3xl rounded-3xl bg-white p-5 text-base shadow-[0_24px_60px_-30px_rgba(15,23,42,0.45)] ring-1 ring-black/5 [print-color-adjust:exact] sm:p-8 print:mt-0 print:max-w-none print:rounded-none print:p-0 print:shadow-none print:ring-0"
    >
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

      {report.rows.length === 0 && report.questions.length === 0 ? (
        <p className="my-8 text-xl">No check-ins saved yet.</p>
      ) : (
        <>
          {report.rows.length > 0 ? (
            <section className="mb-3 border-2 border-black p-2">
              <h2 className="font-bold">Summary (days with the symptom, out of days with a check-in)</h2>
              <ul className="mt-1 grid grid-cols-1 gap-x-6 sm:grid-cols-2 print:grid-cols-2">
                {report.summary.map((line) => {
                  const i = line.indexOf(":");
                  return (
                    <li key={line}>
                      {i > 0 ? (
                        <>
                          <b>{line.slice(0, i)}</b>
                          {line.slice(i)}
                        </>
                      ) : (
                        line
                      )}
                    </li>
                  );
                })}
                <li>
                  Warnings shown: {report.warnings.filter((w) => w.level === "red").length} red (urgent),{" "}
                  {report.warnings.filter((w) => w.level === "amber").length} amber (call today)
                </li>
              </ul>
            </section>
          ) : null}

          <section className="mb-3 border-2 border-blue-900 p-2 print:border-black">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-bold">Her questions for you — in her own words</h2>
              {report.questions.length > 0 ? (
                <button
                  type="button"
                  onClick={visitDone}
                  className="min-h-10 rounded-lg border-2 border-gray-400 px-3 text-sm print:hidden"
                >
                  {ui.visitDone}
                </button>
              ) : null}
            </div>
            {report.questions.length === 0 ? (
              <p className="text-gray-700">None saved.</p>
            ) : (
              <ol className="mt-1 list-decimal pl-6">
                {report.questions.map((q) => (
                  <li key={q.at + q.text}>
                    <span lang="hi">“{q.text}”</span>{" "}
                    <span className="text-sm text-gray-600">({fmtDateTime(q.at)})</span>
                  </li>
                ))}
              </ol>
            )}
          </section>

          {gridRows.length > 0 ? <DayGrid report={report} rows={gridRows} /> : null}

          <section className="mb-3">
            <h2 className="font-bold">Warnings shown</h2>
            {report.warnings.length === 0 ? (
              <p>None.</p>
            ) : (
              <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="bg-gray-100 print:bg-white">
                    <th className={th}>Shown</th>
                    <th className={th}>Level</th>
                    <th className={th}>Reason</th>
                    <th className={th}>Call hospital tapped</th>
                  </tr>
                </thead>
                <tbody>
                  {report.warnings.map((w) => (
                    <tr key={w.at}>
                      <td className={`${td} whitespace-nowrap`}>{fmtDateTime(w.at)}</td>
                      <td className={`${td} whitespace-nowrap font-semibold`}>{w.level === "red" ? "Red (urgent)" : "Amber (call today)"}</td>
                      <td className={td}>{w.reasons.join(", ")}</td>
                      <td className={td}>
                        {w.callTappedAt.length > 0 ? `Yes, ${w.callTappedAt.map(fmtTime).join(", ")}` : "No"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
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

      <footer className="mt-4 border-t border-black pt-1 text-center">
        <p className="font-semibold">Caregiver-reported. Not a medical opinion.</p>
        <p className="text-xs text-gray-700">
          Symptom names: NCI CTCAE / PRO-CTCAE terms. Warning rules: CDC fever guidance (100.4°F) and the UKONS
          24-hour triage tool v3; pending oncologist review. All sources: the app&apos;s &quot;Sources &amp; safety&quot; page.
        </p>
      </footer>
    </main>
    </div>
  );
}

/** One row per symptom, one square per day: the pattern at a glance (e.g. vomiting days 2–5, fever day 6). */
function DayGrid({ report, rows }: { report: Report; rows: DayRow[] }) {
  const cell = "h-6 min-w-6 border border-gray-400 text-center align-middle text-[11px] leading-none";
  const filled = "bg-gray-800 font-bold text-white print:bg-gray-300";
  const noCheckIn = "bg-[repeating-linear-gradient(45deg,#e5e7eb,#e5e7eb_2px,#fff_2px,#fff_4px)]";
  // Local day, like the rows. A red warning wins over an amber one on the same day.
  const levelOn = new Map<string, "red" | "amber">();
  for (const w of report.warnings) {
    const day = dayKey(new Date(w.at));
    if (levelOn.get(day) !== "red") levelOn.set(day, w.level);
  }
  const monthOf = (key: string) => fromDayKey(key).toLocaleDateString("en-GB", { month: "short" });

  return (
    <section className="mb-3">
      <h2 className="font-bold">Day by day{rows.length < report.rows.length ? ` (last ${rows.length} days)` : ""}</h2>
      <div className="overflow-x-auto">
        <table className="border-collapse text-xs">
          <thead>
            <tr>
              <th className="pr-2 text-left font-semibold">
                {monthOf(rows[0].day)}
                {monthOf(rows[0].day) !== monthOf(rows[rows.length - 1].day) ? `–${monthOf(rows[rows.length - 1].day)}` : ""}
              </th>
              {rows.map((r) => (
                <th key={r.day} className="min-w-6 text-center font-normal text-gray-700">
                  {fromDayKey(r.day).getDate()}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {report.columns.map((c) => (
              <tr key={c}>
                <th className="whitespace-nowrap pr-2 text-left font-semibold">
                  {REPORT_LABELS[c]}
                  {REPORT_TERMS[c] ? <span className="font-normal text-gray-600"> ({REPORT_TERMS[c]})</span> : null}
                </th>
                {rows.map((r) => {
                  if (!r.checkedIn) return <td key={r.day} className={`${cell} ${noCheckIn}`} />;
                  const s = r.symptoms[c];
                  const label = !s ? "" : c === "fever" ? (r.maxTempF ? String(Math.round(r.maxTempF)) : "") : (s.count ?? "");
                  return (
                    <td key={r.day} className={`${cell} ${s ? filled : ""}`}>
                      {label}
                    </td>
                  );
                })}
              </tr>
            ))}
            <tr>
              <th className="whitespace-nowrap pr-2 text-left font-semibold">Missed dose</th>
              {rows.map((r) => (
                <td key={r.day} className={`${cell} ${!r.checkedIn ? noCheckIn : r.missedDoses > 0 ? filled : ""}`}>
                  {r.missedDoses > 1 ? r.missedDoses : ""}
                </td>
              ))}
            </tr>
            <tr>
              <th className="whitespace-nowrap pr-2 text-left font-semibold">Warning shown</th>
              {rows.map((r) => {
                const lv = levelOn.get(r.day);
                const cls = lv === "red" ? "bg-red-700 font-bold text-white" : lv === "amber" ? "bg-amber-300 font-bold text-gray-900" : "";
                return (
                  <td key={r.day} className={`${cell} ${cls}`}>
                    {lv === "red" ? "!" : lv === "amber" ? "•" : ""}
                  </td>
                );
              })}
            </tr>
          </tbody>
        </table>
      </div>
      <p className="mt-1 text-xs text-gray-700">
        ■ reported that day (number = times, or highest °F for fever) · ▨ no check-in · ! red warning (urgent) · • amber
        (call today)
      </p>
    </section>
  );
}

function WhatsAppIcon() {
  return (
    <svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.2-.4.3-.4.8-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.2-.2-.4-.3z" />
    </svg>
  );
}
