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
  isQuestion: boolean;
  patientDied: boolean;
  unclear: boolean;
  source: "keyword" | "llm";
};
