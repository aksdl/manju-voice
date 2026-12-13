"use client";

// Home and the check-in flow:
//   home (tap mic, speak) → thinking ("समझ रही हूँ...")
//     → ask (follow-up questions: temperature confirm / invalid / no number, diarrhoea since when)
//     → readback (हाँ / नहीं) → saved → red warning screen, or "धन्यवाद…" back on home.
// Nothing is saved until she confirms. The death rule hands over to page.tsx (Sorry screen).

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { detectCommand, type Command } from "@/lib/parser/commands";
import { fill, hi, hiUi } from "@/lib/strings/hi";
import { enHints, patientTermEn, ui } from "@/lib/strings/en";
import {
  addCheckIn,
  addQuestion,
  addDoctorNote,
  loadDoctorNotes,
  loadNextVisit,
  saveNextVisit,
  clearNextVisit,
  loadPrescriptions,
  addPrescription,
  removePrescription,
  loadCheckIns,
  loadWarnings,
  closeFinanceOffer,
  isCarerCheckDue,
  isFinanceOfferDue,
  markCarerCheckDone,
  isGuideDone,
  isThermometerTipDone,
  markGuideDone,
  dayKey,
  logCallTap,
  logWarning,
  markPatientDied,
  markThermometerTipDone,
  takeDailyQuestionDue,
  todayKey,
  type DoctorNote,
  type NextVisit,
  type Prescription,
  type Profile,
} from "@/lib/storage";
import { compressImage } from "@/lib/image";
import { FEATURES } from "@/lib/features";
import {
  SILENCE_CHECKIN_MS,
  SILENCE_SHORT_MS,
  SILENCE_STOP_MS,
  releaseMic,
  repeatLast,
  sarvamReady,
  speak,
  startListening,
  stopSpeaking,
  sttSupported,
  warmUpVoices,
  type Listener,
} from "@/lib/speech";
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
  cleanQuestion,
  ICONS,
  readbackChips,
  readbackLine,
  readbackPieces,
  readbackWarmUp,
  savedLine,
  tapEntry,
  warningHeadlines,
  warningItems,
  type Line,
} from "@/lib/checkin";
import { timingMark } from "@/lib/timing";
import type { SymptomName } from "@/lib/parser/types";
import { ENGLISH, getReplyLang, HINDI, LANG_NAMES, prefetch, setReplyLang, useReplyLang, type ReplyLang } from "@/lib/lang";
import { financeUi } from "@/lib/strings/finance";
import { ESCALATION, ruleInfo } from "@/lib/sources";
import HindiLine, { InlineLine } from "./HindiLine";
import Readback from "./Readback";
import StatusLine from "./StatusLine";
import TapButtons from "./TapButtons";
import { AppHeader, CallBar, MicButton, SpeechBubble, Thinking, Tile, Toast, WeekStrip } from "./ui";
import { lastDays, type WeekDay } from "@/lib/week";
import LanguagePicker from "./LanguagePicker";
import Warning from "./Warning";
import { useSpeaking } from "./useSpeaking";

// After this many failed check-ins in a row (silence, noise, unclear), show the tap buttons.
const FAILURES_BEFORE_TAP_BUTTONS = 2;

type Phase = "home" | "thinking" | "ask" | "readback" | "question" | "doctorNote" | "warning";
// What the open mic is for.
type ListenFor =
  | "checkin" // her check-in, from Home
  | "correction" // after she said नहीं to the readback
  | "readbackAnswer" // हाँ / नहीं to the readback
  | "tempAnswer" // हाँ / नहीं (or a new number) to "{n} डिग्री बुखार, सही है?"
  | "number" // the thermometer number
  | "since" // how long the diarrhoea has lasted
  | "questionAnswer" // हाँ / नहीं to "मैं डॉक्टर के लिए यह सवाल लिखूँगी: … सही है?"
  | "questionRetell" // she says her question again
  | "doctorNote" // the doctor's spoken instruction, as she records it at the hospital
  | "doctorNoteAnswer"; // हाँ / नहीं to "डॉक्टर ने यह कहा — …। सही है?"
type Asking = { q: Question; line: Line };
type Tone = "ok" | "info" | "warn";
type ShownWarning = { id: string; reasons: WarningReason[]; transcript: string; level: Level; escalated: boolean };

/** A line with a slot, split around it: "मैं डॉक्टर के लिए यह सवाल लिखूँगी: {q} सही है?" → start / end. */
function splitTemplate(hiLine: string, enLine: string, slot: string) {
  const [hs, he = ""] = hiLine.split(slot);
  const [es, ee = ""] = enLine.split(slot);
  return { start: { hi: hs.trim(), en: es.trim() }, end: { hi: he.replace(/^[।.]\s*/, "").trim(), en: ee.replace(/^[।.]\s*/, "").trim() } };
}

/** "मंगलवार, 24 नवंबर" — a day in her language's own date format. */
function dayLabel(date: Date, lang: string): string {
  try {
    return new Intl.DateTimeFormat(lang, { weekday: "long", day: "numeric", month: "long" }).format(date);
  } catch {
    return new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long" }).format(date);
  }
}

/** "रविवार, 29 नवंबर" — today in her language's own date format. */
function todayLabel(lang: string): string {
  try {
    return new Intl.DateTimeFormat(lang, { weekday: "long", day: "numeric", month: "long" }).format(new Date());
  } catch {
    return new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long" }).format(new Date());
  }
}

/** "2026-12-15" → a local Date (midnight), avoiding the UTC shift of new Date("YYYY-MM-DD"). */
function parseLocalDate(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
}

/** Whole days from today to a YYYY-MM-DD date (0 = today, negative = past). */
function daysUntil(s: string): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((parseLocalDate(s).getTime() - today.getTime()) / 86_400_000);
}

/** "{patient} को {date} को अस्पताल जाना है।" — the date in her own language's format. */
function visitReminderLine(v: NextVisit, patientTerm: string, lang: string): Line {
  return {
    hi: fill(hi.nextVisitReminder, { patient: patientTerm, date: dayLabel(parseLocalDate(v.date), lang) }),
    en: fill(enHints.nextVisitReminder, { patient: patientTermEn(patientTerm), date: dayLabel(parseLocalDate(v.date), "en-IN") }),
  };
}

const listenForQuestion = (q: Question): ListenFor =>
  q === "tempConfirm" ? "tempAnswer" : q === "diarrhoeaSince" ? "since" : "number";

export default function Home({
  profile,
  hints,
  onHintsChange,
  onStartOver,
  onPatientDied,
}: {
  profile: Profile;
  hints: boolean;
  onHintsChange: (on: boolean) => void;
  onStartOver: () => void; // demo only: back to the language menu
  onPatientDied: () => void;
}) {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>("home");
  const [showTip, setShowTip] = useState(false);
  const [canListen, setCanListen] = useState(true);
  const [listening, setListening] = useState<ListenFor | null>(null);
  const [finalText, setFinalText] = useState("");
  const [interimText, setInterimText] = useState("");
  const [message, setMessageState] = useState<{ line: Line; tone: Tone } | null>(null); // last thing said to her
  const setMessage = (line: Line | null, tone: Tone = "info") => setMessageState(line ? { line, tone } : null);
  const [micBlocked, setMicBlockedState] = useState(false); // Chrome said "not-allowed"
  const [tapFallback, setTapFallback] = useState(false); // show the tap buttons
  const [draft, setDraftState] = useState<Draft | null>(null); // the check-in being confirmed
  const [asking, setAsking] = useState<Asking | null>(null);
  const [askedWhatIsWrong, setAskedWhatIsWrong] = useState(false);
  const [warning, setWarning] = useState<ShownWarning | null>(null);
  const [demoLoaded, setDemoLoaded] = useState(false);
  const [pickingLang, setPickingLang] = useState(false);
  const [guide, setGuide] = useState<"mic" | "call" | "report" | "money" | "again" | "stop" | null>(null); // part being named
  const speaking = useSpeaking(); // MANJU is talking: the 🔊 button becomes ⏹ रोकिए
  const [typing, setTyping] = useState(false); // "लिखकर बताइए": type the check-in instead
  const [typed, setTyped] = useState("");
  const [financeOffer, setFinanceOffer] = useState(false); // "help with costs" offer, from day 3
  const [carer, setCarer] = useState<"ask" | "ok" | "hard" | null>(null); // weekly "how are you?"
  const [week, setWeek] = useState<WeekDay[]>([]); // last 7 days for the dots
  const [todayChips, setTodayChips] = useState<{ icon: string; hi: string; en: string }[]>([]); // what she told today
  const [dayView, setDayView] = useState<WeekDay | null>(null); // the day whose card is open
  const [dayChips, setDayChips] = useState<{ icon: string; hi: string; en: string }[]>([]);
  /** Tap a day: its card, read aloud (the same day again closes it). */
  const openDay = (d: WeekDay) => {
    cancelListening();
    if (dayView?.key === d.key) {
      stopSpeaking();
      return setDayView(null);
    }
    const seen = new Set<string>();
    const chips = loadCheckIns()
      .filter((c) => dayKey(new Date(c.at)) === d.key)
      .flatMap((c) => readbackChips(c.entry))
      .filter((c) => (seen.has(c.hi) ? false : (seen.add(c.hi), true)))
      .filter((c, _i, list) => c.icon !== ICONS.noProblem || list.every((x) => x.icon === ICONS.noProblem));
    setDayChips(chips);
    setDayView(d);
    const date = dayLabel(d.date, getReplyLang());
    speak(chips.length > 0 ? [date, ...chips.map((c) => ({ hi: c.hi, en: c.en }))] : [date, { hi: hiUi.dayNothing, en: ui.dayNothing }]);
  };
  const refreshWeek = () => {
    const all = loadCheckIns();
    setWeek(lastDays(all, loadWarnings()));
    setDoctorNotes(loadDoctorNotes());
    setNextVisit(loadNextVisit());
    setPrescriptions(loadPrescriptions());
    const today = dayKey(new Date());
    const seen = new Set<string>();
    setTodayChips(
      all
        .filter((c) => dayKey(new Date(c.at)) === today)
        .flatMap((c) => readbackChips(c.entry))
        .filter((c) => (seen.has(c.hi) ? false : (seen.add(c.hi), true)))
        .filter((c, _i, list) => c.icon !== ICONS.noProblem || list.every((x) => x.icon === ICONS.noProblem))
        .slice(-6),
    );
  };
  const [question, setQuestionState] = useState<string | null>(null); // her question, waiting for हाँ / नहीं
  const questionRef = useRef<string | null>(null);
  const setQuestion = (q: string | null) => {
    questionRef.current = q;
    setQuestionState(q);
  };

  const [nextVisit, setNextVisit] = useState<NextVisit | null>(null); // the next hospital date she must not miss
  const [settingDate, setSettingDate] = useState(false); // the date picker is open
  const [prescriptions, setPrescriptions] = useState<Prescription[]>([]); // photos of the prescription / bill
  const [viewRx, setViewRx] = useState<string | null>(null); // a photo opened full screen
  const rxInput = useRef<HTMLInputElement | null>(null);
  const [doctorNotes, setDoctorNotes] = useState<DoctorNote[]>([]); // saved doctor instructions, for the Home card
  const [docNote, setDocNoteState] = useState<string | null>(null); // the one being recorded, waiting for हाँ / नहीं
  const docNoteRef = useRef<string | null>(null);
  const setDocNote = (t: string | null) => {
    docNoteRef.current = t;
    setDocNoteState(t);
  };

  const listener = useRef<Listener | null>(null);
  const listenId = useRef(0); // a listener whose id is old was cancelled: ignore what it heard
  const draftRef = useRef<Draft | null>(null); // same as `draft`, readable from callbacks
  const greeted = useRef(false);
  const greeting = useRef<{ lines: Line[]; guide: boolean } | null>(null);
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
      // In the order they are needed: the spoken guide (plays as Home opens), then what a check-in
      // needs — the readback pieces ("मैंने समझा:", each item, "सही है?") and the thank-you — then the
      // warnings, so they all play at once.
      [{ hi: hi.guideMic, en: enHints.guideMic }],
      [{ hi: hi.guideCall, en: enHints.guideCall }],
      [{ hi: hi.guideReport, en: enHints.guideReport }],
      [{ hi: hi.guideMoney, en: enHints.guideMoney }],
      [{ hi: hi.guideAgain, en: enHints.guideAgain }],
      [{ hi: hi.guideStop, en: enHints.guideStop }],
      ...readbackWarmUp().map((l) => [l]),
      [{ hi: fill(hi.thanks, v), en: fill(enHints.thanks, vEn) }],
      [fever, callNow],
      [redFlag, callNow],
      [fever, redFlag, callNow],
      [amber],
      [{ hi: hi.hearAgain, en: enHints.hearAgain }],
      [{ hi: hi.whatIsWrong, en: enHints.whatIsWrong }],
      [{ hi: hi.missedDoseAck, en: enHints.missedDoseAck }],
      [{ hi: hi.notHeard, en: enHints.notHeard }],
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
  // What to say is decided once (it marks the tip / daily question / guide as done). Saying it may
  // happen again: React's dev mode opens, closes and re-opens every screen once, and closing Home
  // stops all speech — without this the greeting (and the demo's spoken guide) was cut off at once.
  useEffect(() => {
    setCanListen(sttSupported());
    if (!greeting.current) greeting.current = decideGreeting();
    if (greeted.current) return;
    greeted.current = true;
    const g = greeting.current;
    speak(g.lines, g.guide ? () => runGuide() : undefined);
    return () => {
      greeted.current = false; // closed before it was said: say it when the screen opens again
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dailyQuestion]);

  const decideGreeting = (): { lines: Line[]; guide: boolean } => {
    const lines: Line[] = [];
    if (!isThermometerTipDone()) {
      markThermometerTipDone();
      setShowTip(true);
      lines.push({ hi: hi.thermometerTip, en: enHints.thermometerTip });
    }
    if (takeDailyQuestionDue()) lines.push({ hi: dailyQuestion, en: fill(enHints.dailyQuestion, varsEn) });
    // A hospital date coming up within a week: remind her out loud (she may not read the card).
    const visit = loadNextVisit();
    if (visit && daysUntil(visit.date) >= 0 && daysUntil(visit.date) <= 7) {
      lines.push(visitReminderLine(visit, profile.patientTerm, getReplyLang()));
    }
    // First time on Home: the spoken guide (each part pulses while named), instead of the extras.
    if (!isGuideDone()) {
      markGuideDone();
      refreshWeek();
      return { lines, guide: true };
    }
    // One gentle extra at most: the money-help offer first; otherwise the weekly "how are you?".
    const offer = isFinanceOfferDue();
    setFinanceOffer(offer);
    if (!offer && isCarerCheckDue()) {
      setCarer("ask");
      lines.push({ hi: fill(hi.carerAsk, vars), en: fill(enHints.carerAsk, varsEn) });
    } else {
      lines.push({ hi: hi.pressAndSpeak, en: enHints.pressAndSpeak });
    }
    refreshWeek();
    return { lines, guide: false };
  };

  /** The spoken guide: mic → call bar → report → ₹ → "hear again" button, each pulsing while named. */
  const runGuide = () => {
    const steps: { part: NonNullable<typeof guide>; line: Line }[] = [
      { part: "mic", line: { hi: hi.guideMic, en: enHints.guideMic } },
      { part: "call", line: { hi: hi.guideCall, en: enHints.guideCall } },
      { part: "report", line: { hi: hi.guideReport, en: enHints.guideReport } },
      { part: "money", line: { hi: hi.guideMoney, en: enHints.guideMoney } },
      { part: "again", line: { hi: hi.guideAgain, en: enHints.guideAgain } },
      // Said while the same top button shows ⏹ रोकिए (MANJU is talking), pulsing.
      { part: "stop", line: { hi: hi.guideStop, en: enHints.guideStop } },
    ];
    const go = (i: number) => {
      if (i >= steps.length) return setGuide(null);
      setGuide(steps[i].part);
      // Bring the part being named into view (a tile may be under the call bar).
      setTimeout(() => document.querySelector(".guide-pulse")?.scrollIntoView({ block: "center", behavior: "smooth" }), 50);
      speak(steps[i].line, () => go(i + 1));
    };
    go(0);
  };
  // Anything else happening (she taps the mic, a readback…): the guide stops highlighting.
  useEffect(() => {
    if (phase !== "home") setGuide(null);
  }, [phase]);

  // Stop the mic if the screen goes away.
  useEffect(
    () => () => {
      listenId.current++;
      listener.current?.cancel();
      stopSpeaking(); // leaving Home: MANJU stops talking
    },
    [],
  );

  /** Show a line and speak it. tone: ok (thanks, saved), info, warn (not heard / not understood). */
  const say = (line: Line, then?: () => void, tone: Tone = "info") => {
    setMessage(line, tone);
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
    const freeSpeech =
      purpose === "checkin" || purpose === "correction" || purpose === "since" || purpose === "questionRetell" || purpose === "doctorNote";
    // In another language, her short answers (हाँ / नहीं, a number, "since when") also go to Sarvam,
    // which gives them back in English — our yes/no, number and "since" readers know English words.
    const otherLanguage = getReplyLang() !== HINDI;
    const sttMode =
      purpose === "checkin" || purpose === "correction" || purpose === "questionRetell" || purpose === "doctorNote" || !otherLanguage
        ? "transcribe"
        : "translate";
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
      {
        sarvam: freeSpeech || otherLanguage,
        sttMode,
        // Wait less after short answers (हाँ / नहीं, a number), so MANJU replies sooner.
        silenceMs:
          purpose === "checkin" || purpose === "correction"
            ? SILENCE_CHECKIN_MS
            : purpose === "readbackAnswer" || purpose === "tempAnswer" || purpose === "questionAnswer" || purpose === "doctorNoteAnswer"
              ? SILENCE_SHORT_MS
              : SILENCE_STOP_MS, // a number, "since when", her question, the doctor's words: she may pause
      },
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

  // ---------- Voice commands: "मुझे वापस ले जाइए", "रहने दो", "फिर से बोलिए", "मदद", "अस्पताल को फ़ोन" … ----------

  /** Back to Home from anywhere: whatever was half-done is dropped (nothing is saved). */
  const goHome = (prompt = true) => {
    cancelListening();
    setDraft(null);
    setAsking(null);
    setQuestion(null);
    setDocNote(null);
    setAskedWhatIsWrong(false);
    setTyping(false);
    setMessage(null);
    setPhase("home");
    if (prompt) speak({ hi: hi.pressAndSpeak, en: enHints.pressAndSpeak });
  };

  /** A spoken (or typed) command. True if it was one (then it is not read as a check-in or an answer). */
  const runCommand = (cmd: Command, purpose: ListenFor): boolean => {
    switch (cmd.kind) {
      case "home":
      case "cancel":
        goHome();
        return true;
      case "repeat": {
        // Say the last line again; if it was a question, listen for her answer again.
        const asks = purpose !== "checkin" && purpose !== "correction" && purpose !== "questionRetell";
        if (!repeatLast(asks ? () => listen(purpose) : undefined)) speak({ hi: hi.pressAndSpeak, en: enHints.pressAndSpeak });
        return true;
      }
      case "help":
        goHome(false);
        runGuide();
        return true;
      case "call":
        // A browser cannot dial without her tap: the red Call button pulses while MANJU says to call.
        setGuide("call");
        speak({ hi: hi.callNow, en: enHints.callNow }, () => setGuide(null));
        return true;
      case "report":
        goHome(false);
        stopSpeaking();
        router.push("/report");
        return true;
      case "money":
        goHome(false);
        stopSpeaking();
        router.push("/help");
        return true;
      case "language": {
        const l = cmd.lang as ReplyLang | null;
        if (l && (l === HINDI || l === ENGLISH || sarvamReady())) {
          setReplyLang(l);
          speak({ hi: hi.pressAndSpeak, en: enHints.pressAndSpeak }); // heard in the new language
        } else {
          setPickingLang(true); // she chooses on screen
        }
        return true;
      }
    }
  };

  const heard = (purpose: ListenFor, text: string, error: string | null) => {
    // Chrome blocked the mic (permission denied, or the page is not on localhost / HTTPS).
    if (!text && error === "not-allowed") setMicBlocked(true);
    else if (text) setMicBlocked(false); // she allowed it after all

    // "मुझे वापस ले जाइए", "रहने दो", "फिर से बोलिए" … work wherever MANJU is listening.
    const cmd = text ? detectCommand(text) : null;
    if (cmd && runCommand(cmd, purpose)) return;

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
      case "questionRetell": {
        if (text) setQuestion(cleanQuestion(text));
        return confirmQuestion(false); // read it back again (or the same one, if she said nothing)
      }
      case "questionAnswer": {
        const answer = text ? parseYesNo(text) : null;
        if (answer === "yes") saveQuestion();
        else if (answer === "no") retellQuestion();
        return; // nothing clear: the हाँ / नहीं buttons are still there
      }
      case "doctorNote": {
        if (text) {
          setDocNote(text);
          confirmDoctorNote();
        } else {
          say({ hi: hi.notHeard, en: enHints.notHeard }, undefined, "warn"); // nothing heard; the button stays
        }
        return;
      }
      case "doctorNoteAnswer": {
        const answer = text ? parseYesNo(text) : null;
        if (answer === "yes") saveDoctorNote();
        else if (answer === "no") retellDoctorNote();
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
      say({ hi: hi.notHeard, en: enHints.notHeard }, undefined, "warn");
      return;
    }
    void understand(text, purpose);
  };

  const understand = async (text: string, purpose: "checkin" | "correction") => {
    setMessage(null);
    setPhase("thinking");
    const before = purpose === "correction" ? draftRef.current : null;
    const previous = before ? { transcript: before.transcript, entry: before.entry } : undefined;
    timingMark("understanding starts");
    const entry = await parseText(text, profile.patientTerm, previous);
    timingMark(`understanding done (${entry.source})`);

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
      say({ hi: hi.notUnderstood, en: enHints.notUnderstood }, undefined, "warn");
      return;
    }
    setPhase("home");
    if (entry.isQuestion) {
      // Never answer, never name or suggest a medicine. Offer to write the question down for the doctor,
      // reading back exactly what will be written (she may not read).
      setQuestion(cleanQuestion(text));
      confirmQuestion(true);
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
      say({ hi: hi.notUnderstood, en: enHints.notUnderstood }, undefined, "warn");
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
    speak(readbackPieces(d.entry), () => listen("readbackAnswer")); // cached pieces: plays at once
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
      refreshWeek();
      setWarning({ id: log.id, reasons, transcript: d.transcript, level, escalated });
      setPhase("warning");
      speakWarning(level, reasons);
      return;
    }
    setPhase("home");
    say(savedLine(d.entry, profile), undefined, "ok");
    refreshWeek();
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
  /** "मैं डॉक्टर के लिए यह सवाल लिखूँगी: … सही है?" — first time after "यह मुझे नहीं पता…". */
  const questionReadbackLine = (q: string) => ({ hi: fill(hi.questionReadback, { q }), en: fill(enHints.questionReadback, { q }) });
  const confirmQuestion = (first: boolean) => {
    const q = questionRef.current;
    if (!q) return;
    setPhase("question");
    const lines = first ? [{ hi: hi.dontKnow, en: enHints.dontKnow }, questionReadbackLine(q)] : [questionReadbackLine(q)];
    speak(lines, () => listen("questionAnswer"));
  };

  /** नहीं: "ठीक है, सवाल दोबारा बोलिए।" and listen for the question again. */
  const retellQuestion = () => {
    if (!questionRef.current) return;
    cancelListening();
    speak({ hi: hi.sayQuestionAgain, en: enHints.sayQuestionAgain }, () => listen("questionRetell"));
  };

  const saveQuestion = () => {
    const q = questionRef.current;
    if (!q) return; // double tap
    cancelListening();
    addQuestion(q);
    setQuestion(null);
    setPhase("home");
    say({ hi: hi.missedDoseAck, en: enHints.missedDoseAck }, undefined, "ok"); // "ठीक है, मैंने लिख लिया।"
  };

  const dropQuestion = () => {
    if (!questionRef.current) return;
    cancelListening();
    setQuestion(null);
    setPhase("home");
    say({ hi: hi.pressAndSpeak, en: enHints.pressAndSpeak });
  };

  // ---------- Record the doctor's own spoken instructions, at the hospital ----------
  // She taps the button while the doctor is speaking; MANJU writes it down, reads it back to
  // confirm (nothing saved until she says हाँ), replays it at home, and prints it on the report.
  // MANJU never interprets it or decides anything from it.
  const startDoctorNote = () => {
    cancelListening();
    setMessage(null);
    setDemoLoaded(false);
    setDayView(null);
    setDocNote(null);
    say({ hi: hi.doctorNotePrompt, en: enHints.doctorNotePrompt }, () => listen("doctorNote"));
  };

  const docNoteReadbackLine = (t: string) => ({
    hi: fill(hi.doctorNoteReadback, { text: t }),
    en: fill(enHints.doctorNoteReadback, { text: t }),
  });

  const confirmDoctorNote = () => {
    const t = docNoteRef.current;
    if (!t) return;
    setPhase("doctorNote");
    speak(docNoteReadbackLine(t), () => listen("doctorNoteAnswer"));
  };

  /** नहीं: record the doctor's words again. */
  const retellDoctorNote = () => {
    cancelListening();
    speak({ hi: hi.doctorNotePrompt, en: enHints.doctorNotePrompt }, () => listen("doctorNote"));
  };

  const saveDoctorNote = () => {
    const t = docNoteRef.current;
    if (!t) return; // double tap
    cancelListening();
    addDoctorNote(t);
    setDocNote(null);
    setDoctorNotes(loadDoctorNotes());
    setPhase("home");
    say({ hi: hi.missedDoseAck, en: enHints.missedDoseAck }, undefined, "ok"); // "ठीक है, मैंने लिख लिया।"
  };

  const dropDoctorNote = () => {
    cancelListening();
    setDocNote(null);
    setPhase("home");
    say({ hi: hi.pressAndSpeak, en: enHints.pressAndSpeak });
  };

  /** Replay a saved doctor instruction in her language. */
  const playDoctorNote = (t: string) => {
    cancelListening();
    speak({ hi: t, en: t });
  };

  // ---------- The next hospital date she must not miss (follow-up, stent/IUD removal, next chemo) ----------
  const onPickVisitDate = (date: string) => {
    if (!date) return;
    cancelListening();
    saveNextVisit(date);
    const v = loadNextVisit();
    setNextVisit(v);
    setSettingDate(false);
    if (v) say(visitReminderLine(v, profile.patientTerm, replyLang), undefined, "ok"); // confirm by voice
  };

  const removeVisit = () => {
    cancelListening();
    stopSpeaking();
    clearNextVisit();
    setNextVisit(null);
    setSettingDate(false);
  };

  const playVisit = () => {
    if (!nextVisit) return;
    cancelListening();
    speak(visitReminderLine(nextVisit, profile.patientTerm, replyLang));
  };

  // ---------- Prescription / bill photo: kept on this phone, never read (no OCR) ----------
  const onPickPrescription = async (file: File | undefined) => {
    if (!file) return;
    cancelListening();
    try {
      const image = await compressImage(file);
      if (addPrescription(image)) {
        setPrescriptions(loadPrescriptions());
        say({ hi: hi.missedDoseAck, en: enHints.missedDoseAck }, undefined, "ok"); // "ठीक है, मैंने लिख लिया।"
      } else {
        say({ hi: hiUi.photoNotSaved, en: ui.photoNotSaved }, undefined, "warn");
      }
    } catch {
      say({ hi: hiUi.photoNotSaved, en: ui.photoNotSaved }, undefined, "warn");
    } finally {
      if (rxInput.current) rxInput.current.value = ""; // the same photo can be picked again
    }
  };

  const deletePrescription = (id: string) => {
    removePrescription(id);
    setPrescriptions(loadPrescriptions());
    setViewRx(null);
  };

  // The warning, then "दोबारा सुनने के लिए ये बटन दबाएं" while the 🔊 button pulses.
  const [replayHint, setReplayHint] = useState(false);
  const speakWarning = (level: Level, reasons: WarningReason[]) => {
    setReplayHint(false);
    const main =
      level === "red"
        ? [...warningHeadlines(reasons, profile), { hi: hi.callNow, en: enHints.callNow }]
        : [{ hi: hi.amberWarning, en: enHints.amberWarning }];
    speak(main, () => {
      setReplayHint(true);
      speak({ hi: hi.hearAgain, en: enHints.hearAgain }, () => setReplayHint(false));
    });
  };

  const leaveWarning = () => {
    stopSpeaking();
    setWarning(null);
    setPhase("home");
  };

  const loadDemo = () => {
    loadDemoData(profile.patientTerm); // wipes her entries and fills 21 demo days
    setDemoLoaded(true);
    refreshWeek();
  };

  const toggleMic = () => {
    setGuide(null);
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
        onReplay={() => speakWarning(warning.level, warning.reasons)}
        hintActive={replayHint}
      />
    );
  }

  // Never stuck: no speech support, mic blocked, two failures in a row, or unclear speech.
  const showTapButtons = !canListen || micBlocked || tapFallback;
  const todayDone = week.length > 0 && week[week.length - 1].status !== "none";

  const liveTranscript = listening && (finalText || interimText) ? <SpeechBubble final={finalText} interim={interimText} /> : null;

  const listeningLine =
    listening && listening !== "checkin" ? (
      <div className="flex items-center justify-center gap-3">
        <span className="relative flex h-4 w-4" aria-hidden="true">
          <span className="ring bg-red-500/50" />
          <span className="relative h-4 w-4 rounded-full bg-red-600" />
        </span>
        <HindiLine className="text-[22px] font-semibold text-red-800" hi={hi.listening} en={enHints.listening} hints={hints} />
      </div>
    ) : null;

  const messageBox = message ? <Toast tone={message.tone} line={message.line} hints={hints} /> : null;

  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col gap-5 p-5 pb-32 desk:max-w-6xl desk:px-10">
      <AppHeader
        right={
          <>
            {/* 🔊 ? — hear the spoken guide again. While MANJU is talking: ⏹ रोकिए stops it. */}
            {/* While the guide names the 🔊 button ("दोबारा सुनने के लिए…"), that button stays as it is. */}
            {speaking && guide !== "again" ? (
              <button
                type="button"
                onClick={() => {
                  stopSpeaking();
                  setGuide(null);
                }}
                aria-label="Stop / रोकिए"
                className={`press flex min-h-12 items-center gap-2 rounded-full bg-white px-4 text-xl font-semibold text-red-800 shadow-sm ring-2 ring-red-300 ${
                  guide === "stop" ? "guide-pulse ring-4 ring-blue-500" : ""
                }`}
              >
                <span aria-hidden="true">⏹</span> <span lang="hi" className="text-lg">रोकिए</span>
              </button>
            ) : (
            <button
              type="button"
              onClick={() => {
                cancelListening();
                runGuide();
              }}
              aria-label="Explain this screen / यह स्क्रीन समझाइए"
              className={`press flex min-h-12 items-center gap-1 rounded-full bg-white px-3 text-lg font-bold text-brand shadow-sm ring-1 ring-black/10 ${
                guide === "again" ? "guide-pulse ring-4 ring-blue-500" : ""
              }`}
            >
              <span aria-hidden="true">🔊</span> ?
            </button>
            )}
            {/* Language: the whole app follows it. Also changes by itself when Sarvam hears another language. */}
            <button
              type="button"
              onClick={() => setPickingLang((v) => !v)}
              aria-expanded={pickingLang}
              aria-label={`Language: ${LANG_NAMES[replyLang]}`}
              className="press flex min-h-12 max-w-[9.5rem] items-center gap-1 rounded-full bg-white px-3 text-lg font-semibold text-gray-800 shadow-sm ring-1 ring-black/10"
            >
              <span aria-hidden="true">🌐</span>
              <span lang={replyLang.split("-")[0]} className="truncate">
                {LANG_NAMES[replyLang]}
              </span>
            </button>
            {/* No EN toggle: English is a language choice (🌐); in demo mode the English hints are on for judges. */}
          </>
        }
      />

      {pickingLang ? (
        <section className="rise rounded-3xl bg-white p-4 shadow-sm ring-1 ring-black/5">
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
        <div className="flex flex-col gap-5 desk:grid desk:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] desk:items-start desk:gap-8">
          <div className="flex flex-col gap-5">
          {messageBox}
          {/* The one thing to do here: a calm blue panel with today's question and the mic. */}
          <section className="rise relative overflow-hidden rounded-[32px] bg-gradient-to-b from-blue-700 via-blue-800 to-blue-950 p-5 pb-6 text-white shadow-[0_24px_48px_-24px_rgba(30,58,138,0.9)]">
            <span className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-white/10" aria-hidden="true" />
            <span className="pointer-events-none absolute -bottom-20 -left-10 h-40 w-40 rounded-full bg-white/5" aria-hidden="true" />
            <p className="relative text-sm font-semibold text-blue-200" lang={replyLang.split("-")[0]}>
              {todayLabel(replyLang)}
            </p>
            <HindiLine
              className="relative mt-1 text-[26px] font-bold leading-snug"
              hi={dailyQuestion}
              en={fill(enHints.dailyQuestion, varsEn)}
              hints={hints}
              hintClassName="text-blue-200"
            />
            {todayDone ? (
              <div className="relative mt-3 flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-2 rounded-full bg-emerald-400/20 px-3 py-1 text-base font-semibold text-emerald-100 ring-1 ring-emerald-300/40">
                  <span aria-hidden="true">✓</span>
                  <HindiLine hi={hiUi.todayDone} en={ui.todayDone} hints={false} />
                </span>
                {todayChips.map((c) => (
                  <span key={c.hi} className="inline-flex items-center gap-1 rounded-full bg-white/10 px-3 py-1 text-base" title={c.en}>
                    <span aria-hidden="true">{c.icon}</span>
                    <HindiLine hi={c.hi} en={c.en} hints={false} />
                  </span>
                ))}
              </div>
            ) : null}

            <div className="relative flex flex-col items-center gap-4 pt-7">
            <MicButton
              tone="light"
              listening={listening === "checkin"}
              highlight={guide === "mic"}
              disabled={!canListen}
              onClick={toggleMic}
              label={listening === "checkin" ? enHints.listening : enHints.pressAndSpeak}
            />
            <HindiLine
              className={`text-center text-[24px] font-bold ${listening === "checkin" ? "text-red-200" : ""}`}
              hi={listening === "checkin" ? hi.listening : hi.pressAndSpeak}
              en={listening === "checkin" ? enHints.listening : enHints.pressAndSpeak}
              hints={hints}
              hintClassName="text-blue-200"
            />
            {!canListen ? (
              <HindiLine
                className="w-full rounded-2xl bg-amber-50 p-4 text-center text-[21px] font-semibold text-ink ring-1 ring-amber-600/40"
                hi={hiUi.noSpeechSupport}
                en={ui.noSpeechSupport}
                hints={hints}
              />
            ) : null}
            {canListen && micBlocked ? (
              <div role="alert" className="w-full">
                <HindiLine
                  className="rounded-2xl bg-amber-50 p-4 text-[21px] font-semibold leading-snug text-ink ring-1 ring-amber-600/40"
                  hi={hiUi.micDenied}
                  en={ui.micDenied}
                  hints={hints}
                />
              </div>
            ) : null}
            {/* Or type it (a family member who prefers typing): the same path as speech. */}
            {typing ? (
              <form
                className="rise flex w-full flex-col gap-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  const text = typed.trim();
                  if (!text) return;
                  setTyped("");
                  setTyping(false);
                  cancelListening();
                  const cmd = detectCommand(text);
                  if (cmd && runCommand(cmd, "checkin")) return;
                  void understand(text, "checkin");
                }}
              >
                <textarea
                  value={typed}
                  onChange={(e) => setTyped(e.target.value)}
                  rows={2}
                  autoFocus
                  onFocus={() => releaseMic()}
                  placeholder={hiUi.typePlaceholder}
                  className="w-full rounded-2xl border-2 border-white/40 bg-white px-4 py-3 text-[20px] text-ink shadow-sm focus:border-blue-300 focus:outline-none"
                />
                <button type="submit" className="press min-h-14 rounded-2xl bg-white text-[22px] font-bold text-blue-900 shadow-md">
                  <HindiLine hi={hiUi.send} en={ui.send} hints={hints} />
                </button>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => {
                  cancelListening();
                  stopSpeaking();
                  releaseMic(); // free for Wispr Flow / the keyboard's mic
                  setTyping(true);
                }}
                className="press flex min-h-12 items-center gap-2 rounded-full bg-white/10 px-5 text-lg font-semibold text-white ring-1 ring-white/30"
              >
                <span aria-hidden="true">⌨️</span>
                <HindiLine hi={hiUi.typeInstead} en={ui.typeInstead} hints={hints} hintClassName="text-blue-200" />
              </button>
            )}
            </div>
          </section>

          {liveTranscript}

          {showTapButtons ? <TapButtons hints={hints} onTap={tapSymptom} /> : null}
          </div>
          {/* Right column on a laptop; below the panel on a phone. */}
          <div className="flex flex-col gap-5">
            {showTip ? (
              <div className="rise flex items-center gap-3 rounded-3xl bg-amber-50 p-4 ring-1 ring-amber-600/30">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-2xl" aria-hidden="true">
                  🌡️
                </span>
                <HindiLine className="text-[19px] font-semibold leading-snug" hi={hi.thermometerTip} en={enHints.thermometerTip} hints={hints} />
              </div>
            ) : null}

        {carer ? (
          // For the caregiver herself. Private: only the date is kept, never her answer.
          <section className="rise rounded-3xl bg-gradient-to-br from-purple-50 to-white p-5 shadow-sm ring-1 ring-purple-700/20">
            {carer === "ask" ? (
              <>
                <HindiLine className="text-[22px] font-semibold" hi={fill(hi.carerAsk, vars)} en={fill(enHints.carerAsk, varsEn)} hints={hints} />
                <div className="mt-4 grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      markCarerCheckDone();
                      setCarer("ok");
                      speak({ hi: hi.carerOkReply, en: enHints.carerOkReply });
                    }}
                    className="press flex min-h-24 flex-col items-center justify-center gap-1 rounded-2xl bg-white text-[22px] font-bold shadow-sm ring-1 ring-purple-700/30"
                  >
                    <span className="text-4xl" aria-hidden="true">🙂</span>
                    <HindiLine hi={hi.carerOk} en={enHints.carerOk} hints={hints} />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      markCarerCheckDone();
                      setCarer("hard");
                      speak({ hi: hi.carerHardReply, en: enHints.carerHardReply });
                    }}
                    className="press flex min-h-24 flex-col items-center justify-center gap-1 rounded-2xl bg-white text-[22px] font-bold shadow-sm ring-1 ring-purple-700/30"
                  >
                    <span className="text-4xl" aria-hidden="true">😔</span>
                    <HindiLine hi={hi.carerHard} en={enHints.carerHard} hints={hints} />
                  </button>
                </div>
              </>
            ) : carer === "ok" ? (
              <HindiLine className="rise text-[22px] font-semibold" hi={hi.carerOkReply} en={enHints.carerOkReply} hints={hints} />
            ) : (
              <div className="rise">
                <HindiLine className="text-[21px] font-semibold" hi={hi.carerHardReply} en={enHints.carerHardReply} hints={hints} />
                <a
                  href="tel:14416"
                  className="press mt-4 flex min-h-16 items-center justify-center rounded-2xl bg-purple-800 px-4 text-center text-xl font-bold text-white"
                >
                  <HindiLine hi={`📞 ${hi.callTeleManas}`} en={enHints.callTeleManas} hints={hints} hintClassName="text-purple-100" />
                </a>
              </div>
            )}
          </section>
        ) : null}

        {financeOffer ? (
          // From her third day: a gentle, one-time offer (the team's Round-1 "day 3" idea).
          <section className="rise rounded-3xl bg-gradient-to-br from-emerald-50 to-white p-5 shadow-sm ring-1 ring-emerald-700/20">
            <div className="flex items-start gap-3">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-600 text-2xl font-bold text-white" aria-hidden="true">
                ₹
              </span>
              <HindiLine className="text-[20px] font-semibold" hi={financeUi.offer.hi} en={financeUi.offer.en} hints={hints} />
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <Link
                href="/help"
                onClick={() => stopSpeaking()}
                className="press flex min-h-16 items-center justify-center rounded-2xl bg-emerald-700 px-3 text-center text-xl font-bold text-white"
              >
                <HindiLine hi={financeUi.homeButton.hi} en={financeUi.homeButton.en} hints={hints} hintClassName="text-emerald-100" />
              </Link>
              <button
                type="button"
                onClick={() => {
                  closeFinanceOffer();
                  setFinanceOffer(false);
                }}
                className="press min-h-16 rounded-2xl bg-white px-3 text-xl font-semibold ring-1 ring-black/10"
              >
                <HindiLine hi={financeUi.later.hi} en={financeUi.later.en} hints={hints} />
              </button>
            </div>
          </section>
        ) : null}

        <>
            {week.length > 0 ? (
              <>
              <WeekStrip
                days={week}
                lang={replyLang}
                title={{ hi: hiUi.weekTitle, en: ui.weekTitle }}
                href="/report"
                onDay={openDay}
                selected={dayView?.key ?? null}
              />
              {dayView ? (
                // One day, in her language: what she told MANJU that day (or that nothing was written down).
                <section className="rise rounded-3xl bg-white p-4 shadow-sm ring-2 ring-blue-500/30" aria-live="polite" data-day-card>
                  <div className="flex items-start gap-2">
                    <p className="flex-1 text-lg font-bold text-brand" lang={replyLang.split("-")[0]}>
                      {dayLabel(dayView.date, replyLang)}
                      {dayView.status === "red" || dayView.status === "amber" ? (
                        <span
                          className={`ml-2 inline-flex h-6 w-6 items-center justify-center rounded-full align-middle text-sm font-bold ${
                            dayView.status === "red" ? "bg-red-600 text-white" : "bg-amber-400 text-gray-900"
                          }`}
                          aria-hidden="true"
                        >
                          {dayView.status === "red" ? "!" : "•"}
                        </span>
                      ) : null}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        stopSpeaking();
                        setDayView(null);
                      }}
                      className="press flex h-10 w-10 items-center justify-center rounded-full bg-gray-100 text-lg"
                      aria-label={ui.closeDay}
                    >
                      ✕
                    </button>
                  </div>
                  {dayChips.length > 0 ? (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {dayChips.map((c) => (
                        <span key={c.hi} className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-3 py-1 text-base font-semibold text-blue-950">
                          <span aria-hidden="true">{c.icon}</span>
                          <InlineLine hi={c.hi} en={c.en} />
                        </span>
                      ))}
                    </div>
                  ) : (
                    <HindiLine className="mt-2 text-lg text-gray-700" hi={hiUi.dayNothing} en={ui.dayNothing} hints={hints} />
                  )}
                  <Link
                    href="/report"
                    onClick={() => stopSpeaking()}
                    className="press mt-4 flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-blue-50 px-4 text-base font-bold text-brand"
                  >
                    <span aria-hidden="true">📋</span> <InlineLine hi={hiUi.reportButton} en={ui.reportButton} />
                  </Link>
                </section>
              ) : null}
              </>
            ) : null}
            <div className="grid grid-cols-2 gap-3">
              <Tile href="/report" onClick={() => stopSpeaking()} icon="📋" line={{ hi: hiUi.reportButton, en: ui.reportButton }} hints={hints} highlight={guide === "report"} />
              <Tile href="/help" onClick={() => stopSpeaking()} icon="₹" tone="green" line={financeUi.homeButton} hints={hints} highlight={guide === "money"} />
            </div>

            {/* The next hospital date she must not miss: a spoken reminder (🔊) she can replay, or set a new one. */}
            {nextVisit && daysUntil(nextVisit.date) >= 0 ? (
              <section className="rounded-3xl bg-white p-4 shadow-sm ring-1 ring-blue-600/20">
                <div className="flex items-start gap-2">
                  <button type="button" onClick={playVisit} aria-label="सुनिए" className="press shrink-0 text-2xl leading-none">
                    🗓️
                  </button>
                  {(() => {
                    const l = visitReminderLine(nextVisit, profile.patientTerm, replyLang);
                    return <HindiLine className="flex-1 text-lg font-semibold text-ink" hi={l.hi} en={l.en} hints={hints} />;
                  })()}
                  <button
                    type="button"
                    onClick={removeVisit}
                    aria-label={ui.closeDay}
                    className="press flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gray-100 text-base"
                  >
                    ✕
                  </button>
                </div>
              </section>
            ) : settingDate ? (
              <input
                type="date"
                min={todayKey()}
                autoFocus
                onChange={(e) => onPickVisitDate(e.target.value)}
                aria-label={ui.nextVisitButton}
                className="w-full rounded-2xl border-2 border-black/10 bg-white px-4 py-3 text-lg text-ink shadow-sm focus:border-blue-400 focus:outline-none"
              />
            ) : (
              <button
                type="button"
                onClick={() => {
                  cancelListening();
                  stopSpeaking();
                  setSettingDate(true);
                }}
                className="press flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-white px-4 text-base font-bold text-ink ring-1 ring-black/10"
              >
                <span aria-hidden="true">🗓️</span>
                <HindiLine hi={hiUi.nextVisitButton} en={ui.nextVisitButton} hints={hints} />
              </button>
            )}

            {/* At the hospital: record what the doctor says, to hear again at home and show on the report.
                Hidden for now (lib/features.ts). */}
            {FEATURES.doctorNotes ? (
            <>
            <button
              type="button"
              onClick={startDoctorNote}
              className="press flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-white px-4 text-base font-bold text-ink ring-1 ring-black/10"
            >
              <span aria-hidden="true">🩺</span>
              <HindiLine hi={hiUi.doctorNoteButton} en={ui.doctorNoteButton} hints={hints} />
            </button>

            {doctorNotes.length > 0 ? (
              <section className="rounded-3xl bg-white p-4 shadow-sm ring-1 ring-black/5">
                <h2 className="text-lg font-bold">
                  <InlineLine hi={hiUi.doctorNotesHeading} en={ui.doctorNotesHeading} />
                </h2>
                <ul className="mt-2 flex flex-col gap-2">
                  {doctorNotes.map((n) => (
                    <li key={n.id} className="flex items-start gap-2 rounded-2xl bg-blue-50 p-3">
                      <button
                        type="button"
                        onClick={() => playDoctorNote(n.text)}
                        aria-label="सुनिए"
                        className="press shrink-0 text-2xl leading-none"
                      >
                        🔊
                      </button>
                      <span lang="hi" className="text-lg text-blue-950">
                        {n.text}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
            </>
            ) : null}

            {/* A photo of the prescription or pharmacy bill: the paper that never gets lost. Kept, never read. */}
            <input
              ref={rxInput}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => void onPickPrescription(e.target.files?.[0])}
            />
            <button
              type="button"
              onClick={() => {
                cancelListening();
                stopSpeaking();
                rxInput.current?.click();
              }}
              className="press flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-white px-4 text-base font-bold text-ink ring-1 ring-black/10"
            >
              <span aria-hidden="true">📸</span>
              <HindiLine hi={hiUi.prescriptionButton} en={ui.prescriptionButton} hints={hints} />
            </button>
            {prescriptions.length > 0 ? (
              <section className="rounded-3xl bg-white p-4 shadow-sm ring-1 ring-black/5" data-prescriptions>
                <h2 className="text-lg font-bold">
                  <InlineLine hi={hiUi.prescriptionHeading} en={ui.prescriptionHeading} />
                </h2>
                <div className="mt-3 flex flex-wrap gap-3">
                  {prescriptions.map((p) => (
                    <div key={p.id} className="relative">
                      <button type="button" onClick={() => setViewRx(p.image)} className="press block" aria-label={ui.prescriptionHeading}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={p.image} alt="" className="h-24 w-24 rounded-xl object-cover ring-1 ring-black/10" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deletePrescription(p.id)}
                        aria-label="Delete photo"
                        className="press absolute -right-2 -top-2 flex h-8 w-8 items-center justify-center rounded-full bg-white text-sm shadow ring-1 ring-black/15"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            ) : null}
            {viewRx ? (
              <div
                className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3"
                role="dialog"
                aria-modal="true"
                onClick={() => setViewRx(null)}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={viewRx} alt={ui.prescriptionHeading} className="max-h-full max-w-full rounded-xl" />
                <button
                  type="button"
                  onClick={() => setViewRx(null)}
                  aria-label="Close"
                  className="press absolute right-4 top-4 flex h-12 w-12 items-center justify-center rounded-full bg-white text-xl"
                >
                  ✕
                </button>
              </div>
            ) : null}
        </>

        {demoLoaded ? (
          <p lang="en" className="text-center text-base text-gray-700" role="status">
            {ui.demoLoaded}
          </p>
        ) : null}


          </div>
        </div>
      ) : null}

      {/* The other steps: one centred column on a laptop. */}
      <div className="flex flex-col gap-5 empty:hidden desk:mx-auto desk:w-full desk:max-w-2xl">

      {phase === "thinking" ? <Thinking line={{ hi: hi.thinking, en: enHints.thinking }} hints={hints} /> : null}

      {phase === "ask" && asking && draft ? (
        <>
          {asking.q === "tempConfirm" ? (
            <Readback
              line={asking.line}
              chips={[{ icon: "🌡️", hi: asking.line.hi.split(",")[0], en: asking.line.en.split(",")[0] }]}
              transcript={draft.transcript}
              askedWhatIsWrong={false}
              hints={hints}
              onYes={tempYes}
              onNo={tempNo}
            />
          ) : (
            <section className="rise flex flex-col items-center gap-5 rounded-3xl bg-white p-5 shadow-sm ring-1 ring-black/5">
              <HindiLine className="text-[24px] font-bold leading-snug" hi={asking.line.hi} en={asking.line.en} hints={hints} />
              <p lang="hi" className="w-full rounded-2xl bg-gray-50 p-3 text-lg text-gray-600">
                “{draft.transcript}”
              </p>
              <MicButton
                size="md"
                listening={listening === listenForQuestion(asking.q)}
                disabled={!canListen || micBlocked}
                onClick={toggleAnswerMic}
                label={listening ? enHints.listening : enHints.pressAndSpeak}
              />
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
            line={questionReadbackLine(question)}
            label={splitTemplate(hi.questionReadback, enHints.questionReadback, "{q}").start}
            ask={splitTemplate(hi.questionReadback, enHints.questionReadback, "{q}").end}
            chips={[{ icon: "❓", hi: question, en: question }]}
            transcript={null}
            askedWhatIsWrong={false}
            hints={hints}
            onYes={saveQuestion}
            onNo={retellQuestion}
          />
          <button
            type="button"
            onClick={dropQuestion}
            className="press mx-auto min-h-12 rounded-full bg-white px-6 text-lg font-semibold text-gray-700 shadow-sm ring-1 ring-black/10"
          >
            <HindiLine hi={hi.dontSave} en={enHints.dontSave} hints={hints} />
          </button>
          {listeningLine}
          {liveTranscript}
        </>
      ) : null}

      {phase === "doctorNote" && docNote ? (
        <>
          <Readback
            line={docNoteReadbackLine(docNote)}
            label={splitTemplate(hi.doctorNoteReadback, enHints.doctorNoteReadback, "{text}").start}
            ask={splitTemplate(hi.doctorNoteReadback, enHints.doctorNoteReadback, "{text}").end}
            chips={[{ icon: "🩺", hi: docNote, en: docNote }]}
            transcript={null}
            askedWhatIsWrong={false}
            hints={hints}
            onYes={saveDoctorNote}
            onNo={retellDoctorNote}
          />
          <button
            type="button"
            onClick={dropDoctorNote}
            className="press mx-auto min-h-12 rounded-full bg-white px-6 text-lg font-semibold text-gray-700 shadow-sm ring-1 ring-black/10"
          >
            <HindiLine hi={hi.dontSave} en={enHints.dontSave} hints={hints} />
          </button>
          {listeningLine}
          {liveTranscript}
        </>
      ) : null}

      {phase === "readback" && draft ? (
        <>
          <Readback
            line={readbackLine(draft.entry)}
            label={readbackPieces(draft.entry)[0]}
            ask={readbackPieces(draft.entry).slice(-1)[0]}
            chips={readbackChips(draft.entry)}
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

      </div>

      <footer className="mt-auto flex flex-col items-center gap-3 pt-4 text-center">
        <div className="flex flex-wrap items-center justify-center gap-2">
          <Link
            href="/sources"
            onClick={() => stopSpeaking()}
            className="press inline-flex min-h-10 items-center gap-1 rounded-full bg-white px-4 text-sm font-semibold text-gray-700 ring-1 ring-black/10"
          >
            <span aria-hidden="true">📚</span> <InlineLine hi={hiUi.sourcesLink} en={ui.sourcesLink} />
            {replyLang !== ENGLISH ? <span lang="en"> · {ui.sourcesLink}</span> : null}
          </Link>
          {/* Demo profiles only: one tap wipes all entries, and a real caregiver must never lose her record. */}
          {phase === "home" && profile.isDemo ? (
            <button
              type="button"
              onClick={loadDemo}
              className="press inline-flex min-h-10 items-center gap-1 rounded-full bg-white px-4 text-sm font-semibold text-gray-700 ring-1 ring-black/10"
            >
              <span aria-hidden="true">🔄</span> <InlineLine hi={hiUi.loadDemoButton} en={ui.loadDemoButton} />
            </button>
          ) : null}
          {/* Demo only, for judges: back to the very first screen (the language menu), as on a new phone. */}
          {phase === "home" && profile.isDemo ? (
            <button
              type="button"
              onClick={() => {
                cancelListening();
                stopSpeaking();
                onStartOver();
              }}
              className="press inline-flex min-h-10 items-center gap-1 rounded-full bg-white px-4 text-sm font-semibold text-gray-700 ring-1 ring-black/10"
            >
              <span aria-hidden="true">↩</span> <InlineLine hi={hiUi.startOver} en={ui.startOver} />
              {replyLang !== ENGLISH ? <span lang="en"> · {ui.startOver}</span> : null}
            </button>
          ) : null}
        </div>
        <StatusLine />
      </footer>

      {/* Always within reach, on every Home step: the hospital is one tap away. */}
      <CallBar
        href={telHref}
        onCall={() => logCallTap("home")}
        line={{ hi: hi.callHospitalButton, en: enHints.callHospitalButton }}
        hints={hints}
        highlight={guide === "call"}
      />
    </main>
  );
}
