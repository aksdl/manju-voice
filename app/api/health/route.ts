// Reports which optional features have keys set on the server.
// Never returns the keys themselves.

import { llmProviderName } from "@/lib/llm";

export const dynamic = "force-dynamic"; // read env at request time, not at build time

export function GET() {
  const provider = llmProviderName(); // "sarvam" | "azure" | "openai" | null
  return Response.json({
    llm: provider !== null,
    llmProvider: provider,
    sarvam: (process.env.SARVAM_API_KEY ?? "").trim() !== "",
  });
}
