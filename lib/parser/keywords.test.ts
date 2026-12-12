// Parser tests. Run: npm test   (uses Node's built-in test runner, no extra packages)

import { test } from "node:test";
import assert from "node:assert/strict";
import { normalize, parseKeywords, parseSince, parseYesNo } from "./keywords.ts";

const names = (text: string) => parseKeywords(text).symptoms.map((s) => s.name);
const symptom = (text: string, name: string) => parseKeywords(text).symptoms.find((s) => s.name === name);

// ---- "It is NOT there" (negation) ----

test("negation: a symptom she says is not there is not logged", () => {
  assert.deepEqual(names("उल्टी नहीं हुई"), []);
  assert.equal(parseKeywords("उल्टी नहीं हुई").noProblem, true); // read back as "कोई तकलीफ़ नहीं बताई"
  assert.deepEqual(names("आज उल्टी नहीं हुई, बुखार भी नहीं है"), []);
  assert.deepEqual(names("उल्टी नही हुई लेकिन दस्त हो रहे हैं"), ["diarrhoea"]);
  assert.deepEqual(names("दर्द नहीं है पर बहुत कमजोरी है"), ["weakness"]);
  assert.deepEqual(names("ulti nahi hui"), []);
  assert.deepEqual(names("no vomiting today"), []);
  assert.deepEqual(names("she did not vomit"), []);
  assert.deepEqual(names("she hasn't had any fever"), []);
  assert.deepEqual(names("no fever but she is very weak"), ["weakness"]);
});

test("negation never hides a danger sign that is really there", () => {
  assert.deepEqual(names("खून नहीं रुक रहा"), ["bleeding"]); // bleeding won't stop
  assert.deepEqual(names("उल्टी नहीं रुक रही"), ["vomiting"]); // vomiting won't stop
  assert.deepEqual(names("she can't stop vomiting"), ["vomiting"]);
  assert.deepEqual(names("सांस नहीं ले पा रही"), ["breathlessness"]);
  assert.deepEqual(names("सुबह से पेशाब नहीं हुआ"), ["no_urine"]);
  assert.deepEqual(names("भूख नहीं है"), ["eating"]);
  assert.deepEqual(names("कुछ नहीं खाया"), ["eating"]);
  assert.deepEqual(names("रात को नींद नहीं आई"), ["sleep"]);
  assert.deepEqual(names("उल्टी। नहीं, दस्त भी है"), ["vomiting", "diarrhoea"]); // नहीं starts a new sentence
});

test("breathlessness in everyday words", () => {
  assert.deepEqual(names("अम्मा को साँस लेने में दिक्कत है"), ["breathlessness"]);
  assert.deepEqual(names("सांस की परेशानी हो रही है"), ["breathlessness"]);
  assert.deepEqual(names("सांस लेने में मुश्किल हो रही है"), ["breathlessness"]);
});

// ---- The six sentences from CLAUDE.md section 6 ----

test("eating, vomiting (3), weakness", () => {
  const r = parseKeywords("आज कुछ नहीं खाया, रात में तीन बार उल्टी हुई, बहुत कमजोरी है");
  assert.deepEqual(names("आज कुछ नहीं खाया, रात में तीन बार उल्टी हुई, बहुत कमजोरी है"), ["eating", "vomiting", "weakness"]);
  assert.equal(r.symptoms.find((s) => s.name === "vomiting")?.count, 3);
  assert.equal(r.symptoms.find((s) => s.name === "weakness")?.count, null);
  assert.equal(r.unclear, false);
  assert.equal(r.source, "keyword");
});

test("fever with temperature 101", () => {
  const r = parseKeywords("बुखार है 101 डिग्री");
  assert.deepEqual(r.symptoms.map((s) => s.name), ["fever"]);
  assert.equal(r.temperatureF, 101);
});

test("missed dose with her reason", () => {
  const r = parseKeywords("अम्मा ने सुबह की गोली नहीं ली, जी मचला रहा था");
  assert.equal(r.medicines.length, 1);
  assert.equal(r.medicines[0].taken, false);
  assert.equal(r.medicines[0].reason, "जी मचला रहा था");
  assert.equal(r.patientDied, false);
});

test("diarrhoea since yesterday", () => {
  const r = parseKeywords("कल से दस्त हो रहे हैं");
  assert.deepEqual(r.symptoms.map((s) => s.name), ["diarrhoea"]);
  assert.equal(r.diarrhoeaSince, "कल से");
});

test("breathlessness", () => {
  assert.deepEqual(names("सांस लेने में तकलीफ हो रही है"), ["breathlessness"]);
});

test("patient died", () => {
  const r = parseKeywords("अम्मा नहीं रहीं");
  assert.equal(r.patientDied, true);
  assert.equal(r.unclear, false);
});

// ---- Extra cases ----

test("normalization: nukta, chandrabindu, Devanagari digits, spaces", () => {
  assert.equal(normalize("कमज़ोरी"), "कमजोरी");
  assert.equal(normalize("साँस"), "सांस");
  assert.equal(normalize("१०१"), "101");
  assert.equal(normalize("  Loose   Motion "), "loose motion");
});

test("spellings with nukta / chandrabindu still match", () => {
  assert.deepEqual(names("बहुत कमज़ोरी है, साँस फूल रही है"), ["weakness", "breathlessness"]);
});

test("count after the symptom, digits", () => {
  assert.equal(symptom("उल्टी 2 बार हुई", "vomiting")?.count, 2);
});

test("count goes to the countable symptom, not the nearby one", () => {
  const r = parseKeywords("कमजोरी है और तीन बार दस्त हुए");
  assert.equal(r.symptoms.find((s) => s.name === "weakness")?.count, null);
  assert.equal(r.symptoms.find((s) => s.name === "diarrhoea")?.count, 3);
});

test("temperature with पॉइंट as decimal point", () => {
  assert.equal(parseKeywords("बुखार 101 पॉइंट 2 है").temperatureF, 101.2);
  assert.equal(parseKeywords("बुखार 100.4").temperatureF, 100.4);
});

test("numbers outside 90–110 are not temperatures", () => {
  assert.equal(parseKeywords("बुखार 39 डिग्री").temperatureF, null);
});

test("forgot the medicine: 'भूल गई' is the reason", () => {
  const r = parseKeywords("दवा देना भूल गई");
  assert.equal(r.medicines.length, 1);
  assert.equal(r.medicines[0].reason, "भूल गई");
});

test("headache written as one word still counts as pain", () => {
  assert.deepEqual(names("सिरदर्द है"), ["pain"]);
});

test("'भूख नहीं रही' is poor eating, NOT death", () => {
  const r = parseKeywords("भूख नहीं रही");
  assert.equal(r.patientDied, false);
  assert.deepEqual(r.symptoms.map((s) => s.name), ["eating"]);
});

test("'ताकत नहीं रही' is NOT death", () => {
  assert.equal(parseKeywords("अम्मा की ताकत नहीं रही").patientDied, false);
});

test("death after a filler word, and for a male patient", () => {
  assert.equal(parseKeywords("अम्मा अब नहीं रहीं").patientDied, true);
  assert.equal(parseKeywords("पापा नहीं रहे").patientDied, true);
  assert.equal(parseKeywords("दादी गुज़र गईं").patientDied, true);
});

test("the patient's own term counts as a person word", () => {
  assert.equal(parseKeywords("नानीमां नहीं रहीं").patientDied, false);
  assert.equal(parseKeywords("नानीमां नहीं रहीं", { patientTerm: "नानीमां" }).patientDied, true);
});

test("question with no symptoms", () => {
  const r = parseKeywords("क्या अम्मा को केला दे सकते हैं");
  assert.equal(r.isQuestion, true);
  assert.equal(r.unclear, false);
});

test("nothing matched → unclear", () => {
  const r = parseKeywords("आज मौसम अच्छा है");
  assert.equal(r.unclear, true);
  assert.equal(r.isQuestion, false);
  assert.equal(parseKeywords("").unclear, true);
});

test("yes / no answers", () => {
  assert.equal(parseYesNo("हाँ"), "yes");
  assert.equal(parseYesNo("हां जी सही है"), "yes");
  assert.equal(parseYesNo("नहीं"), "no");
  assert.equal(parseYesNo("सही नहीं है"), "no");
  assert.equal(parseYesNo("जी नहीं"), "no");
  assert.equal(parseYesNo("उल्टी"), null);
});

test("yes / no in English (Sarvam's English for answers in other languages)", () => {
  assert.equal(parseYesNo("Yes, that's right."), "yes");
  assert.equal(parseYesNo("Correct."), "yes");
  assert.equal(parseYesNo("No, that's wrong."), "no");
  assert.equal(parseYesNo("That is not right."), "no");
});

test("'not well' without a named problem → generallyUnwell (MANJU asks what the trouble is)", () => {
  for (const t of ["आज मम्मी की तबीयत ठीक नहीं है", "मम्मी बीमार है", "तबियत ख़राब है"]) {
    const e = parseKeywords(t, { patientTerm: "मम्मी" });
    assert.equal(e.generallyUnwell, true, t);
    assert.equal(e.noProblem, false, t);
    assert.equal(e.unclear, false, t);
  }
});

test("a good day → noProblem; nice weather is not a good day", () => {
  for (const t of ["आज मम्मी की तबीयत अच्छी है", "अम्मा ठीक हैं", "she is fine today"]) {
    const e = parseKeywords(t, { patientTerm: "अम्मा" });
    assert.equal(e.noProblem, true, t);
    assert.equal(e.unclear, false, t);
  }
  const weather = parseKeywords("आज मौसम अच्छा है");
  assert.equal(weather.noProblem, false);
  assert.equal(weather.unclear, true);
});

test("a named problem wins over 'not well' / 'fine'", () => {
  const e = parseKeywords("तबीयत ठीक नहीं है, तीन बार उल्टी हुई");
  assert.equal(e.generallyUnwell, false);
  assert.deepEqual(e.symptoms.map((s) => s.name), ["vomiting"]);
});

test("English (no key needed): symptoms, counts, fever, missed dose, since, death, question", () => {
  const names = (t: string) => parseKeywords(t).symptoms.map((s) => s.name);
  const a = parseKeywords("She vomited three times last night, did not eat anything and is very weak");
  assert.deepEqual(a.symptoms.map((s) => s.name), ["vomiting", "eating", "weakness"]);
  assert.equal(a.symptoms[0].count, 3);
  assert.equal(parseKeywords("She threw up twice").symptoms[0].count, 2);
  const f = parseKeywords("She has fever, 101 degrees");
  assert.deepEqual(f.symptoms.map((s) => s.name), ["fever"]);
  assert.equal(f.temperatureF, 101);
  const m = parseKeywords("She didn't take her morning tablet because she felt sick");
  assert.deepEqual(m.medicines, [{ taken: false, reason: "because she felt sick" }]);
  const d = parseKeywords("She has had diarrhoea since yesterday");
  assert.deepEqual(d.symptoms.map((s) => s.name), ["diarrhoea"]);
  assert.equal(d.diarrhoeaSince, "since yesterday");
  assert.deepEqual(names("She is short of breath"), ["breathlessness"]);
  assert.deepEqual(names("There is blood in her stool"), ["bleeding"]);
  assert.deepEqual(names("She is very drowsy and confused"), ["confusion"]);
  assert.equal(parseKeywords("My mother passed away").patientDied, true);
  assert.equal(parseKeywords("Can she eat eggs during chemo?").isQuestion, true);
  assert.equal(parseKeywords("She is not well today").generallyUnwell, true);
});

test("English 'since' answers are read by the fixed 24-hour rule", () => {
  assert.equal(parseSince("For two days."), "For two days");
  assert.equal(parseSince("Since this morning."), "Since this morning");
});

test("speech-to-text may add '?' to a statement: a good day stays a good day", () => {
  const e = parseKeywords("आज अम्मा की तबीयत अच्छी है?", { patientTerm: "अम्मा" });
  assert.equal(e.isQuestion, false);
  assert.equal(e.noProblem, true);
  assert.equal(parseKeywords("क्या कीमो में अंडा खा सकते हैं?").isQuestion, true);
  assert.equal(parseKeywords("डॉक्टर से पूछना है कि कीमो कब तक चलेगी").isQuestion, true);
});
