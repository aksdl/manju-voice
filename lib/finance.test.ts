// "Help with costs" tests. Run: npm test

import { test } from "node:test";
import assert from "node:assert/strict";
import { matchSchemes, parseAnswer } from "./finance.ts";

const ids = (a: Parameters<typeof matchSchemes>[0]) => matchSchemes(a).map((s) => s.id);

test("spoken answers: हाँ / नहीं / पता नहीं ('पता नहीं' is not a no)", () => {
  assert.equal(parseAnswer("हाँ है"), "yes");
  assert.equal(parseAnswer("नहीं है"), "no");
  assert.equal(parseAnswer("पता नहीं"), "unknown");
  assert.equal(parseAnswer("मुझे नहीं पता"), "unknown");
  assert.equal(parseAnswer("I don't know"), "unknown");
  assert.equal(parseAnswer("yes"), "yes");
  assert.equal(parseAnswer("उल्टी"), null);
});

test("has an Ayushman card → how to use it; no card → check the list", () => {
  assert.equal(ids({ card: "yes" })[0], "ayushmanUse");
  assert.equal(ids({ card: "no" })[0], "ayushmanCheck");
  assert.equal(ids({ card: "unknown" })[0], "ayushmanCheck");
});

test("70+ → Vay Vandana card, whatever the income", () => {
  assert.ok(ids({ age70: "yes", ration: "no", govtJob: "yes" }).includes("vayVandana"));
  assert.ok(ids({ age70: "unknown" }).includes("vayVandana")); // she may not know the exact age
  assert.ok(!ids({ age70: "no" }).includes("vayVandana"));
});

test("Cancer Patient Fund: ration card (or don't know), and no government job", () => {
  assert.ok(ids({ ration: "yes", govtJob: "no" }).includes("hmcpf"));
  assert.ok(ids({ ration: "unknown", govtJob: "unknown" }).includes("hmcpf"));
  assert.ok(!ids({ ration: "yes", govtJob: "yes" }).includes("hmcpf"));
  assert.ok(!ids({ ration: "no", govtJob: "no" }).includes("hmcpf"));
});

test("train concession, Jan Aushadhi, the social worker and fundraising are always shown; fundraising last", () => {
  for (const a of [{}, { card: "yes" as const, ration: "no" as const, age70: "no" as const, govtJob: "yes" as const }]) {
    const list = ids(a);
    for (const id of ["railway", "janAushadhi", "socialWorker", "fundraising"]) assert.ok(list.includes(id), id);
    assert.equal(list[list.length - 1], "fundraising");
  }
});

test("Indian Cancer Society fund: shown unless someone has a government job; before the social worker", () => {
  const list = ids({ ration: "yes", govtJob: "no" });
  assert.ok(list.includes("icsCureFund"));
  assert.ok(list.indexOf("icsCureFund") < list.indexOf("socialWorker"));
  assert.ok(!ids({ govtJob: "yes" }).includes("icsCureFund"));
});

test("spoken version: no abbreviations, 70+ in words, helpline digit by digit, a pause at the end", async () => {
  const { spoken } = await import("./finance.ts");
  assert.equal(spoken("आयुष्मान कार्ड (PM-JAY) — नाम जाँचिए"), "आयुष्मान कार्ड। नाम जाँचिए।");
  assert.equal(spoken("आयुष्मान वय वंदना कार्ड (70+)"), "आयुष्मान वय वंदना कार्ड 70 साल या ज़्यादा।");
  assert.equal(spoken("हेल्पलाइन 14555 पर फ़ोन कीजिए, या पास के जन सेवा केंद्र (CSC) जाइए।"), "हेल्पलाइन 1 4 5 5 5 पर फ़ोन कीजिए, या पास के जन सेवा केंद्र जाइए।");
  assert.equal(spoken("हर साल ₹5 लाख तक"), "हर साल ₹5 लाख तक।");
});
