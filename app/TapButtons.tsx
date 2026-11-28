// Tap-button fallback (CLAUDE.md sections 7 and 9): when speaking does not work, she taps
// what is happening. The tap goes through the same readback → save → warning rules.

import { tapButtons } from "@/lib/strings/hi";
import { enReadbackLabels, ui } from "@/lib/strings/en";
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
    <section className="flex flex-col gap-3" aria-label={ui.tapInstead}>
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
            className="min-h-20 rounded-2xl border-4 border-blue-800 bg-white px-3 text-[24px] font-bold text-blue-900 last:col-span-2"
          >
            <HindiLine hi={b.label} en={enReadbackLabels[b.symptom]} hints={hints} />
          </button>
        ))}
      </div>
    </section>
  );
}
