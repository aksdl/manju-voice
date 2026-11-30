"use client";

// On a laptop (judges open the link there) MANJU first shows an "About MANJU" page: why it exists, Sunita,
// how it works. "Open MANJU →" leads to the 📱 Phone view (the app in a phone frame, as Sunita sees it on
// her phone, with a short panel beside it). A toggle switches between the phone view and a full-screen web
// app; "ℹ️ About" goes back. The choice is remembered. On a phone, and when printing, none of this shows:
// the app opens directly.
// The doctor report is a full page (A4, for the doctor's desk), so it is never framed.

import { usePathname } from "next/navigation";
import { stopSpeaking } from "@/lib/speech";
import { useEffect, useState, type ReactNode } from "react";

const VIEW_KEY = "manju.view"; // "about" | "phone" | "web"
type View = "about" | "phone" | "web";

// The phone is laid out at a real phone's size (412 × 800) and then zoomed to fill the window's height,
// so it is as big as the screen allows without being stretched (at most 1.4×, at least 1×).
const PHONE_W = 412 + 24; // with the frame
const PHONE_H = 800;
const PANEL_W = 420 + 40 + 80; // panel, smallest gap, side padding

const FEATURES: { icon: string; title: string; text: string }[] = [
  { icon: "🗣️", title: "Voice first, 11 languages", text: "She speaks; MANJU writes it down and reads it back. Typing is optional." },
  { icon: "🚨", title: "Fixed safety rules", text: "Fever and red flags follow CDC and UKONS guidance in code. The AI never decides a warning." },
  { icon: "📋", title: "One page for the doctor", text: "Three weeks of her words become a one-page English report, with her questions." },
  { icon: "🔒", title: "Private by design", text: "No login, no server database. Only the text she confirms is saved, in her own browser." },
];

const STEPS: { text: ReactNode }[] = [
  { text: <>Tap the phone, then <b>Try the demo</b> (21 days of sample data).</> },
  {
    text: (
      <>
        Tap the big mic and say <span lang="hi">“रात में तीन बार उल्टी हुई”</span>, or tap <span lang="hi">⌨️ लिखकर बताइए</span> and type it.
      </>
    ),
  },
  { text: <>Say or tap <span lang="hi">हाँ</span> to confirm. Try <span lang="hi">“बुखार है 101 डिग्री”</span> for the red screen.</> },
  { text: <>Open <span lang="hi">डॉक्टर के लिए रिपोर्ट</span>: the one-page report, ready to print or share.</> },
];

export default function Stage({ children }: { children: ReactNode }) {
  const path = usePathname();
  const [view, setViewState] = useState<View | null>(null); // null until the browser is known
  const [laptop, setLaptop] = useState(false);
  useEffect(() => {
    setLaptop(window.matchMedia("(min-width: 1024px)").matches);
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(VIEW_KEY);
    } catch {
      // no storage
    }
    setViewState(saved === "phone" || saved === "web" ? saved : "about");
  }, []);
  const setView = (v: View) => {
    setViewState(v);
    try {
      localStorage.setItem(VIEW_KEY, v);
    } catch {
      // not remembered
    }
  };
  const phone = view === "phone";
  const framed = laptop && phone && !path?.startsWith("/report");
  // The page's "desk" styles (wide layout) switch off in phone view.
  useEffect(() => {
    document.documentElement.classList.toggle("phone-view", framed);
  }, [framed]);
  const toggle = () => setView(phone ? "web" : "phone");
  useEffect(() => {
    const fit = () => {
      const byHeight = (window.innerHeight - 48) / PHONE_H;
      const byWidth = (window.innerWidth - PANEL_W) / PHONE_W;
      const z = Math.max(1, Math.min(1.4, byHeight, byWidth));
      document.documentElement.style.setProperty("--stage-z", z.toFixed(3));
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);
  if (path?.startsWith("/report")) return <>{children}</>;
  if (view === null) return null; // a moment, until we know phone or laptop (the app must not start twice)
  // Laptop, first visit: the About page (the app is not started behind it).
  if (laptop && view === "about" && path === "/") return <About onOpen={() => setView("phone")} />;
  const toggleButton = (
    <div className="fixed bottom-4 left-4 z-40 hidden items-center gap-2 lg:flex print:hidden" lang="en">
      <button
        type="button"
        onClick={() => {
          stopSpeaking();
          setView("about");
        }}
        className="press flex items-center gap-1 rounded-full bg-white px-4 py-2 text-sm font-semibold text-gray-800 shadow-md ring-1 ring-black/10"
      >
        <span aria-hidden="true">ℹ️</span> About
      </button>
      <button
        type="button"
        onClick={toggle}
        className="press flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-semibold text-gray-800 shadow-md ring-1 ring-black/10"
        aria-label={phone ? "Show as a full-screen web app" : "Show as it looks on a phone"}
      >
        <span aria-hidden="true">{phone ? "🖥️" : "📱"}</span> {phone ? "Full screen" : "Phone view"}
      </button>
    </div>
  );
  if (!framed) {
    return (
      <>
        {children}
        {toggleButton}
      </>
    );
  }
  return (
    <div className="stage">
      {toggleButton}
      <aside className="stage-aside" lang="en" aria-label="About MANJU">
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icon.svg" alt="" width={40} height={40} className="rounded-xl shadow-md" />
          <div>
            <p className="text-xl font-extrabold tracking-wide text-brand">MANJU</p>
            <p className="text-xs text-gray-600">Making A Nurturing Journey Understandable</p>
          </div>
        </div>

        <h1 className="mt-5 text-[28px] font-extrabold leading-[1.15] text-ink">
          A voice diary for families caring for someone on chemotherapy.
        </h1>
        <p className="mt-3 text-[15px] leading-relaxed text-gray-700">
          Sunita, 32, cares for her mother three hours from the hospital. She cannot type. Each day she
          speaks for a few seconds in her own language; MANJU writes it down, warns her about danger signs,
          and turns three weeks into one page the doctor can read in a minute.
        </p>

        <ul className="mt-5 flex flex-col gap-3">
          {FEATURES.map((f) => (
            <li key={f.title} className="flex items-start gap-3">
              <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-lg shadow-sm ring-1 ring-black/5">
                {f.icon}
              </span>
              <p className="text-[13.5px] leading-snug text-gray-600">
                <b className="text-ink">{f.title}.</b> {f.text}
              </p>
            </li>
          ))}
        </ul>

        <section className="mt-6 rounded-3xl bg-brand p-5 text-[14px] text-white shadow-lg">
          <p className="text-sm font-bold uppercase tracking-widest text-blue-200">Try it in one minute</p>
          <ol className="mt-3 flex flex-col gap-2.5">
            {STEPS.map((s, i) => (
              <li key={i} className="flex gap-3 leading-snug">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white text-xs font-bold text-brand">
                  {i + 1}
                </span>
                <span>{s.text}</span>
              </li>
            ))}
          </ol>
          <p className="mt-3 text-[13px] text-blue-200">Use Chrome and allow the microphone. Works with no API keys.</p>
        </section>
      </aside>

      <div className="stage-phone">
        <div className="stage-frame">
          <div className="stage-scroll">{children}</div>
        </div>
      </div>
    </div>
  );
}

const WHY: { icon: string; title: string; text: string }[] = [
  { icon: "⏱️", title: "A few minutes with the doctor", text: "A hospital visit often gets just a few minutes. The doctor needs the whole story, fast." },
  { icon: "🏠", title: "Weeks at home, nothing written", text: "The illness happens between visits. At home, nobody keeps a record — and a frightened caregiver forgets." },
  { icon: "🗣️", title: "Many caregivers can't read or type", text: "Forms and apps assume reading and typing. Everyone can speak, in their own language." },
];

const HOW: { n: string; title: string; text: string }[] = [
  { n: "1", title: "She speaks", text: "A few seconds a day, in her own language — Hindi, English, Bengali and eight more." },
  { n: "2", title: "MANJU reads it back", text: "With pictures. Nothing is saved until she says yes." },
  { n: "3", title: "Fixed safety rules", text: "Fever or a danger sign → a red screen with a one-tap Call button. Rules from CDC and UKONS, never the AI." },
  { n: "4", title: "One page for the doctor", text: "Three weeks become one English page — counts, every day, warnings, her own words, her questions." },
];

/** Laptop landing: what MANJU is and why it exists, before the app. */
function About({ onOpen }: { onOpen: () => void }) {
  return (
    <main lang="en" className="about mx-auto flex min-h-screen max-w-6xl flex-col gap-8 px-10 py-8">
      <header className="flex items-center gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icon.svg" alt="" width={44} height={44} className="rounded-xl shadow-md" />
        <div>
          <p className="text-2xl font-extrabold tracking-wide text-brand">MANJU</p>
          <p className="text-xs text-gray-600">Making A Nurturing Journey Understandable</p>
        </div>
        <button
          type="button"
          onClick={onOpen}
          className="press ml-auto rounded-full bg-white px-5 py-2.5 text-base font-bold text-brand shadow-sm ring-1 ring-brand/30"
        >
          Open MANJU →
        </button>
      </header>

      <section className="grid grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] items-center gap-12">
        <div>
          <h1 className="text-[44px] font-extrabold leading-[1.08] text-ink">
            Most of an illness happens at home. MANJU makes sure the doctor hears it.
          </h1>
          <p className="mt-5 text-lg leading-relaxed text-gray-700">
            A voice diary for families caring for someone at home. She just <b>speaks</b>, in her own language — no
            reading, no typing. MANJU writes it down, warns her about danger signs, and gives the doctor the whole
            story on one page.
          </p>
          <p className="mt-4 rounded-2xl bg-white/70 p-4 text-[15px] leading-relaxed text-gray-700 ring-1 ring-black/5">
            <b className="text-ink">Meet Sunita, 32.</b> Her mother is on chemotherapy, three hours from the hospital.
            Sunita can&apos;t type, and in front of the doctor she remembers only part of three weeks.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={onOpen}
              className="press guide-pulse rounded-2xl bg-gradient-to-br from-blue-600 to-blue-900 px-8 py-4 text-xl font-bold text-white shadow-[0_16px_32px_-16px_rgba(30,58,138,0.9)]"
            >
              Open MANJU →
            </button>
            <p className="text-sm text-gray-600">
              Built for her phone · works on a laptop too · <b>no login, no API keys needed</b>
            </p>
          </div>
        </div>

        <ol className="flex flex-col gap-3">
          {HOW.map((h) => (
            <li key={h.n} className="flex items-start gap-4 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-black/5">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand text-lg font-bold text-white">{h.n}</span>
              <p className="text-[15px] leading-snug text-gray-600">
                <b className="block text-base text-ink">{h.title}</b>
                {h.text}
              </p>
            </li>
          ))}
        </ol>
      </section>

      <section>
        <p className="text-sm font-bold uppercase tracking-widest text-brand">Why MANJU exists</p>
        <ul className="mt-3 grid grid-cols-3 gap-4">
          {WHY.map((w) => (
            <li key={w.title} className="rounded-2xl bg-white/80 p-4 ring-1 ring-black/5">
              <p className="flex items-center gap-2 font-bold text-ink">
                <span aria-hidden="true" className="text-xl">
                  {w.icon}
                </span>
                {w.title}
              </p>
              <p className="mt-1 text-sm leading-snug text-gray-600">{w.text}</p>
            </li>
          ))}
        </ul>
      </section>

      <footer className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-black/10 pt-4 text-sm text-gray-600">
        <p>
          <b className="text-ink">Built first for cancer care</b> — the same idea works for TB, dialysis, diabetes, pregnancy
          and caring for an elderly parent.
        </p>
        <p>Prototype, not a medical device · warning rules pending oncologist review</p>
      </footer>
    </main>
  );
}
