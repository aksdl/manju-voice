"use client";

// Home and the check-in flow:
//   home (tap mic, speak) → thinking ("समझ रही हूँ...") → readback (हाँ / नहीं) → saved, back to home.
// Nothing is saved until she confirms the readback.
// Warnings, temperature confirm, missed-dose reply and the full death rule come in session 4.

import { useEffect, useRef, useState } from "react";
import { fill, hi, hiUi } from "@/lib/strings/hi";
import { enHints, patientTermEn, ui } from "@/lib/strings/en";
import {
  addCheckIn,
  isThermometerTipDone,
  markThermometerTipDone,
  takeDailyQuestionDue,
  type Profile,
} from "@/lib/storage";
import { speak, startListening, sttSupported } from "@/lib/speech";
import { parseYesNo } from "@/lib/parser/keywords";
import type { ParsedEntry } from "@/lib/parser/types";
import { hasItems, parseText, readbackLine } from "@/lib/checkin";
import HindiLine from "./HindiLine";
import Readback from "./Readback";
import StatusLine from "./StatusLine";

type Phase = "home" | "thinking" | "readback" | "sorry";
// What the open mic is for: her check-in (home), a spoken हाँ / नहीं, or a correction after नहीं.
type ListenFor = "checkin" | "answer" | "correction";
type Line = { hi: string; en: string };
type Pending = { transcript: string; entry: ParsedEntry };

export default function Home({
  profile,
  hints,
  onHintsChange,
}: {
  profile: Profile;
  hints: boolean;
  onHintsChange: (on: boolean) => void;
}) {
  const [phase, setPhase] = useState<Phase>("home");
  const [showTip, setShowTip] = useState(false);
  const [canListen, setCanListen] = useState(true);
  const [listening, setListening] = useState<ListenFor | null>(null);
  const [finalText, setFinalText] = useState("");
  const [interimText, setInterimText] = useState("");
  const [message, setMessage] = useState<Line | null>(null); // last thing said to her (thanks, not heard, ...)
  const [micError, setMicError] = useState<string | null>(null);
  const [pending, setPendingState] = useState<Pending | null>(null); // waiting for हाँ / नहीं
  const [askedWhatIsWrong, setAskedWhatIsWrong] = useState(false);

  const listener = useRef<{ stop: () => void } | null>(null);
  const listenId = useRef(0); // a listener whose id is old was cancelled: ignore what it heard
  const pendingRef = useRef<Pending | null>(null); // same as `pending`, readable from callbacks
  const greeted = useRef(false);

  const vars = { name: profile.caregiverName, patient: profile.patientTerm };
  const varsEn = { name: profile.caregiverName, patient: patientTermEn(profile.patientTerm) };
  const dailyQuestion = fill(hi.dailyQuestion[profile.patientGender], vars);
  const telHref = `tel:${profile.hospitalPhone.replace(/[^\d+]/g, "")}`;

  const setPending = (p: Pending | null) => {
    pendingRef.current = p;
    setPendingState(p);
  };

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
  useEffect(
    () => () => {
      listenId.current++;
      listener.current?.stop();
    },
    [],
  );

  /** Show a line and speak it. */
  const say = (line: Line, then?: () => void) => {
    setMessage(line);
    speak(line.hi, then);
  };

  /** Close the mic and ignore anything it heard (e.g. she tapped हाँ while it was open). */
  const cancelListening = () => {
    listenId.current++;
    listener.current?.stop();
    listener.current = null;
    setListening(null);
    setFinalText("");
    setInterimText("");
  };

  const listen = (purpose: ListenFor) => {
    cancelListening();
    setMicError(null);
    const id = listenId.current;
    const l = startListening({
      onUpdate: (f, i) => {
        if (id !== listenId.current) return;
        setFinalText(f);
        setInterimText(i);
      },
      onEnd: ({ text, error }) => {
        if (id !== listenId.current) return;
        listener.current = null;
        setListening(null);
        setFinalText("");
        setInterimText("");
        heard(purpose, text, error);
      },
    });
    if (!l) {
      // No speech recognition at all → disable the mic. A one-off failed start → she can just tap again.
      if (!sttSupported()) setCanListen(false);
      return;
    }
    listener.current = l;
    setListening(purpose);
  };

  const heard = (purpose: ListenFor, text: string, error: string | null) => {
    if (purpose === "answer") {
      const answer = text ? parseYesNo(text) : null;
      if (answer === "yes") confirm();
      else if (answer === "no") reject();
      return; // nothing clear: the हाँ / नहीं buttons are still there
    }
    if (!text) {
      if (error && error !== "no-speech" && error !== "aborted") {
        setMicError(error); // full mic-denied / no-support handling comes in session 6
      } else {
        say({ hi: hi.notHeard, en: enHints.notHeard });
      }
      return;
    }
    void understand(text, purpose);
  };

  const understand = async (text: string, purpose: "checkin" | "correction") => {
    setMessage(null);
    setPhase("thinking");
    const entry = await parseText(text, profile.patientTerm);

    if (entry.patientDied) {
      // Only "मुझे बहुत दुख है।" — nothing else asking for input. (Saving this and stopping
      // daily questions across visits is session 4.)
      setPending(null);
      setPhase("sorry");
      speak(hi.sorry);
      return;
    }
    if (hasItems(entry)) {
      // Without an LLM, a correction replaces the earlier entry. (Session 7: the LLM merges it.)
      setPending({ transcript: text, entry });
      setAskedWhatIsWrong(false);
      setPhase("readback");
      speak(readbackLine(entry).hi, () => listen("answer"));
      return;
    }
    if (purpose === "correction") {
      setPhase("readback"); // keep the earlier entry; she can say it again or tap हाँ / नहीं
      say({ hi: hi.notHeard, en: enHints.notHeard });
      return;
    }
    setPhase("home");
    if (entry.isQuestion) {
      say({ hi: hi.dontKnow, en: enHints.dontKnow }); // never name or suggest a medicine
    } else {
      // TODO session 6: for unclear speech, ask one short question or show the tap buttons.
      say({ hi: hi.notHeard, en: enHints.notHeard });
    }
  };

  const confirm = () => {
    const p = pendingRef.current;
    if (!p) return; // already saved (double tap)
    cancelListening();
    addCheckIn(p.transcript, p.entry);
    setPending(null);
    setAskedWhatIsWrong(false);
    setPhase("home");
    say({ hi: fill(hi.thanks, vars), en: fill(enHints.thanks, varsEn) });
  };

  const reject = () => {
    if (!pendingRef.current) return;
    cancelListening();
    setMessage(null);
    setAskedWhatIsWrong(true);
    speak(hi.whatIsWrong, () => listen("correction"));
  };

  const toggleMic = () => {
    if (listening === "checkin") {
      listener.current?.stop(); // second tap: stop and keep what was heard
      return;
    }
    setMessage(null);
    listen("checkin");
  };

  // ---------- Screens ----------

  if (phase === "sorry") {
    return (
      <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center p-6">
        <HindiLine className="text-center text-[30px] font-bold" hi={hi.sorry} en={enHints.sorry} hints={hints} />
      </main>
    );
  }

  const liveTranscript =
    listening && (finalText || interimText) ? (
      <p lang="hi" className="rounded-2xl bg-gray-100 p-4 text-[22px]" aria-live="polite">
        {finalText} <span className="text-gray-500">{interimText}</span>
      </p>
    ) : null;

  const messageBox = message ? (
    <HindiLine
      className="rounded-2xl border-2 border-gray-400 p-4 text-center text-[22px] font-semibold"
      hi={message.hi}
      en={message.en}
      hints={hints}
    />
  ) : null;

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

      {phase === "home" ? (
        <>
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
              aria-pressed={listening === "checkin"}
              aria-label={listening === "checkin" ? enHints.listening : enHints.pressAndSpeak}
              className={`flex h-44 w-44 items-center justify-center rounded-full text-white shadow-lg disabled:bg-gray-400 ${
                listening === "checkin" ? "bg-red-700 ring-8 ring-red-200" : "bg-blue-800"
              }`}
            >
              <MicIcon />
            </button>
            <HindiLine
              className="text-center text-[24px] font-semibold"
              hi={listening === "checkin" ? hi.listening : hi.pressAndSpeak}
              en={listening === "checkin" ? enHints.listening : enHints.pressAndSpeak}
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

          {liveTranscript}
          {messageBox}
        </>
      ) : null}

      {phase === "thinking" ? (
        <HindiLine
          className="py-16 text-center text-[28px] font-semibold"
          hi={hi.thinking}
          en={enHints.thinking}
          hints={hints}
        />
      ) : null}

      {phase === "readback" && pending ? (
        <>
          <Readback
            line={readbackLine(pending.entry)}
            transcript={pending.transcript}
            askedWhatIsWrong={askedWhatIsWrong}
            hints={hints}
            onYes={confirm}
            onNo={reject}
          />
          {listening ? (
            <HindiLine
              className="text-center text-[22px] font-semibold text-red-800"
              hi={hi.listening}
              en={enHints.listening}
              hints={hints}
            />
          ) : null}
          {liveTranscript}
          {messageBox}
        </>
      ) : null}

      {micError ? <p className="text-center text-base text-gray-600">Mic error: {micError}</p> : null}

      <a
        href={telHref}
        className="flex min-h-20 items-center justify-center rounded-2xl bg-red-700 px-6 text-center text-[26px] font-bold text-white"
      >
        <HindiLine hi={hi.callHospitalButton} en={enHints.callHospitalButton} hints={hints} hintClassName="text-white" />
      </a>

      {phase === "home" ? (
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
      ) : null}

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
