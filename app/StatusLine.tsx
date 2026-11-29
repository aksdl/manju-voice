"use client";

import { useEffect, useState } from "react";

type Health = { llm: boolean; llmProvider?: string | null; sarvam: boolean };
const PROVIDER_NAMES: Record<string, string> = { sarvam: "Sarvam", azure: "Azure OpenAI", openai: "OpenAI" };

// Small, unobtrusive line showing which optional upgrades are active.
export default function StatusLine() {
  const [health, setHealth] = useState<Health | null>(null);

  useEffect(() => {
    fetch("/api/health")
      .then((r) => (r.ok ? r.json() : null))
      .then((data: Health | null) => setHealth(data))
      .catch(() => setHealth(null));
  }, []);

  if (!health) return null;

  const pill = (on: boolean, label: string, state: string) => (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-white/70 px-2.5 py-1 ring-1 ring-black/5">
      <span className={`h-2 w-2 rounded-full ${on ? "bg-emerald-500" : "bg-gray-300"}`} aria-hidden="true" />
      {label}: {state}
    </span>
  );
  return (
    <p lang="en" className="flex flex-wrap justify-center gap-2 text-xs text-gray-500">
      {pill(health.llm, "AI parsing", health.llm ? `on (${PROVIDER_NAMES[health.llmProvider ?? ""] ?? "LLM"})` : "key not set")}
      {pill(health.sarvam, "Sarvam voice", health.sarvam ? "on, any Indian language" : "key not set")}
    </p>
  );
}
