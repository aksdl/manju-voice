// The red screen (CLAUDE.md section 8): the warning, "call the hospital now", a huge Call button
// (tel:) high enough to be seen without scrolling on a small phone, then what she reported.
// Every Call tap is logged by the parent.

import { hi, hiUi } from "@/lib/strings/hi";
import { enHints, ui } from "@/lib/strings/en";
import type { Line } from "@/lib/checkin";
import HindiLine from "./HindiLine";

export default function Warning({
  headlines,
  items,
  transcript,
  telHref,
  hospitalName,
  hospitalPhone,
  hints,
  onCall,
  onBack,
}: {
  headlines: Line[];
  items: Line[];
  transcript: string;
  telHref: string;
  hospitalName: string;
  hospitalPhone: string;
  hints: boolean;
  onCall: () => void;
  onBack: () => void;
}) {
  return (
    <main className="min-h-screen bg-red-800 text-white" role="alert">
      <div className="mx-auto flex min-h-screen max-w-xl flex-col gap-6 p-6">
        <WarningIcon />

        {headlines.map((l) => (
          <HindiLine
            key={l.hi}
            className="text-[30px] font-bold leading-snug"
            hi={l.hi}
            en={l.en}
            hints={hints}
            hintClassName="text-red-100"
          />
        ))}

        <HindiLine
          className="text-[26px] font-semibold leading-snug"
          hi={hi.callNow}
          en={enHints.callNow}
          hints={hints}
          hintClassName="text-red-100"
        />

        <a
          href={telHref}
          onClick={onCall}
          className="flex min-h-32 items-center justify-center gap-4 rounded-3xl bg-white px-6 text-center text-[32px] font-extrabold text-red-800 shadow-xl ring-8 ring-red-300"
        >
          <PhoneIcon />
          <HindiLine hi={hi.callHospitalButton} en={enHints.callHospitalButton} hints={hints} hintClassName="text-red-700" />
        </a>

        {/* The number in big digits, so it can be dialled by hand if the button does not work. */}
        <p className="text-center text-[26px] font-bold tracking-wider">
          {hospitalName ? <span className="block text-xl font-semibold">{hospitalName}</span> : null}
          <span aria-label={ui.hospitalNumber}>{hospitalPhone}</span>
        </p>

        <section className="rounded-2xl bg-white p-4 text-red-900">
          <ul className="flex flex-col gap-2 text-[26px] font-bold">
            {items.map((item) => (
              <li key={item.hi}>
                <HindiLine hi={`• ${item.hi}`} en={item.en} hints={hints} hintClassName="text-red-700" />
              </li>
            ))}
          </ul>
          <p lang="hi" className="mt-3 text-lg text-gray-700">
            “{transcript}”
          </p>
        </section>

        <button
          type="button"
          onClick={onBack}
          className="mt-auto min-h-16 rounded-xl border-2 border-red-200 px-4 text-xl text-red-50"
        >
          <HindiLine hi={`← ${hiUi.back}`} en={ui.back} hints={hints} hintClassName="text-red-100" />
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
