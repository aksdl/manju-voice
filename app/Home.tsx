"use client";

// Home and the check-in flow:
//   home (tap mic, speak) → thinking ("समझ रही हूँ...")
//     → ask (follow-up questions: temperature confirm / invalid / no number, diarrhoea since when)
//     → readback (हाँ / नहीं) → saved → red warning screen, or "धन्यवाद…" back on home.
// Nothing is saved until she confirms. The death rule hands over to page.tsx (Sorry screen).

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { fill, hi, hiUi } from "@/lib/strings/hi";
import { enHints, patientTermEn, ui } from "@/lib/strings/en";
import {
  addCheckIn,
  addQuestion,
  closeFinanceOffer,
  isCarerCheckDue,
  isFinanceOfferDue,
  markCarerCheckDone,
  isThermometerTipDone,
  logCallTap,
  logWarning,
  markPatientDied,
  markThermometerTipDone,
  takeDailyQuestionDue,
  type Profile,
} from "@/lib/storage";
import { speak, startListening, stopSpeaking, sttSupported, warmUpVoices, type Listener } from "@/lib/speech";
import { parseKeywords, parseYesNo } from "@/lib/parser/keywords";
import { assess, type Level, type WarningReason } from "@/lib/rules";
import { loadDemoData } from "@/lib/demo";
import {
  newDraft,
  nextQuestion,
  onlyTemperature,
  withNumberAnswer,
  withSinceAnswer,
  type Draft,
  type Question,
} from "@/lib/followup";
import {
  hasItems,
  parseText,
  questionLine,
  readbackLine,
  savedLine,
  tapEntry,
  warningHeadlines,
  warningItems,
  type Line,
} from "@/lib/checkin";
import type { SymptomName } from "@/lib/parser/types";
import { ENGLISH, getReplyLang, HINDI, LANG_NAMES, prefetch, setReplyLang, useReplyLang } from "@/lib/lang";
import { financeUi } from "@/lib/strings/finance";
import { ESCALATION, ruleInfo } from "@/lib/sources";
import HindiLine from "./HindiLine";
import Readback from "./Readback";
import StatusLine from "./StatusLine";
import TapButtons from "./TapButtons";
import LanguagePicker from "./LanguagePicker";
import Warning from "./Warning";

// After this many failed check-ins in a row (silence, noise, unclear), show the tap buttons.
const FAILURES_BEFORE_TAP_BUTTONS = 2;

type Phase = "home" | "thinking" | "ask" | "readback" | "question" | "warning";
// What the open mic is for.
type ListenFor =
  | "checkin" // her check-in, from Home
  | "correction" // after she said नहीं to the readback
  | "readbackAnswer" // हाँ / नहीं to the readback
  | "tempAnswer" // हाँ / नहीं (or a new number) to "{n} डिग्री बुखार, सही है?"
  | "number" // the thermometer number
  | "since" // how long the diarrhoea has lasted
  | "questionAnswer"; // हाँ / नहीं to "क्या यह सवाल डॉक्टर के लिए लिख लूँ?"
type Asking = { q: Question; line: Line };
type ShownWarning = { id: string; reasons: WarningReason[]; transcript: string; level: Level; escalated: boolean };

const listenForQuestion = (q: Question): ListenFor =>
  q === "tempConfirm" ? "tempAnswer" : q === "diarrhoeaSince" ? "since" : "number";

export default function Home({
  profile,
  hints,
  onHintsChange,
  onPatientDied,
}: {
  profile: Profile;
  hints: boolean;
  onHintsChange: (on: boolean) => void;
  onPatientDied: () => void;
}) {
  const [phase, setPhase] = useState<Phase>("home");
  const [showTip, setShowTip] = useState(false);
  const [canListen, setCanListen] = useState(true);
  const [listening, setListening] = useState<ListenFor | null>(null);
  const [finalText, setFinalText] = useState("");
  const [interimText, setInterimText] = useState("");
  const [message, setMessage] = useState<Line | null>(null); // last thing said to her (thanks, not heard, ...)
  const [micBlocked, setMicBlockedState] = useState(false); // Chrome said "not-allowed"
  const [tapFallback, setTapFallback] = useState(false); // show the tap buttons
  const [draft, setDraftState] = useState<Draft | null>(null); // the check-in being confirmed
  const [asking, setAsking] = useState<Asking | null>(null);
  const [askedWhatIsWrong, setAskedWhatIsWrong] = useState(false);
  const [warning, setWarning] = useState<ShownWarning | null>(null);
  const [demoLoaded, setDemoLoaded] = useState(false);
  const [pickingLang, setPickingLang] = useState(false);
  const [financeOffer, setFinanceOffer] = useState(false); // "help with costs" offer, from day 3
  const [carer, setCarer] = useState<"ask" | "ok" | "hard" | null>(null); // weekly "how are you?"
  const [question, setQuestionState] = useState<string | null>(null); // her question, waiting for हाँ / नहीं
  const questionRef = useRef<string | null>(null);
  const setQuestion = (q: string | null) => {
    questionRef.current = q;
    setQuestionState(q);
  };

  const listener = useRef<Listener | null>(null);
  const listenId = useRef(0); // a listener whose id is old was cancelled: ignore what it heard
  const draftRef = useRef<Draft | null>(null); // same as `draft`, readable from callbacks
  const greeted = useRef(false);
  const micBlockedRef = useRef(false); // same as `micBlocked`, readable from callbacks
  const failures = useRef(0); // failed check-ins in a row

  const vars = { name: profile.caregiverName, patient: profile.patientTerm };
  const varsEn = { name: profile.caregiverName, patient: patientTermEn(profile.patientTerm) };
  const dailyQuestion = fill(hi.dailyQuestion[profile.patientGender], vars);
  const telHref = `tel:${profile.hospitalPhone.replace(/[^\d+]/g, "")}`;

  // When she switches language, get the common lines translated in the background, so the
  // readback, हाँ / नहीं and the warnings are ready in her language when they are needed.
  const replyLang = useReplyLang();
  useEffect(() => {
    if (replyLang === HINDI) return;
    const v = { name: profile.caregiverName, patient: profile.patientTerm };
    void prefetch(
      [
        hi.yes, hi.no, hi.whatIsWrong, hi.listening, hi.thinking, hi.pressAndSpeak,
        fill(hi.thanks, v), hi.missedDoseAck, hi.callHospitalButton, hi.callNow,
        fill(hi.feverWarning, v), hi.redFlagWarning, hi.notHeard, hi.dontKnow,
        hiUi.reportButton, hiUi.back, fill(hi.dailyQuestion[profile.patientGender], v),
      ],
      replyLang,
    );
  }, [replyLang, profile]);

  // Red-screen warnings must be heard the moment the screen turns red: prepare their voice now.
  useEffect(() => {
    const v = { name: profile.caregiverName, patient: profile.patientTerm };
    const vEn = { name: profile.caregiverName, patient: patientTermEn(profile.patientTerm) };
    const fever = { hi: fill(hi.feverWarning, v), en: fill(enHints.feverWarning, vEn) };
    const redFlag = { hi: hi.redFlagWarning, en: enHints.redFlagWarning };
    const amber = { hi: hi.amberWarning, en: enHints.amberWarning };
    const callNow = { hi: hi.callNow, en: enHints.callNow };
    void warmUpVoices([
      [fever, callNow],
      [redFlag, callNow],
      [fever, redFlag, callNow],
      [amber],
      [{ hi: fill(hi.thanks, v), en: fill(enHints.thanks, vEn) }],
      [{ hi: hi.whatIsWrong, en: enHints.whatIsWrong }],
    ]);
  }, [replyLang, profile]);

  const setDraft = (d: Draft | null) => {
    draftRef.current = d;
    setDraftState(d);
  };

  const setMicBlocked = (on: boolean) => {
    micBlockedRef.current = on;
    setMicBlockedState(on);
    if (on) setTapFallback(true);
  };

  /** Can the app open the mic by itself (after a question)? */
  const micOk = () => sttSupported() && !micBlockedRef.current;

  /** A check-in that went nowhere. After two in a row, the tap buttons appear. */
  const failedOnce = () => {
    failures.current++;
    if (failures.current >= FAILURES_BEFORE_TAP_BUTTONS) setTapFallback(true);
  };

  // Greeting: thermometer tip (once ever, after setup), daily question (first open each day), then "tap and speak".
  useEffect(() => {
    setCanListen(sttSupported());
    if (greeted.current) return;
    greeted.current = true;
    const lines: Line[] = [];
    if (!isThermometerTipDone()) {
      markThermometerTipDone();
      setShowTip(true);
      lines.push({ hi: hi.thermometerTip, en: enHints.thermometerTip });
    }
    if (takeDailyQuestionDue()) lines.push({ hi: dailyQuestion, en: fill(enHints.dailyQuestion, varsEn) });
    // One gentle extra at most: the money-help offer first; otherwise the weekly "how are you?".
    const offer = isFinanceOfferDue();
    setFinanceOffer(offer);
    if (!offer && isCarerCheckDue()) {
      setCarer("ask");
      lines.push({ hi: fill(hi.carerAsk, vars), en: fill(enHints.carerAsk, varsEn) });
    } else {
      lines.push({ hi: hi.pressAndSpeak, en: enHints.pressAndSpeak });
    }
    speak(lines);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dailyQuestion]);

  // Stop the mic if the screen goes away.
  useEffect(
    () => () => {
      listenId.current++;
      listener.current?.cancel();
    },
    [],
  );

  /** Show a line and speak it. */
  const say = (line: Line, then?: () => void) => {
    setMessage(line);
    speak(line, then);
  };

  /** Close the mic and ignore anything it heard (e.g. she tapped हाँ while it was open). */
  const cancelListening = () => {
    listenId.current++;
    listener.current?.cancel();
    listener.current = null;
    setListening(null);
    setFinalText("");
    setInterimText("");
  };

  const listen = (purpose: ListenFor) => {
    cancelListening();
    // The mic is blocked or missing: only her own tap on the big mic button tries again.
    // A follow-up question then moves on as if she said nothing; हाँ / नहीं stay as buttons.
    if (purpose !== "checkin" && !micOk()) {
      if (purpose === "number" || purpose === "since") heard(purpose, "", null);
      return;
    }
    const id = listenId.current;
    // Free speech (her check-in, a correction, "since when") goes to Sarvam when its key is set,
    // so she can speak any Indian language. Short answers (हाँ / नहीं, a number) stay with Chrome.
    const freeSpeech = purpose === "checkin" || purpose === "correction" || purpose === "since";
    // In another language, her short answers (हाँ / नहीं, a number, "since when") also go to Sarvam,
    // which gives them back in English — our yes/no, number and "since" readers know English words.
    const otherLanguage = getReplyLang() !== HINDI;
    const sttMode = purpose === "checkin" || purpose === "correction" || !otherLanguage ? "transcribe" : "translate";
    let showedThinking = false;
    const l = startListening(
      {
        onUpdate: (f, i) => {
          if (id !== listenId.current) return;
          setFinalText(f);
          setInterimText(i);
        },
        onTranscribing: () => {
          // Mic closed; Sarvam is writing down her words: "समझ रही हूँ..." (never a frozen screen).
          if (id !== listenId.current) return;
          setListening(null);
          setFinalText("");
          setInterimText("");
          if (purpose === "checkin" || purpose === "correction") {
            showedThinking = true;
            setPhase("thinking");
          }
        },
        onEnd: ({ text, error, languageCode }) => {
          if (id !== listenId.current) return;
          listener.current = null;
          setListening(null);
          setFinalText("");
          setInterimText("");
          if (showedThinking) setPhase(purpose === "correction" ? "readback" : "home");
          // She spoke another language in a new check-in (and Sarvam was sure — /api/stt checks that):
          // reply in it. Never switched in the middle of a correction or a हाँ / नहीं answer.
          if (text && languageCode && purpose === "checkin") setReplyLang(languageCode);
          heard(purpose, text, error);
        },
      },
      { sarvam: freeSpeech || otherLanguage, sttMode },
    );
    if (!l) {
      // No speech recognition at all → disable the mic (tap buttons show). A one-off failed start → she can tap again.
      if (!sttSupported()) setCanListen(false);
      // A follow-up question must never leave her stuck: move on as if she said nothing.
      if (purpose === "number" || purpose === "since") heard(purpose, "", null);
      return;
    }
    listener.current = l;
    setListening(purpose);
  };

  const heard = (purpose: ListenFor, text: string, error: string | null) => {
    // Chrome blocked the mic (permission denied, or the page is not on localhost / HTTPS).
    if (!text && error === "not-allowed") setMicBlocked(true);
    else if (text) setMicBlocked(false); // she allowed it after all

    switch (purpose) {
      case "readbackAnswer": {
        const answer = text ? parseYesNo(text) : null;
        if (answer === "yes") confirm();
        else if (answer === "no") reject();
        return; // nothing clear: the हाँ / नहीं buttons are still there
      }
      case "tempAnswer": {
        // "नहीं, 102 है" → take the new number. Same number again → yes.
        const n = text ? parseKeywords(text).temperatureF : null;
        const current = draftRef.current?.entry.temperatureF ?? null;
        if (n !== null && n !== current) return answerNumber(text);
        const answer = n !== null ? "yes" : text ? parseYesNo(text) : null;
        if (answer === "yes") tempYes();
        else if (answer === "no") tempNo();
        return;
      }
      case "number":
        return answerNumber(text); // silence too: never stuck on a question
      case "since":
        return answerSince(text);
      case "questionAnswer": {
        const answer = text ? parseYesNo(text) : null;
        if (answer === "yes") saveQuestion();
        else if (answer === "no") dropQuestion();
        return; // nothing clear: the हाँ / नहीं buttons are still there
      }
    }
    if (!text) {
      if (purpose === "correction" && micBlockedRef.current) return startOverWithTaps();
      if (micBlockedRef.current) {
        // The big "mic is blocked" message is on screen; say it too (without the 🔒 symbol).
        const noSymbol = (t: string) => t.replace(/\p{Extended_Pictographic}/gu, "");
        speak({ hi: noSymbol(hiUi.micDenied), en: noSymbol(ui.micDenied) });
        return;
      }
      if (purpose === "checkin") {
        failedOnce();
        // No microphone found, no internet for Chrome's speech service, ...: tap buttons at once.
        if (error && error !== "no-speech" && error !== "aborted") setTapFallback(true);
      }
      say({ hi: hi.notHeard, en: enHints.notHeard });
      return;
    }
    void understand(text, purpose);
  };

  const understand = async (text: string, purpose: "checkin" | "correction") => {
    setMessage(null);
    setPhase("thinking");
    const before = purpose === "correction" ? draftRef.current : null;
    const previous = before ? { transcript: before.transcript, entry: before.entry } : undefined;
    const entry = await parseText(text, profile.patientTerm, previous);

    if (entry.patientDied) {
      // Death rule: nothing saved as a check-in, no more prompts. page.tsx shows only "मुझे बहुत दुख है।".
      cancelListening();
      setDraft(null);
      markPatientDied(text);
      onPatientDied();
      return;
    }
    if (hasItems(entry)) {
      failures.current = 0;
      // A correction: the LLM merged it into the earlier entry, so keep both sentences as her words.
      // Without an LLM (keyword parser), the correction replaces the earlier entry.
      const merged = previous && entry.source === "llm";
      proceed(newDraft(merged ? `${previous.transcript} … ${text}` : text, entry));
      return;
    }
    if (purpose === "correction") {
      setPhase("readback"); // keep the earlier entry; she can say it again or tap हाँ / नहीं
      say({ hi: hi.notUnderstood, en: enHints.notUnderstood });
      return;
    }
    setPhase("home");
    if (entry.isQuestion) {
      // Never answer, never name or suggest a medicine. Offer to write the question down for the doctor.
      setQuestion(text);
      setPhase("question");
      speak(
        [
          { hi: hi.dontKnow, en: enHints.dontKnow },
          { hi: hi.askSaveQuestion, en: enHints.askSaveQuestion },
        ],
        () => listen("questionAnswer"),
      );
    } else if (entry.generallyUnwell) {
      // "आज तबीयत ठीक नहीं है": a real answer, just not specific. Ask what the trouble is,
      // show the tap buttons, and open the mic for her answer. Nothing is saved yet.
      setTapFallback(true);
      const v = { patient: profile.patientTerm };
      const vEn = { patient: patientTermEn(profile.patientTerm) };
      say({ hi: fill(hi.askWhatsWrong, v), en: fill(enHints.askWhatsWrong, vEn) }, () => {
        if (micOk()) listen("checkin");
      });
    } else {
      // Heard, but not understood: save nothing, ask her to say it again, show the tap buttons.
      failedOnce();
      setTapFallback(true);
      say({ hi: hi.notUnderstood, en: enHints.notUnderstood });
    }
  };

  /** Ask one follow-up question, then listen for the answer. */
  const ask = (q: Question, d: Draft) => {
    const line = questionLine(q, d.entry, profile);
    setMessage(null);
    setAsking({ q, line });
    setPhase("ask");
    speak(line, () => listen(listenForQuestion(q)));
  };

  /** Next step for a draft: another question, the readback, or (fever-only, confirmed) save. */
  const proceed = (d: Draft) => {
    setDraft(d);
    const q = nextQuestion(d);
    if (q) {
      ask(q, d);
      return;
    }
    setAsking(null);
    if (d.tempConfirmed && onlyTemperature(d.entry)) {
      save(d); // "{n} डिग्री बुखार, सही है?" → हाँ was already her confirmation
      return;
    }
    setMessage(null);
    setAskedWhatIsWrong(false);
    setPhase("readback");
    speak(readbackLine(d.entry), () => listen("readbackAnswer"));
  };

  const answerNumber = (text: string) => {
    const d = draftRef.current;
    if (!d) return;
    cancelListening();
    proceed(withNumberAnswer(d, text));
  };

  const answerSince = (text: string) => {
    const d = draftRef.current;
    if (!d) return;
    cancelListening();
    proceed(withSinceAnswer(d, text));
  };

  const tempYes = () => {
    const d = draftRef.current;
    if (!d || d.tempConfirmed || d.entry.temperatureF === null) return; // double tap
    cancelListening();
    proceed({ ...d, tempConfirmed: true });
  };

  const tempNo = () => {
    const d = draftRef.current;
    if (!d || d.tempConfirmed) return;
    cancelListening();
    ask("tempInvalid", d); // "…थर्मामीटर में जो नंबर है, वो दोबारा बताइए।"
  };

  /** Save, then run the fixed rules: red screen, or thanks. */
  const save = (d: Draft) => {
    if (draftRef.current !== d) return; // already saved (double tap)
    cancelListening();
    setDraft(null);
    setAsking(null);
    setAskedWhatIsWrong(false);
    failures.current = 0;
    setTapFallback(false); // still shown if the mic is blocked or missing
    const checkIn = addCheckIn(d.transcript, d.entry);
    // Fixed rules decide: red (urgent), amber (call today; 2+ ambers = red), or nothing.
    const { level, reasons, escalated } = assess(d.entry);
    if (level) {
      const log = logWarning(checkIn.id, reasons, level);
      setWarning({ id: log.id, reasons, transcript: d.transcript, level, escalated });
      setPhase("warning");
      if (level === "red") speak([...warningHeadlines(reasons, profile), { hi: hi.callNow, en: enHints.callNow }]);
      else speak({ hi: hi.amberWarning, en: enHints.amberWarning });
      return;
    }
    setPhase("home");
    say(savedLine(d.entry, profile));
  };

  const confirm = () => {
    const d = draftRef.current;
    if (d) save(d);
  };

  const reject = () => {
    if (!draftRef.current) return;
    cancelListening();
    if (!micOk()) {
      startOverWithTaps(); // she can't speak the correction: let her tap it instead
      return;
    }
    setMessage(null);
    setAskedWhatIsWrong(true);
    speak({ hi: hi.whatIsWrong, en: enHints.whatIsWrong }, () => listen("correction"));
  };

  /** नहीं without a working mic: drop the draft (nothing saved), back to Home with the tap buttons. */
  const startOverWithTaps = () => {
    cancelListening();
    setDraft(null);
    setAsking(null);
    setAskedWhatIsWrong(false);
    setTapFallback(true);
    setPhase("home");
    say({ hi: hi.whatIsWrong, en: enHints.whatIsWrong });
  };

  /** A tap button: the same flow as speaking that one word (questions → readback → save → rules). */
  const tapSymptom = (name: SymptomName, label: string) => {
    cancelListening();
    setMessage(null);
    setDemoLoaded(false);
    proceed(newDraft(label, tapEntry(name, label)));
  };

  /** हाँ: her question goes on the doctor report, in her words. */
  const saveQuestion = () => {
    const q = questionRef.current;
    if (!q) return; // double tap
    cancelListening();
    addQuestion(q);
    setQuestion(null);
    setPhase("home");
    say({ hi: hi.missedDoseAck, en: enHints.missedDoseAck }); // "ठीक है, मैंने लिख लिया।"
  };

  const dropQuestion = () => {
    if (!questionRef.current) return;
    cancelListening();
    setQuestion(null);
    setPhase("home");
    say({ hi: hi.pressAndSpeak, en: enHints.pressAndSpeak });
  };

  const leaveWarning = () => {
    stopSpeaking();
    setWarning(null);
    setPhase("home");
  };

  const loadDemo = () => {
    loadDemoData(profile.patientTerm); // wipes her entries and fills 21 demo days
    setDemoLoaded(true);
  };

  const toggleMic = () => {
    setDemoLoaded(false);
    if (listening === "checkin") {
      listener.current?.stop(); // second tap: stop and keep what was heard
      return;
    }
    setMessage(null);
    listen("checkin");
  };

  /** Mic on a follow-up question: tap to answer now (e.g. before the long fever message ends). */
  const toggleAnswerMic = () => {
    if (!asking) return;
    const purpose = listenForQuestion(asking.q);
    if (listening === purpose) {
      listener.current?.stop();
      return;
    }
    listen(purpose);
  };

  // ---------- Screens ----------

  if (phase === "warning" && warning) {
    return (
      <Warning
        level={warning.level}
        headlines={
          warning.level === "amber" ? [{ hi: hi.amberWarning, en: enHints.amberWarning }] : warningHeadlines(warning.reasons, profile)
        }
        items={warningItems(warning.reasons)}
        rules={[...warning.reasons.map(ruleInfo), ...(warning.escalated ? [ESCALATION] : [])]}
        transcript={warning.transcript}
        telHref={telHref}
        hospitalName={profile.hospitalName}
        hospitalPhone={profile.hospitalPhone}
        hints={hints}
        onCall={() => logCallTap("warning", warning.id)}
        onBack={leaveWarning}
      />
    );
  }

  // Never stuck: no speech support, mic blocked, two failures in a row, or unclear speech.
  const showTapButtons = !canListen || micBlocked || tapFallback;

  const liveTranscript =
    listening && (finalText || interimText) ? (
      <p lang="hi" className="rounded-2xl bg-gray-100 p-4 text-[22px]" aria-live="polite">
        {finalText} <span className="text-gray-500">{interimText}</span>
      </p>
    ) : null;

  const listeningLine =
    listening && listening !== "checkin" ? (
      <HindiLine
        className="text-center text-[22px] font-semibold text-red-800"
        hi={hi.listening}
        en={enHints.listening}
        hints={hints}
      />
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
      <div className="flex items-center justify-end gap-3">
        {/* Language: the whole app follows it. Also changes by itself when Sarvam hears another language. */}
        <button
          type="button"
          onClick={() => setPickingLang((v) => !v)}
          aria-expanded={pickingLang}
          aria-label={`Language: ${LANG_NAMES[replyLang]}`}
          className="mr-auto min-h-12 rounded-lg border-2 border-gray-400 px-3 text-lg font-semibold text-gray-800"
        >
          <span aria-hidden="true">🌐 </span>
          <span lang={replyLang.split("-")[0]}>{LANG_NAMES[replyLang]}</span>
        </button>
        {replyLang !== ENGLISH ? (
          <label className="flex min-h-12 cursor-pointer items-center gap-2 text-base text-gray-700">
            <input
              type="checkbox"
              className="h-6 w-6"
              checked={hints}
              onChange={(e) => onHintsChange(e.target.checked)}
            />
            <span lang="en">{ui.englishHints}</span>
          </label>
        ) : null}
      </div>

      {pickingLang ? (
        <section className="rounded-2xl border-2 border-gray-300 p-4">
          <LanguagePicker
            value={replyLang}
            onChange={(l) => {
              setReplyLang(l);
              setPickingLang(false);
              speak({ hi: hi.pressAndSpeak, en: enHints.pressAndSpeak }); // heard in the new language
            }}
          />
        </section>
      ) : null}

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
              <MicIcon size={80} />
            </button>
            <HindiLine
              className="text-center text-[24px] font-semibold"
              hi={listening === "checkin" ? hi.listening : hi.pressAndSpeak}
              en={listening === "checkin" ? enHints.listening : enHints.pressAndSpeak}
              hints={hints}
            />
            {!canListen ? (
              <HindiLine
                className="rounded-2xl border-2 border-amber-600 bg-amber-50 p-4 text-center text-[22px] font-semibold"
                hi={hiUi.noSpeechSupport}
                en={ui.noSpeechSupport}
                hints={hints}
              />
            ) : null}
            {canListen && micBlocked ? (
              <div role="alert" className="w-full">
                <HindiLine
                  className="rounded-2xl border-2 border-amber-600 bg-amber-50 p-4 text-[22px] font-semibold leading-snug"
                  hi={hiUi.micDenied}
                  en={ui.micDenied}
                  hints={hints}
                />
              </div>
            ) : null}
          </section>

          {liveTranscript}
          {messageBox}

          {showTapButtons ? <TapButtons hints={hints} onTap={tapSymptom} /> : null}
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

      {phase === "ask" && asking && draft ? (
        <>
          {asking.q === "tempConfirm" ? (
            <Readback
              line={asking.line}
              transcript={draft.transcript}
              askedWhatIsWrong={false}
              hints={hints}
              onYes={tempYes}
              onNo={tempNo}
            />
          ) : (
            <section className="flex flex-col gap-5">
              <HindiLine className="text-[26px] font-bold leading-snug" hi={asking.line.hi} en={asking.line.en} hints={hints} />
              <p lang="hi" className="rounded-2xl bg-gray-100 p-4 text-xl text-gray-700">
                “{draft.transcript}”
              </p>
              <button
                type="button"
                onClick={toggleAnswerMic}
                disabled={!canListen || micBlocked}
                aria-pressed={listening === listenForQuestion(asking.q)}
                aria-label={listening ? enHints.listening : enHints.pressAndSpeak}
                className={`mx-auto flex h-28 w-28 items-center justify-center rounded-full text-white shadow-lg disabled:bg-gray-400 ${
                  listening ? "bg-red-700 ring-8 ring-red-200" : "bg-blue-800"
                }`}
              >
                <MicIcon size={56} />
              </button>
            </section>
          )}
          {listeningLine}
          {liveTranscript}
          {messageBox}
        </>
      ) : null}

      {phase === "question" && question ? (
        <>
          <Readback
            line={{ hi: `${hi.dontKnow} ${hi.askSaveQuestion}`, en: `${enHints.dontKnow} ${enHints.askSaveQuestion}` }}
            transcript={question}
            askedWhatIsWrong={false}
            hints={hints}
            onYes={saveQuestion}
            onNo={dropQuestion}
          />
          {listeningLine}
          {liveTranscript}
        </>
      ) : null}

      {phase === "readback" && draft ? (
        <>
          <Readback
            line={readbackLine(draft.entry)}
            transcript={draft.transcript}
            askedWhatIsWrong={askedWhatIsWrong}
            hints={hints}
            onYes={confirm}
            onNo={reject}
          />
          {listeningLine}
          {liveTranscript}
          {messageBox}
        </>
      ) : null}

      <a
        href={telHref}
        onClick={() => logCallTap("home")}
        className="flex min-h-20 items-center justify-center rounded-2xl bg-red-700 px-6 text-center text-[26px] font-bold text-white"
      >
        <HindiLine hi={hi.callHospitalButton} en={enHints.callHospitalButton} hints={hints} hintClassName="text-white" />
      </a>

      {phase === "home" && carer ? (
        // For the caregiver herself. Private: only the date is kept, never her answer.
        <section className="rounded-2xl border-2 border-purple-700 bg-purple-50 p-4">
          {carer === "ask" ? (
            <>
              <HindiLine className="text-[22px] font-semibold" hi={fill(hi.carerAsk, vars)} en={fill(enHints.carerAsk, varsEn)} hints={hints} />
              <div className="mt-3 grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => {
                    markCarerCheckDone();
                    setCarer("ok");
                    speak({ hi: hi.carerOkReply, en: enHints.carerOkReply });
                  }}
                  className="min-h-20 rounded-xl border-2 border-purple-700 bg-white px-3 text-[24px] font-bold"
                >
                  <span aria-hidden="true">🙂 </span>
                  <HindiLine hi={hi.carerOk} en={enHints.carerOk} hints={hints} />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    markCarerCheckDone();
                    setCarer("hard");
                    speak({ hi: hi.carerHardReply, en: enHints.carerHardReply });
                  }}
                  className="min-h-20 rounded-xl border-2 border-purple-700 bg-white px-3 text-[24px] font-bold"
                >
                  <span aria-hidden="true">😔 </span>
                  <HindiLine hi={hi.carerHard} en={enHints.carerHard} hints={hints} />
                </button>
              </div>
            </>
          ) : carer === "ok" ? (
            <HindiLine className="text-[22px] font-semibold" hi={hi.carerOkReply} en={enHints.carerOkReply} hints={hints} />
          ) : (
            <>
              <HindiLine className="text-[22px] font-semibold" hi={hi.carerHardReply} en={enHints.carerHardReply} hints={hints} />
              <a
                href="tel:14416"
                className="mt-3 flex min-h-16 items-center justify-center rounded-xl bg-purple-800 px-4 text-center text-xl font-bold text-white"
              >
                <HindiLine hi={`📞 ${hi.callTeleManas}`} en={enHints.callTeleManas} hints={hints} hintClassName="text-white" />
              </a>
            </>
          )}
        </section>
      ) : null}

      {phase === "home" && financeOffer ? (
        // From her third day: a gentle, one-time offer (the team's Round-1 "day 3" idea).
        <section className="rounded-2xl border-2 border-green-700 bg-green-50 p-4">
          <HindiLine className="text-[20px] font-semibold" hi={financeUi.offer.hi} en={financeUi.offer.en} hints={hints} />
          <div className="mt-3 grid grid-cols-2 gap-3">
            <Link
              href="/help"
              onClick={() => stopSpeaking()}
              className="flex min-h-16 items-center justify-center rounded-xl bg-green-700 px-3 text-center text-xl font-bold text-white"
            >
              <HindiLine hi={`₹ ${financeUi.homeButton.hi}`} en={financeUi.homeButton.en} hints={hints} hintClassName="text-white" />
            </Link>
            <button
              type="button"
              onClick={() => {
                closeFinanceOffer();
                setFinanceOffer(false);
              }}
              className="min-h-16 rounded-xl border-2 border-gray-400 px-3 text-xl font-semibold"
            >
              <HindiLine hi={financeUi.later.hi} en={financeUi.later.en} hints={hints} />
            </button>
          </div>
        </section>
      ) : null}

      {phase === "home" ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Link
            href="/help"
            onClick={() => stopSpeaking()}
            className="flex min-h-16 items-center justify-center gap-2 rounded-xl border-2 border-green-700 px-4 text-center text-xl font-semibold text-green-900"
          >
            <span aria-hidden="true">₹</span>
            <HindiLine hi={financeUi.homeButton.hi} en={financeUi.homeButton.en} hints={hints} />
          </Link>
          <Link
            href="/report"
            onClick={() => stopSpeaking()}
            className="flex min-h-16 items-center justify-center rounded-xl border-2 border-blue-800 px-4 text-center text-xl font-semibold text-blue-900"
          >
            <HindiLine hi={hiUi.reportButton} en={ui.reportButton} hints={hints} />
          </Link>
          {/* Demo profiles only: one tap wipes all entries, and a real caregiver must never lose her record. */}
          {profile.isDemo ? (
            <button
              type="button"
              onClick={loadDemo}
              className="min-h-16 rounded-xl border-2 border-gray-400 px-4 text-xl font-semibold text-gray-800"
            >
              <HindiLine hi={hiUi.loadDemoButton} en={ui.loadDemoButton} hints={hints} />
            </button>
          ) : null}
        </div>
      ) : null}

      {phase === "home" && demoLoaded ? (
        <p lang="en" className="text-center text-base text-gray-700" role="status">
          {ui.demoLoaded}
        </p>
      ) : null}

      <footer className="mt-auto flex flex-col items-center gap-1 pt-4 text-center">
        <Link href="/sources" onClick={() => stopSpeaking()} className="text-base text-gray-700 underline">
          <span lang="hi">{hiUi.sourcesLink}</span> · <span lang="en">{ui.sourcesLink}</span>
        </Link>
        <StatusLine />
      </footer>
    </main>
  );
}

function MicIcon({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <rect x="9" y="2" width="6" height="12" rx="3" fill="currentColor" />
      <path d="M5 11a7 7 0 0 0 14 0" strokeLinecap="round" />
      <path d="M12 18v4M8 22h8" strokeLinecap="round" />
    </svg>
  );
}
