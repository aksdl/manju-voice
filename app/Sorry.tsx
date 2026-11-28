"use client";

// Death rule (CLAUDE.md section 9): stop all prompts and daily questions, only say "मुझे बहुत दुख है।".
// Nothing else on the screen asks her for input.

import { useEffect } from "react";
import { hi } from "@/lib/strings/hi";
import { enHints, ui } from "@/lib/strings/en";
import { speak } from "@/lib/speech";
import HindiLine from "./HindiLine";

export default function Sorry({
  hints,
  announce,
  isDemo,
  onUndo,
}: {
  hints: boolean;
  announce: boolean; // speak it (just heard); stay silent when she reopens the app later
  isDemo: boolean;
  onUndo: () => void;
}) {
  useEffect(() => {
    if (announce) speak(hi.sorry);
  }, [announce]);

  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center p-6">
      <HindiLine className="text-center text-[30px] font-bold" hi={hi.sorry} en={enHints.sorry} hints={hints} />
      {/* Judges may try the death sentence; let them get back to the demo. Real users never see this. */}
      {isDemo ? (
        <button type="button" onClick={onUndo} className="mx-auto mt-16 min-h-12 px-4 text-sm text-gray-400 underline">
          <span lang="en">{ui.demoUndoDeath}</span>
        </button>
      ) : null}
    </main>
  );
}
