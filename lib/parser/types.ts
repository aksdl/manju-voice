// The shape both parsers (keyword and, later, LLM) return. See CLAUDE.md section 6.

export type SymptomName =
  | "vomiting"
  | "eating"
  | "weakness"
  | "pain"
  | "sleep"
  | "mouth_sores"
  | "diarrhoea"
  | "fever"
  | "breathlessness"
  | "bleeding"
  | "confusion"
  // Added 29 Nov 2026 from the UKONS 24-hour triage tool v3 (see lib/rules.ts):
  | "chest_pain"
  | "no_fluids" // can't drink / can't keep water down
  | "no_urine" // little or no urine
  | "chills" // shivering / chills / feeling very cold — an infection sign during chemo, even without fever
  | "other";

export type Symptom = {
  name: SymptomName;
  count: number | null;
  words: string; // her own words for this symptom
  severity: "mild" | "moderate" | "severe" | null;
};

export type ParsedEntry = {
  symptoms: Symptom[];
  temperatureF: number | null;
  medicines: { taken: boolean; reason: string | null }[];
  diarrhoeaSince: string | null; // her words, e.g. "कल से"
  // LLM only: the same duration in simple Hindi words, for languages the Hindi rules can't read
  // (e.g. Bengali "গতকাল থেকে" → "कल से"). The fixed rules use it only when they can't read diarrhoeaSince.
  diarrhoeaSinceHi?: string | null;
  // "Not well" without naming any problem ("आज तबीयत ठीक नहीं है"): MANJU asks what the trouble is. Nothing saved.
  generallyUnwell?: boolean;
  // A good day in her words ("आज तबीयत अच्छी है") with no problem named: saved as "no problem reported".
  noProblem?: boolean;
  isQuestion: boolean;
  patientDied: boolean;
  unclear: boolean;
  source: "keyword" | "llm";
};
