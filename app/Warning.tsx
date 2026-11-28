"use client";

// The red screen (CLAUDE.md section 8): the warning, "call the hospital now", a huge Call button
// (tel:) high enough to be seen without scrolling on a small phone, then what she reported.
// Every Call tap is logged by the parent.

import { useState } from "react";
import Link from "next/link";
import { hi, hiUi } from "@/lib/strings/hi";
import type { RuleInfo } from "@/lib/sources";
import { enHints, ui } from "@/lib/strings/en";
import type { Line } from "@/lib/checkin";
import HindiLine from "./HindiLine";

export default function Warning({
  level = "red",
  headlines,
  items,
  rules,
  transcript,
  telHref,
  hospitalName,
  hospitalPhone,
  hints,
  onCall,
  onBack,
}: {
  level?: "red" | "amber"; // amber: "call the hospital today" (UKONS review within 24 hours)
  headlines: Line[];
  items: Line[];
  rules: RuleInfo[]; // why each warning was shown, with its sources
  transcript: string;
  telHref: string;
  hospitalName: string;
  hospitalPhone: string;
  hints: boolean;
  onCall: () => void;
  onBack: () => void;
}) {
  const [showWhy, setShowWhy] = useState(false);
  const amber = level === "amber";
  // Same layout, two colours: red = urgent, amber (yellow) = call today. High contrast in both.
  const t = amber
    ? { main: "bg-amber-300 text-gray-950", hint: "text-gray-800", strong: "text-amber-900", ring: "ring-amber-500", soft: "text-gray-800", border: "border-gray-900" }
    : { main: "bg-red-800 text-white", hint: "text-red-100", strong: "text-red-800", ring: "ring-red-300", soft: "text-red-100", border: "border-red-200" };
  return (
    <main className={`min-h-screen ${t.main}`} role="alert">
      <div className="mx-auto flex min-h-screen max-w-xl flex-col gap-6 p-6">
        <WarningIcon />

        {headlines.map((l) => (
          <HindiLine
            key={l.hi}
            className="text-[30px] font-bold leading-snug"
            hi={l.hi}
            en={l.en}
            hints={hints}
            hintClassName={t.hint}
          />
        ))}

        {amber ? null : (
          <HindiLine
            className="text-[26px] font-semibold leading-snug"
            hi={hi.callNow}
            en={enHints.callNow}
            hints={hints}
            hintClassName={t.hint}
          />
        )}

        <a
          href={telHref}
          onClick={onCall}
          className={`press call-pulse flex min-h-32 items-center justify-center gap-4 rounded-3xl bg-white px-6 text-center text-[32px] font-extrabold ${t.strong} shadow-xl ring-8 ${t.ring}`}
        >
          <PhoneIcon />
          <HindiLine hi={hi.callHospitalButton} en={enHints.callHospitalButton} hints={hints} hintClassName={amber ? "text-gray-700" : "text-red-700"} />
        </a>

        {/* The number in big digits, so it can be dialled by hand if the button does not work. */}
        <p className="text-center text-[26px] font-bold tracking-wider">
          {hospitalName ? <span className="block text-xl font-semibold">{hospitalName}</span> : null}
          <span aria-label={ui.hospitalNumber}>{hospitalPhone}</span>
        </p>

        <section className={`rounded-2xl bg-white p-4 ${amber ? "text-gray-900" : "text-red-900"}`}>
          <ul className="flex flex-col gap-2 text-[26px] font-bold">
            {items.map((item) => (
              <li key={item.hi}>
                <HindiLine hi={`• ${item.hi}`} en={item.en} hints={hints} hintClassName={amber ? "text-gray-700" : "text-red-700"} />
              </li>
            ))}
          </ul>
          <p lang="hi" className="mt-3 text-lg text-gray-700">
            “{transcript}”
          </p>
        </section>

        {/* Why this warning? The fixed rule and where it comes from (for her family, the doctor, judges). */}
        <section className={`rounded-2xl border-2 ${t.border} p-3`}>
          <button
            type="button"
            onClick={() => setShowWhy((v) => !v)}
            aria-expanded={showWhy}
            className="flex min-h-12 w-full items-center gap-2 text-left text-xl font-semibold"
          >
            <span aria-hidden="true">ⓘ</span>
            <HindiLine hi={hiUi.whyWarning} en={ui.whyWarning} hints={hints} hintClassName={t.hint} />
          </button>
          {showWhy ? (
            <div lang="en" className="mt-2 flex flex-col gap-3 text-base">
              {rules.map((r) => (
                <div key={r.rule}>
                  <p className="font-bold">{r.rule}</p>
                  <p>{r.why}</p>
                  <ul className={`mt-1 list-disc pl-5 text-sm ${t.soft}`}>
                    {r.sources.map((s) => (
                      <li key={s.url}>
                        <a href={s.url} target="_blank" rel="noopener noreferrer" className="underline">
                          {s.name}
                        </a>
                        {s.quote ? <span> — “{s.quote}”</span> : null}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
              <p className={`text-sm ${t.soft}`}>
                Fixed rules in the app&apos;s code, never decided by AI. Prototype — pending review by an oncologist.{" "}
                <Link href="/sources" className="underline">
                  All sources
                </Link>
              </p>
            </div>
          ) : null}
        </section>

        <button
          type="button"
          onClick={onBack}
          className={`mt-auto min-h-16 rounded-xl border-2 ${t.border} px-4 text-xl`}
        >
          <HindiLine hi={`← ${hiUi.back}`} en={ui.back} hints={hints} hintClassName={t.hint} />
        </button>
      </div>
    </main>
  );
}

function WarningIcon() {
  return (
    <svg width="72" height="72" viewBox="0 0 24 24" aria-hidden="true" className="mx-auto">
      <path d="M12 2 1 21h22L12 2z" fill="white" />
      <path d="M12 9v5" stroke="#991b1b" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="12" cy="17.5" r="1.4" fill="#991b1b" />
    </svg>
  );
}

function PhoneIcon() {
  return (
    <svg width="48" height="48" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1L6.6 10.8z" />
    </svg>
  );
}
