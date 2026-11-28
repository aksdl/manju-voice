"use client";

import { useEffect, useState } from "react";

type Health = { llm: boolean; sarvam: boolean };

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

  return (
    <p className="text-sm text-gray-500">
      AI parsing: {health.llm ? "on" : "key not set"} · Sarvam voice: {health.sarvam ? "on" : "key not set"}
    </p>
  );
}
