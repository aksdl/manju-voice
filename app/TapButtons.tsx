// Tap-button fallback (CLAUDE.md sections 7 and 9): when speaking does not work, she taps
// what is happening — each with a picture, so it works even if reading is hard.
// The tap goes through the same readback → save → warning rules.

import { tapButtons } from "@/lib/strings/hi";
import { enReadbackLabels, ui } from "@/lib/strings/en";
import { ICONS } from "@/lib/checkin";
import type { SymptomName } from "@/lib/parser/types";
import HindiLine from "./HindiLine";

export default function TapButtons({
  hints,
  onTap,
}: {
  hints: boolean;
  onTap: (symptom: SymptomName, label: string) => void;
}) {
  return (
    <section className="rise flex flex-col gap-3" aria-label={ui.tapInstead}>
      {hints ? (
        <p lang="en" className="text-base text-gray-600">
          {ui.tapInstead}
        </p>
      ) : null}
      <div className="grid grid-cols-2 gap-3">
        {tapButtons.map((b) => (
          <button
            key={b.symptom}
            type="button"
            onClick={() => onTap(b.symptom, b.label)}
            className="press flex min-h-20 items-center gap-3 rounded-2xl bg-white px-4 text-left text-[22px] font-bold text-blue-950 shadow-sm ring-1 ring-blue-900/20 last:col-span-2 last:justify-center"
          >
            <span className="text-3xl" aria-hidden="true">
              {ICONS[b.symptom] ?? "•"}
            </span>
            <HindiLine hi={b.label} en={enReadbackLabels[b.symptom]} hints={hints} />
          </button>
        ))}
      </div>
    </section>
  );
}
