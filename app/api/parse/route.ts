// POST /api/parse  { text, patientTerm?, previous?: { transcript, entry } }  →  ParsedEntry
// With an LLM key on the server (Sarvam / Azure / OpenAI): the LLM, checked and grounded (lib/llm.ts).
// Without one, or if the LLM fails or is slow: the built-in keyword parser. Same shape either way.
// `previous` is sent with a correction (after she said नहीं): the LLM merges it; the keyword
// parser simply replaces the entry with the new words.

import { MAX_PARSE_CHARS, parseKeywords } from "@/lib/parser/keywords";
import { parseWithLlm, PreviousEntry, type Previous } from "@/lib/llm";

export const dynamic = "force-dynamic";

function readPrevious(x: unknown): Previous | null {
  const p = x as { transcript?: unknown; entry?: unknown } | null;
  if (!p || typeof p.transcript !== "string" || p.transcript.length > MAX_PARSE_CHARS) return null;
  const entry = PreviousEntry.safeParse(p.entry);
  return entry.success ? { transcript: p.transcript, entry: entry.data } : null;
}

export async function POST(req: Request) {
  let body: { text?: unknown; patientTerm?: unknown; previous?: unknown; noLlm?: unknown };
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
  const patientTerm = typeof body.patientTerm === "string" ? body.patientTerm.slice(0, 40) : "";
  const previous = readPrevious(body.previous);

  const keyword = parseKeywords(text, { patientTerm });
  // noLlm: the demo switch "keys off on this phone" — show the built-in parser even when a key is set.
  if (body.noLlm === true) return Response.json(keyword);
  const llm = await parseWithLlm({ text, patientTerm, previous, keyword });
  return Response.json(llm ?? keyword);
}
