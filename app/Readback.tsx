"use client";

// "मैंने समझा: … सही है?" — what MANJU understood, as picture chips (so she can see it even if
// reading is hard), the sentence, her own words, and big ✓ हाँ / ✗ नहीं. A spoken हाँ / नहीं also
// works (handled in Home). Nothing is saved until she says हाँ.

import { hi } from "@/lib/strings/hi";
import { enHints } from "@/lib/strings/en";
import { useT } from "@/lib/lang";
import HindiLine from "./HindiLine";

export type Chip = { icon: string; hi: string; en: string };

export default function Readback({
  line,
  chips = [],
  transcript,
  askedWhatIsWrong,
  hints,
  onYes,
  onNo,
}: {
  line: { hi: string; en: string };
  chips?: Chip[];
  transcript: string | null;
  askedWhatIsWrong: boolean;
  hints: boolean;
  onYes: () => void;
  onNo: () => void;
}) {
  const { t, lang } = useT();
  const english = lang === "en-IN";
  return (
    <section className="rise flex flex-col gap-4 rounded-3xl bg-white p-5 shadow-sm ring-1 ring-black/5">
      {chips.length > 0 ? (
        <ul className="flex flex-wrap gap-2" aria-label="What I understood">
          {chips.map((c, i) => (
            <li
              key={`${c.hi}-${i}`}
              className="pop flex items-center gap-2 rounded-full bg-blue-50 px-4 py-2 text-[20px] font-semibold text-blue-950 ring-1 ring-blue-900/15"
              style={{ animationDelay: `${i * 80}ms` }}
            >
              <span className="text-2xl" aria-hidden="true">
                {c.icon}
              </span>
              <span lang={lang.split("-")[0]}>{english && c.en ? c.en : t(c.hi)}</span>
            </li>
          ))}
        </ul>
      ) : null}

      <HindiLine className="text-[24px] font-bold leading-snug" hi={line.hi} en={line.en} hints={hints} />

      {transcript ? (
        <p lang="hi" className="rounded-2xl bg-gray-50 p-3 text-lg italic text-gray-600">
          “{transcript}”
        </p>
      ) : null}

      {askedWhatIsWrong ? (
        <HindiLine
          className="rounded-2xl bg-blue-50 p-4 text-[21px] font-semibold ring-1 ring-blue-900/20"
          hi={hi.whatIsWrong}
          en={enHints.whatIsWrong}
          hints={hints}
        />
      ) : null}

      <div className="grid grid-cols-2 gap-4">
        <button
          type="button"
          onClick={onYes}
          className="press flex min-h-24 flex-col items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-600 to-emerald-800 px-4 text-[30px] font-bold text-white shadow-[0_12px_28px_-12px_rgba(4,120,87,0.9)]"
        >
          <span aria-hidden="true" className="text-3xl leading-none">
            ✓
          </span>
          <HindiLine hi={hi.yes} en={enHints.yes} hints={hints} hintClassName="text-emerald-100" />
        </button>
        <button
          type="button"
          onClick={onNo}
          className="press flex min-h-24 flex-col items-center justify-center rounded-2xl bg-white px-4 text-[30px] font-bold text-gray-900 ring-2 ring-gray-800"
        >
          <span aria-hidden="true" className="text-3xl leading-none">
            ✗
          </span>
          <HindiLine hi={hi.no} en={enHints.no} hints={hints} />
        </button>
      </div>
    </section>
  );
}
