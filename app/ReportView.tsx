// The printable report body, shared by the caregiver page (/report) and the doctor page (/d).
// Pure presentation: it takes a built Report and renders the A4 page. No localStorage, no actions
// here except the optional "visit done" button (caregiver only; the doctor view never shows it).

import { dayKey, type Profile } from "@/lib/storage";
import { fromDayKey, REPORT_LABELS, REPORT_TERMS, type DayRow, type Report } from "@/lib/report";
import { ui } from "@/lib/strings/en";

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

export default function ReportView({
  report,
  patient,
  profile,
  onVisitDone,
}: {
  report: Report;
  patient: string;
  profile: Profile | null;
  onVisitDone?: () => void; // caregiver page only; omitted on the doctor view
}) {
  const gridRows = report.rows.slice(-GRID_DAYS);

  return (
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

      {report.rows.length === 0 && report.questions.length === 0 && report.doctorNotes.length === 0 ? (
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
              {report.questions.length > 0 && onVisitDone ? (
                <button
                  type="button"
                  onClick={onVisitDone}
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

          {report.doctorNotes.length > 0 ? (
            <section className="mb-3 border border-gray-400 p-2">
              <h2 className="font-bold">Doctor&apos;s instructions — recorded by the caregiver</h2>
              <ol className="mt-1 list-decimal pl-6">
                {report.doctorNotes.map((n) => (
                  <li key={n.at + n.text}>
                    <span lang="hi">“{n.text}”</span>{" "}
                    <span className="text-sm text-gray-600">({fmtDateTime(n.at)})</span>
                  </li>
                ))}
              </ol>
            </section>
          ) : null}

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
                        <td className={`${td} whitespace-nowrap font-semibold`}>
                          {w.level === "red" ? "Red (urgent)" : "Amber (call today)"}
                        </td>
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
