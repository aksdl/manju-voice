// Video cards (1920×1080 PNG): title, three story panels (Sunita's three weeks), end card.
// Each card is a small HTML page, rendered with headless Chrome over the DevTools protocol (no extra packages).
// Run: node video/make_cards.mjs   → video/cards/*.png
import { spawn } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, "cards");
mkdirSync(OUT, { recursive: true });

const BASE_CSS = `
  * { box-sizing: border-box; margin: 0; }
  body { width: 1920px; height: 1080px; font-family: "Segoe UI", "Nirmala UI", system-ui, sans-serif; color: #1c1917;
         background: radial-gradient(1200px 700px at 8% -10%, #dbe6ff 0%, transparent 60%),
                     radial-gradient(1000px 700px at 110% 110%, #fde7d3 0%, transparent 55%), #faf7f2;
         display: flex; flex-direction: column; justify-content: center; padding: 0 160px; }
  .brand { display: flex; align-items: center; gap: 18px; position: absolute; top: 64px; left: 160px; }
  .logo { width: 64px; height: 64px; border-radius: 18px; background: linear-gradient(135deg,#2563eb,#1e3a8a);
          display: flex; align-items: center; justify-content: center; font-size: 34px; box-shadow: 0 10px 24px -10px rgba(30,58,138,.7); }
  .name { font-size: 34px; font-weight: 800; letter-spacing: .04em; color: #1e3a8a; }
  .eyebrow { font-size: 26px; font-weight: 700; letter-spacing: .14em; text-transform: uppercase; color: #1e3a8a; }
  h1 { font-size: 88px; font-weight: 800; line-height: 1.05; margin-top: 18px; }
  h1 .b { color: #1e3a8a; }
  .sub { font-size: 34px; color: #44403c; margin-top: 28px; line-height: 1.35; }
  .row { display: flex; gap: 36px; margin-top: 56px; }
  .tile { flex: 1; background: white; border-radius: 36px; padding: 40px; box-shadow: 0 20px 50px -30px rgba(30,58,138,.5); }
  .big { font-size: 96px; line-height: 1; }
  .tt { font-size: 38px; font-weight: 800; margin-top: 18px; }
  .tx { font-size: 28px; color: #57534e; margin-top: 8px; line-height: 1.35; }
  .hi { font-family: "Nirmala UI", "Segoe UI", sans-serif; }
  .step { position: absolute; top: 72px; right: 160px; font-size: 26px; color: #78716c; font-weight: 600; }
`;
const brand = `<div class="brand"><div class="logo">🎙️</div><div class="name">MANJU</div></div>`;

const CARDS = {
  "00-title": `
    ${brand}
    <p class="eyebrow">A voice diary for family caregivers · 11 Indian languages</p>
    <h1>Speak a few seconds a day.<br><span class="b">The doctor sees the whole story.</span></h1>
    <p class="sub">MANJU — Making A Nurturing Journey Understandable</p>`,

  "01-village": `
    ${brand}<p class="step">1 / 3</p>
    <p class="eyebrow">Meet Sunita</p>
    <h1>Her mother is on chemotherapy.<br><span class="b">The hospital is three hours away.</span></h1>
    <div class="row">
      <div class="tile"><div class="big">🏡</div><p class="tt">A village near Gorakhpur</p><p class="tx">Sunita looks after her mother at home.</p></div>
      <div class="tile"><div class="big">🚌</div><p class="tt">3 hours by bus</p><p class="tx">to the cancer hospital in Lucknow.</p></div>
      <div class="tile"><div class="big">📅</div><p class="tt">3–4 weeks</p><p class="tx">between one chemo session and the next.</p></div>
    </div>`,

  "02-weeks": `
    ${brand}<p class="step">2 / 3</p>
    <p class="eyebrow">Three to four weeks at home</p>
    <h1>So much happens.<br><span class="b">Nobody writes it down.</span></h1>
    <div class="row">
      <div class="tile"><div class="big">🤢</div><p class="tt">Vomiting</p><p class="tx">Three times, one night.</p></div>
      <div class="tile"><div class="big">🥱</div><p class="tt">Weakness</p><p class="tx">For days.</p></div>
      <div class="tile"><div class="big">🌡️</div><p class="tt">A fever</p><p class="tx">One night — was it serious?</p></div>
      <div class="tile"><div class="big">📝</div><p class="tt">No record</p><p class="tx">Only memory, and worry.</p></div>
    </div>`,

  "03-doctor": `
    ${brand}<p class="step">3 / 3</p>
    <p class="eyebrow">At the hospital</p>
    <h1>A few minutes with the doctor.<br><span class="b">Weeks of details, half forgotten.</span></h1>
    <div class="row">
      <div class="tile"><div class="big">🏥</div><p class="tt">A crowded OPD</p><p class="tx">Forms, queues, a few minutes.</p></div>
      <div class="tile"><div class="big">😟</div><p class="tt">“I don't remember…”</p><p class="tx">Nervous, she recalls only a little.</p></div>
      <div class="tile"><div class="big">👩‍⚕️</div><p class="tt">The doctor</p><p class="tx">decides with half the story.</p></div>
    </div>`,

  "99-end": `
    ${brand}
    <p class="eyebrow">Try it</p>
    <h1>Speak a few seconds a day.<br><span class="b">The doctor sees the whole story.</span></h1>
    <div class="row">
      <div class="tile"><div class="big">🌐</div><p class="tt">Live link</p><p class="tx">manju-948261566688.asia-south1.run.app</p></div>
      <div class="tile"><div class="big">💻</div><p class="tt">Code</p><p class="tx">github.com/aksdl/manju-voice</p></div>
      <div class="tile"><div class="big">🎙️</div><p class="tt">Built by voice</p><p class="tx">with Wispr Flow · Sarvam for Indian languages</p></div>
    </div>`,
};

const port = 9440;
const chrome = spawn("C:/Program Files/Google/Chrome/Application/chrome.exe", [
  "--headless=new", "--disable-gpu", `--remote-debugging-port=${port}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), "cards-"))}`, "about:blank",
], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let wsUrl;
for (let i = 0; i < 40 && !wsUrl; i++) {
  try { wsUrl = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === "page")?.webSocketDebuggerUrl; } catch {}
  if (!wsUrl) await sleep(250);
}
const ws = new WebSocket(wsUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const pending = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } };
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
await send("Page.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false });
for (const [name, body] of Object.entries(CARDS)) {
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>${BASE_CSS}</style></head><body>${body}</body></html>`;
  const file = join(OUT, `${name}.html`);
  writeFileSync(file, html);
  await send("Page.navigate", { url: "file:///" + file.replace(/\\/g, "/") });
  await sleep(700);
  const shot = await send("Page.captureScreenshot", { format: "png" });
  writeFileSync(join(OUT, `${name}.png`), Buffer.from(shot.result.data, "base64"));
  console.log("card", name);
}
ws.close();
chrome.kill();
