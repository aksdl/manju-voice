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
  // Not in section 7: written by Claude Code, approved by the team (29 Nov 2026).
  // She says the patient is unwell but names nothing ("आज तबीयत ठीक नहीं है").
  askWhatsWrong: "{patient} को क्या तकलीफ़ है? जैसे उल्टी, बुखार, दर्द या कमज़ोरी — बताइए, या नीचे बटन दबाइए।",
  // Heard her, but could not understand (notHeard is only for silence / noise).
  notUnderstood: "मैं ठीक से समझ नहीं पाई। दोबारा बोलिए, या नीचे बटन दबाइए।",
  // After dontKnow: offer to save her question for the doctor (approved by the team, 29 Nov 2026).
  askSaveQuestion: "क्या यह सवाल डॉक्टर के लिए लिख लूँ?",
  // Her question read back word for word before it is saved (she may not read). DRAFT (30 Nov 2026).
  questionReadback: "मैं डॉक्टर के लिए यह सवाल लिखूँगी: {q} सही है?",
  sayQuestionAgain: "ठीक है, सवाल दोबारा बोलिए।",
  dontSave: "रहने दीजिए",
  // Record the doctor's own spoken instructions, replay them at home, print them on the report.
  // Approved by the user (11 Dec 2026). MANJU only stores and repeats the doctor's words.
  doctorNotePrompt: "डॉक्टर जो कह रहे हैं, अभी बोलिए।",
  doctorNoteReadback: "डॉक्टर ने यह कहा — {text}। सही है?",
  // The next hospital date she must not miss. Spoken reminder; DRAFT by Claude Code (12 Dec 2026).
  nextVisitReminder: "{patient} को {date} को अस्पताल जाना है।",
  // Amber (UKONS "review within 24 hours"). DRAFT by Claude Code, for the team's review (29 Nov 2026).
  amberWarning: "यह आज ही अस्पताल को बताना ज़रूरी है। आज ही फ़ोन कीजिए।",
  // Spoken after a warning while the 🔊 button pulses (she may not read). The team's wording (30 Nov 2026).
  hearAgain: "दोबारा सुनने के लिए ये बटन दबाएं।",
  // Spoken guide on Home, once after setup; each part pulses while named. DRAFT (30 Nov 2026).
  guideMic: "बात बताने के लिए यह नीला बटन दबाकर बोलिए।",
  guideCall: "किसी भी परेशानी में यह लाल बटन दबाकर अस्पताल को फ़ोन कीजिए।",
  guideReport: "डॉक्टर के पास जाने से पहले यह बटन दबाइए।",
  guideMoney: "इलाज के ख़र्च में सरकारी मदद के लिए यह बटन दबाइए।",
  guideAgain: "यह सब दोबारा सुनने के लिए ऊपर का यह बटन दबाइए।",
  guideStop: "मेरी बात बीच में रोकनी हो, तो यह बटन दबाइए।", // draft by Claude Code, approved by the team (12 Dec 2026)
  severe: "बहुत ज़्यादा", // "दर्द (बहुत ज़्यादा)"; DRAFT
  // Weekly "how are you?" for the caregiver — gender-neutral. DRAFT for the team's review (29 Nov 2026).
  carerAsk: "{name} जी, अपना भी ध्यान रखिए। आपका मन कैसा है?",
  carerOk: "ठीक है",
  carerHard: "मुश्किल है",
  carerOkReply: "अच्छा लगा सुनकर। अपना ध्यान रखिए।",
  carerHardReply: "ऐसे समय में किसी से बात करने से मदद मिलती है। टेली-मानस पर मुफ़्त बात कीजिए: 14416। दिन-रात, आपकी भाषा में।",
  callTeleManas: "टेली-मानस को फ़ोन (14416)",
  listenReport: "डॉक्टर से मिलने से पहले सुनिए", // spoken report; DRAFT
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
  noProblem: "कोई तकलीफ़ नहीं बताई", // a good day; approved by the team (29 Nov 2026)
  // New red flags (UKONS), written by Claude Code, approved with them by the team (29 Nov 2026):
  chest_pain: "सीने में दर्द",
  no_fluids: "पानी भी न पी पाना",
  no_urine: "पेशाब न आना",
  // Draft by Claude Code, approved by the team (12 Dec 2026):
  chills: "कंपकंपी / ठंड लगना",
  lowTemp: "तापमान बहुत कम ({n} डिग्री)", // draft by Claude Code, approved by the team (12 Dec 2026)
} as const;

// Tap-button fallback (section 7). Used from session 6.
export const tapButtons = [
  { symptom: "vomiting", label: "उल्टी" },
  { symptom: "fever", label: "बुखार" },
  { symptom: "weakness", label: "कमज़ोरी" },
  { symptom: "pain", label: "दर्द" },
  { symptom: "breathlessness", label: "साँस की तकलीफ़" },
] as const;

// Screen labels NOT in section 7. Written by Claude Code with the team's OK (28 Nov 2026),
// because they are simple form labels, not spoken safety messages. A native speaker may polish them.
export const hiUi = {
  setupTitle: "MANJU शुरू कीजिए",
  setupSubtitle: "यह सिर्फ़ एक बार भरना है। घर का कोई भी सदस्य मदद कर सकता है।",
  yourName: "आपका नाम",
  patientTerm: "मरीज़ को घर में किस नाम से बुलाते हैं?",
  other: "कुछ और",
  otherPlaceholder: "हिंदी में लिखिए, जैसे दादी",
  patientGender: "मरीज़",
  female: "महिला",
  male: "पुरुष",
  hospitalName: "अस्पताल का नाम",
  hospitalPhone: "अस्पताल का फ़ोन नंबर",
  save: "सेव कीजिए",
  required: "यह भरना ज़रूरी है।",
  reportButton: "डॉक्टर के लिए रिपोर्ट",
  doctorNoteButton: "डॉक्टर की बात रिकॉर्ड कीजिए",
  doctorNotesHeading: "डॉक्टर की बातें",
  nextVisitButton: "अगली अस्पताल की तारीख़", // set the next visit date; DRAFT (12 Dec 2026)
  prescriptionButton: "दवा की पर्ची की फ़ोटो", // photo of the prescription / bill; DRAFT (12 Dec 2026)
  prescriptionHeading: "दवा की पर्ची", // DRAFT (12 Dec 2026)
  photoNotSaved: "फ़ोटो सेव नहीं हुई। फ़ोन में जगह कम है।", // storage full; DRAFT (12 Dec 2026)
  loadDemoButton: "डेमो डेटा लोड कीजिए",
  startOver: "फिर से शुरू कीजिए", // demo only; draft by Claude Code, approved by the team (12 Dec 2026)
  noSpeechSupport: "बोलकर लिखने के लिए Google Chrome चाहिए। यह पेज Chrome में खोलिए।",
  whyWarning: "यह चेतावनी क्यों?", // red screen; DRAFT, for the team's review (29 Nov 2026)
  sourcesLink: "जानकारी के स्रोत", // DRAFT, for the team's review (29 Nov 2026)
  // Redesign (29 Nov 2026). DRAFT by Claude Code, for the team's review.
  weekTitle: "पिछले 7 दिन",
  todayDone: "आज की बात लिख ली है",
  dayNothing: "इस दिन कुछ नहीं लिखा गया।", // DRAFT (30 Nov 2026): a day with no check-in, on the day card
  next: "आगे",
  tagline: "रोज़ बस बोलिए। MANJU लिख लेगी, ख़तरे पर बताएगी, और डॉक्टर के लिए रिपोर्ट बनाएगी।",
  speakLanguage: "या अपनी भाषा में कुछ भी बोलिए", // welcome mic: choose the language by speaking; DRAFT
  speakYourLanguage: "अपनी भाषा में बोलिए।", // spoken welcome, after "नमस्ते"; DRAFT
  // Setup by voice (she may not read or write). DRAFT by Claude Code, for the team's review (30 Nov 2026).
  // "बोलिए या लिखिए" — she may speak or type (the team's request, 30 Nov 2026). DRAFT.
  askName: "आपका नाम क्या है? बोलिए या लिखिए।",
  askTerm: "मरीज़ को घर में किस नाम से बुलाते हैं? बोलिए या नीचे से चुनिए।",
  askGender: "मरीज़ महिला हैं या पुरुष? बोलिए या नीचे से चुनिए।",
  askHospitalName: "अस्पताल का नाम बोलिए या लिखिए।",
  askHospitalPhone: "अस्पताल का फ़ोन नंबर बोलिए या लिखिए।",
  // Daily check-in by typing (a family member who prefers typing). DRAFT.
  typeInstead: "लिखकर बताइए",
  typePlaceholder: "यहाँ लिखिए, जैसे: आज दो बार उल्टी हुई",
  send: "भेजिए",
  setupReadback: "मैंने लिखा: {name} जी। मरीज़: {patient}। अस्पताल: {hospital}। फ़ोन: {phone}। सही है?",
  back: "वापस जाइए", // red warning screen, sorry screen, report; added with the team's OK (28 Nov 2026)
  // Shown and spoken when Chrome blocks the mic. Written by Claude Code, kept with the team's OK (28 Nov 2026).
  micDenied: "माइक बंद है। ऊपर पते के पास ताले 🔒 पर दबाइए, माइक्रोफ़ोन चालू कीजिए, फिर पेज दोबारा खोलिए। या नीचे के बटन दबाइए।",
} as const;

// What she calls the patient. "अम्मा" is from the spec; मम्मी and पापा are the
// standard Devanagari spellings of Mummy / Papa.
export const patientTerms = [
  { value: "अम्मा", en: "Amma", gender: "f" as Gender },
  { value: "मम्मी", en: "Mummy", gender: "f" as Gender },
  { value: "पापा", en: "Papa", gender: "m" as Gender },
];

/** Replace {key} placeholders. */
export function fill(text: string, vars: Record<string, string | number>): string {
  return text.replace(/\{(\w+)\}/g, (match, key: string) => (key in vars ? String(vars[key]) : match));
}
