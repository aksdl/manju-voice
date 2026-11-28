// Hindi strings — exactly as written in CLAUDE.md section 7. Never invent new Hindi here.
// If a string is missing, add it to the TODO list at the bottom and ask the team.
// {name} = caregiver's name, {patient} = what she calls the patient, {n} = a number.

export type Gender = "f" | "m";

export const hi = {
  pressAndSpeak: "बटन दबाकर बोलिए।",
  thermometerTip: "कीमो के दौरान घर में एक थर्मामीटर ज़रूर रखिए।",
  dailyQuestion: {
    f: "नमस्ते {name} जी। {patient} आज कैसी हैं?",
    m: "नमस्ते {name} जी। {patient} आज कैसे हैं?",
  },
  listening: "सुन रही हूँ...",
  thinking: "समझ रही हूँ...",
  tryDemo: "डेमो देखें",
  readback: "मैंने समझा: {items}। सही है?",
  yes: "हाँ",
  no: "नहीं",
  thanks: "धन्यवाद। {patient} का ख़्याल रखिए।",
  whatIsWrong: "क्या ग़लत है, बताइए।",
  missedDoseAck: "ठीक है, मैंने लिख लिया।",
  feverWarning: "{patient} को बुखार है। कीमो के दौरान यह इमरजेंसी है।",
  redFlagWarning: "यह ख़तरे की निशानी हो सकती है।",
  callNow: "अभी अस्पताल को फ़ोन कीजिए। फ़ोन न लगे तो सबसे पास के अस्पताल जाइए।",
  callHospitalButton: "अस्पताल को फ़ोन",
  dontKnow: "यह मुझे नहीं पता। डॉक्टर से ज़रूर पूछिए।",
  notHeard: "मुझे सुनाई नहीं दिया। फ़ोन पास रखकर दोबारा बोलिए।",
  tempConfirm: "{n} डिग्री बुखार, सही है?",
  tempInvalid: "यह नंबर ठीक नहीं लग रहा। थर्मामीटर में जो नंबर है, वो दोबारा बताइए।",
  feverNoNumber: {
    f: "थर्मामीटर से नाप कर बताइए। थर्मामीटर न हो तो पड़ोसी या आशा दीदी से नपवा लीजिए। अगर {patient} का बदन बहुत गरम है या वो कांप रही हैं, तो इंतज़ार मत कीजिए, अभी अस्पताल को फ़ोन कीजिए।",
    m: "थर्मामीटर से नाप कर बताइए। थर्मामीटर न हो तो पड़ोसी या आशा दीदी से नपवा लीजिए। अगर {patient} का बदन बहुत गरम है या वो कांप रहे हैं, तो इंतज़ार मत कीजिए, अभी अस्पताल को फ़ोन कीजिए।",
  },
  diarrhoeaSince: "दस्त कब से हो रहे हैं?",
  sorry: "मुझे बहुत दुख है।",
} as const;

// Readback item labels (section 7). Used from session 3.
export const readbackLabels = {
  vomiting: "उल्टी",
  vomitingCount: "उल्टी ({n} बार)",
  eatingNone: "खाना नहीं खाया",
  eatingLess: "कम खाया",
  weakness: "कमज़ोरी",
  pain: "दर्द",
  sleep: "नींद नहीं आई",
  mouth_sores: "मुँह में छाले",
  diarrhoea: "दस्त",
  fever: "बुखार",
  feverTemp: "बुखार ({n} डिग्री)",
  breathlessness: "साँस की तकलीफ़",
  bleeding: "ख़ून आना",
  confusion: "बहुत नींद या बेहोशी",
  missedDose: "गोली नहीं ली ({reason})",
} as const;

// Tap-button fallback (section 7). Used from session 6.
export const tapButtons = [
  { symptom: "vomiting", label: "उल्टी" },
  { symptom: "fever", label: "बुखार" },
  { symptom: "weakness", label: "कमज़ोरी" },
  { symptom: "pain", label: "दर्द" },
  { symptom: "breathlessness", label: "साँस की तकलीफ़" },
] as const;

// What she calls the patient. "अम्मा" is from the spec; मम्मी and पापा are plain
// Devanagari spellings of Mummy / Papa — TODO: team to confirm.
export const patientTerms = [
  { value: "अम्मा", en: "Amma", gender: "f" as Gender },
  { value: "मम्मी", en: "Mummy", gender: "f" as Gender },
  { value: "पापा", en: "Papa", gender: "m" as Gender },
];

/** Replace {key} placeholders. */
export function fill(text: string, vars: Record<string, string | number>): string {
  return text.replace(/\{(\w+)\}/g, (match, key: string) => (key in vars ? String(vars[key]) : match));
}

// TODO (needs Hindi from the team — shown in English for now, see lib/strings/en.ts `ui`):
// - Setup screen: title, "Your name", "What do you call the patient?", "Other",
//   "Patient is: Female / Male", "Hospital name", "Hospital phone", "Save"
// - Home: "Report for doctor", "Load demo data"
// - Message when the browser has no speech recognition / mic is blocked (session 6)
