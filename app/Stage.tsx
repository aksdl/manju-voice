"use client";

// On a laptop (judges open http://localhost:3000 there) the app is a full-screen web app by default.
// A small toggle (bottom-left) switches to "📱 Phone view": the app inside a phone frame (how Sunita sees
// it on her phone), with a short English panel beside it: what MANJU is and how to try it. The choice is
// remembered. On a phone, and when printing, none of this shows and the app is exactly as before.
// The doctor report is a full page (A4, for the doctor's desk), so it is never framed.

import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

const VIEW_KEY = "manju.view"; // "phone" | "web"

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
  const [phone, setPhone] = useState(false);
  useEffect(() => {
    try {
      setPhone(localStorage.getItem(VIEW_KEY) === "phone");
    } catch {
      // no storage: full screen
    }
  }, []);
  const framed = phone && !path?.startsWith("/report");
  // The page's "desk" styles (wide layout) switch off in phone view.
  useEffect(() => {
    document.documentElement.classList.toggle("phone-view", framed);
  }, [framed]);
  const toggle = () => {
    const next = !phone;
    setPhone(next);
    try {
      localStorage.setItem(VIEW_KEY, next ? "phone" : "web");
    } catch {
      // not remembered
    }
  };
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
  const toggleButton = (
    <button
      type="button"
      onClick={toggle}
      lang="en"
      className="press fixed bottom-4 left-4 z-40 hidden items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-semibold text-gray-800 shadow-md ring-1 ring-black/10 lg:flex print:hidden"
      aria-label={phone ? "Show as a full-screen web app" : "Show as it looks on a phone"}
    >
      <span aria-hidden="true">{phone ? "🖥️" : "📱"}</span> {phone ? "Full screen" : "Phone view"}
    </button>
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
