// Optional LLM understanding (server only — keys never reach the browser).
// Provider, in order: Sarvam (SARVAM_API_KEY) → Azure OpenAI (AZURE_OPENAI_*) → OpenAI (OPENAI_API_KEY).
// The LLM only pulls out what she said, in the same ParsedEntry shape as the keyword parser.
// Any failure, timeout or odd answer → null, and the caller uses the keyword parser.
// The warning rules (lib/rules.ts) are never decided here.

import OpenAI, { AzureOpenAI } from "openai";
import { z } from "zod";
import type { ParsedEntry, SymptomName } from "./parser/types";
import { normalize, parseKeywords, parseSince, sinceHours } from "./parser/keywords";
import { RED_FLAGS } from "./rules";

// The browser waits at most 8 s for /api/parse. Give up on the LLM a little earlier,
// so the server can still answer with the keyword parser in time.
export const LLM_TIMEOUT_MS = 7000;

// Sarvam's model for voice apps: no slow "thinking" step. Docs: https://docs.sarvam.ai/api/getting-started/models
const SARVAM_MODEL = "sarvam-105b-conversations";
const SARVAM_BASE_URL = "https://api.sarvam.ai/v1"; // POST /v1/chat/completions, accepts "Authorization: Bearer <key>"
const DEFAULT_OPENAI_MODEL = "gpt-4o-mini"; // small and cheap; override with OPENAI_MODEL
const DEFAULT_AZURE_API_VERSION = "2024-10-21";

const env = (name: string) => process.env[name]?.trim() ?? "";

export type LlmProviderName = "sarvam" | "azure" | "openai";

/** Which LLM is configured (by env vars only), or null. */
export function llmProviderName(): LlmProviderName | null {
  if (env("SARVAM_API_KEY")) return "sarvam";
  if (env("AZURE_OPENAI_API_KEY") && env("AZURE_OPENAI_ENDPOINT") && env("AZURE_OPENAI_DEPLOYMENT")) return "azure";
  if (env("OPENAI_API_KEY")) return "openai";
  return null;
}

function client(): { client: OpenAI; model: string; name: LlmProviderName } | null {
  const common = { timeout: LLM_TIMEOUT_MS, maxRetries: 0 };
  switch (llmProviderName()) {
    case "sarvam":
      return {
        name: "sarvam",
        model: SARVAM_MODEL,
        client: new OpenAI({ apiKey: env("SARVAM_API_KEY"), baseURL: SARVAM_BASE_URL, ...common }),
      };
    case "azure":
      return {
        name: "azure",
        model: env("AZURE_OPENAI_DEPLOYMENT"),
        client: new AzureOpenAI({
          apiKey: env("AZURE_OPENAI_API_KEY"),
          endpoint: env("AZURE_OPENAI_ENDPOINT"),
          deployment: env("AZURE_OPENAI_DEPLOYMENT"),
          apiVersion: env("AZURE_OPENAI_API_VERSION") || DEFAULT_AZURE_API_VERSION,
          ...common,
        }),
      };
    case "openai":
      return {
        name: "openai",
        model: env("OPENAI_MODEL") || DEFAULT_OPENAI_MODEL,
        client: new OpenAI({ apiKey: env("OPENAI_API_KEY"), ...common }),
      };
    default:
      return null;
  }
}

// ---------- The shape the LLM must return (checked with zod) ----------

const SYMPTOM_NAMES = [
  "vomiting", "eating", "weakness", "pain", "sleep", "mouth_sores",
  "diarrhoea", "fever", "breathlessness", "bleeding", "confusion", "chest_pain", "no_fluids", "no_urine", "chills", "other",
] as const satisfies readonly SymptomName[];

const LlmEntry = z.object({
  symptoms: z
    .array(
      z.object({
        name: z.enum(SYMPTOM_NAMES),
        count: z.number().int().min(1).max(50).nullable().default(null),
        words: z.string().max(200).default(""),
        severity: z.enum(["mild", "moderate", "severe"]).nullable().default(null),
      }),
    )
    .max(12)
    .default([]),
  temperatureF: z.number().nullable().default(null),
  medicines: z
    .array(z.object({ taken: z.boolean(), reason: z.string().max(300).nullable().default(null) }))
    .max(5)
    .default([]),
  diarrhoeaSince: z.string().max(100).nullable().default(null),
  diarrhoeaSinceHindi: z.string().max(60).nullable().default(null),
  generallyUnwell: z.boolean().default(false),
  noProblem: z.boolean().default(false),
  isQuestion: z.boolean().default(false),
  patientDied: z.boolean().default(false),
});

/** Used by /api/parse to check the previous entry the browser sends with a correction. */
export const PreviousEntry = LlmEntry;

const SYSTEM_PROMPT = `You read what a family caregiver in India said about a cancer patient on chemotherapy, and extract ONLY what she actually said.
She usually speaks everyday Hindi, often mixed with Bhojpuri and English words, but she may speak any Indian language (Bengali, Odia, Tamil, Telugu, Marathi, ...). Handle every language the same way. The text comes from speech recognition and may have small errors.

Reply with one JSON object and nothing else:
{
  "symptoms": [{ "name": one of "vomiting" | "eating" | "weakness" | "pain" | "sleep" | "mouth_sores" | "diarrhoea" | "fever" | "breathlessness" | "bleeding" | "confusion" | "chest_pain" | "no_fluids" | "no_urine" | "chills" | "other",
                 "count": only if she said how many times (e.g. "तीन बार उल्टी" → 3); otherwise null, never a guessed 1,
                 "words": her exact words for this symptom, copied from the text,
                 "severity": only if she said how bad: "severe" for very bad / strong / unbearable (e.g. बहुत, तेज़, बहुत ज़्यादा, असहनीय, খুব, ভীষণ, very, terrible, severe), "mild" for a little (थोड़ा, हल्का, a little), else null }],
  "temperatureF": the thermometer number she said (e.g. 101 or 100.4), exactly as said, never converted or guessed, else null,
  "medicines": [{ "taken": false, "reason": her exact words for why, copied from the text, or null }] — only for a dose she says was missed or refused,
  "diarrhoeaSince": her exact words for how long the diarrhoea has lasted (e.g. "कल से"), else null,
  "diarrhoeaSinceHindi": the same duration in simple Hindi words such as "कल से", "परसों से", "आज सुबह से", "दो दिन से", "तीन घंटे से", else null,
  "generallyUnwell": true only if she says the patient is unwell / not well / sick but names no specific problem,
  "noProblem": true only if she says the patient is well / fine / better today and names no problem,
  "isQuestion": true only if she asks a question (or says she wants to ask the doctor something) and reports no symptom,
  "patientDied": true only if she clearly says the patient has died
}

Meanings: "diarrhoea" = loose motions / loose or watery stools, in any language (e.g. दस्त, পাতলা পায়খানা, ଝାଡ଼ା). "eating" = ate little or nothing / no appetite. "sleep" = could not sleep. "confusion" = very drowsy, fainting, not recognising people. "breathlessness" = trouble breathing. "bleeding" = any blood. "chest_pain" = pain, tightness or heaviness in the chest, in any language (e.g. सीने में दर्द, छाती में दर्द, বুকে ব্যথা, ଛାତିରେ ଯନ୍ତ୍ରଣା, நெஞ்சு வலி, chest pain) — always "chest_pain", never just "pain". "no_fluids" = cannot drink, or cannot keep water/anything down. "no_urine" = little or no urine / not passing urine. "chills" = shivering, shaking with cold, or chills, in any language (e.g. कंपकंपी, कांप रही हैं, ठंड लग रही है, chills, shivering) — list it even when there is no fever; "ठंड" only about the weather is not chills. Nausea ("जी मचलाना") is "other" unless she also says vomiting.
Rules:
- NEVER add anything she did not say. If she says a symptom is NOT there ("बुखार नहीं है"), do not list it.
- Copy "words", "reason" and "diarrhoeaSince" from her text, in her own language and script. Do not translate or summarise.
- If she says the patient is fine, or says nothing about the patient, return empty lists.`;

// ---------- Calling the LLM ----------

export type Previous = { transcript: string; entry: z.infer<typeof LlmEntry> };

function userMessage(text: string, patientTerm: string, previous: Previous | null): string {
  const who = patientTerm ? `She calls the patient "${patientTerm}".\n` : "";
  if (!previous) return `${who}What she said:\n"""${text}"""`;
  return (
    `${who}Earlier she said:\n"""${previous.transcript}"""\n` +
    `It was understood as:\n${JSON.stringify(previous.entry)}\n` +
    `She said that is not right, and now says:\n"""${text}"""\n` +
    `Return the corrected full entry. Start from the earlier entry and change ONLY what her correction is about: ` +
    `remove an item only if she says it is wrong or not there, change a count or number only if she gives a new one, ` +
    `add what she newly mentions. Every other earlier item stays exactly as it was.`
  );
}

/** Pull the JSON object out of the reply (some models wrap it in ``` fences). */
function jsonFrom(content: string): unknown {
  const start = content.indexOf("{");
  const end = content.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(content.slice(start, end + 1));
  } catch {
    return null;
  }
}

const SAFETY_SYMPTOMS: SymptomName[] = [...RED_FLAGS, "fever", "diarrhoea"];

/**
 * Keep the LLM honest:
 * - her "own words" must really appear in what she said, or they are dropped;
 * - temperatures outside 90–110 are ignored, like the keyword parser;
 * - a danger sign or temperature that the keyword parser found is never lost (see the safety net below);
 * - if the LLM found nothing but the keyword parser did, the keyword result is used.
 */
function ground(llm: z.infer<typeof LlmEntry>, said: string, keyword: ParsedEntry, isCorrection: boolean): ParsedEntry {
  const saidNorm = normalize(said);
  const inSaid = (s: string | null) => !!s && s.trim() !== "" && saidNorm.includes(normalize(s));

  let symptoms = llm.symptoms.map((s) => {
    // Severity safety net: if the keyword parser heard "बहुत / तेज़ / severe" right before this symptom,
    // keep "severe" even when the LLM left it out (it decides the amber "call today" screen).
    const kwSevere = keyword.symptoms.some((k) => k.name === s.name && k.severity === "severe");
    return { ...s, words: inSaid(s.words) ? s.words : "", severity: s.severity ?? (kwSevere ? ("severe" as const) : null) };
  });
  // Chest pain is not also a separate "pain", unless the pain words are clearly something else.
  const chest = symptoms.find((s) => s.name === "chest_pain");
  if (chest) {
    const c = normalize(chest.words);
    symptoms = symptoms.filter((s) => {
      if (s.name !== "pain") return true;
      const p = normalize(s.words);
      return p !== "" && c !== "" && !c.includes(p) && !p.includes(c);
    });
  }
  // "Poor eating" only when she spoke about food: "जी मचला रहा था" (nausea) is not "खाना नहीं खाया".
  // Checked for Hindi / English words only; other languages are trusted as the LLM wrote them.
  const FOOD_WORDS = ["खा", "भूख", "भोजन", "जेव", "kha", "bhook", "bhuk", "eat", "food", "appetite", "meal"].map(normalize);
  const checkable = (w: string) => /^[ऀ-ॿ\sA-Za-z0-9,.'’?!।-]*$/.test(w); // Devanagari or English
  symptoms = symptoms.filter((s) => {
    if (s.name !== "eating" || keyword.symptoms.some((k) => k.name === "eating")) return true;
    const w = normalize(s.words);
    return w === "" ? !checkable(said) || FOOD_WORDS.some((f) => saidNorm.includes(f)) : !checkable(w) || FOOD_WORDS.some((f) => w.includes(f));
  });
  let temperatureF = llm.temperatureF !== null && llm.temperatureF >= 90 && llm.temperatureF <= 110 ? llm.temperatureF : null;
  const keywordReason = keyword.medicines.find((m) => !m.taken)?.reason ?? null;
  // Her reason must be a reason: "अम्मा ने सुबह की गोली नहीं ली" is the missed dose itself, not why
  // (the LLM sometimes copies that part). Then the keyword parser's reason (the words after it) is used.
  const isDoseStatement = (r: string) => parseKeywords(r).medicines.some((d) => !d.taken);
  const medicines = llm.medicines
    .filter((m) => !m.taken)
    .map((m) => ({ taken: false, reason: inSaid(m.reason) && !isDoseStatement(m.reason!) ? m.reason : keywordReason }));
  let diarrhoeaSince = inSaid(llm.diarrhoeaSince) ? llm.diarrhoeaSince : parseSince(said);
  // The Hindi version only counts when it belongs to her own (grounded) words.
  let diarrhoeaSinceHi = inSaid(llm.diarrhoeaSince) ? llm.diarrhoeaSinceHindi : null;
  // A "since when" only exists for diarrhoea: if the LLM gave one but forgot the symptom, add it.
  if (inSaid(llm.diarrhoeaSince) && !symptoms.some((s) => s.name === "diarrhoea")) {
    symptoms.push({ name: "diarrhoea", count: null, words: "", severity: null });
  }

  // Safety net from the keyword parser (which only read her newest words):
  // - first check-in: a danger sign, fever or diarrhoea it found is never lost;
  // - correction: anything it found in her correction is added (the LLM sometimes forgets to).
  // It can't read "नहीं", so "बुखार नहीं है" (no fever) must not bring fever back.
  const negated = (words: string) => saidNorm.includes(`${normalize(words)} ${normalize("नहीं")}`);
  for (const s of keyword.symptoms) {
    if (!isCorrection && !SAFETY_SYMPTOMS.includes(s.name)) continue;
    if (symptoms.some((x) => x.name === s.name) || negated(s.words)) continue;
    symptoms.push(s);
  }
  temperatureF ??= keyword.temperatureF;
  diarrhoeaSince ??= keyword.diarrhoeaSince;
  if (!symptoms.some((s) => s.name === "diarrhoea")) {
    diarrhoeaSince = null;
    diarrhoeaSinceHi = null;
  }

  // "other" alone (e.g. "बीमार है" labelled as a vague symptom) is not something to read back or count:
  // treat it like "not well", so MANJU asks what the trouble is.
  const named = symptoms.some((s) => s.name !== "other");
  const found = named || temperatureF !== null || medicines.length > 0 || llm.patientDied;
  // The LLM found nothing, but the keywords found something specific: use the keywords.
  const keywordFoundSomething = !keyword.unclear && !keyword.isQuestion && !keyword.generallyUnwell && !keyword.noProblem;
  if (!found && keywordFoundSomething) return keyword;

  // A clear statement about her health ("तबीयत अच्छी है", even written with a "?") is not a question.
  const isQuestion = !found && llm.isQuestion && !keyword.noProblem && !keyword.generallyUnwell;
  // Nothing specific: "not well" (asks what the trouble is) or a good day (saved as "no problem reported").
  const vague = !found && !isQuestion;
  const onlyOther = symptoms.length > 0 && !named;
  const generallyUnwell = vague && (llm.generallyUnwell || onlyOther || (!!keyword.generallyUnwell && !llm.noProblem));
  const noProblem = vague && !generallyUnwell && (llm.noProblem || !!keyword.noProblem);
  return {
    symptoms,
    temperatureF,
    medicines,
    diarrhoeaSince,
    diarrhoeaSinceHi,
    generallyUnwell,
    noProblem,
    isQuestion,
    patientDied: llm.patientDied,
    unclear: vague && !generallyUnwell && !noProblem,
    source: "llm",
  };
}

const readableHi = (s: string | null | undefined) => !!s && sinceHours(s) !== null;

/** "গতকাল থেকে" → "कल से". Null on any failure or an answer the rule can't read. */
async function sinceInHindi(c: { client: OpenAI; model: string }, since: string): Promise<string | null> {
  try {
    const res = await c.client.chat.completions.create({
      model: c.model,
      temperature: 0,
      max_tokens: 40,
      messages: [
        {
          role: "system",
          content:
            'Rewrite the time phrase in simple Hindi, like "कल से", "परसों से", "आज सुबह से", "दो दिन से", "तीन घंटे से", "एक हफ्ते से". Reply with only the Hindi words.',
        },
        { role: "user", content: since },
      ],
    });
    const hi = (res.choices[0]?.message?.content ?? "").trim().replace(/^["'“]|["'”।.]$/g, "").slice(0, 60);
    return readableHi(hi) ? hi : null;
  } catch {
    return null;
  }
}

/**
 * Understand her words with the LLM. Returns null (→ use the keyword parser) when no key is set,
 * or on any error, timeout (7 s), invalid JSON, or wrong shape. Never throws.
 */
export async function parseWithLlm(args: {
  text: string;
  patientTerm: string;
  previous: Previous | null;
  keyword: ParsedEntry;
}): Promise<ParsedEntry | null> {
  const c = client();
  if (!c) return null;
  try {
    const res = await c.client.chat.completions.create({
      model: c.model,
      temperature: 0,
      max_tokens: 800,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: userMessage(args.text, args.patientTerm, args.previous) },
      ],
    });
    const content = res.choices[0]?.message?.content ?? "";
    const parsed = LlmEntry.safeParse(jsonFrom(content));
    if (!parsed.success) {
      console.warn(`[parse] ${c.name} LLM answer had the wrong shape; using keywords`);
      return null;
    }
    const said = args.previous ? `${args.previous.transcript} ${args.text}` : args.text;
    const entry = ground(parsed.data, said, args.keyword, args.previous !== null);
    // Diarrhoea "since when" in words the fixed Hindi rule can't read (another language), and the
    // LLM gave no Hindi version: ask one small, focused question for it. The rule still decides.
    if (entry.diarrhoeaSince && sinceHours(entry.diarrhoeaSince) === null && !readableHi(entry.diarrhoeaSinceHi)) {
      entry.diarrhoeaSinceHi = await sinceInHindi(c, entry.diarrhoeaSince);
    }
    return entry;
  } catch (err) {
    // Log the reason only (never the key), then fall back.
    const msg = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
    console.warn(`[parse] ${c.name} LLM failed (${msg.slice(0, 200)}); using keywords`);
    return null;
  }
}
