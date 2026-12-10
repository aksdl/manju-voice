import { test } from "node:test";
import assert from "node:assert/strict";

import { encodeShare, decodeShare, type SharePayload } from "./share.ts";
import { buildReport } from "./report.ts";
import { buildDemoData, DEMO_PROFILE } from "./demo.ts";

function demoPayload(): SharePayload {
  const { checkIns, warnings, questions } = buildDemoData(DEMO_PROFILE.patientTerm, new Date("2026-12-11T19:30:00"));
  return {
    v: 1,
    patient: "Mother (अम्मा)",
    caregiverName: DEMO_PROFILE.caregiverName,
    hospitalName: DEMO_PROFILE.hospitalName,
    report: buildReport(checkIns, warnings, questions),
  };
}

test("encode → decode round-trips the full demo report", async () => {
  const payload = demoPayload();
  const code = await encodeShare(payload);
  const back = await decodeShare(code);
  assert.ok(back, "decode returned null");
  assert.deepStrictEqual(back, payload);
});

test("the code is URL-safe (no +, /, = — safe in a link hash and a QR)", async () => {
  const code = await encodeShare(demoPayload());
  assert.match(code, /^[A-Za-z0-9_-]+$/);
});

test("decode returns null on garbage instead of throwing", async () => {
  assert.equal(await decodeShare("not-a-valid-code!!!"), null);
  assert.equal(await decodeShare(""), null);
});

test("the 21-day demo payload fits comfortably in a URL hash", async () => {
  const code = await encodeShare(demoPayload());
  // Log the real size so we know how much headroom a QR has (QRs read reliably up to ~1–2 KB).
  console.log(`  demo doctor-link payload: ${code.length} chars`);
  assert.ok(code.length < 8000, `payload too large for a link: ${code.length} chars`);
});
