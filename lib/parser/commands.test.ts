// Voice command tests. Run: npm test

import { test } from "node:test";
import assert from "node:assert/strict";
import { detectCommand } from "./commands.ts";

const kind = (s: string) => detectCommand(s)?.kind ?? null;

test("go back / go home", () => {
  for (const s of ["मुझे वापस ले जाइए", "होम पेज पे ले चलो", "पीछे जाना है", "वापस जाओ", "go back", "take me home", "main page please", "wapas le chalo"]) {
    assert.equal(kind(s), "home", s);
  }
});

test("stop / cancel / exit", () => {
  for (const s of ["रहने दो", "रहने दीजिए", "छोड़ो", "बंद करो", "मुझे exit करना है", "बाद में", "cancel", "stop"]) assert.equal(kind(s), "cancel", s);
});

test("repeat", () => {
  for (const s of ["फिर से बोलिए", "क्या कहा?", "सुनाई नहीं दिया", "समझ नहीं आया", "दोबारा बोलो", "repeat please", "say that again"]) {
    assert.equal(kind(s), "repeat", s);
  }
});

test("help", () => {
  for (const s of ["मदद चाहिए", "अब क्या करूँ?", "ये कैसे चलाते हैं", "कुछ समझ नहीं आ रहा", "help", "what do I do"]) assert.equal(kind(s), "help", s);
});

test("call the hospital / emergency", () => {
  for (const s of ["अस्पताल को फ़ोन करो", "डॉक्टर को फ़ोन लगाओ", "बचाओ", "इमरजेंसी है", "हालत बहुत खराब है", "call the hospital", "emergency"]) {
    assert.equal(kind(s), "call", s);
  }
});

test("report and money help", () => {
  for (const s of ["रिपोर्ट दिखाओ", "डॉक्टर वाली रिपोर्ट खोलो", "show the report"]) assert.equal(kind(s), "report", s);
  for (const s of ["पैसों की मदद चाहिए", "इलाज का ख़र्च", "आयुष्मान कार्ड के बारे में", "help with costs"]) assert.equal(kind(s), "money", s);
});

test("language", () => {
  assert.deepEqual(detectCommand("बांग्ला में बोलो"), { kind: "language", lang: "bn-IN" });
  assert.deepEqual(detectCommand("English में बात करो"), { kind: "language", lang: "en-IN" });
  assert.deepEqual(detectCommand("speak in Tamil"), { kind: "language", lang: "ta-IN" });
  assert.deepEqual(detectCommand("भाषा बदलो"), { kind: "language", lang: null });
});

test("a real health report or question is never a command", () => {
  for (const s of [
    "उल्टी बंद नहीं हो रही", // symptom with "बंद"
    "अम्मा के बाल कब तक वापस आएंगे?", // a question with "वापस"
    "खाने के बाद में तीन बार उल्टी हुई", // symptom with "बाद में"
    "बुखार है 101 डिग्री, अस्पताल को फ़ोन करूँ?", // temperature wins
    "पीठ में दर्द है, वापस आ गया", // symptom
    "अम्मा ने सुबह की गोली नहीं ली, बाद में दूँगी", // missed dose wins
    "आज अम्मा की तबीयत अच्छी है",
    "हाँ",
    "नहीं",
    "रात में तीन बार उल्टी हुई, बहुत कमजोरी है, खाना भी नहीं खाया और रात भर नींद नहीं आई", // long check-in
  ]) {
    assert.equal(kind(s), null, s);
  }
});
