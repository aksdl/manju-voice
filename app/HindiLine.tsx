"use client";

// A main line (written in Hindi) with an optional small grey English hint underneath.
// If she speaks another language and the Sarvam key is set, the line is shown in her language
// (translated by Sarvam, see lib/lang.ts); until the translation arrives, the Hindi line shows.

import { ENGLISH, useT } from "@/lib/lang";

export default function HindiLine({
  hi,
  en,
  hints,
  className = "",
  hintClassName = "text-gray-600",
}: {
  hi: string;
  en?: string;
  hints: boolean;
  className?: string;
  hintClassName?: string; // override the hint colour, e.g. on a coloured button
}) {
  const { t, lang } = useT();
  // English: MANJU's own English line (works with no key). Other languages: Sarvam's translation.
  const main = lang === ENGLISH && en ? en : t(hi);
  return (
    <div className={className}>
      <p lang={lang.split("-")[0]}>{main}</p>
      {hints && en && lang !== ENGLISH ? (
        <p lang="en" className={`mt-1 text-base font-normal ${hintClassName}`}>
          {en}
        </p>
      ) : null}
    </div>
  );
}

/** The same line inside a sentence or a button (a <span>): English, her language, or Hindi. */
export function InlineLine({ hi, en }: { hi: string; en?: string }) {
  const { t, lang } = useT();
  return <span lang={lang.split("-")[0]}>{lang === ENGLISH && en ? en : t(hi)}</span>;
}
