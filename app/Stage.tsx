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

const FACTS: { icon: string; title: string; text: string }[] = [
  { icon: "🗣️", title: "11 Indian languages", text: "Voice in, voice out — for people who can't read or type." },
  { icon: "🚨", title: "Fixed safety rules", text: "Fever and danger signs from CDC and UKONS guidance — never the AI." },
  { icon: "🔓", title: "No login, no API keys", text: "Her record stays in her own browser. Works even without the AI." },
];

/** A little sound wave that moves while "she speaks". */
function Wave() {
  return (
    <span className="flex h-6 items-end gap-[3px]" aria-hidden="true">
      {[0, 1, 2, 3, 4, 5, 6].map((i) => (
        <span key={i} className="wave-bar w-[4px] rounded-full bg-white/90" style={{ animationDelay: `${i * 0.11}s` }} />
      ))}
    </span>
  );
}

/** Laptop landing: the hook, and MANJU's idea in one picture — her voice → a checked record → the doctor's page. */
function About({ onOpen }: { onOpen: () => void }) {
  return (
    <main lang="en" className="about mx-auto flex min-h-screen max-w-6xl flex-col gap-10 px-10 py-8">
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

      <section className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-center gap-14">
        <div>
          <p className="text-sm font-bold uppercase tracking-widest text-brand">India runs on voice · Healthcare at home</p>
          <h1 className="mt-3 text-[64px] font-extrabold leading-[1.02] text-ink">
            She can&apos;t type.
            <br />
            <span className="text-brand">She can speak.</span>
          </h1>
          <p className="mt-6 text-xl leading-relaxed text-gray-700">
            MANJU turns a caregiver&apos;s voice — in her own language — into a safe daily record and a one-page note
            for the doctor.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={onOpen}
              className="press guide-pulse rounded-2xl bg-gradient-to-br from-blue-600 to-blue-900 px-8 py-4 text-xl font-bold text-white shadow-[0_16px_32px_-16px_rgba(30,58,138,0.9)]"
            >
              Open MANJU →
            </button>
            <p className="text-sm text-gray-600">Built for her phone · works on a laptop too</p>
          </div>
        </div>

        {/* The idea in one picture */}
        <div className="flex flex-col items-stretch gap-2">
          <div className="rise rounded-3xl rounded-bl-md bg-gradient-to-br from-blue-600 to-blue-900 p-5 text-white shadow-[0_20px_40px_-20px_rgba(30,58,138,0.9)]">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-blue-200">🎙️ Sunita speaks · Hindi</span>
              <Wave />
            </div>
            <p lang="hi" className="mt-2 text-[22px] font-semibold leading-snug">
              “अम्मा को रात में तीन बार उल्टी हुई, बहुत कमज़ोरी है”
            </p>
          </div>
          <p className="text-center text-2xl text-gray-300" aria-hidden="true">
            ↓
          </p>
          <div className="rise rounded-3xl bg-white p-4 shadow-sm ring-1 ring-black/5" style={{ animationDelay: "0.25s" }}>
            <p className="text-sm font-semibold text-gray-500">MANJU reads it back — nothing is saved until she says yes</p>
            <div className="mt-2 flex flex-wrap items-center gap-2" lang="hi">
              <span className="rounded-full bg-blue-50 px-3 py-1 text-lg font-bold text-blue-950">🤢 उल्टी (3 बार)</span>
              <span className="rounded-full bg-blue-50 px-3 py-1 text-lg font-bold text-blue-950">🥱 कमज़ोरी</span>
              <span className="ml-auto rounded-full bg-emerald-600 px-4 py-1 text-lg font-bold text-white">✓ हाँ</span>
            </div>
          </div>
          <p className="text-center text-2xl text-gray-300" aria-hidden="true">
            ↓
          </p>
          <div className="rise rounded-3xl bg-white p-4 shadow-sm ring-1 ring-black/5" style={{ animationDelay: "0.5s" }}>
            <p className="text-sm font-semibold text-gray-500">The doctor reads one page · English</p>
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <span className="font-mono text-base text-ink">30 Nov · Vomiting ×3 · Weakness</span>
              <span className="ml-auto rounded-full bg-amber-300 px-3 py-1 text-sm font-bold text-gray-900">⚠️ Tell the hospital today</span>
            </div>
          </div>
        </div>
      </section>

      <ul className="grid grid-cols-3 gap-4">
        {FACTS.map((f) => (
          <li key={f.title} className="flex items-start gap-3 rounded-2xl bg-white/80 p-4 ring-1 ring-black/5">
            <span aria-hidden="true" className="text-2xl">
              {f.icon}
            </span>
            <p className="text-[15px] leading-snug text-gray-600">
              <b className="block text-base text-ink">{f.title}</b>
              {f.text}
            </p>
          </li>
        ))}
      </ul>

      <footer className="mt-auto flex flex-col gap-1 border-t border-black/10 pt-4 text-[15px] text-gray-600">
        <p>
          <b className="text-ink">15.7 lakh new cancer cases in India every year</b> (ICMR, 2025) — each with a family
          caregiver at home. Built first for cancer care; the same idea fits TB, dialysis, diabetes, pregnancy and elder care.
        </p>
        <p className="text-sm">Prototype, not a medical device · warning rules pending oncologist review</p>
      </footer>
    </main>
  );
}
