// Setup-by-voice answer readers. Run: npm test

import { test } from "node:test";
import assert from "node:assert/strict";
import { dropRepeats, extractHospital, extractName, extractPhone, extractTerm, isFillerAnswer, parseGender, relationGender, spokenDigits } from "./setupVoice.ts";

test("name from a spoken answer, in several languages", () => {
  assert.equal(extractName("मेरा नाम सुनीता है"), "सुनीता");
  assert.equal(extractName("सुनीता देवी"), "सुनीता देवी");
  assert.equal(extractName("My name is Sunita."), "Sunita");
  assert.equal(extractName("আমার নাম সুনীতা"), "সুনীতা");
  assert.equal(extractName("என் பெயர் சுனிதா"), "சுனிதா");
});

test("what she calls the patient", () => {
  assert.equal(extractTerm("मैं उन्हें अम्मा बुलाती हूँ"), "अम्मा");
  assert.equal(extractTerm("माँ"), "माँ");
  assert.equal(extractTerm("I call her Mom"), "Mom");
});

test("patient is a woman or a man", () => {
  assert.equal(parseGender("महिला हैं"), "f");
  assert.equal(parseGender("औरत"), "f");
  assert.equal(parseGender("पुरुष"), "m");
  assert.equal(parseGender("a man"), "m");
  assert.equal(parseGender("पता नहीं"), null);
});

test("phone number from digits or digit words", () => {
  assert.equal(extractPhone("98765 43210"), "9876543210");
  assert.equal(extractPhone("नौ आठ सात छह"), "9876");
  assert.equal(extractPhone("०५५२ २२३४५६"), "0552223456");
  assert.equal(spokenDigits("0552-22"), "0 5 5 2 2 2");
});

test("hospital name keeps 'अस्पताल' when it is part of the name", () => {
  assert.equal(extractHospital("टाटा मेमोरियल अस्पताल"), "टाटा मेमोरियल अस्पताल");
  assert.equal(extractHospital("अस्पताल का नाम एम्स गोरखपुर है"), "एम्स गोरखपुर");
  assert.equal(extractHospital("The hospital is AIIMS Delhi"), "AIIMS Delhi");
});

test("a repeated or clipped name is said once", () => {
  assert.equal(extractName("काश आकाश"), "आकाश");
  assert.equal(extractName("आकाश आकाश"), "आकाश");
  assert.equal(extractName("मेरा नाम सुनीता है सुनीता"), "सुनीता");
  assert.equal(extractName("Akash Akash"), "Akash");
  assert.equal(extractName("राम प्रसाद"), "राम प्रसाद"); // two different words stay
  assert.deepEqual(dropRepeats(["नीता", "सुनीता"]), ["सुनीता"]);
});

test("filler answers are never a name", () => {
  for (const s of ["अच्छा", "हाँ", "ठीक है", "ओके", "हम्म", "okay"]) assert.equal(isFillerAnswer(s), true, s);
  for (const s of ["आकाश", "चाचा", "सुनीता जी"]) assert.equal(isFillerAnswer(s), false, s);
});

test("family words give the patient's gender", () => {
  assert.equal(relationGender("चाचा"), "m");
  assert.equal(relationGender("पापाजी"), "m");
  assert.equal(relationGender("मेरी दादी"), "f");
  assert.equal(relationGender("मम्मी"), "f");
  assert.equal(relationGender("Chacha"), "m");
  assert.equal(relationGender("बउआ"), null); // a pet name: MANJU asks
});
