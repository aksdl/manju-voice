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
  label,
  ask,
  chips = [],
  transcript,
  askedWhatIsWrong,
  hints,
  onYes,
  onNo,
}: {
  line: { hi: string; en: string };
  label?: { hi: string; en: string }; // "मैंने समझा:" — with ask, shown instead of the whole line
  ask?: { hi: string; en: string }; // "सही है?"
  chips?: Chip[];
  transcript: string | null;
  askedWhatIsWrong: boolean;
  hints: boolean;
  onYes: () => void;
  onNo: () => void;
}) {
  const { t, lang } = useT();
  const english = lang === "en-IN";
  const split = !!(label && ask && chips.length > 0);
  return (
    <section className="rise flex flex-col gap-4 rounded-[28px] bg-white p-5 shadow-[0_16px_40px_-24px_rgba(30,58,138,0.6)] ring-1 ring-black/5">
      {/* Her own words, as she said them. */}
      {transcript ? (
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gray-100 text-xl" aria-hidden="true">
            🗣️
          </span>
          <p lang="hi" className="rounded-2xl rounded-tl-md bg-gray-100 px-4 py-2.5 text-lg italic leading-snug text-gray-700">
            “{transcript}”
          </p>
        </div>
      ) : null}

      {/* What MANJU understood: one row per item, with a picture (she can see it even if reading is hard). */}
      {chips.length > 0 ? (
        <div className="rounded-3xl bg-blue-50/70 p-3 ring-1 ring-blue-900/10">
          {split && label ? (
            <HindiLine className="px-1 pb-2 text-base font-bold text-blue-900" hi={label.hi} en={label.en} hints={hints} />
          ) : null}
          <ul className="flex flex-col gap-2" aria-label="What I understood">
            {chips.map((c, i) => (
              <li
                key={`${c.hi}-${i}`}
                className="pop flex items-center gap-3 rounded-2xl bg-white p-2.5 pr-4 shadow-sm ring-1 ring-blue-900/10"
                style={{ animationDelay: `${i * 90}ms` }}
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-2xl" aria-hidden="true">
                  {c.icon}
                </span>
                <span lang={lang.split("-")[0]} className="text-[21px] font-bold leading-snug text-blue-950">
                  {english && c.en ? c.en : t(c.hi)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {split && ask ? (
        <HindiLine className="text-center text-[30px] font-extrabold leading-tight" hi={ask.hi} en={ask.en} hints={hints} />
      ) : (
        <HindiLine className="text-[24px] font-bold leading-snug" hi={line.hi} en={line.en} hints={hints} />
      )}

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
