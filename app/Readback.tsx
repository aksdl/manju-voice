// "मैंने समझा: … सही है?" with big हाँ / नहीं buttons. A spoken हाँ / नहीं also works (handled in Home).

import { hi } from "@/lib/strings/hi";
import { enHints } from "@/lib/strings/en";
import HindiLine from "./HindiLine";

export default function Readback({
  line,
  transcript,
  askedWhatIsWrong,
  hints,
  onYes,
  onNo,
}: {
  line: { hi: string; en: string };
  transcript: string;
  askedWhatIsWrong: boolean;
  hints: boolean;
  onYes: () => void;
  onNo: () => void;
}) {
  return (
    <section className="flex flex-col gap-5">
      <HindiLine className="text-[26px] font-bold leading-snug" hi={line.hi} en={line.en} hints={hints} />

      <p lang="hi" className="rounded-2xl bg-gray-100 p-4 text-xl text-gray-700">
        “{transcript}”
      </p>

      {askedWhatIsWrong ? (
        <HindiLine
          className="rounded-2xl border-2 border-blue-800 p-4 text-[22px] font-semibold"
          hi={hi.whatIsWrong}
          en={enHints.whatIsWrong}
          hints={hints}
        />
      ) : null}

      <div className="grid grid-cols-2 gap-4">
        <button
          type="button"
          onClick={onYes}
          className="min-h-24 rounded-2xl bg-green-800 px-4 text-[30px] font-bold text-white"
        >
          <HindiLine hi={hi.yes} en={enHints.yes} hints={hints} hintClassName="text-white" />
        </button>
        <button
          type="button"
          onClick={onNo}
          className="min-h-24 rounded-2xl border-4 border-gray-800 bg-white px-4 text-[30px] font-bold text-gray-900"
        >
          <HindiLine hi={hi.no} en={enHints.no} hints={hints} />
        </button>
      </div>
    </section>
  );
}
