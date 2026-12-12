// Built-in keyword parser (no API key needed). CLAUDE.md section 6.
//
// Chrome's hi-IN recognition returns Devanagari, so Devanagari keywords come first,
// romanized ones are a backup. Text and keywords are normalized the same way before matching.
//
// Safety choices:
// - Only tight "it is NOT there" patterns are understood (see isNegated): "उल्टी नहीं हुई",
//   "बुखार भी नहीं है", "no vomiting", "she did not vomit". Anything looser is kept as a symptom:
//   "खून नहीं रुक रहा" (bleeding won't stop) and "can't stop vomiting" are still red flags.
//   The parser would rather over-detect; the readback lets her say नहीं and correct it.
// - "नहीं रही" only means death when it comes right after a person word (अम्मा नहीं रहीं),
//   so "भूख नहीं रही" (no appetite left) never triggers the death rule.
//
// This file must stay free of runtime imports (type-only imports are fine), so the
// Node test runner can load it directly.

import type { ParsedEntry, Symptom, SymptomName } from "./types";

export const MAX_PARSE_CHARS = 500;

// ---------- Normalization ----------

const NUKTA = /़/g;
const CHANDRABINDU = /ँ/g;
const ANUSVARA = "ं";

/** Remove nukta, chandrabindu → anusvara, Devanagari digits → 0-9, lowercase, collapse spaces. */
export function normalize(text: string): string {
  return text
    .normalize("NFD") // splits precomposed nukta letters (e.g. ज़) into letter + nukta
    .replace(NUKTA, "")
    .replace(CHANDRABINDU, ANUSVARA)
    .normalize("NFC")
    .replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x0966))
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

// Common spelling variants from speech recognition, mapped to one form.
const ALIASES: Record<string, string> = {
  नही: "नहीं",
  nahin: "nahi",
  nhi: "nahi",
  nahee: "nahi",
};

function normalizeWord(word: string): string {
  // Strip punctuation at the ends (keeps "101.2" intact).
  const w = normalize(word).replace(/^[^\p{L}\p{N}\p{M}]+|[^\p{L}\p{N}\p{M}]+$/gu, "");
  return ALIASES[w] ?? w;
}

type Token = {
  orig: string; // her word, exactly as recognised
  norm: string; // normalized, for matching
  endsSentence: boolean;
};

function tokenize(text: string): Token[] {
  return text
    .replace(/[-–—]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .map((orig) => ({
      orig,
      norm: normalizeWord(orig),
      endsSentence: /[।॥?!.]["'”’)]*$/.test(orig),
    }))
    .filter((t) => t.norm !== "");
}

/** Join her original words, trimming punctuation at the ends. */
function herWords(tokens: Token[], start: number, end: number): string {
  return tokens
    .slice(start, end)
    .map((t) => t.orig)
    .join(" ")
    .replace(/^[\s,।॥?!.;:"'“”‘’()]+|[\s,।॥?!.;:"'“”‘’()]+$/g, "");
}

// ---------- Phrase matching ----------

type Phrase = string[]; // normalized tokens

const phrase = (s: string): Phrase => normalize(s).split(" ");
const phrases = (list: string[]): Phrase[] => list.map(phrase);

const isDevanagari = (s: string) => /[ऀ-ॿ]/.test(s);

/**
 * Does `p` match the tokens starting at i?
 * loose: a Devanagari keyword word (3+ chars) may sit inside a longer word (सिरदर्द ⊃ दर्द),
 *        a romanized one may start a longer word (vomiting ⊃ vomit). Short words must match exactly.
 */
function matchAt(tokens: Token[], i: number, p: Phrase, loose: boolean): boolean {
  if (i + p.length > tokens.length) return false;
  return p.every((kw, j) => {
    const t = tokens[i + j].norm;
    if (t === kw) return true;
    if (!loose || kw.length < 3) return false;
    return isDevanagari(kw) ? t.includes(kw) : t.startsWith(kw);
  });
}

type Match = { start: number; end: number }; // end is exclusive

function findAll(tokens: Token[], list: Phrase[], loose: boolean): Match[] {
  const found: Match[] = [];
  for (let i = 0; i < tokens.length; i++) {
    for (const p of list) {
      if (matchAt(tokens, i, p, loose)) {
        found.push({ start: i, end: i + p.length });
        break;
      }
    }
  }
  return found;
}

// ---------- Keyword lists (written naturally, normalized at load) ----------

const SYMPTOM_KEYWORDS: [SymptomName, Phrase[]][] = [
  ["vomiting", phrases(["उल्टी", "उलटी", "उल्टियां", "उल्टियों", "उलटियां", "ulti", "vomit", "threw up", "throwing up", "throws up"])],
  [
    "eating",
    phrases([
      "खाना नहीं",
      "कुछ नहीं खाया",
      "कुछ भी नहीं खाया",
      "खाया नहीं",
      "कम खाया",
      "भूख नहीं",
      "khana nahi",
      "bhookh nahi",
      "bhook nahi",
      "not eating", "not eaten", "didn't eat", "did not eat", "hasn't eaten", "has not eaten", "ate nothing",
      "ate less", "eating less", "no appetite", "not hungry", "can't eat", "cannot eat",
    ]),
  ],
  ["weakness", phrases(["कमजोरी", "कमजोर", "थकान", "kamzori", "weak", "tired", "fatigue", "exhausted"])],
  ["pain", phrases(["दर्द", "dard", "pain", "ache", "aching", "headache", "stomachache", "hurt"])],
  ["sleep", phrases(["नींद नहीं", "neend nahi", "couldn't sleep", "could not sleep", "can't sleep", "cannot sleep", "not sleeping", "no sleep", "sleepless"])],
  ["mouth_sores", phrases(["छाले", "छाला", "chhale", "mouth sore", "mouth ulcer", "ulcer"])],
  ["diarrhoea", phrases(["दस्त", "loose motion", "dast", "diarr", "loose stool", "watery stool"])],
  ["fever", phrases(["बुखार", "bukhar", "fever"])],
  // Shivering / chills: an infection sign during chemo even without fever (CDC, NCI). Not "ठंड" alone
  // (can be the weather), and not "सर्दी लगना" (usually means a common cold).
  [
    "chills",
    phrases([
      "कंपकंप", "कपकप", "कांप", "ठिठुर",
      "ठंड लग", "ठंड लगी", "ठंड लगना", "ठंड लगती", "ठंड लगे", "ठंडी लग", "ठंडी लगी",
      "kapkapi", "kaanp", "thand lag", "thand lagi", "chills", "shiver", "shaking", "rigor",
    ]),
  ],
  [
    "breathlessness",
    phrases([
      "सांस फूल", "सांस की तकलीफ", "सांस लेने में तकलीफ", "सांस नहीं", "saans", "breathless",
      "सांस लेने में दिक्कत", "सांस लेने में परेशानी", "सांस लेने में मुश्किल", "सांस की दिक्कत", "सांस की परेशानी",
      "सांस में दिक्कत", "सांस में तकलीफ", "सांस रुक",
      "short of breath", "shortness of breath", "can't breathe", "cannot breathe", "trouble breathing",
      "difficulty breathing", "difficulty in breathing", "hard to breathe", "breathing problem",
    ]),
  ],
  ["bleeding", phrases(["खून", "khoon", "blood", "bleed"])],
  ["chest_pain", phrases(["सीने में दर्द", "छाती में दर्द", "सीने में जकड़न", "छाती में जकड़न", "सीने में भारीपन", "chest pain", "chest tightness", "pain in chest", "pain in the chest"])],
  [
    "no_fluids",
    phrases([
      "पानी नहीं पी", "पानी भी नहीं पी", "पानी तक नहीं", "पानी नहीं रुक", "पानी भी नहीं रुक", "कुछ भी नहीं रुक",
      "can't drink", "cannot drink", "not drinking", "can't keep water", "cannot keep water", "can't keep anything down",
      "nothing stays down",
    ]),
  ],
  ["no_urine", phrases(["पेशाब नहीं", "पेशाब बंद", "पेशाब नहीं हुआ", "peshab nahi", "no urine", "not passing urine", "not peeing"])],
  ["confusion", phrases(["बेहोश", "होश नहीं", "पहचान नहीं", "बहुत नींद में", "confus", "unconscious", "faint", "drowsy", "very sleepy", "not recogni"])],
];

// Symptoms that are usually counted ("तीन बार उल्टी").
const COUNTABLE: SymptomName[] = ["vomiting", "diarrhoea", "bleeding"];

const NUMBER_WORDS: Record<string, number> = Object.fromEntries(
  Object.entries({
    एक: 1,
    दो: 2,
    तीन: 3,
    चार: 4,
    पांच: 5,
    छह: 6,
    "छः": 6,
    सात: 7,
    आठ: 8,
    नौ: 9,
    दस: 10,
    one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  }).map(([w, n]) => [normalize(w), n]),
);

const TIMES_WORDS = new Set(["बार", "bar", "baar", "times", "time", "दफा"].map(normalize));
const ONE_WORD_COUNTS: Record<string, number> = { twice: 2, thrice: 3 }; // "vomited twice"
const POINT_WORDS = new Set(["पॉइंट", "प्वाइंट", "पॉइन्ट", "पाइंट", "point", "दशमलव"].map(normalize));

const MEDICINE_NOUNS = phrases(["गोली", "गोलियां", "गोलियों", "दवा", "दवाई", "goli", "dawa", "dawai", "medicine", "tablet", "pill", "dose", "medication"]);

// After a medicine word. `keep`: the phrase itself is part of her reason ("भूल गई").
const MEDICINE_TRIGGERS: { p: Phrase; keep: boolean }[] = [
  ...["ली", "लिया", "लीं", "दी", "दिया", "दीं", "खाई", "खाया", "खाईं", "खिलाई", "खिलाया", "li", "di", "khayi", "khai"].flatMap(
    (verb) => [
      { p: phrase(`नहीं ${verb}`), keep: false },
      { p: phrase(`${verb} नहीं`), keep: false },
      { p: phrase(`nahi ${verb}`), keep: false },
    ],
  ),
  ...["भूल गई", "भूल गईं", "भूल गए", "भूल गया", "bhool gayi", "bhool gai", "छूट गई", "छूट गया", "मना कर", "मना किया"].map(
    (s) => ({ p: phrase(s), keep: true }),
  ),
  ...["not taken", "wasn't taken", "was not taken", "not given", "missed", "skipped"].map((s) => ({ p: phrase(s), keep: false })),
];
// English puts the verb first: "she didn't take her tablet because she felt sick".
const MEDICINE_TRIGGERS_BEFORE: { p: Phrase; keep: boolean }[] = [
  ...["didn't take", "did not take", "didnt take", "hasn't taken", "has not taken", "didn't give", "did not give", "missed", "skipped", "refused"].map(
    (s) => ({ p: phrase(s), keep: false }),
  ),
  ...["forgot"].map((s) => ({ p: phrase(s), keep: true })),
];
const MEDICINE_WINDOW = 6; // trigger must start within this many words after the medicine word

// Death. "Strong" phrases mean death on their own; "weak" ones only right after a person word.
const DEATH_STRONG = phrases(["गुजर गई", "गुजर गईं", "गुजर गए", "गुजर गया", "देहांत", "guzar gayi", "guzar gai", "passed away", "has died", "died", "is no more"]);
const DEATH_WEAK = phrases(["नहीं रहीं", "नहीं रही", "नहीं रहे", "मर गई", "मर गईं", "मर गए", "मर गया", "nahi rahi", "nahi rahe"]);
const PERSON_WORDS = new Set(
  [
    "अम्मा", "अम्मी", "मां", "माता", "माताजी", "मम्मी", "मम्मीजी", "पापा", "पिता", "पिताजी", "बाबूजी",
    "बाबू", "दादी", "दादा", "नानी", "नाना", "सास", "ससुर", "वो", "वह", "वे",
    "amma", "ammi", "maa", "mummy", "papa",
  ].map(normalize),
);
const FILLER_WORDS = new Set(["अब", "तो", "जी", "भी", "आज", "कल", "रात", "सुबह", "शाम", "दोपहर", "ab", "to", "ji"].map(normalize));

const QUESTION_WORDS = new Set(
  ["क्या", "कैसे", "कब", "कौन", "क्यों", "kya", "kaise", "what", "how", "when", "why", "who", "can", "should", "will", "could", "does", "do", "is", "are"].map(normalize),
);

// "I want to ask the doctor ..." is a question for the doctor too.
const ASK_DOCTOR = phrases([
  "डॉक्टर से पूछना", "डॉक्टर से पूछना है", "डॉक्टर से पूछ", "डाक्टर से पूछ", "पूछना है", "पूछना था",
  "ask the doctor", "ask doctor", "ask my doctor", "want to ask",
]);

// "Not well" without a named problem. Checked before WELL, so "तबीयत ठीक नहीं" is never a good day.
const UNWELL = phrases([
  "तबीयत ठीक नहीं", "तबियत ठीक नहीं", "तबीयत अच्छी नहीं", "तबियत अच्छी नहीं", "तबीयत खराब", "तबियत खराब",
  "ठीक नहीं", "अच्छी नहीं", "अच्छा नहीं", "अच्छे नहीं", "बीमार",
  "tabiyat kharab", "tabiyat theek nahi", "theek nahi", "not well", "not feeling well", "unwell", "sick",
]);
// A good day. Only counts in a sentence about the patient or health (see HEALTH_CONTEXT),
// so "आज मौसम अच्छा है" (nice weather) is not saved as a good day.
const WELL = phrases([
  "ठीक है", "ठीक हैं", "ठीक थी", "ठीक थीं", "ठीक था", "ठीक थे", "अच्छी है", "अच्छी हैं", "अच्छा है", "अच्छे हैं",
  "बेहतर", "सब ठीक", "theek hai", "achhi hai", "fine", "well", "better", "good",
]);
const HEALTH_CONTEXT = new Set(
  ["तबीयत", "तबियत", "सेहत", "सब", "tabiyat", "health", "she", "he", "mother", "mom", "father", "dad"].map(normalize),
);

const TIME_WORDS = new Set(
  [
    "कल", "परसों", "सुबह", "रात", "शाम", "दोपहर", "आज", "दिन", "दिनों", "हफ्ते", "हफ्तों", "हफ्ता",
    "महीने", "घंटे", "घंटों", "kal", "parso", "subah", "raat", "din",
    "yesterday", "today", "morning", "night", "evening", "afternoon", "day", "days", "hour", "hours", "week", "weeks", "month", "months",
  ].map(normalize),
);
const SINCE_WORDS = new Set(["से", "se"].map(normalize));
const SINCE_BEFORE_WORDS = new Set(["since", "for", "from"].map(normalize)); // English: "since yesterday"
const SINCE_FILLERS = new Set(["this", "last", "the", "a", "an", "past", "before"].map(normalize));

// ---------- Pieces ----------

function numberValue(norm: string): number | null {
  if (/^\d+$/.test(norm)) return Number(norm);
  return NUMBER_WORDS[norm] ?? null;
}

function findTemperature(tokens: Token[]): number | null {
  for (let i = 0; i < tokens.length; i++) {
    const m = /^(\d{2,3})(?:\.(\d+))?/.exec(tokens[i].norm);
    if (!m) continue;
    let value = Number(m[2] ? `${m[1]}.${m[2]}` : m[1]);
    // "101 पॉइंट 2" → 101.2
    if (!m[2] && POINT_WORDS.has(tokens[i + 1]?.norm ?? "") && /^\d+$/.test(tokens[i + 2]?.norm ?? "")) {
      value = Number(`${m[1]}.${tokens[i + 2].norm}`);
    }
    if (TIMES_WORDS.has(tokens[i + 1]?.norm ?? "")) continue; // "100 बार" is a count, not a temperature
    if (value >= 90 && value <= 110) return value;
  }
  return null;
}

type FoundSymptom = { name: SymptomName; first: number; spans: Match[]; count: number | null };

// "बहुत तेज़ दर्द", "severe pain": she says it is very bad (up to 2 words before the symptom).
const SEVERE_WORDS = new Set(
  ["बहुत", "तेज", "तेज़", "ज्यादा", "ज़्यादा", "भयानक", "असहनीय", "बेहद", "very", "severe", "terrible", "unbearable", "bad"].map(normalize),
);

// "It is NOT there". Hindi: the symptom, then नहीं, then हुई / है / था … or the end of the sentence.
// English: no / not / didn't … right before it (only "any", "had", … may sit in between).
const NEG_HI = new Set(["नहीं", "nahi"].map(normalizeWord));
const NEG_SKIP_HI = new Set(["भी", "तो", "कोई", "बिल्कुल", "bhi", "koi"].map(normalizeWord));
const NEG_VERBS_HI = new Set(
  [
    "है", "हैं", "हुई", "हुईं", "हुआ", "हुए", "था", "थी", "थे", "आई", "आया", "आए", "लगी", "लगा",
    "hai", "hui", "hua", "hue", "tha", "thi", "aayi", "aaya", "ayi", "aya",
  ].map(normalizeWord),
);
const NEG_EN = new Set(
  [
    "no", "not", "never", "without", "didn't", "didnt", "hasn't", "hasnt", "haven't", "havent", "hadn't", "hadnt",
    "doesn't", "doesnt", "isn't", "isnt", "wasn't", "wasnt",
  ].map(normalizeWord),
);
const NEG_SKIP_EN = new Set(["any", "had", "have", "has", "a", "been", "got", "felt", "feel", "feeling", "the"].map(normalizeWord));

function isNegated(tokens: Token[], span: Match): boolean {
  let k = span.end;
  if (tokens[k - 1]?.endsSentence) return false;
  while (k < tokens.length && NEG_SKIP_HI.has(tokens[k].norm) && !tokens[k - 1].endsSentence) k++;
  if (k < tokens.length && NEG_HI.has(tokens[k].norm) && !tokens[k - 1].endsSentence) {
    const next = tokens[k + 1];
    if (tokens[k].endsSentence || !next || NEG_VERBS_HI.has(next.norm)) return true;
  }
  let j = span.start - 1;
  while (j >= 0 && NEG_SKIP_EN.has(tokens[j].norm) && !tokens[j].endsSentence) j--;
  return j >= 0 && NEG_EN.has(tokens[j].norm) && !tokens[j].endsSentence;
}

function findSymptoms(tokens: Token[], seen?: { negated: boolean }): Symptom[] {
  const byName = new Map<SymptomName, FoundSymptom>();
  for (const [name, list] of SYMPTOM_KEYWORDS) {
    const all = findAll(tokens, list, true);
    const matches = all.filter((m) => !isNegated(tokens, m));
    if (seen && matches.length < all.length) seen.negated = true;
    if (matches.length > 0) byName.set(name, { name, first: matches[0].start, spans: matches, count: null });
  }

  // "सीने में दर्द" is chest pain, not also a separate "pain" (unless she mentions pain elsewhere too).
  const chest = byName.get("chest_pain");
  const pain = byName.get("pain");
  if (chest && pain) {
    pain.spans = pain.spans.filter((p) => !chest.spans.some((c) => p.start >= c.start && p.end <= c.end));
    if (pain.spans.length === 0) byName.delete("pain");
    else pain.first = pain.spans[0].start;
  }

  // Counts: "तीन बार" / "3 बार" goes to the nearest countable symptom within 4 words.
  for (let i = 0; i < tokens.length; i++) {
    const oneWord = ONE_WORD_COUNTS[tokens[i].norm];
    const n = oneWord ?? numberValue(tokens[i].norm);
    if (n === null || n < 1 || n > 50) continue;
    if (oneWord === undefined && !TIMES_WORDS.has(tokens[i + 1]?.norm ?? "")) continue;
    let best: { s: FoundSymptom; span: Match; dist: number } | null = null;
    for (const s of byName.values()) {
      if (!COUNTABLE.includes(s.name)) continue;
      for (const span of s.spans) {
        const dist = span.end <= i ? i - span.end : span.start - (i + 2);
        if (dist >= 0 && dist <= 4 && (!best || dist < best.dist)) best = { s, span, dist };
      }
    }
    if (best) {
      best.s.count = Math.max(best.s.count ?? 0, n);
      best.s.spans = [{ start: Math.min(best.span.start, i), end: Math.max(best.span.end, i + 2) }];
    }
  }

  return [...byName.values()]
    .sort((a, b) => a.first - b.first)
    .map((s) => {
      const start = s.spans[0].start;
      const severe = [start - 1, start - 2].some((k) => k >= 0 && SEVERE_WORDS.has(tokens[k].norm));
      return {
        name: s.name,
        count: s.count,
        words: herWords(tokens, s.spans[0].start, s.spans[0].end),
        severity: severe ? ("severe" as const) : null, // only when she says so herself
      };
    });
}

function sentenceEnd(tokens: Token[], from: number): number {
  for (let k = from; k < tokens.length; k++) if (tokens[k].endsSentence) return k + 1;
  return tokens.length;
}

function findMissedDoses(tokens: Token[]): { taken: boolean; reason: string | null }[] {
  const doses: { taken: boolean; reason: string | null }[] = [];
  let i = 0;
  while (i < tokens.length) {
    const noun = MEDICINE_NOUNS.find((p) => matchAt(tokens, i, p, true));
    if (!noun) {
      i++;
      continue;
    }
    let found = false;
    for (let j = i + noun.length; j <= i + noun.length + MEDICINE_WINDOW && j < tokens.length; j++) {
      const trig = MEDICINE_TRIGGERS.find((t) => matchAt(tokens, j, t.p, false));
      if (!trig) continue;
      const end = sentenceEnd(tokens, j + trig.p.length - 1);
      const reasonStart = trig.keep ? j : j + trig.p.length;
      const reason = herWords(tokens, reasonStart, end);
      doses.push({ taken: false, reason: reason === "" ? null : reason });
      i = j + trig.p.length;
      found = true;
      break;
    }
    if (!found) i++;
  }
  // English: "didn't take her morning tablet because she felt sick" → reason after the medicine word.
  for (let j = 0; j < tokens.length; j++) {
    const trig = MEDICINE_TRIGGERS_BEFORE.find((t) => matchAt(tokens, j, t.p, false));
    if (!trig) continue;
    for (let k = j + trig.p.length; k <= j + trig.p.length + MEDICINE_WINDOW && k < tokens.length; k++) {
      const noun = MEDICINE_NOUNS.find((p) => matchAt(tokens, k, p, true));
      if (!noun) continue;
      const end = sentenceEnd(tokens, k + noun.length - 1);
      const reason = trig.keep ? herWords(tokens, j, end) : herWords(tokens, k + noun.length, end);
      doses.push({ taken: false, reason: reason === "" ? null : reason });
      j = k + noun.length - 1;
      break;
    }
  }
  return doses;
}

function findDeath(tokens: Token[], patientTerm: string): boolean {
  if (findAll(tokens, DEATH_STRONG, false).length > 0) return true;
  for (const m of findAll(tokens, DEATH_WEAK, false)) {
    let k = m.start - 1;
    while (k >= 0 && FILLER_WORDS.has(tokens[k].norm)) k--;
    if (k >= 0 && (PERSON_WORDS.has(tokens[k].norm) || tokens[k].norm === patientTerm)) return true;
  }
  return false;
}

/** Her words for "since when", e.g. "कल से", "दो दिन से" — the one nearest to दस्त. */
function findDiarrhoeaSince(tokens: Token[]): string | null {
  const diarrhoea = findAll(tokens, SYMPTOM_KEYWORDS.find(([n]) => n === "diarrhoea")![1], true);
  let best: { text: string; dist: number } | null = null;
  for (let k = 0; k < tokens.length; k++) {
    if (!SINCE_WORDS.has(tokens[k].norm)) continue;
    let start = k;
    let hasTimeWord = false;
    while (start - 1 >= 0 && k - start < 3) {
      const w = tokens[start - 1].norm;
      if (TIME_WORDS.has(w)) hasTimeWord = true;
      else if (numberValue(w) === null) break;
      start--;
    }
    if (!hasTimeWord) continue;
    const dist = Math.min(...diarrhoea.map((d) => Math.abs(d.start - k)));
    if (!best || dist < best.dist) best = { text: herWords(tokens, start, k + 1), dist };
  }
  // English: "since yesterday", "for two days", "from last night".
  for (let k = 0; k < tokens.length; k++) {
    if (!SINCE_BEFORE_WORDS.has(tokens[k].norm)) continue;
    let end = k + 1;
    let hasTimeWord = false;
    while (end < tokens.length && end - k <= 4) {
      const w = tokens[end].norm;
      if (TIME_WORDS.has(w)) hasTimeWord = true;
      else if (numberValue(w) === null && !SINCE_FILLERS.has(w)) break;
      end++;
    }
    if (!hasTimeWord) continue;
    const dist = diarrhoea.length ? Math.min(...diarrhoea.map((d) => Math.abs(d.start - k))) : 0;
    if (!best || dist < best.dist) best = { text: herWords(tokens, k, end), dist };
  }
  return best?.text ?? null;
}

/** Her answer to "दस्त कब से हो रहे हैं?": the "since when" words in it, e.g. "कल से". */
export function parseSince(text: string): string | null {
  return findDiarrhoeaSince(tokenize(text));
}

const HOUR_WORDS = new Set(["घंटे", "घंटों", "घंटा", "ghante", "ghanta", "hour", "hours"].map(normalize));
const DAY_WORDS = new Set(["दिन", "दिनों", "din", "dino", "day", "days"].map(normalize));
const WEEK_WORDS = new Set(["हफ्ते", "हफ्तों", "हफ्ता", "सप्ताह", "hafte", "hafta", "week", "weeks"].map(normalize));
const MONTH_WORDS = new Set(["महीने", "महीनों", "महीना", "mahine", "mahina", "month", "months"].map(normalize));
const DAY_BEFORE_YESTERDAY = new Set(["परसों", "parso", "parson"].map(normalize));
const YESTERDAY = new Set(["कल", "kal", "yesterday"].map(normalize));
const SAME_DAY = new Set(["आज", "सुबह", "दोपहर", "शाम", "रात", "aaj", "subah", "raat", "today", "morning", "night"].map(normalize));

/**
 * Rough number of hours in her "since when" words, or null if we can't tell.
 * Leans long when unsure, because this only decides whether to show a warning:
 * - "कल से" (since yesterday) → 36: CLAUDE.md section 8 gives it as an example of over 24 hours.
 * - "दिनों से" with no number → 2 days; "कई घंटों से" → 6 hours.
 * - "आज/सुबह/रात से" → 12 (same day or last night).
 */
export function sinceHours(since: string): number | null {
  const words = tokenize(since).map((t) => t.norm);
  const before = (i: number) => (i > 0 ? numberValue(words[i - 1]) : null);
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (HOUR_WORDS.has(w)) return before(i) ?? 6;
    if (DAY_WORDS.has(w)) return (before(i) ?? 2) * 24;
    if (WEEK_WORDS.has(w)) return (before(i) ?? 1) * 24 * 7;
    if (MONTH_WORDS.has(w)) return (before(i) ?? 1) * 24 * 30;
  }
  if (words.some((w) => DAY_BEFORE_YESTERDAY.has(w))) return 60;
  if (words.some((w) => YESTERDAY.has(w))) return 36;
  if (words.some((w) => SAME_DAY.has(w))) return 12;
  return null;
}

// ---------- Main ----------

export type ParseOptions = {
  patientTerm?: string; // what she calls the patient, also counted as a person word
};

export function parseKeywords(text: string, options: ParseOptions = {}): ParsedEntry {
  const tokens = tokenize(text);

  const seen = { negated: false };
  const symptoms = findSymptoms(tokens, seen);
  const temperatureF = findTemperature(tokens);
  const medicines = findMissedDoses(tokens);
  const patientDied = findDeath(tokens, options.patientTerm ? normalizeWord(options.patientTerm) : "");
  const diarrhoeaSince = symptoms.some((s) => s.name === "diarrhoea") ? findDiarrhoeaSince(tokens) : null;

  const foundSomething = symptoms.length > 0 || temperatureF !== null || medicines.length > 0 || patientDied;
  const isQuestion =
    !foundSomething &&
    tokens.length > 0 &&
    // Not a trailing "?": speech-to-text adds one to statements too ("तबीयत अच्छी है?").
    (QUESTION_WORDS.has(tokens[0].norm) || findAll(tokens, ASK_DOCTOR, false).length > 0);

  // Nothing specific named: "not well" (→ MANJU asks what the trouble is) or a good day (→ saved).
  const vague = !foundSomething && !isQuestion;
  const generallyUnwell = vague && findAll(tokens, UNWELL, false).length > 0;
  const person = options.patientTerm ? normalizeWord(options.patientTerm) : "";
  const aboutHealth = tokens.some((t) => HEALTH_CONTEXT.has(t.norm) || PERSON_WORDS.has(t.norm) || t.norm === person);
  // "उल्टी नहीं हुई" alone: she named a problem only to say it is not there → "कोई तकलीफ़ नहीं बताई".
  const noProblem = vague && !generallyUnwell && ((aboutHealth && findAll(tokens, WELL, false).length > 0) || seen.negated);

  return {
    symptoms,
    temperatureF,
    medicines,
    diarrhoeaSince,
    generallyUnwell,
    noProblem,
    isQuestion,
    patientDied,
    unclear: vague && !generallyUnwell && !noProblem,
    source: "keyword",
  };
}

// English words too: in other languages Sarvam gives her short answers back in English.
const NO_WORDS = new Set(["नहीं", "ना", "न", "गलत", "nahi", "na", "no", "galat", "wrong", "not", "incorrect", "nope"].map(normalize));
const YES_WORDS = new Set(
  ["हां", "हा", "हाँ", "जी", "सही", "ठीक", "बिल्कुल", "हम्म", "haan", "han", "ha", "haa", "yes", "ok", "okay", "sahi", "theek", "right", "correct", "yeah", "yup"].map(
    normalize,
  ),
);

/** Spoken answer to "सही है?": "yes", "no", or null if neither. "सही नहीं" counts as no. */
export function parseYesNo(text: string): "yes" | "no" | null {
  const words = tokenize(text).map((t) => t.norm);
  if (words.some((w) => NO_WORDS.has(w))) return "no";
  if (words.some((w) => YES_WORDS.has(w))) return "yes";
  return null;
}
