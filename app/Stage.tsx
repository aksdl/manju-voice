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

const STEPS: { text: ReactNode }[] = [
  { text: <>Tap <b>▶ Try the demo</b> at the bottom of the phone (three weeks of sample check-ins).</> },
  {
    text: (
      <>
        Tap the big mic and say <span lang="hi" className="font-semibold">“अम्मा को रात में तीन बार उल्टी हुई”</span> — then say <span lang="hi" className="font-semibold">“हाँ”</span>.
      </>
    ),
  },
  { text: <>Say <span lang="hi" className="font-semibold">“बुखार है 101 डिग्री”</span> → the red screen with a one-tap Call button.</> },
  { text: <>Say <span lang="hi" className="font-semibold">“बांग्ला में बोलो”</span> — MANJU answers in Bengali.</> },
  { text: <>Open <span lang="hi" className="font-semibold">डॉक्टर के लिए रिपोर्ट</span> — the one page for the doctor.</> },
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
      {/* Phone view: the About page said what MANJU is; this panel says what to do now. */}
      <aside className="stage-aside" lang="en" aria-label="How to try MANJU">
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icon.svg" alt="" width={40} height={40} className="rounded-xl shadow-md" />
          <p className="text-xl font-extrabold tracking-wide text-brand">MANJU</p>
        </div>
        <p className="mt-6 text-sm font-bold uppercase tracking-widest text-brand">A voice diary for family caregivers · 11 Indian languages</p>
        <h1 className="mt-2 text-[32px] font-extrabold leading-[1.08] text-ink">
          Speak a few seconds a day.
          <br />
          <span className="text-brand">The doctor sees the whole story.</span>
        </h1>
        <p className="mt-3 text-[15px] leading-relaxed text-gray-600">This is MANJU on a caregiver&apos;s phone. Try it the way they would — by voice.</p>

        <section className="mt-6 rounded-3xl bg-brand p-6 text-[15px] text-white shadow-lg">
          <p className="text-sm font-bold uppercase tracking-widest text-blue-200">Try it in one minute</p>
          <ol className="mt-4 flex flex-col gap-3.5">
            {STEPS.map((st, i) => (
              <li key={i} className="flex gap-3 leading-snug">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white text-sm font-bold text-brand">
                  {i + 1}
                </span>
                <span>{st.text}</span>
              </li>
            ))}
          </ol>
          <p className="mt-4 text-[13px] text-blue-200">Use Chrome and allow the microphone. Works with no API keys.</p>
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
  { icon: "🗣️", title: "11 Indian languages", text: "Voice in, voice out — typing is optional." },
  { icon: "🚨", title: "Fixed safety rules", text: "Fever and danger signs from CDC and UKONS guidance — never the AI." },
  { icon: "🔓", title: "No login, no API keys", text: "Their record stays in their own browser. Works even without the AI." },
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
    <main lang="en" className="about mx-auto flex min-h-screen max-w-6xl flex-col gap-[clamp(14px,3vh,40px)] px-10 py-[clamp(12px,2.5vh,32px)]">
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

      <section className="grid grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)] items-center gap-10">
        <div>
          <p className="text-sm font-bold uppercase tracking-widest text-brand">A voice diary for family caregivers · 11 Indian languages</p>
          <h1 className="mt-3 text-[clamp(28px,min(5.2vh,2.4vw),42px)] font-extrabold leading-[1.1] text-ink">
            <span className="whitespace-nowrap">Speak a few seconds a day.</span>
            <br />
            <span className="whitespace-nowrap text-brand">The doctor sees the whole story.</span>
          </h1>
          <p className="mt-[clamp(10px,2vh,24px)] text-[clamp(16px,2.1vh,20px)] leading-relaxed text-gray-700">
            MANJU turns a caregiver&apos;s voice — in their own language — into a safe daily record and a one-page note
            for the doctor.
          </p>
          <div className="mt-[clamp(12px,2.6vh,32px)] flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={onOpen}
              className="press guide-pulse rounded-2xl bg-gradient-to-br from-blue-600 to-blue-900 px-8 py-4 text-xl font-bold text-white shadow-[0_16px_32px_-16px_rgba(30,58,138,0.9)]"
            >
              Open MANJU →
            </button>
            <p className="max-w-xs text-sm leading-snug text-gray-600">
              Made for Android — the affordable phone most Indian families already use. Just open the link — nothing to install.
            </p>
          </div>
        </div>

        {/* The idea in one picture */}
        <div className="flex flex-col items-stretch gap-2">
          <div className="rise rounded-3xl rounded-bl-md bg-gradient-to-br from-blue-600 to-blue-900 p-[clamp(12px,2vh,20px)] text-white shadow-[0_20px_40px_-20px_rgba(30,58,138,0.9)]">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-blue-200">🎙️ Sunita speaks · Hindi</span>
              <Wave />
            </div>
            <p lang="hi" className="mt-2 text-[22px] font-semibold leading-snug">
              “अम्मा को रात में तीन बार उल्टी हुई, बहुत कमज़ोरी है”
            </p>
          </div>
          <p className="text-center text-xl leading-none text-gray-300" aria-hidden="true">
            ↓
          </p>
          <div className="rise rounded-3xl bg-white p-[clamp(10px,1.6vh,16px)] shadow-sm ring-1 ring-black/5" style={{ animationDelay: "0.25s" }}>
            <p className="text-sm font-semibold text-gray-500">MANJU reads it back — nothing is saved until they say yes</p>
            <div className="mt-2 flex flex-wrap items-center gap-2" lang="hi">
              <span className="rounded-full bg-blue-50 px-3 py-1 text-lg font-bold text-blue-950">🤢 उल्टी (3 बार)</span>
              <span className="rounded-full bg-blue-50 px-3 py-1 text-lg font-bold text-blue-950">🥱 कमज़ोरी</span>
              <span className="ml-auto rounded-full bg-emerald-600 px-4 py-1 text-lg font-bold text-white">✓ हाँ</span>
            </div>
          </div>
          <p className="text-center text-xl leading-none text-gray-300" aria-hidden="true">
            ↓
          </p>
          <div className="rise rounded-3xl bg-white p-[clamp(10px,1.6vh,16px)] shadow-sm ring-1 ring-black/5" style={{ animationDelay: "0.5s" }}>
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
          <li key={f.title} className="flex items-start gap-3 rounded-2xl bg-white/80 p-[clamp(10px,1.6vh,16px)] ring-1 ring-black/5">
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

      <footer className="mt-auto flex flex-col gap-1 border-t border-black/10 pt-3 text-[14px] text-gray-600">
        <p>
          <b className="text-ink">15.7 lakh new cancer cases in India every year</b> (ICMR, 2025) — each with a family
          caregiver at home. Built first for cancer care; the same idea fits TB, dialysis, diabetes, pregnancy and elder care.
        </p>
        <p className="text-sm">Prototype, not a medical device · warning rules pending oncologist review</p>
      </footer>
    </main>
  );
}
