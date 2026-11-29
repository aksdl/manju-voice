"use client";

// On a laptop (judges open http://localhost:3000 there), the app is shown inside a phone frame, with a
// short English panel beside it: what MANJU is and how to try it. On a phone, and when printing, this
// wrapper disappears (display: contents) and the app is exactly as before.
// The doctor report is a full page (A4, for the doctor's desk), so it is never framed.

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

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
  if (path?.startsWith("/report")) return <>{children}</>;
  return (
    <div className="stage">
      <aside className="stage-aside" lang="en" aria-label="About MANJU">
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icon.svg" alt="" width={48} height={48} className="rounded-2xl shadow-md" />
          <div>
            <p className="text-2xl font-extrabold tracking-wide text-brand">MANJU</p>
            <p className="text-sm text-gray-600">Making A Nurturing Journey Understandable</p>
          </div>
        </div>

        <h1 className="mt-6 text-[34px] font-extrabold leading-[1.12] text-ink">
          A voice diary for families caring for someone on chemotherapy.
        </h1>
        <p className="mt-3 text-[17px] leading-relaxed text-gray-700">
          Sunita, 32, cares for her mother three hours from the hospital. She cannot type. Each day she
          speaks for a few seconds in her own language; MANJU writes it down, warns her about danger signs,
          and turns three weeks into one page the doctor can read in a minute.
        </p>

        <ul className="mt-6 grid grid-cols-2 gap-3">
          {FEATURES.map((f) => (
            <li key={f.title} className="rounded-2xl bg-white/80 p-3.5 shadow-sm ring-1 ring-black/5 backdrop-blur">
              <p className="flex items-center gap-2 text-[15px] font-bold text-ink">
                <span aria-hidden="true" className="text-xl">
                  {f.icon}
                </span>
                {f.title}
              </p>
              <p className="mt-1 text-[13px] leading-snug text-gray-600">{f.text}</p>
            </li>
          ))}
        </ul>

        <section className="mt-6 rounded-3xl bg-brand p-5 text-[15px] text-white shadow-lg">
          <p className="text-sm font-bold uppercase tracking-widest text-blue-200">Try it in one minute</p>
          <ol className="mt-3 flex flex-col gap-2.5">
            {STEPS.map((s, i) => (
              <li key={i} className="flex gap-3 leading-snug">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white text-sm font-bold text-brand">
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
