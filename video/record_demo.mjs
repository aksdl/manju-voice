// Records the MANJU demo screens automatically (headless Chrome over the DevTools protocol, no extra packages):
// one "session" per part, each in a fresh browser at 1920×1080 in 📱 Phone view, with a fake microphone that
// plays that part's Hindi check-in (Sarvam's Hindi voice, or video/voice/c<n>.wav if you recorded your own).
//
// For every session it saves, in video/clips/<name>/:
//   frames/*.jpg + frames.json   the screen (Chrome screencast, with timestamps)
//   app_<i>.wav + app.json       every voice clip MANJU played, and when (so the video can carry MANJU's voice)
//   mic.wav + marks.json         the fake-mic speech and the time of each action (click, speech, …)
//
// Run:  node video/record_demo.mjs [BASE_URL] [only-session-name]
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const BASE = process.argv[2] || "http://localhost:3000";
const ONLY = process.argv[3] || null;
const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- a WAV for the fake microphone: 0.8 s of silence, the words, then 20 s of silence ----------
const parseWav = (b) => {
  let o = 12, fmt, data;
  while (o < b.length) {
    const id = b.toString("ascii", o, o + 4), sz = b.readUInt32LE(o + 4);
    if (id === "fmt ") fmt = b.subarray(o + 8, o + 8 + sz);
    if (id === "data") data = b.subarray(o + 8, o + 8 + sz);
    o += 8 + sz + (sz % 2);
  }
  return { fmt, data };
};
const makeWav = (fmt, pcm) => {
  const h = Buffer.alloc(44);
  h.write("RIFF", 0); h.writeUInt32LE(36 + pcm.length, 4); h.write("WAVE", 8); h.write("fmt ", 12);
  h.writeUInt32LE(16, 16); fmt.copy(h, 20, 0, 16); h.write("data", 36); h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
};
async function micFile(dir, text, ownFile) {
  let wav;
  if (ownFile && existsSync(ownFile)) wav = readFileSync(ownFile);
  else {
    const r = await fetch(BASE + "/api/tts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text, languageCode: "hi-IN" }) });
    if (!r.ok) throw new Error("tts " + r.status);
    wav = Buffer.from(await r.arrayBuffer());
  }
  const { fmt, data } = parseWav(wav);
  const bps = fmt.readUInt32LE(8);
  const sil = (s) => Buffer.alloc(Math.round((s * bps) / 2) * 2);
  const out = makeWav(fmt, Buffer.concat([sil(0.8), data, sil(20)]));
  const p = join(dir, "mic.wav");
  writeFileSync(p, out);
  writeFileSync(join(dir, "mic_words.wav"), makeWav(fmt, data)); // the words alone, for the video's sound
  return p;
}

// ---------- page hooks: log every voice clip MANJU plays (and its bytes) ----------
const HOOK = `
  window.__plays = [];
  const play0 = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () {
    const t = Date.now(), src = this.src;
    const rec = { t, src, b64: null };
    window.__plays.push(rec);
    fetch(src).then((r) => r.blob()).then((b) => new Promise((res) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(b); }))
      .then((d) => { rec.b64 = String(d).split(",")[1]; }).catch(() => {});
    return play0.apply(this, arguments);
  };
  const pause0 = HTMLMediaElement.prototype.pause;
  HTMLMediaElement.prototype.pause = function () { const r = window.__plays.find((x) => x.src === this.src && !x.end); if (r) r.end = Date.now(); return pause0.apply(this, arguments); };
`;

async function session(name, { mic, ownMic, prepare, act }) {
  if (ONLY && ONLY !== name) return;
  const dir = join(HERE, "clips", name);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(join(dir, "frames"), { recursive: true });
  const args = ["--headless=new", "--disable-gpu", "--remote-debugging-port=9460", `--user-data-dir=${mkdtempSync(join(tmpdir(), "rec-"))}`,
    "--autoplay-policy=no-user-gesture-required", "--use-fake-ui-for-media-stream", "--hide-scrollbars"];
  if (mic) args.push("--use-fake-device-for-media-stream", `--use-file-for-fake-audio-capture=${await micFile(dir, mic, ownMic)}%noloop`);
  args.push("about:blank");
  const chrome = spawn(CHROME, args, { stdio: "ignore" });
  let wsUrl;
  for (let i = 0; i < 60 && !wsUrl; i++) {
    try { wsUrl = (await (await fetch("http://127.0.0.1:9460/json")).json()).find((t) => t.type === "page")?.webSocketDebuggerUrl; } catch {}
    if (!wsUrl) await sleep(250);
  }
  const ws = new WebSocket(wsUrl);
  await new Promise((r) => (ws.onopen = r));
  let id = 0; const pending = new Map(); const frames = []; let recording = false;
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); }
    if (d.method === "Page.screencastFrame") {
      const f = `f${String(frames.length).padStart(5, "0")}.jpg`;
      if (recording) { writeFileSync(join(dir, "frames", f), Buffer.from(d.params.data, "base64")); frames.push({ f, t: d.params.metadata.timestamp * 1000 }); }
      ws.send(JSON.stringify({ id: ++id, method: "Page.screencastFrameAck", params: { sessionId: d.params.sessionId } }));
    }
  };
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const evalJs = async (e) => (await send("Runtime.evaluate", { expression: e, awaitPromise: true, returnByValue: true })).result?.result?.value;
  const marks = [];
  const mark = (what) => { marks.push({ what, t: Date.now() }); console.log(`   ${name}: ${what}`); };
  // a real mouse click in the middle of an element (CSS selector, or button text)
  const rect = (sel, text) => evalJs(`(() => { const all = [...document.querySelectorAll(${JSON.stringify(sel)})]; const el = ${text ? `all.find(e => (e.innerText || e.getAttribute("aria-label") || "").includes(${JSON.stringify(text)}))` : "all[0]"}; if (!el) return null; el.scrollIntoView({ block: "center" }); const r = el.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
  const click = async (sel, text, label) => {
    const p = await rect(sel, text);
    if (!p) { console.log(`   ${name}: ! not found: ${sel} ${text ?? ""}`); return false; }
    await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: p[0], y: p[1] });
    await sleep(250);
    for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, x: p[0], y: p[1], button: "left", clickCount: 1 });
    mark(label ?? `click ${text ?? sel}`);
    return true;
  };
  const waitFor = async (js, ms = 30000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await evalJs(js)) return true; await sleep(200); } return false; };
  const speaking = () => evalJs(`window.__plays.some((p) => !p.end && Date.now() - p.t < 30000) && [...document.querySelectorAll("audio")].length >= 0`);
  // wait until MANJU has been quiet for `quietMs` (no new clip started, the last one long enough ago)
  const waitQuiet = async (quietMs = 1500, maxMs = 30000) => {
    const t0 = Date.now();
    while (Date.now() - t0 < maxMs) {
      const last = await evalJs(`(() => { const p = window.__plays; if (!p.length) return 0; return Math.max(...p.map((x) => x.end || x.t)); })()`);
      const playing = await evalJs(`[...document.querySelectorAll("*")].length && window.__plays.some((x) => !x.end)`);
      if (!playing && Date.now() - last > quietMs) return;
      await sleep(250);
    }
  };

  await send("Page.enable");
  await send("Runtime.enable");
  await send("Page.addScriptToEvaluateOnNewDocument", { source: HOOK + `
    (() => { const a = Audio; window.Audio = function (src) { const el = new a(src); el.addEventListener("ended", () => { const r = window.__plays.find((x) => x.src === el.src && !x.end); if (r) r.end = Date.now(); }); return el; }; window.Audio.prototype = a.prototype; })();` });
  await send("Emulation.setDeviceMetricsOverride", { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false });
  await send("Page.navigate", { url: BASE + "/" });
  await sleep(2500);
  const t = { send, evalJs, click, waitFor, waitQuiet, mark, sleep, rect };
  if (prepare) await prepare(t);
  await send("Page.startScreencast", { format: "jpeg", quality: 85, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });
  recording = true;
  mark("start");
  await act(t);
  await sleep(800);
  mark("end");
  recording = false;
  await send("Page.stopScreencast");
  // MANJU's voice clips
  await sleep(1500);
  const plays = await evalJs(`window.__plays.map((p) => ({ t: p.t, end: p.end || null, b64: p.b64 }))`);
  const app = [];
  plays.forEach((p, i) => { if (!p.b64) return; const f = `app_${i}.wav`; writeFileSync(join(dir, f), Buffer.from(p.b64, "base64")); app.push({ f, t: p.t, end: p.end }); });
  writeFileSync(join(dir, "frames.json"), JSON.stringify(frames));
  writeFileSync(join(dir, "app.json"), JSON.stringify(app));
  writeFileSync(join(dir, "marks.json"), JSON.stringify(marks));
  console.log(`   ${name}: ${frames.length} frames, ${app.length} voice clips`);
  ws.close();
  chrome.kill();
  await sleep(1000);
}

// Opens the app in phone view with the demo family loaded, off camera (used before most sessions).
async function demoReady(t, { guide = false } = {}) {
  await t.evalJs(`localStorage.clear(); localStorage.setItem("manju.view", "phone")`);
  await t.send("Page.reload");
  await t.sleep(3000);
  await t.click("button", "Try the demo", "demo (off camera)");
  await t.sleep(3500);
  // a calm Home: no spoken guide, no extra cards, no daily question (as on a normal day)
  if (!guide) {
    await t.evalJs(`(() => { localStorage.setItem("manju.guideDone", "true"); localStorage.setItem("manju.thermometerTipDone", "true"); localStorage.setItem("manju.financeOfferClosed", "true"); const d = new Date(); localStorage.setItem("manju.lastDailyQuestion", JSON.stringify(d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"))); localStorage.setItem("manju.carerCheckAt", JSON.stringify(new Date().toISOString())); })()`);
  }
  await t.send("Page.reload");
  await t.sleep(3500);
}
const MIC = `[aria-label="Tap the button and speak"], [aria-label="बटन दबाकर बोलिए।"]`;

// ---------- the sessions ----------
await session("s1_about_menu", {
  async prepare(t) {
    await t.evalJs(`localStorage.clear()`);
    await t.send("Page.reload");
    await t.sleep(3000);
  },
  async act(t) {
    await t.sleep(2500); // the About page, held
    await t.mark("about");
    await t.click("button", "Open MANJU →", "open manju");
    await t.waitFor(`!!document.querySelector(".ring-blue-600")`, 15000); // the menu starts speaking by itself
    t.mark("menu speaking");
    await t.sleep(9000); // three languages
    await t.click('[aria-label^="Stop"]', null, "stop menu");
    await t.sleep(1200);
    t.mark("menu still");
    await t.sleep(1500);
    await t.click("button", "Try the demo", "try the demo");
    await t.sleep(3500);
    t.mark("home");
  },
});

await session("s2_checkin", {
  mic: "अम्मा को रात में तीन बार उल्टी हुई, बहुत कमजोरी है",
  ownMic: join(HERE, "voice", "c1.wav"),
  prepare: (t) => demoReady(t),
  async act(t) {
    await t.sleep(1500);
    await t.click("button", "बटन दबाकर बोलिए", "mic") || (await t.click(MIC, null, "mic"));
    t.mark("speaking (mic)");
    await t.waitFor(`!!document.querySelector('[aria-label="What I understood"]')`, 30000);
    t.mark("readback");
    await t.waitQuiet(1200, 15000);
    await t.click("button", "हाँ", "yes");
    await t.waitFor(`document.body.innerText.includes("आज ही")`, 15000);
    t.mark("amber");
    await t.waitQuiet(1500, 25000);
    t.mark("amber still");
    await t.sleep(1000);
  },
});

await session("s3_fever", {
  mic: "अम्मा को बुखार है, एक सौ एक डिग्री",
  ownMic: join(HERE, "voice", "c2.wav"),
  prepare: (t) => demoReady(t),
  async act(t) {
    await t.sleep(1500);
    await t.click("button", "बटन दबाकर बोलिए", "mic") || (await t.click(MIC, null, "mic"));
    t.mark("speaking (mic)");
    await t.waitFor(`document.body.innerText.includes("डिग्री बुखार")`, 30000);
    t.mark("temp confirm");
    await t.waitQuiet(1200, 15000);
    await t.click("button", "हाँ", "yes");
    await t.waitFor(`document.body.innerText.includes("इमरजेंसी")`, 15000);
    t.mark("red");
    await t.waitQuiet(1500, 30000);
    const p = await t.rect('a[href^="tel:"]');
    if (p) { await t.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: p[0], y: p[1] }); t.mark("point at call"); }
    await t.sleep(1500);
    t.mark("red still");
  },
});

await session("s4_bengali", {
  mic: "बांग्ला में बोलो",
  ownMic: join(HERE, "voice", "c3.wav"),
  prepare: (t) => demoReady(t),
  async act(t) {
    await t.sleep(1500);
    await t.click("button", "बटन दबाकर बोलिए", "mic") || (await t.click(MIC, null, "mic"));
    t.mark("speaking (mic)");
    await t.waitFor(`JSON.parse(localStorage.getItem("manju.replyLang") || '""') === "bn-IN"`, 30000);
    t.mark("bengali");
    await t.sleep(800);
    await t.waitQuiet(1500, 20000);
    t.mark("bengali still");
    await t.sleep(1500);
  },
});

await session("s5_report", {
  prepare: (t) => demoReady(t),
  async act(t) {
    await t.sleep(1200);
    await t.click("a", "डॉक्टर के लिए रिपोर्ट", "open report");
    await t.sleep(2500);
    await t.click("button", "डॉक्टर से मिलने से पहले सुनिए", "listen");
    t.mark("briefing");
    await t.sleep(7000);
    await t.evalJs(`document.querySelectorAll("audio").forEach(a => a.pause())`);
    t.mark("scroll");
    for (let i = 0; i < 26; i++) { await t.evalJs(`window.scrollBy({ top: 40, behavior: "smooth" })`); await t.sleep(400); }
    t.mark("report end");
    await t.sleep(1500);
  },
});

await session("s6_help", {
  prepare: (t) => demoReady(t),
  async act(t) {
    await t.sleep(1200);
    await t.click("a", "पैसों की मदद", "open help");
    await t.sleep(2500);
    for (const a of ["नहीं", "हाँ", "पता नहीं", "नहीं"]) { await t.click("button", a, "answer " + a); await t.sleep(1300); }
    t.mark("results");
    await t.sleep(3000);
    t.mark("results still");
    await t.sleep(1500);
  },
});
console.log("done");
