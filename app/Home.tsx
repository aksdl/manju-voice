"use client";

import { useEffect, useRef, useState } from "react";
import { fill, hi, hiUi } from "@/lib/strings/hi";
import { enHints, patientTermEn, ui } from "@/lib/strings/en";
import {
  isThermometerTipDone,
  markThermometerTipDone,
  takeDailyQuestionDue,
  type Profile,
} from "@/lib/storage";
import { speak, startListening, sttSupported } from "@/lib/speech";
import HindiLine from "./HindiLine";
import StatusLine from "./StatusLine";

type MicState = "idle" | "listening";

export default function Home({
  profile,
  hints,
  onHintsChange,
}: {
  profile: Profile;
  hints: boolean;
  onHintsChange: (on: boolean) => void;
}) {
  const [showTip, setShowTip] = useState(false);
  const [canListen, setCanListen] = useState(true);
  const [mic, setMic] = useState<MicState>("idle");
  const [finalText, setFinalText] = useState("");
  const [interimText, setInterimText] = useState("");
  const [heard, setHeard] = useState<string | null>(null); // last finished transcript
  const [notHeard, setNotHeard] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const listener = useRef<{ stop: () => void } | null>(null);
  const greeted = useRef(false);

  const vars = { name: profile.caregiverName, patient: profile.patientTerm };
  const varsEn = { name: profile.caregiverName, patient: patientTermEn(profile.patientTerm) };
  const dailyQuestion = fill(hi.dailyQuestion[profile.patientGender], vars);
  const telHref = `tel:${profile.hospitalPhone.replace(/[^\d+]/g, "")}`;

  // Greeting: thermometer tip (once ever, after setup), daily question (first open each day), then "tap and speak".
  useEffect(() => {
    setCanListen(sttSupported());
    if (greeted.current) return;
    greeted.current = true;
    const lines: string[] = [];
    if (!isThermometerTipDone()) {
      markThermometerTipDone();
      setShowTip(true);
      lines.push(hi.thermometerTip);
    }
    if (takeDailyQuestionDue()) lines.push(dailyQuestion);
    lines.push(hi.pressAndSpeak);
    speak(lines);
  }, [dailyQuestion]);

  // Stop the mic if the screen goes away.
  useEffect(() => () => listener.current?.stop(), []);

  const toggleMic = () => {
    if (mic === "listening") {
      listener.current?.stop(); // second tap: stop and keep what was heard
      return;
    }
    setFinalText("");
    setInterimText("");
    setHeard(null);
    setNotHeard(false);
    setMicError(null);
    const l = startListening({
      onUpdate: (f, i) => {
        setFinalText(f);
        setInterimText(i);
      },
      onEnd: ({ text, error }) => {
        listener.current = null;
        setMic("idle");
        setFinalText("");
        setInterimText("");
        if (text) {
          setHeard(text); // session 3 sends this to /api/parse and reads it back
        } else if (error && error !== "no-speech" && error !== "aborted") {
          setMicError(error); // full mic-denied / no-support handling comes in session 6
        } else {
          setNotHeard(true);
          speak(hi.notHeard);
        }
      },
    });
    if (!l) {
      setCanListen(false);
      return;
    }
    listener.current = l;
    setMic("listening");
  };

  const listening = mic === "listening";

  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col gap-6 p-6">
      <div className="flex justify-end">
        <label className="flex min-h-12 cursor-pointer items-center gap-2 text-base text-gray-700">
          <input
            type="checkbox"
            className="h-6 w-6"
            checked={hints}
            onChange={(e) => onHintsChange(e.target.checked)}
          />
          <span lang="en">{ui.englishHints}</span>
        </label>
      </div>

      <HindiLine
        className="text-[26px] font-bold leading-snug"
        hi={dailyQuestion}
        en={fill(enHints.dailyQuestion, varsEn)}
        hints={hints}
      />

      {showTip ? (
        <HindiLine
          className="rounded-2xl border-2 border-amber-600 bg-amber-50 p-4 text-[22px] font-semibold"
          hi={hi.thermometerTip}
          en={enHints.thermometerTip}
          hints={hints}
        />
      ) : null}

      <section className="flex flex-col items-center gap-4 py-2">
        <button
          type="button"
          onClick={toggleMic}
          disabled={!canListen}
          aria-pressed={listening}
          aria-label={listening ? enHints.listening : enHints.pressAndSpeak}
          className={`flex h-44 w-44 items-center justify-center rounded-full text-white shadow-lg disabled:bg-gray-400 ${
            listening ? "bg-red-700 ring-8 ring-red-200" : "bg-blue-800"
          }`}
        >
          <MicIcon />
        </button>
        <HindiLine
          className="text-center text-[24px] font-semibold"
          hi={listening ? hi.listening : hi.pressAndSpeak}
          en={listening ? enHints.listening : enHints.pressAndSpeak}
          hints={hints}
        />
        {!canListen ? (
          <HindiLine
            className="text-center text-lg text-gray-700"
            hi={hiUi.noSpeechSupport}
            en={ui.noSpeechSupport}
            hints={hints}
          />
        ) : null}
      </section>

      {listening && (finalText || interimText) ? (
        <p lang="hi" className="rounded-2xl bg-gray-100 p-4 text-[22px]" aria-live="polite">
          {finalText} <span className="text-gray-500">{interimText}</span>
        </p>
      ) : null}

      {heard ? (
        <p lang="hi" className="rounded-2xl border-2 border-gray-300 p-4 text-[22px]">
          “{heard}”
        </p>
      ) : null}

      {notHeard ? (
        <HindiLine className="text-center text-[22px]" hi={hi.notHeard} en={enHints.notHeard} hints={hints} />
      ) : null}

      {micError ? <p className="text-center text-base text-gray-600">Mic error: {micError}</p> : null}

      <a
        href={telHref}
        className="flex min-h-20 items-center justify-center rounded-2xl bg-red-700 px-6 text-center text-[26px] font-bold text-white"
      >
        <HindiLine
          hi={hi.callHospitalButton}
          en={enHints.callHospitalButton}
          hints={hints}
          hintClassName="text-white"
        />
      </a>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {/* Wired up in session 5 (report + demo data). */}
        <button type="button" disabled className="min-h-16 rounded-xl border-2 border-gray-300 px-4 text-xl text-gray-500">
          <HindiLine hi={hiUi.reportButton} en={ui.reportButton} hints={hints} hintClassName="text-gray-500" />
          <span className="block text-sm">{ui.comingLater}</span>
        </button>
        <button type="button" disabled className="min-h-16 rounded-xl border-2 border-gray-300 px-4 text-xl text-gray-500">
          <HindiLine hi={hiUi.loadDemoButton} en={ui.loadDemoButton} hints={hints} hintClassName="text-gray-500" />
          <span className="block text-sm">{ui.comingLater}</span>
        </button>
      </div>

      <footer className="mt-auto pt-4 text-center">
        <StatusLine />
      </footer>
    </main>
  );
}

function MicIcon() {
  return (
    <svg width="80" height="80" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <rect x="9" y="2" width="6" height="12" rx="3" fill="currentColor" />
      <path d="M5 11a7 7 0 0 0 14 0" strokeLinecap="round" />
      <path d="M12 18v4M8 22h8" strokeLinecap="round" />
    </svg>
  );
}
