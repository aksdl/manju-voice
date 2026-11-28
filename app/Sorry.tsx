"use client";

// Death rule (CLAUDE.md section 9): stop all prompts and daily questions, only say "मुझे बहुत दुख है।".
// Nothing else on the screen asks her for input. One small, quiet "वापस जाइए" link stays at the
// bottom for everyone (team decision, 28 Nov 2026): if speech recognition misheard her, she is not
// stuck on this screen forever. It is grey and far below the message, not a prompt.

import { useEffect } from "react";
import { hi, hiUi } from "@/lib/strings/hi";
import { enHints, ui } from "@/lib/strings/en";
import { speak } from "@/lib/speech";
import HindiLine from "./HindiLine";

export default function Sorry({
  hints,
  announce,
  onUndo,
}: {
  hints: boolean;
  announce: boolean; // speak it (just heard); stay silent when she reopens the app later
  onUndo: () => void;
}) {
  useEffect(() => {
    if (announce) speak({ hi: hi.sorry, en: enHints.sorry });
  }, [announce]);

  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center p-6">
      <HindiLine className="text-center text-[30px] font-bold" hi={hi.sorry} en={enHints.sorry} hints={hints} />
      <button type="button" onClick={onUndo} className="mx-auto mt-24 min-h-16 px-6 text-lg text-gray-500 underline">
        <HindiLine hi={hiUi.back} en={ui.back} hints={hints} hintClassName="text-gray-500" />
      </button>
    </main>
  );
}
