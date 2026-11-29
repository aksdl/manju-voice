// Sources & safety: what MANJU is (and is not), every warning rule with its source, and where the
// symptom names, the help-with-costs information, the speech/AI and the privacy rules come from.
// English: for doctors, judges and reviewers.

import Link from "next/link";
import { ALL_RULES, SOURCES } from "@/lib/sources";
import { SCHEMES } from "@/lib/strings/finance";

export const metadata = { title: "MANJU — Sources & safety" };

const h2 = "mt-6 text-xl font-bold";
const a = "underline text-blue-900";

export default function SourcesPage() {
  const schemes = Object.values(SCHEMES).filter((s) => s.source);
  return (
    <main lang="en" className="mx-auto max-w-3xl p-5 text-base leading-relaxed">
      <Link href="/" className="press inline-flex min-h-12 items-center gap-2 rounded-full bg-white px-4 text-lg font-bold shadow-sm ring-1 ring-black/10">
        <span aria-hidden="true">←</span>
        <span lang="hi">वापस जाइए</span>
        <span className="text-base font-normal text-gray-500">(Back)</span>
      </Link>

      <h1 className="mt-4 text-3xl font-bold">Sources &amp; safety</h1>

      <section className="mt-3 rounded-2xl bg-amber-50 p-4 ring-1 ring-amber-600/40">
        <p>
          <b>MANJU is a prototype, not a medical device.</b> It writes down what the caregiver says, warns about danger
          signs with fixed rules, and makes a one-page report for the doctor. It never diagnoses, never gives treatment
          advice and never names a medicine. The warning rules below must be reviewed by an oncologist before real use.
        </p>
        <p className="mt-2">
          <b>The AI never decides a warning.</b> It only writes down what she said (checked against a fixed shape); she
          confirms the readback before anything is saved; then the fixed rules in the code decide.
        </p>
      </section>

      <h2 className={h2}>Warning rules</h2>
      <p className="text-[15px] text-gray-700">
        <b>Red</b>: call the hospital now. <b>Amber</b>: tell the hospital today. Fixed code in <code>lib/rules.ts</code>.
      </p>
      {/* One card per rule (a 3-column table is unreadable on a phone). */}
      <ul className="mt-3 flex flex-col gap-3">
        {ALL_RULES.map((r) => {
          const amber = /\(amber/i.test(r.rule); // "(amber: call today)"; "two ambers → red" is red
          return (
            <li key={r.rule} className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-black/10">
              <p className="flex items-start gap-2 font-bold leading-snug">
                <span
                  className={`mt-0.5 shrink-0 rounded-full px-2 py-0.5 text-xs font-bold ${amber ? "bg-amber-300 text-gray-900" : "bg-red-700 text-white"}`}
                >
                  {amber ? "AMBER" : "RED"}
                </span>
                <span>{r.rule}</span>
              </p>
              <p className="mt-1.5 text-[15px] leading-snug text-gray-700">{r.why}</p>
              <div className="mt-2 flex flex-col gap-1 border-t border-gray-100 pt-2 text-sm">
                {r.sources.map((src) => (
                  <p key={src.url}>
                    <a href={src.url} target="_blank" rel="noopener noreferrer" className={a}>
                      {src.name}
                    </a>
                    {src.quote ? <span className="text-gray-600"> — “{src.quote}”</span> : null}
                  </p>
                ))}
              </div>
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-sm text-gray-700">
        The UKONS tool itself is not reproduced (its authors do not allow that); MANJU&apos;s rules are our own, informed
        by its grades. MANJU&apos;s fever threshold follows CDC (100.4°F); UKONS treats 37.5°C (99.5°F) and above as
        abnormal — a decision for clinical review.
      </p>

      <h2 className={h2}>Symptom names in the doctor report</h2>
      <p>
        Standard term names from the{" "}
        <a href={SOURCES.ctcae.url} target="_blank" rel="noopener noreferrer" className={a}>
          NCI CTCAE
        </a>{" "}
        and{" "}
        <a href={SOURCES.proCtcae.url} target="_blank" rel="noopener noreferrer" className={a}>
          NCI PRO-CTCAE
        </a>{" "}
        (names only; MANJU does no grading and does not reproduce the PRO-CTCAE questionnaire).
      </p>

      <h2 className={h2}>Help with costs (पैसों की मदद)</h2>
      <p>Information only — the hospital&apos;s Ayushman Mitra or social worker confirms eligibility. Checked on 29–30 Nov 2026. Fundraising platforms are listed alphabetically, as information, not a recommendation.</p>
      <ul className="mt-1 list-disc pl-6">
        {schemes.map((s) => (
          <li key={s.id}>
            {s.title.en}:{" "}
            <a href={s.source!.url} target="_blank" rel="noopener noreferrer" className={a}>
              {s.source!.name}
            </a>
            {(s.more ?? []).map((m) => (
              <span key={m.url}>
                {" · "}
                <a href={m.url} target="_blank" rel="noopener noreferrer" className={a}>
                  {m.name}
                </a>
              </span>
            ))}
          </li>
        ))}
      </ul>

      <h2 className={h2}>For the caregiver</h2>
      <p>
        Once a week MANJU asks how the caregiver is; if it is hard, it offers{" "}
        <a href="https://www.pib.gov.in/PressReleasePage.aspx?PRID=1866498" target="_blank" rel="noopener noreferrer" className={a}>
          Tele-MANAS
        </a>{" "}
        (14416), the Government of India&apos;s free 24×7 mental-health helpline in many languages. Her answer is not stored.
      </p>

      <h2 className={h2}>Speech, languages and AI</h2>
      <ul className="list-disc pl-6">
        <li>No keys: the browser&apos;s own speech recognition and voice (Chrome), and MANJU&apos;s built-in keyword parser.</li>
        <li>
          With a Sarvam key:{" "}
          <a href="https://docs.sarvam.ai/" target="_blank" rel="noopener noreferrer" className={a}>
            Sarvam AI
          </a>{" "}
          speech-to-text (saaras:v4), voice (bulbul:v3), translation (sarvam-translate:v1) and understanding
          (sarvam-105b-conversations). Any error → the built-in parser / browser speech.
        </li>
        <li>
          Hindi and English lines are written by the team. Lines in other languages are machine translations of the
          Hindi — they need review by a native speaker before real use.
        </li>
      </ul>

      <h2 className={h2}>Privacy</h2>
      <ul className="list-disc pl-6">
        <li>MANJU stores no audio. Only the text she confirms is saved, in her own browser (no account, no server database).</li>
        <li>Chrome&apos;s built-in speech recognition may send audio to Google&apos;s servers.</li>
        <li>With the Sarvam key, the audio of a check-in is sent to Sarvam to be written down.</li>
        <li>Her answers to &quot;help with costs&quot; stay on her phone.</li>
      </ul>
    </main>
  );
}
