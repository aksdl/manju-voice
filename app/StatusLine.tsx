"use client";

import { useEffect, useState } from "react";
import { keysOff, setKeysOff } from "@/lib/keysOff";

type Health = { llm: boolean; llmProvider?: string | null; sarvam: boolean };
const PROVIDER_NAMES: Record<string, string> = { sarvam: "Sarvam", azure: "Azure OpenAI", openai: "OpenAI" };

// Small, unobtrusive line showing which optional upgrades are active.
// Demo switch (for mentors): tapping it turns the keys off on this phone only (lib/keysOff.ts),
// so the built-in parser and Chrome's speech can be shown live. Tap again to turn them back on.
export default function StatusLine() {
  const [health, setHealth] = useState<Health | null>(null);
  const [off, setOff] = useState(false);

  useEffect(() => {
    setOff(keysOff());
    fetch("/api/health")
      .then((r) => (r.ok ? r.json() : null))
      .then((data: Health | null) => setHealth(data))
      .catch(() => setHealth(null));
  }, []);

  if (!health) return null;

  const pill = (on: boolean, label: string, state: string) => (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-white/70 px-2.5 py-1 ring-1 ring-black/5">
      <span className={`h-2 w-2 rounded-full ${on ? "bg-emerald-500" : off ? "bg-amber-500" : "bg-gray-300"}`} aria-hidden="true" />
      {label}: {state}
    </span>
  );
  const pills = (
    <>
      {pill(
        health.llm && !off,
        "AI parsing",
        !health.llm ? "key not set" : off ? "off (demo) · built-in parser" : `on (${PROVIDER_NAMES[health.llmProvider ?? ""] ?? "LLM"})`,
      )}
      {pill(
        health.sarvam && !off,
        "Sarvam voice",
        !health.sarvam ? "key not set" : off ? "off (demo) · Chrome speech" : "on, any Indian language",
      )}
    </>
  );

  // No key on the server: nothing to switch off.
  if (!health.llm && !health.sarvam && !off) {
    return (
      <p lang="en" className="flex flex-wrap justify-center gap-2 text-xs text-gray-500">
        {pills}
      </p>
    );
  }

  const toggle = () => {
    const msg = off
      ? "Turn the AI and Sarvam back on for this phone?"
      : "Demo: turn the AI and Sarvam off on this phone only, to show the built-in fallbacks? Tap the status line again to turn them back on.";
    if (window.confirm(msg)) setKeysOff(!off);
  };

  return (
    <button
      type="button"
      lang="en"
      onClick={toggle}
      aria-pressed={off}
      title={off ? "Demo: keys off on this phone. Tap to turn them back on." : "Demo: tap to turn the keys off on this phone"}
      className={`flex flex-wrap justify-center gap-2 rounded-2xl p-1 text-xs text-gray-500 ${off ? "ring-2 ring-amber-400" : ""}`}
    >
      {pills}
      {off ? <span className="w-full font-semibold text-amber-700">Keys off on this phone (demo) · tap to turn back on</span> : null}
    </button>
  );
}
