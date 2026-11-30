"use client";

// Shared look-and-feel pieces. Big, calm, obvious — "can Sunita do this at 2 a.m. while frightened?"
// Motion is gentle and only where it means something (see globals.css); it switches off for
// people who ask their phone for less motion.

import Link from "next/link";
import type { ReactNode } from "react";
import HindiLine, { InlineLine } from "./HindiLine";
import type { WeekDay } from "@/lib/week";

type Line = { hi: string; en?: string };

/** MANJU logo and name; extra controls on the right. */
export function AppHeader({ right }: { right?: ReactNode }) {
  return (
    <header className="flex items-center gap-3">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/icon.svg" alt="" width={40} height={40} className="shrink-0 rounded-xl shadow-sm" />
      <span className="text-[22px] font-extrabold tracking-wide text-brand">MANJU</span>
      <div className="ml-auto flex shrink-0 items-center gap-2">{right}</div>
    </header>
  );
}

export function MicIcon({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <rect x="9" y="2" width="6" height="12" rx="3" fill="currentColor" />
      <path d="M5 11a7 7 0 0 0 14 0" strokeLinecap="round" />
      <path d="M12 18v4M8 22h8" strokeLinecap="round" />
    </svg>
  );
}

/** The big mic: breathes while waiting, sends out rings while listening. */
export function MicButton({
  listening,
  disabled,
  size = "lg",
  onClick,
  label,
  highlight = false,
  tone = "brand",
}: {
  listening: boolean;
  disabled?: boolean;
  size?: "lg" | "md" | "sm";
  onClick: () => void;
  label: string;
  highlight?: boolean; // the spoken guide is talking about it
  tone?: "brand" | "light"; // light: a white mic on the blue Home panel
}) {
  const box = size === "lg" ? "h-44 w-44" : size === "md" ? "h-28 w-28" : "h-20 w-20 shrink-0";
  return (
    <div className={`relative rounded-full ${box} ${highlight ? "guide-pulse" : ""}`}>
      {listening ? (
        <>
          <span className="ring bg-red-500/40" aria-hidden="true" />
          <span className="ring ring-2 bg-red-500/30" aria-hidden="true" />
          <span className="ring ring-3 bg-red-500/20" aria-hidden="true" />
        </>
      ) : null}
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        aria-pressed={listening}
        aria-label={label}
        className={`press relative flex ${box} items-center justify-center rounded-full disabled:bg-gray-400 disabled:text-white disabled:shadow-none ${
          listening
            ? "bg-gradient-to-br from-red-500 to-red-700 text-white shadow-[0_18px_40px_-12px_rgba(185,28,28,0.7)]"
            : tone === "light"
              ? `bg-white text-blue-800 ${disabled ? "" : "mic-idle-light"}`
              : `bg-gradient-to-br from-blue-600 to-blue-900 text-white ${disabled ? "" : "mic-idle"}`
        }`}
      >
        <MicIcon size={size === "lg" ? 76 : size === "md" ? 50 : 36} />
      </button>
    </div>
  );
}

/** "समझ रही हूँ..." with three bouncing dots. */
export function Thinking({ line, hints }: { line: Line; hints: boolean }) {
  return (
    <section className="rise flex flex-col items-center gap-5 py-14" aria-live="polite">
      <div className="flex gap-3" aria-hidden="true">
        <span className="dot h-4 w-4 rounded-full bg-brand" />
        <span className="dot dot-2 h-4 w-4 rounded-full bg-brand" />
        <span className="dot dot-3 h-4 w-4 rounded-full bg-brand" />
      </div>
      <HindiLine className="text-center text-[26px] font-semibold" hi={line.hi} en={line.en} hints={hints} />
    </section>
  );
}

/** Her words while she speaks, as a speech bubble. */
export function SpeechBubble({ final, interim }: { final: string; interim: string }) {
  return (
    <div className="rise relative rounded-3xl rounded-tl-md bg-white p-4 text-[22px] shadow-sm ring-1 ring-black/5" aria-live="polite">
      <span lang="hi">{final}</span> <span className="text-gray-400">{interim}</span>
    </div>
  );
}

/** A message to her: thanks (ok, with a check mark), a gentle note (info), or a problem (warn). */
export function Toast({ tone, line, hints }: { tone: "ok" | "info" | "warn"; line: Line; hints: boolean }) {
  const style = {
    ok: { box: "bg-emerald-50 ring-emerald-600/30", badge: "bg-emerald-600", icon: "✓" },
    info: { box: "bg-white ring-black/10", badge: "bg-brand", icon: "i" },
    warn: { box: "bg-amber-50 ring-amber-600/40", badge: "bg-amber-500", icon: "!" },
  }[tone];
  return (
    <div className={`rise flex items-start gap-3 rounded-2xl p-4 shadow-sm ring-1 ${style.box}`} role="status">
      <span
        className={`pop flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xl font-bold text-white ${style.badge}`}
        aria-hidden="true"
      >
        {style.icon}
      </span>
      <HindiLine className="text-[21px] font-semibold leading-snug" hi={line.hi} en={line.en} hints={hints} />
    </div>
  );
}

/** The last 7 days as dots: blue = checked in, yellow = call today, red = urgent. Tap → report. */
export function WeekStrip({
  days,
  lang,
  title,
  href,
  onDay,
  selected,
}: {
  days: WeekDay[];
  lang: string;
  title: Line;
  href: string;
  onDay?: (d: WeekDay) => void; // tap a day: that day's card
  selected?: string | null; // the day whose card is open
}) {
  const dot = {
    red: "bg-red-600 text-white",
    amber: "bg-amber-400 text-gray-900",
    done: "bg-blue-700 text-white",
    none: "bg-white text-gray-400 ring-1 ring-gray-300",
  };
  const mark = { red: "!", amber: "•", done: "✓", none: "" };
  // Weekday + date ("रवि 29"): numbers are easier than words, and match "29 तारीख़ को बुखार था".
  let fmt: Intl.DateTimeFormat;
  let dayNum: Intl.DateTimeFormat;
  try {
    fmt = new Intl.DateTimeFormat(lang, { weekday: "short" });
    dayNum = new Intl.DateTimeFormat(lang, { day: "numeric" });
  } catch {
    fmt = new Intl.DateTimeFormat("en-IN", { weekday: "short" });
    dayNum = new Intl.DateTimeFormat("en-IN", { day: "numeric" });
  }
  return (
    <div className="block rounded-3xl bg-white p-4 shadow-[0_8px_24px_-16px_rgba(30,58,138,0.45)] ring-1 ring-black/5">
      <Link href={href} className="press mb-3 flex items-center justify-between text-sm font-semibold text-gray-600" aria-label={title.en}>
        <InlineLine hi={title.hi} en={title.en} />
        <span className="text-lg text-gray-300" aria-hidden="true">
          →
        </span>
      </Link>
      <div className="grid grid-cols-7 gap-1">
        {days.map((d) => (
          <button
            key={d.key}
            type="button"
            onClick={() => onDay?.(d)}
            aria-label={d.date.toDateString()}
            aria-pressed={selected === d.key}
            className={`press flex flex-col items-center gap-1 rounded-2xl py-1 ${selected === d.key ? "bg-blue-50 ring-2 ring-blue-500" : ""}`}
          >
            <span
              className={`flex h-9 w-9 items-center justify-center rounded-full text-base font-bold ${dot[d.status]} ${
                d.today ? "outline-2 outline-offset-2 outline-brand" : ""
              }`}
            >
              {mark[d.status]}
            </span>
            <span className={`flex flex-col items-center leading-tight ${d.today ? "font-bold text-brand" : "text-gray-500"}`}>
              <span className="text-xs">{fmt.format(d.date)}</span>
              <span className="text-sm font-semibold">{dayNum.format(d.date)}</span>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** A big icon tile (Report, Help with costs, ...). */
export function Tile({
  href,
  onClick,
  icon,
  line,
  hints,
  tone = "blue",
  highlight = false,
}: {
  highlight?: boolean;
  href?: string;
  onClick?: () => void;
  icon: string;
  line: Line;
  hints: boolean;
  tone?: "blue" | "green" | "gray";
}) {
  const color = { blue: "text-blue-900 bg-blue-50", green: "text-emerald-900 bg-emerald-50", gray: "text-gray-800 bg-gray-100" }[tone];
  const body = (
    <>
      <span className="flex w-full items-start justify-between">
        <span className={`flex h-12 w-12 items-center justify-center rounded-2xl text-2xl ${color}`} aria-hidden="true">
          {icon}
        </span>
        <span className="text-xl text-gray-300" aria-hidden="true">
          →
        </span>
      </span>
      <HindiLine className="text-[19px] font-bold leading-tight" hi={line.hi} en={line.en} hints={hints} />
    </>
  );
  const cls = `press flex min-h-28 flex-col items-start justify-between gap-3 rounded-3xl bg-white p-4 text-left shadow-[0_8px_24px_-16px_rgba(30,58,138,0.45)] ring-1 ring-black/5 ${
    highlight ? "guide-pulse ring-4 ring-blue-500" : ""
  }`;
  return href ? (
    <Link href={href} onClick={onClick} className={cls}>
      {body}
    </Link>
  ) : (
    <button type="button" onClick={onClick} className={cls}>
      {body}
    </button>
  );
}

/** Always within reach: the Call hospital bar, fixed at the bottom of the screen. */
export function CallBar({
  href,
  onCall,
  line,
  hints,
  highlight = false,
}: {
  href: string;
  onCall: () => void;
  line: Line;
  hints: boolean;
  highlight?: boolean;
}) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-20 bg-gradient-to-t from-paper via-paper/95 to-transparent px-4 pb-4 pt-6 print:hidden">
      <a
        href={href}
        onClick={onCall}
        className={`press mx-auto flex min-h-16 max-w-xl items-center justify-center gap-3 rounded-2xl bg-red-700 px-6 text-center text-[24px] font-bold text-white shadow-[0_12px_30px_-10px_rgba(185,28,28,0.8)] ${
          highlight ? "guide-pulse ring-4 ring-blue-500" : ""
        }`}
      >
        <PhoneIcon />
        <HindiLine hi={line.hi} en={line.en} hints={hints} hintClassName="text-red-100" />
      </a>
    </div>
  );
}

export function PhoneIcon({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M6.6 10.8a15.5 15.5 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1z" />
    </svg>
  );
}

/** Step dots for short flows (setup, help with costs). */
export function StepDots({ total, current }: { total: number; current: number }) {
  return (
    <div className="flex justify-center gap-2" aria-label={`Step ${current + 1} of ${total}`}>
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={`h-2.5 rounded-full transition-all ${i === current ? "w-8 bg-brand" : i < current ? "w-2.5 bg-brand/50" : "w-2.5 bg-gray-300"}`} />
      ))}
    </div>
  );
}
