// Voice commands: when she is stuck, she can just say where she wants to go.
// "मुझे वापस ले जाइए" → Home · "रहने दो" → stop, save nothing · "फिर से बोलिए" → repeat
// "मदद चाहिए" → the spoken guide · "अस्पताल को फ़ोन करो" / "बचाओ" → the Call button
// "रिपोर्ट दिखाओ" → the doctor report · "पैसों की मदद" → help with costs · "बांग्ला में बोलो" → language.
//
// Safety: a real health report always wins. A phrase is a command only when the sentence is short and
// has no symptom, temperature, medicine or death words in it ("उल्टी बंद नहीं हो रही" is a symptom,
// "बाल कब तक वापस आएंगे?" is a question). Hindi, Hinglish and English (other languages arrive here in
// English when Sarvam translates her short answers).
//
// Imports use the ".ts" extension so the Node test runner can load this file directly.

import { normalize, parseKeywords } from "./keywords.ts";

export type Command =
  | { kind: "home" } // go back / go to Home
  | { kind: "cancel" } // stop, save nothing
  | { kind: "repeat" } // say that again
  | { kind: "help" } // what do I do here?
  | { kind: "call" } // call the hospital / emergency
  | { kind: "report" } // open the doctor report
  | { kind: "money" } // help with costs
  | { kind: "language"; lang: string | null }; // switch language (null: let her choose)

const MAX_WORDS = 9;

// Normalized like the keyword parser (no nukta, chandrabindu → anusvara, lower case), punctuation removed.
const clean = (s: string) =>
  normalize(s)
    .replace(/[।|,.?!"“”‘’'()\-–—:;]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
const list = (words: string[]) => words.map(clean);

// Order matters: the first group that matches wins.
const GROUPS: { kind: Exclude<Command["kind"], "language">; phrases: string[] }[] = [
  {
    kind: "call",
    phrases: list([
      "अस्पताल को फ़ोन", "अस्पताल फ़ोन", "डॉक्टर को फ़ोन", "फ़ोन लगा", "फ़ोन करो", "फ़ोन कीजिए", "फ़ोन कर दो", "कॉल करो", "कॉल कीजिए",
      "बचाओ", "बचाइए", "इमरजेंसी", "एमरजेंसी", "हालत बहुत खराब", "हालत बहुत ख़राब", "एम्बुलेंस", "एंबुलेंस",
      "call hospital", "call the hospital", "call doctor", "call the doctor", "emergency", "ambulance", "save her", "save him",
      "hospital ko phone", "phone lagao", "phone karo", "bachao",
    ]),
  },
  {
    kind: "money",
    phrases: list([
      "पैसों की मदद", "पैसे की मदद", "पैसा चाहिए", "पैसे चाहिए", "खर्च", "ख़र्च", "आयुष्मान", "सरकारी मदद", "सरकारी योजना",
      "money help", "help with money", "help with costs", "treatment cost", "ayushman", "paise ki madad", "paison ki madad",
    ]),
  },
  {
    kind: "report",
    phrases: list([
      "रिपोर्ट दिखा", "रिपोर्ट खोल", "रिपोर्ट सुना", "रिपोर्ट चाहिए", "रिपोर्ट दे", "डॉक्टर वाली रिपोर्ट", "डॉक्टर के लिए रिपोर्ट", "रिपोर्ट पर ले",
      "show report", "show the report", "open report", "open the report", "doctor report", "report for doctor", "report dikhao", "report kholo",
    ]),
  },
  {
    kind: "repeat",
    phrases: list([
      "फिर से बोल", "फिर से बोलिए", "फिर से बताइए", "फिर से सुना", "दोबारा बोल", "दोबारा बताइए", "दोबारा सुना", "फिर से कहिए", "एक बार और",
      "क्या कहा", "क्या बोला", "क्या बोली", "सुनाई नहीं दिया", "सुनाई नहीं दी", "समझ नहीं आया", "समझ नहीं आई", "समझी नहीं", "समझा नहीं",
      "repeat", "say again", "say that again", "say it again", "again please", "what did you say", "didn't hear", "did not hear", "pardon",
      "phir se bolo", "dobara bolo", "kya kaha", "samajh nahi aaya",
    ]),
  },
  {
    kind: "help",
    phrases: list([
      "मदद चाहिए", "मदद करो", "मदद कीजिए", "मेरी मदद", "क्या करूं", "क्या करूँ", "क्या करना है", "कैसे चला", "कैसे इस्तेमाल", "कैसे करते हैं",
      "समझ नहीं आ रहा", "समझ नहीं आ रही", "कुछ समझ नहीं",
      "help", "how to use", "how does this work", "what do i do", "what should i do", "madad chahiye", "kya karu", "kya karun",
    ]),
  },
  {
    kind: "cancel",
    phrases: list([
      "रहने दो", "रहने दीजिए", "रहने दें", "छोड़ो", "छोड़िए", "छोड़ दो", "छोड़ दीजिए", "बंद करो", "बंद कीजिए", "बंद कर दो", "बाद में",
      "कुछ नहीं बताना", "अभी नहीं", "exit", "cancel", "stop", "leave it", "not now", "later", "rehne do", "chhodo", "band karo", "baad mein",
    ]),
  },
  {
    kind: "home",
    phrases: list([
      "वापस ले", "वापस जा", "वापस चल", "वापस करो", "पीछे जा", "पीछे ले", "पीछे चल", "होम", "मेन पेज", "मुख्य पेज", "पहले पेज", "शुरू में",
      "शुरुआत में", "पहली स्क्रीन", "go back", "back", "home", "main page", "main screen", "start again", "wapas le", "wapas ja", "wapas chal",
      "vapas le", "vapas ja", "piche ja", "peeche ja",
    ]),
  },
];

// "बांग्ला में बोलो", "English में बात करो", "speak in Tamil", "भाषा बदलो".
const LANGUAGE_NAMES: { lang: string; names: string[] }[] = [
  { lang: "hi-IN", names: ["हिंदी", "हिन्दी", "hindi"] },
  { lang: "en-IN", names: ["अंग्रेजी", "अंग्रेज़ी", "इंग्लिश", "english"] },
  { lang: "bn-IN", names: ["बांग्ला", "बंगाली", "बंगला", "bengali", "bangla"] },
  { lang: "od-IN", names: ["ओड़िया", "उड़िया", "ओडिया", "उडिया", "odia", "oriya"] },
  { lang: "ta-IN", names: ["तमिल", "tamil"] },
  { lang: "te-IN", names: ["तेलुगु", "तेलगु", "telugu"] },
  { lang: "kn-IN", names: ["कन्नड़", "कन्नड", "kannada"] },
  { lang: "ml-IN", names: ["मलयालम", "malayalam"] },
  { lang: "mr-IN", names: ["मराठी", "marathi"] },
  { lang: "gu-IN", names: ["गुजराती", "gujarati"] },
  { lang: "pa-IN", names: ["पंजाबी", "punjabi"] },
].map((l) => ({ lang: l.lang, names: list(l.names) }));
const LANGUAGE_VERBS = list(["में बोल", "में बात", "में कर", "में सुना", "भाषा", "language", "speak", "talk", "mein bolo", "mein baat"]);

// Whole-word / whole-phrase match (so "back" does not match "backache", "होम" not "होमियोपैथी").
const has = (text: string, phrase: string) => ` ${text} `.includes(` ${phrase} `) || (phrase.includes(" ") && text.includes(phrase));

/** The command in what she said, or null (then it is a normal check-in or answer). */
export function detectCommand(said: string): Command | null {
  const text = clean(said);
  if (!text) return null;
  const words = text.split(" ").length;
  if (words > MAX_WORDS) return null;

  // A real health report always wins.
  const k = parseKeywords(said);
  if (k.symptoms.some((s) => s.name !== "other") || k.temperatureF !== null || k.medicines.length > 0 || k.patientDied) return null;

  // Language: a language name together with "में बोलो / भाषा / speak in", or "भाषा बदलो" alone.
  const named = LANGUAGE_NAMES.find((l) => l.names.some((n) => has(text, n)));
  if (named && (LANGUAGE_VERBS.some((v) => text.includes(v)) || has(text, "in"))) return { kind: "language", lang: named.lang };
  if (["भाषा बदल", "language बदल", "change language", "change the language", "bhasha badlo"].map(clean).some((p) => text.includes(p))) {
    return { kind: "language", lang: null };
  }

  for (const g of GROUPS) {
    if (g.phrases.some((p) => has(text, p) || (p.length > 3 && !/^[a-z ]+$/.test(p) && text.includes(p)))) return { kind: g.kind } as Command;
  }
  return null;
}
