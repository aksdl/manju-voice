// POST /api/parse  { text, patientTerm? }  →  ParsedEntry
// Session 3: built-in keyword parser only. Session 7 adds the optional LLM path
// (used only when a key is set on the server, with the keyword parser as fallback).

import { MAX_PARSE_CHARS, parseKeywords } from "@/lib/parser/keywords";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  let body: { text?: unknown; patientTerm?: unknown };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Body must be JSON: { text }" }, { status: 400 });
  }

  const text = typeof body?.text === "string" ? body.text.trim() : "";
  if (text === "") {
    return Response.json({ error: "text is required" }, { status: 400 });
  }
  // Protects any API key on a live link. The app parses longer text in the browser instead.
  if (text.length > MAX_PARSE_CHARS) {
    return Response.json({ error: `text is longer than ${MAX_PARSE_CHARS} characters` }, { status: 413 });
  }
  const patientTerm = typeof body.patientTerm === "string" ? body.patientTerm.slice(0, 40) : undefined;

  return Response.json(parseKeywords(text, { patientTerm }));
}
