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
    <main lang="en" className="mx-auto max-w-3xl p-6 text-base leading-relaxed">
      <Link href="/" className="inline-flex min-h-14 items-center rounded-xl border-2 border-gray-400 px-5 text-xl font-semibold">
        <span lang="hi">← वापस जाइए</span>
        <span className="ml-2 text-base font-normal text-gray-600">(Back)</span>
      </Link>

      <h1 className="mt-4 text-3xl font-bold">Sources &amp; safety</h1>

      <section className="mt-3 rounded-xl border-2 border-amber-600 bg-amber-50 p-4">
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

      <h2 className={h2}>Warning rules (red screen)</h2>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="bg-gray-100">
              <th className="border border-gray-400 p-2 text-left">Rule</th>
              <th className="border border-gray-400 p-2 text-left">Why</th>
              <th className="border border-gray-400 p-2 text-left">Source</th>
            </tr>
          </thead>
          <tbody>
            {ALL_RULES.map((r) => (
              <tr key={r.rule}>
                <td className="border border-gray-400 p-2 font-semibold">{r.rule}</td>
                <td className="border border-gray-400 p-2">{r.why}</td>
                <td className="border border-gray-400 p-2">
                  {r.sources.map((s) => (
                    <div key={s.url}>
                      <a href={s.url} target="_blank" rel="noopener noreferrer" className={a}>
                        {s.name}
                      </a>
                      {s.quote ? <span className="text-gray-700"> — “{s.quote}”</span> : null}
                    </div>
                  ))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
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
      <p>Information only — the hospital&apos;s Ayushman Mitra or social worker confirms eligibility. Checked on 29 Nov 2026.</p>
      <ul className="mt-1 list-disc pl-6">
        {schemes.map((s) => (
          <li key={s.id}>
            {s.title.en}:{" "}
            <a href={s.source!.url} target="_blank" rel="noopener noreferrer" className={a}>
              {s.source!.name}
            </a>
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
