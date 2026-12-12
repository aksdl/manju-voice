// Warning rule tests. Run: npm test

import { test } from "node:test";
import assert from "node:assert/strict";
import { parseKeywords, parseSince, sinceHours } from "./parser/keywords.ts";
import { assess, checkWarnings, diarrhoeaTooLong, isValidTemperature } from "./rules.ts";

const kinds = (text: string) => checkWarnings(parseKeywords(text)).map((r) => r.kind);

test("101 degree fever → fever warning", () => {
  assert.deepEqual(checkWarnings(parseKeywords("101 डिग्री बुखार")), [{ kind: "fever", temperatureF: 101 }]);
});

test("fever threshold is 100.4 °F or higher", () => {
  assert.deepEqual(kinds("बुखार 100.4"), ["fever"]);
  assert.deepEqual(kinds("बुखार 100.3"), []);
  assert.deepEqual(kinds("बुखार 99"), []);
});

test("fever word without a number → no warning by itself (the app asks for the number)", () => {
  assert.deepEqual(kinds("बुखार है"), []);
});

test("red-flag symptoms", () => {
  assert.deepEqual(kinds("सांस लेने में तकलीफ हो रही है"), ["symptom"]);
  assert.deepEqual(kinds("नाक से खून आया"), ["symptom"]);
  assert.deepEqual(kinds("अम्मा बेहोश हो गईं"), ["symptom"]);
});

test("everyday symptoms → no warning", () => {
  assert.deepEqual(kinds("आज कुछ नहीं खाया, रात में तीन बार उल्टी हुई, बहुत कमजोरी है"), []);
});

test("fever and a red flag together → both reasons", () => {
  assert.deepEqual(kinds("102 बुखार है और सांस फूल रही है"), ["fever", "symptom"]);
});

test("diarrhoea over 24 hours → warning", () => {
  assert.deepEqual(kinds("कल से दस्त हो रहे हैं"), ["diarrhoea"]);
  assert.deepEqual(kinds("दो दिन से दस्त"), ["diarrhoea"]);
  assert.deepEqual(kinds("सुबह से दस्त हो रहे हैं"), []);
  assert.deepEqual(kinds("दस्त हो रहे हैं"), []); // no duration: the app asks
});

test("how long 'since' words mean", () => {
  assert.equal(sinceHours("कल से"), 36);
  assert.equal(sinceHours("कल रात से"), 36);
  assert.equal(sinceHours("परसों से"), 60);
  assert.equal(sinceHours("दो दिन से"), 48);
  assert.equal(sinceHours("3 दिन से"), 72);
  assert.equal(sinceHours("एक हफ़्ते से"), 168);
  assert.equal(sinceHours("पांच घंटे से"), 5);
  assert.equal(sinceHours("सुबह से"), 12);
  assert.equal(sinceHours("पता नहीं"), null);
  assert.equal(diarrhoeaTooLong("एक दिन से"), false); // exactly 24 h is not "over 24 hours"
  assert.equal(diarrhoeaTooLong(null), false);
});

test("her answer to 'since when'", () => {
  assert.equal(parseSince("कल से हो रहे हैं"), "कल से");
  assert.equal(parseSince("दो दिन से"), "दो दिन से");
  assert.equal(parseSince("पता नहीं"), null);
});

test("valid thermometer range is 95–107", () => {
  assert.equal(isValidTemperature(95), true);
  assert.equal(isValidTemperature(107), true);
  assert.equal(isValidTemperature(94.9), false);
  assert.equal(isValidTemperature(108), false);
});

test("diarrhoea in words the Hindi rules can't read → the LLM's Hindi version is read by the same fixed rule", () => {
  assert.equal(diarrhoeaTooLong("গতকাল থেকে", "कल से"), true); // Bengali "since yesterday" → 36 h
  assert.equal(diarrhoeaTooLong("আজ সকাল থেকে", "आज सुबह से"), false); // Bengali "since this morning" → 12 h
  assert.equal(diarrhoeaTooLong("গতকাল থেকে", null), false); // no Hindi version → no guess
  assert.equal(diarrhoeaTooLong("आज सुबह से", "दो दिन से"), false); // her readable Hindi words win
});

test("UKONS-based red flags: chest pain, can't drink, no urine", () => {
  assert.deepEqual(kinds("अम्मा के सीने में दर्द हो रहा है"), ["symptom"]);
  assert.deepEqual(parseKeywords("अम्मा के सीने में दर्द हो रहा है").symptoms.map((s) => s.name), ["chest_pain"]);
  assert.deepEqual(kinds("पानी भी नहीं पी पा रही हैं"), ["symptom"]);
  assert.deepEqual(kinds("सुबह से पेशाब नहीं हुआ"), ["symptom"]);
  assert.deepEqual(kinds("She has chest pain"), ["symptom"]);
});

test("shivering / chills → red flag, even without fever (CDC, NCI, UKONS)", () => {
  const names = (t: string) => parseKeywords(t).symptoms.map((s) => s.name);
  assert.deepEqual(names("अम्मा कांप रही हैं"), ["chills"]);
  assert.deepEqual(names("अम्मा काँप रही हैं"), ["chills"]); // chandrabindu, as Chrome may write it
  assert.deepEqual(names("रात को बहुत कंपकंपी हुई"), ["chills"]);
  assert.deepEqual(names("उन्हें ठंड लग रही है"), ["chills"]);
  assert.deepEqual(names("बहुत ठंड लगी"), ["chills"]);
  assert.deepEqual(names("She has chills and is shivering"), ["chills"]);
  assert.deepEqual(kinds("अम्मा कांप रही हैं"), ["symptom"]);
  assert.deepEqual(assess(parseKeywords("अम्मा कांप रही हैं")).level, "red");
  // With fever too: both reasons.
  assert.deepEqual(kinds("101 बुखार है और कंपकंपी हो रही है"), ["fever", "symptom"]);
  // Not chills: weather, or a common cold.
  assert.deepEqual(names("आज बहुत ठंड है"), []);
  assert.deepEqual(names("सर्दी लग गई है"), []);
});

test("low temperature below 96.8 °F → red (UKONS: below 36.0 °C is urgent)", () => {
  assert.deepEqual(checkWarnings(parseKeywords("थर्मामीटर में 95.5 आया")), [{ kind: "lowTemp", temperatureF: 95.5 }]);
  assert.deepEqual(kinds("बुखार 96.7"), ["lowTemp"]);
  assert.deepEqual(kinds("96.8 है"), []); // exactly 96.8 is not below
  assert.deepEqual(kinds("98.6 है"), []); // normal
  assert.deepEqual(kinds("101 बुखार"), ["fever"]); // never both
  assert.equal(assess(parseKeywords("95.5 आया")).level, "red");
});

test("UKONS-based red flags: vomiting 6+ times, diarrhoea 7+ times a day", () => {
  assert.deepEqual(kinds("आज छह बार उल्टी हुई"), ["count"]);
  assert.deepEqual(kinds("आज 5 बार उल्टी हुई"), []);
  assert.deepEqual(checkWarnings(parseKeywords("आज 8 बार दस्त हुए, सुबह से")), [{ kind: "count", name: "diarrhoea", count: 8 }]);
  assert.deepEqual(kinds("आज 4 बार दस्त हुए, सुबह से"), []);
});

test("UKONS amber: vomiting 3–5 / diarrhoea 4–6 a day / severe pain → call today; 2+ ambers → red", () => {
  const level = (t: string) => assess(parseKeywords(t)).level;
  assert.equal(level("आज तीन बार उल्टी हुई"), "amber");
  assert.equal(level("आज 5 बार उल्टी हुई"), "amber");
  assert.equal(level("आज 2 बार उल्टी हुई"), null);
  assert.equal(level("आज छह बार उल्टी हुई"), "red");
  assert.equal(level("आज 4 बार दस्त हुए, सुबह से"), "amber");
  assert.equal(level("बहुत तेज़ दर्द हो रहा है"), "amber");
  assert.equal(level("थोड़ा दर्द है"), null);
  const both = assess(parseKeywords("तीन बार उल्टी हुई और 5 बार दस्त, सुबह से"));
  assert.equal(both.level, "red");
  assert.equal(both.escalated, true);
  assert.equal(level("102 बुखार और तीन बार उल्टी"), "red"); // a red flag always wins
});
