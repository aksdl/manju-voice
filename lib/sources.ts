// Every warning rule, why it exists, and where it comes from — one list, used by the red screen's
// "Why this warning?" and by the /sources page. English: it is for doctors, judges and reviewers.
// Sources checked on 29 Nov 2026.
//
// Imports use the ".ts" extension so the Node test runner can load this file directly.

import type { WarningReason } from "./rules.ts";
import type { SymptomName } from "./parser/types";

export type Source = { name: string; url: string; quote?: string };

export const SOURCES = {
  cdcFever: {
    name: "CDC — Information for patients getting chemotherapy",
    url: "https://www.cdc.gov/cancer-preventing-infections/patients/",
    quote: "Call your doctor right away if you have a temperature of 100.4ºF (38ºC) or higher.",
  },
  cdcEmergency: {
    name: "CDC — Preventing infections in cancer patients",
    url: "https://www.cdc.gov/cancer/features/preventing-infections.html",
    quote: "If you get a fever during your chemotherapy treatment, it's a medical emergency.",
  },
  ukons: {
    name: "UK Oncology Nursing Society — 24-hour triage assessment tool, version 3 (Dec 2024)",
    url: "https://ukons.org/news/24-hour-triage-toolkit-version-3-its-here",
  },
  mayoDiarrhoea: {
    name: "Mayo Clinic — Diarrhea: cancer-related causes and how to cope",
    url: "https://www.mayoclinic.org/diseases-conditions/cancer/in-depth/diarrhea/art-20044799",
    quote: "Contact your provider for diarrhea or cramps lasting more than a day.",
  },
  nciDiarrhoea: {
    name: "National Cancer Institute — Diarrhea and cancer treatment",
    url: "https://www.cancer.gov/about-cancer/treatment/side-effects/diarrhea",
  },
  ctcae: {
    name: "NCI — Common Terminology Criteria for Adverse Events (CTCAE)",
    url: "https://ctep.cancer.gov/protocoldevelopment/electronic_applications/ctc.htm",
  },
  proCtcae: {
    name: "NCI — Patient-Reported Outcomes version of CTCAE (PRO-CTCAE)",
    url: "https://healthcaredelivery.cancer.gov/pro-ctcae/",
  },
} satisfies Record<string, Source>;

export type RuleInfo = { rule: string; why: string; sources: Source[] };

const SYMPTOM_RULES: Partial<Record<SymptomName, RuleInfo>> = {
  breathlessness: {
    rule: "Any trouble breathing",
    why: "UKONS treats shortness of breath at rest as urgent. MANJU warns on any mention, to be safe.",
    sources: [SOURCES.ukons],
  },
  bleeding: {
    rule: "Any bleeding",
    why: "UKONS: bleeding that does not stop needs urgent assessment. MANJU warns on any mention, to be safe.",
    sources: [SOURCES.ukons],
  },
  confusion: {
    rule: "Very sleepy, fainting or confused",
    why: "UKONS: severe confusion or a changed level of consciousness needs urgent assessment.",
    sources: [SOURCES.ukons],
  },
  chest_pain: {
    rule: "Chest pain",
    why: "UKONS: chest pain always needs urgent assessment in an emergency department.",
    sources: [SOURCES.ukons],
  },
  no_fluids: {
    rule: "Cannot drink or keep water down",
    why: "UKONS: not able to eat or drink, with less urine, is a high grade (risk of dehydration).",
    sources: [SOURCES.ukons],
  },
  no_urine: {
    rule: "Little or no urine",
    why: "UKONS: little or no urine output is the highest grade for urinary problems.",
    sources: [SOURCES.ukons],
  },
};

const FEVER: RuleInfo = {
  rule: "Temperature of 100.4°F (38°C) or higher",
  why: "During chemotherapy the body fights infection less well; CDC calls a fever during chemotherapy a medical emergency.",
  sources: [SOURCES.cdcFever, SOURCES.cdcEmergency],
};
const VOMITING_COUNT: RuleInfo = {
  rule: "Vomiting 6 or more times in a day",
  why: "UKONS grades 6–10 episodes in 24 hours as grade 3 (needs assessment).",
  sources: [SOURCES.ukons],
};
const DIARRHOEA_COUNT: RuleInfo = {
  rule: "Diarrhoea 7 or more times in a day",
  why: "UKONS grades 7–9 episodes a day above normal as grade 3 (needs assessment).",
  sources: [SOURCES.ukons],
};
const DIARRHOEA_LONG: RuleInfo = {
  rule: "Diarrhoea for more than 24 hours",
  why: "Diarrhoea lasting more than a day should be reported; severe diarrhoea can cause dangerous dehydration.",
  sources: [SOURCES.mayoDiarrhoea, SOURCES.nciDiarrhoea],
};

/** Why a red screen was shown, with its sources. */
export function ruleInfo(r: WarningReason): RuleInfo {
  switch (r.kind) {
    case "fever":
      return FEVER;
    case "diarrhoea":
      return DIARRHOEA_LONG;
    case "count":
      return r.name === "vomiting" ? VOMITING_COUNT : DIARRHOEA_COUNT;
    case "symptom":
      return SYMPTOM_RULES[r.name] ?? { rule: r.name, why: "", sources: [] };
  }
}

/** All rules, for the /sources page. */
export const ALL_RULES: RuleInfo[] = [
  FEVER,
  ...(["breathlessness", "chest_pain", "bleeding", "confusion", "no_fluids", "no_urine"] as SymptomName[]).map((n) => SYMPTOM_RULES[n]!),
  VOMITING_COUNT,
  DIARRHOEA_COUNT,
  DIARRHOEA_LONG,
];
