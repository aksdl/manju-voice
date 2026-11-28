"use client";

// A main line (written in Hindi) with an optional small grey English hint underneath.
// If she speaks another language and the Sarvam key is set, the line is shown in her language
// (translated by Sarvam, see lib/lang.ts); until the translation arrives, the Hindi line shows.

import { useT } from "@/lib/lang";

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
  return (
    <div className={className}>
      <p lang={lang.split("-")[0]}>{t(hi)}</p>
      {hints && en && lang !== "en-IN" ? (
        <p lang="en" className={`mt-1 text-base font-normal ${hintClassName}`}>
          {en}
        </p>
      ) : null}
    </div>
  );
}
