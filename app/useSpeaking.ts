"use client";

// True while MANJU is talking, so a ⏹ रोकिए (stop) button can replace the 🔊 button.
// Checked a few times a second: speech can start and end from many places (guide, readback, warnings).

import { useEffect, useState } from "react";
import { isSpeaking } from "@/lib/speech";

export function useSpeaking(): boolean {
  const [speaking, setSpeaking] = useState(false);
  useEffect(() => {
    const id = setInterval(() => setSpeaking(isSpeaking()), 250);
    return () => clearInterval(id);
  }, []);
  return speaking;
}
