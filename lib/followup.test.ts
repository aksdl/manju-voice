// Follow-up question tests. Run: npm test

import { test } from "node:test";
import assert from "node:assert/strict";
import { parseKeywords } from "./parser/keywords.ts";
import { newDraft, nextQuestion, onlyTemperature, withNumberAnswer, withSinceAnswer } from "./followup.ts";

const draft = (text: string) => newDraft(text, parseKeywords(text));

test("a temperature is always confirmed first", () => {
  const d = draft("101 डिग्री बुखार");
  assert.equal(nextQuestion(d), "tempConfirm");
  assert.equal(nextQuestion({ ...d, tempConfirmed: true }), null);
  assert.equal(onlyTemperature(d.entry), true);
});

test("temperature outside 95–107 → asked again, then dropped after two bad answers", () => {
  let d = draft("बुखार 109 है");
  assert.equal(nextQuestion(d), "tempInvalid");
  d = withNumberAnswer(d, "108");
  assert.equal(d.entry.temperatureF, 108);
  assert.equal(nextQuestion(d), "tempInvalid");
  d = withNumberAnswer(d, "110");
  assert.equal(d.entry.temperatureF, null);
  assert.ok(d.entry.symptoms.some((s) => s.name === "fever")); // fever itself is kept
  assert.equal(nextQuestion(d), null); // no endless loop
});

test("a valid new number → confirm that one", () => {
  const d = withNumberAnswer(draft("बुखार 109 है"), "102");
  assert.equal(d.entry.temperatureF, 102);
  assert.equal(nextQuestion(d), "tempConfirm");
});

test("fever with no number → ask for it once; silence moves on", () => {
  let d = draft("अम्मा को बुखार है");
  assert.equal(nextQuestion(d), "feverNoNumber");
  d = withNumberAnswer(d, "");
  assert.equal(nextQuestion(d), null);
  assert.equal(d.entry.temperatureF, null);
});

test("fever with no number, then she measures → confirm the number", () => {
  const d = withNumberAnswer(draft("अम्मा को बुखार है"), "100 पॉइंट 8");
  assert.equal(d.entry.temperatureF, 100.8);
  assert.equal(nextQuestion(d), "tempConfirm");
});

test("diarrhoea with no duration → ask 'since when', keep her words", () => {
  let d = draft("दस्त हो रहे हैं");
  assert.equal(nextQuestion(d), "diarrhoeaSince");
  d = withSinceAnswer(d, "कल से");
  assert.equal(d.entry.diarrhoeaSince, "कल से");
  assert.equal(nextQuestion(d), null);

  const unknown = withSinceAnswer(draft("दस्त हो रहे हैं"), "पता नहीं");
  assert.equal(unknown.entry.diarrhoeaSince, "पता नहीं");
  assert.equal(nextQuestion(unknown), null);
});

test("a red flag is already certain → no extra questions before the red screen", () => {
  assert.equal(nextQuestion(draft("बुखार है और सांस फूल रही है")), null);
});

test("other things said → the temperature confirm is not the whole readback", () => {
  assert.equal(onlyTemperature(draft("101 बुखार है और उल्टी हुई").entry), false);
});
