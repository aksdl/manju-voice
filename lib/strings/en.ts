// English hints shown in small grey text under the Hindi lines (demo mode / hints toggle),
// plus English placeholders for UI labels whose Hindi is still TODO (see hi.ts).

import { patientTerms } from "./hi.ts";

export const enHints = {
  pressAndSpeak: "Tap the button and speak.",
  thermometerTip: "During chemo, always keep a thermometer at home.",
  dailyQuestion: "Hello {name} ji. How is {patient} today?",
  listening: "Listening...",
  thinking: "Understanding...",
  tryDemo: "Try the demo",
  readback: "I understood: {items}. Is that right?",
  yes: "Yes",
  no: "No",
  thanks: "Thank you. Take care of {patient}.",
  whatIsWrong: "Tell me what is wrong.",
  missedDoseAck: "Okay, I have written it down.",
  feverWarning: "{patient} has a fever. During chemo this is an emergency.",
  redFlagWarning: "This may be a danger sign.",
  callNow: "Call the hospital now. If the call does not connect, go to the nearest hospital.",
  callHospitalButton: "Call hospital",
  dontKnow: "I don't know this. Please ask the doctor.",
  notHeard: "I could not hear you. Hold the phone closer and speak again.",
  tempConfirm: "{n} degrees fever, is that right?",
  tempInvalid: "This number does not look right. Tell me the number on the thermometer again.",
  feverNoNumber:
    "Measure with a thermometer and tell me. If you have no thermometer, ask a neighbour or the ASHA worker to measure. If {patient} feels very hot or is shivering, do not wait: call the hospital now.",
  diarrhoeaSince: "Since when has the diarrhoea been going on?",
  sorry: "I am very sorry.",
  askWhatsWrong: "What is troubling {patient}? For example vomiting, fever, pain or weakness. Tell me, or tap a button below.",
  notUnderstood: "I could not understand that well. Please say it again, or tap a button below.",
  askSaveQuestion: "Shall I write this question down for the doctor?",
  amberWarning: "The hospital needs to know about this today. Please call them today.",
  severe: "severe",
  carerAsk: "{name} ji, take care of yourself too. How are you feeling?",
  carerOk: "I'm okay",
  carerHard: "It's hard",
  carerOkReply: "Good to hear. Take care of yourself.",
  carerHardReply: "At times like this, talking to someone helps. Call Tele-MANAS free on 14416 — day and night, in your language.",
  callTeleManas: "Call Tele-MANAS (14416)",
  listenReport: "Listen before the doctor visit",
} as const;

// English hints for the readback item labels (same keys as readbackLabels in hi.ts).
export const enReadbackLabels = {
  vomiting: "Vomiting",
  vomitingCount: "Vomiting ({n} times)",
  eatingNone: "Did not eat",
  eatingLess: "Ate less",
  weakness: "Weakness",
  pain: "Pain",
  sleep: "Could not sleep",
  mouth_sores: "Mouth sores",
  diarrhoea: "Diarrhoea",
  fever: "Fever",
  feverTemp: "Fever ({n} °F)",
  breathlessness: "Trouble breathing",
  bleeding: "Bleeding",
  confusion: "Very sleepy or fainting",
  missedDose: "Missed dose ({reason})",
  noProblem: "No problem reported",
  chest_pain: "Chest pain",
  no_fluids: "Can't drink / keep water down",
  no_urine: "Little or no urine",
} as const;

// English for the screen labels: shown as hints under the Hindi in `hiUi` (hi.ts),
// plus a few English-only lines (demo hint for judges, hints toggle, demo-loaded note, report buttons).
export const ui = {
  setupTitle: "Set up MANJU",
  setupSubtitle: "One time only. A family member can help fill this in.",
  demoHint: "Judges: tap here to see MANJU with a demo profile.",
  yourName: "Your name",
  patientTerm: "What do you call the patient?",
  other: "Other",
  otherPlaceholder: "Type in Hindi, e.g. दादी",
  patientGender: "Patient is",
  female: "Female",
  male: "Male",
  hospitalName: "Hospital name",
  hospitalPhone: "Hospital phone",
  save: "Save",
  required: "Please fill in this field.",
  reportButton: "Report for doctor",
  loadDemoButton: "Load demo data",
  demoLoaded: "Demo data loaded: 21 days. Tap “Report for doctor” to see it.",
  printButton: "Print / Save as PDF",
  shareWhatsApp: "Share on WhatsApp",
  copyText: "Copy as text",
  visitDone: "Doctor visit done — clear questions",
  englishHints: "English hints",
  noSpeechSupport: "Voice input needs Google Chrome. Please open this page in Chrome.",
  whyWarning: "Why this warning?",
  sourcesLink: "Sources & safety",
  back: "Back",
  micDenied:
    "The microphone is blocked. Tap the lock 🔒 next to the address at the top, turn on Microphone, then reload the page. Or tap the buttons below.",
  tapInstead: "Or tap what is happening:",
  hospitalNumber: "Hospital number",
} as const;

/** English name for the patient term, for hints (e.g. अम्मा → Amma). */
export function patientTermEn(term: string): string {
  return patientTerms.find((t) => t.value === term)?.en ?? term;
}
