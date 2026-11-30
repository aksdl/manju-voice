"use client";

// First open — usable WITHOUT reading or writing:
//   tap anywhere (browsers allow sound only after a tap) → a spoken language menu like a phone helpline:
//   "हिंदी के लिए 1 दबाएं", then "বাংলার জন্য 2 টিপুন" in Bengali, ... — each line in its own language,
//   the matching big number button lighting up → she taps her number → every setup question is ASKED
//   ALOUD and ANSWERED BY VOICE (name, what she calls the patient, woman/man, hospital, phone) →
//   MANJU reads it all back → हाँ → done.
// The text boxes, language buttons and "Try the demo" stay for anyone who reads (a family member, judges).

import { useEffect, useRef, useState } from "react";
import { fill, hi, hiUi, patientTerms, type Gender } from "@/lib/strings/hi";
import { enHints, patientTermEn, ui } from "@/lib/strings/en";
import { DEMO_PROFILE } from "@/lib/demo";
import type { Profile } from "@/lib/storage";
import { ENGLISH, getReplyLang, HINDI, REPLY_LANGS, setReplyLang, translate, useT, type ReplyLang } from "@/lib/lang";
import {
  canAutoplay,
  checkSarvam,
  SILENCE_CHECKIN_MS,
  SILENCE_SHORT_MS,
  sarvamReady,
  speak,
  speakEach,
  startListening,
  stopSpeaking,
  warmUpEach,
  warmUpVoices,
  type Listener,
} from "@/lib/speech";
import { normalize, parseYesNo } from "@/lib/parser/keywords";
import { extractHospital, extractName, extractPhone, extractTerm, isFillerAnswer, parseGender, relationGender, spokenDigits } from "@/lib/setupVoice";
import HindiLine, { InlineLine } from "./HindiLine";
import Readback from "./Readback";
import { MicButton, StepDots } from "./ui";

const OTHER = "__other__";

// The language menu, like a phone menu: 1 Hindi, 2 English, then five more; 8 = "more languages" (9–12).
// Each line is "{language} के लिए {n} दबाएं" — spoken in THAT language (Sarvam translation of the Hindi
// line, made once and remembered); Hindi as written. Native names on the buttons.
type MenuItem = { n: number; lang: ReplyLang; hiName: string; native: string };
const MAIN_MENU: MenuItem[] = [
  { n: 1, lang: "hi-IN", hiName: "हिंदी", native: "हिंदी" },
  { n: 2, lang: "en-IN", hiName: "English", native: "English" },
  { n: 3, lang: "bn-IN", hiName: "बांग्ला", native: "বাংলা" },
  { n: 4, lang: "od-IN", hiName: "ओड़िया", native: "ଓଡ଼ିଆ" },
  { n: 5, lang: "ta-IN", hiName: "तमिल", native: "தமிழ்" },
  { n: 6, lang: "te-IN", hiName: "तेलुगु", native: "తెలుగు" },
  { n: 7, lang: "mr-IN", hiName: "मराठी", native: "मराठी" },
];
const MORE_NUMBER = 8;
const MORE_MENU: MenuItem[] = [
  { n: 9, lang: "kn-IN", hiName: "कन्नड़", native: "ಕನ್ನಡ" },
  { n: 10, lang: "ml-IN", hiName: "मलयालम", native: "മലയാളം" },
  { n: 11, lang: "gu-IN", hiName: "गुजराती", native: "ગુજરાતી" },
  { n: 12, lang: "pa-IN", hiName: "पंजाबी", native: "ਪੰਜਾਬੀ" },
];
const ENGLISH_LINE = "For English, press 2."; // MANJU's own English (works with no key)
/** Works without the Sarvam key: Hindi and English. */
const worksWithoutKey = (l: ReplyLang) => l === HINDI || l === ENGLISH;
const MENU_WAIT_MS = 10_000; // silence after the menu, before "press 🔁 to hear it again"
const menuLineHi = (m: MenuItem) => `${m.hiName} के लिए ${m.n} दबाएं।`;
const MORE_LINE_HI = `और भाषाओं के लिए ${MORE_NUMBER} दबाएं।`; // DRAFT (team's pattern), for review

// termConfirm: a word MANJU does not know as a family word ("बउआ") is read back first: "मैंने समझा: बउआ। सही है?"
type Q = "name" | "term" | "termConfirm" | "gender" | "hospital" | "phone" | "confirm";
const STEP_OF: Record<Q, number> = { name: 1, term: 2, termConfirm: 2, gender: 2, hospital: 3, phone: 3, confirm: 4 };
const QUESTION: Record<Exclude<Q, "confirm" | "termConfirm">, { hi: string; en: string }> = {
  name: { hi: hiUi.askName, en: ui.askName },
  term: { hi: hiUi.askTerm, en: ui.askTerm },
  gender: { hi: hiUi.askGender, en: ui.askGender },
  hospital: { hi: hiUi.askHospitalName, en: ui.askHospitalName },
  phone: { hi: hiUi.askHospitalPhone, en: ui.askHospitalPhone },
};

const inputClass =
  "mt-3 block w-full rounded-2xl border-2 border-gray-300 bg-white px-5 py-4 text-[22px] shadow-sm focus:border-blue-700 focus:outline-none";
const choiceClass = (selected: boolean) =>
  `press min-h-16 rounded-2xl px-5 text-xl font-semibold shadow-sm ${
    selected ? "bg-brand text-white ring-2 ring-brand" : "bg-white text-gray-900 ring-1 ring-black/15"
  }`;

type Draft = { name: string; term: string; otherTerm: string; gender: Gender | null; hospital: string; phone: string };

export default function Setup({
  hints,
  onDone,
  onDemo,
}: {
  hints: boolean;
  onDone: (profile: Profile) => void;
  onDemo: (profile: Profile) => void;
}) {
  const { t, lang } = useT();
  const L = (key: keyof typeof hiUi & keyof typeof ui) =>
    lang === ENGLISH ? (
      <span lang="en">{ui[key]}</span>
    ) : (
      <>
        <span lang={lang.split("-")[0]}>{t(hiUi[key])}</span>
        {hints ? (
          <span lang="en" className="block text-base font-normal text-gray-600">
            {ui[key]}
          </span>
        ) : null}
      </>
    );

  const [step, setStep] = useState(0); // 0 welcome · 1 name · 2 patient · 3 hospital · 4 confirm
  const [started, setStarted] = useState(false); // the first tap happened (or sound was allowed without one)
  const startedRef = useRef(false);
  const [saying, setSaying] = useState<number | null>(null); // menu number being spoken now
  const [replayHint, setReplayHint] = useState(false); // the 🔁 button pulses while its hint is spoken
  const [showMore, setShowMore] = useState(false); // 8–11 shown
  const [listeningQ, setListeningQ] = useState<Q | null>(null);
  const [live, setLive] = useState(""); // her words while she speaks
  const [filled, setFilled] = useState<Q | null>(null); // just understood: shown with ✓ and said back
  const [termCheck, setTermCheck] = useState<string | null>(null); // an unknown word, waiting for हाँ / नहीं
  const [d, setD] = useState<Draft>({ name: "", term: "", otherTerm: "", gender: null, hospital: "", phone: "" });
  const [triedStep, setTriedStep] = useState(-1);
  const draft = useRef(d); // same as d, readable from voice callbacks
  const update = (p: Partial<Draft>) => {
    draft.current = { ...draft.current, ...p };
    setD(draft.current);
  };

  const [canDetect, setCanDetect] = useState(sarvamReady());
  const canDetectRef = useRef(canDetect);
  const listener = useRef<Listener | null>(null);
  const currentQ = useRef<Q | null>(null);
  const tries = useRef<Partial<Record<Q, number>>>({});

  // Each menu line in its own language (translated once, remembered), and their voices prepared early.
  const [lines, setLines] = useState<Partial<Record<ReplyLang, string>>>({ [HINDI]: menuLineHi(MAIN_MENU[0]), [ENGLISH]: ENGLISH_LINE });
  const linesRef = useRef(lines);
  const menuItems = (items: MenuItem[]) =>
    items
      .filter((m) => canDetectRef.current || worksWithoutKey(m.lang))
      .map((m) => ({ n: m.n, lang: m.lang, text: linesRef.current[m.lang] ?? menuLineHi(m) }))
      // Not translated yet: say the Hindi line in the Hindi voice.
      .map((x) => (linesRef.current[x.lang] ? x : { ...x, lang: HINDI as ReplyLang }));

  useEffect(() => {
    let alive = true;
    void checkSarvam().then(async (on) => {
      if (!alive) return;
      setCanDetect(on);
      canDetectRef.current = on;
      if (!on) return;
      const out: Partial<Record<ReplyLang, string>> = { [HINDI]: menuLineHi(MAIN_MENU[0]), [ENGLISH]: ENGLISH_LINE };
      const others = [...MAIN_MENU, ...MORE_MENU].filter((m) => !worksWithoutKey(m.lang));
      const texts = await Promise.all(others.map((m) => translate(menuLineHi(m), m.lang))); // all at once
      if (!alive) return;
      others.forEach((m, i) => {
        const text = texts[i];
        if (text) out[m.lang] = text;
      });
      linesRef.current = { ...out };
      setLines({ ...out });
      await warmUpEach(menuItems(MAIN_MENU).map(({ text, lang }) => ({ text, lang }))); // no gaps when it plays
      // Sound allowed without a tap (e.g. the installed app): the menu starts by itself.
      if (alive && !startedRef.current && (await canAutoplay()) && alive && !startedRef.current) start();
    });
    return () => {
      alive = false;
      listener.current?.cancel();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const patientTerm = d.term === OTHER ? d.otherTerm.trim() : d.term;
  const termOf = (x: Draft) => (x.term === OTHER ? x.otherTerm.trim() : x.term);

  const stopVoice = () => {
    menuOpen.current = false;
    setReplayHint(false);
    setFilled(null);
    setLive("");
    currentQ.current = null;
    listener.current?.cancel();
    listener.current = null;
    setListeningQ(null);
    stopSpeaking();
  };

  // ---------- Voice: welcome and language ----------

  /** Speak menu lines one by one, lighting up each number. "more" adds the line for 7. */
  // Like a phone menu: if she has not chosen when it ends, it plays once more (after a short pause).
  const menuOpen = useRef(false); // the menu is on screen and nothing chosen yet
  const repeatsLeft = useRef(0);
  const playMenu = (items: MenuItem[], withMore: boolean) => {
    menuOpen.current = true;
    const spoken = menuItems(items);
    const all = withMore ? [...spoken, { n: MORE_NUMBER, lang: HINDI as ReplyLang, text: MORE_LINE_HI }] : spoken;
    speakEach(
      all.map(({ text, lang }) => ({ text, lang })),
      () => {
        setSaying(null);
        if (repeatsLeft.current <= 0) return;
        repeatsLeft.current -= 1;
        setTimeout(() => {
          if (!menuOpen.current) return;
          setReplayHint(true);
          speak({ hi: hi.guideAgain, en: enHints.guideAgain }, () => setReplayHint(false));
        }, MENU_WAIT_MS);
      },
      (i) => setSaying(all[i]?.n ?? null),
    );
  };

  /** The first tap: the spoken menu starts. */
  const start = () => {
    if (startedRef.current) return;
    startedRef.current = true;
    setStarted(true);
    repeatsLeft.current = 1;
    playMenu(MAIN_MENU, canDetectRef.current);
  };

  const more = () => {
    stopVoice();
    setShowMore(true);
    repeatsLeft.current = 1;
    playMenu(MORE_MENU, false);
  };

  /** She pressed her number: the app switches language and setup goes on by voice, in her language. */
  const choose = (l: ReplyLang) => {
    stopVoice();
    setSaying(null);
    setReplyLang(l);
    ask("name");
    // The next questions, ready in her language before they are needed (no wait between questions).
    void warmUpVoices((["term", "gender", "hospital", "phone"] as const).map((k) => [QUESTION[k]]));
  };

  // Number keys work too (1–9; 7 = more).
  useEffect(() => {
    if (step !== 0 || !started) return;
    const onKey = (e: KeyboardEvent) => {
      const n = Number(e.key);
      if (!n) return;
      if (n === MORE_NUMBER && canDetectRef.current) return more();
      const item = [...MAIN_MENU, ...(showMore ? MORE_MENU : [])].find((m) => m.n === n);
      if (item && (canDetectRef.current || worksWithoutKey(item.lang))) choose(item.lang);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, started, showMore]);

  // ---------- Voice: setup questions ----------

  const readbackLine = (x: Draft) => {
    const v = { name: x.name, hospital: x.hospital || "—", phone: spokenDigits(x.phone) };
    return {
      hi: fill(hiUi.setupReadback, { ...v, patient: termOf(x) }),
      en: fill(ui.setupReadback, { ...v, patient: patientTermEn(termOf(x)) }),
    };
  };

  /** Ask a question aloud, then listen for her answer. */
  const ask = (q: Q) => {
    stopVoice();
    currentQ.current = q;
    setStep(STEP_OF[q]);
    const line =
      q === "confirm"
        ? readbackLine(draft.current)
        : q === "termConfirm"
          ? { hi: fill(hi.readback, { items: draft.current.otherTerm }), en: fill(enHints.readback, { items: draft.current.otherTerm }) }
          : QUESTION[q];
    speak(line, () => listen(q));
  };

  const listen = (q: Q) => {
    listener.current?.cancel();
    currentQ.current = q;
    setLive("");
    const l = startListening(
      {
        onUpdate: (f, i) => {
          if (currentQ.current === q) setLive(`${f} ${i}`.trim());
        },
        onEnd: ({ text }) => {
          listener.current = null;
          setListeningQ(null);
          setLive("");
          if (currentQ.current !== q) return;
          answer(q, text);
        },
      },
      // Her answers in her language; a yes/no in another language comes back in English.
      {
        sarvam: canDetectRef.current,
        sttMode: (q === "confirm" || q === "termConfirm") && getReplyLang() !== HINDI ? "translate" : "transcribe",
        forceLanguage: q !== "confirm" && q !== "termConfirm", // answers written in her chosen language ("आकाश", never "Akash")
        // Short answers: a short wait. A name: 1.5 s. A phone number (she may pause between digits): 2 s.
        silenceMs:
          q === "confirm" || q === "termConfirm" || q === "gender"
            ? SILENCE_SHORT_MS
            : q === "phone"
              ? undefined
              : SILENCE_CHECKIN_MS,
      },
    );
    if (l) {
      listener.current = l;
      setListeningQ(q);
    }
  };

  /** Not heard / not understood: ask once more, then wait (the buttons and the mic are there). */
  const retry = (q: Q) => {
    tries.current[q] = (tries.current[q] ?? 0) + 1;
    if (tries.current[q]! <= 1) ask(q);
  };

  /**
   * She sees it written (green ✓) and hears it said back, THEN the next question comes —
   * so she knows MANJU understood before it moves on.
   */
  const acknowledge = (q: Q, said: string, next: Q) => {
    setFilled(q);
    currentQ.current = q;
    const lang: ReplyLang = /[\u0900-\u097F]/.test(said) ? HINDI : getReplyLang(); // say it as written, never translated
    speakEach([{ text: said, lang }], () =>
      setTimeout(() => {
        setFilled(null);
        if (currentQ.current === q) ask(next); // not if she tapped something meanwhile
      }, 900),
    );
  };

  const answer = (q: Q, text: string) => {
    if (!text.trim()) return retry(q);
    switch (q) {
      case "name": {
        if (isFillerAnswer(text)) return retry(q); // "अच्छा", "हाँ" … is not a name: ask again
        const name = extractName(text) || text.trim();
        update({ name });
        return acknowledge(q, name, "term");
      }
      case "term": {
        if (isFillerAnswer(text)) return retry(q); // "अच्छा" is not what she calls the patient: ask again
        const said = extractTerm(text) || text.trim();
        const preset = patientTerms.find((p) => normalize(p.value) === normalize(said));
        if (preset) {
          update({ term: preset.value, gender: preset.gender });
          return acknowledge(q, preset.value, "hospital");
        }
        // A family word MANJU knows ("चाचा", "दादी"): the gender is known too, so no gender question.
        const g = relationGender(said);
        if (g) {
          update({ term: OTHER, otherTerm: said, gender: g });
          return acknowledge(q, said, "hospital");
        }
        // Any other word: read it back first ("मैंने समझा: बउआ। सही है?"), never moved on silently.
        update({ term: OTHER, otherTerm: said, gender: null });
        setTermCheck(said);
        return ask("termConfirm");
      }
      case "termConfirm": {
        const a = parseYesNo(text);
        if (a === "yes") return confirmTerm(true);
        if (a === "no") return confirmTerm(false);
        return; // unclear: the हाँ / नहीं buttons are there
      }
      case "gender": {
        const g = parseGender(text);
        if (!g) return retry(q);
        update({ gender: g });
        return acknowledge(q, g === "f" ? hiUi.female : hiUi.male, "hospital");
      }
      case "hospital": {
        const h = extractHospital(text) || text.trim();
        update({ hospital: h });
        return acknowledge(q, h, "phone");
      }
      case "phone": {
        const p = extractPhone(text);
        if (p.length < 3) return retry(q);
        update({ phone: p });
        return acknowledge(q, spokenDigits(p), "confirm");
      }
      case "confirm": {
        const a = parseYesNo(text);
        if (a === "yes") return finish();
        if (a === "no") return ask("name");
        return; // unclear: the ✓ / ✗ buttons are there
      }
    }
  };

  /** हाँ: the word stays and MANJU asks महिला या पुरुष. नहीं: ask what she calls the patient again. */
  const confirmTerm = (ok: boolean) => {
    setTermCheck(null);
    if (ok) return ask("gender");
    update({ term: "", otherTerm: "" });
    ask("term");
  };

  /** She starts typing: the mic stops (it must never overwrite what she typed), and nothing moves on by itself. */
  const quietForTyping = () => {
    if (!listener.current && !currentQ.current) return;
    listener.current?.cancel();
    listener.current = null;
    currentQ.current = null;
    setListeningQ(null);
    setLive("");
    stopSpeaking();
  };

  const finish = () => {
    const x = draft.current;
    if (!x.name.trim() || !termOf(x) || !x.gender || !x.phone.replace(/\D/g, "")) {
      setStep(1); // something is missing: back to the start of setup
      return;
    }
    stopVoice();
    onDone({
      caregiverName: x.name.trim(),
      patientTerm: termOf(x),
      patientGender: x.gender,
      hospitalName: x.hospital.trim(),
      hospitalPhone: x.phone.trim(),
      isDemo: false,
    });
  };

  // ---------- Typing / tapping (a family member, or anyone who reads) ----------

  const missing = {
    name: d.name.trim() === "",
    term: patientTerm === "",
    gender: d.gender === null,
    phone: d.phone.replace(/[^\d]/g, "") === "",
  };
  const stepOk = [true, !missing.name, !missing.term && !missing.gender, !missing.phone];

  const chooseTerm = (value: string) => {
    const preset = patientTerms.find((p) => p.value === value);
    update({ term: value, ...(preset ? { gender: preset.gender } : {}) });
  };

  const next = (e?: React.FormEvent) => {
    e?.preventDefault();
    setTriedStep(step);
    if (!stepOk[step]) return;
    if (step === 1) return ask("term");
    if (step === 2) return ask("hospital");
    if (step === 3) return ask("confirm");
  };

  /** The question to (re)ask with the mic on this screen. */
  const qForStep = (): Q =>
    step === 1 ? "name" : step === 2 ? (d.term && d.gender === null ? "gender" : "term") : step === 3 ? (d.hospital ? "phone" : "hospital") : "confirm";

  const error = (show: boolean) =>
    triedStep === step && show ? <p className="mt-2 text-base font-semibold text-red-700">{L("required")}</p> : null;

  // ---------- Screens ----------

  if (step === 0 && !started) {
    // Nothing to read: a big "tap" picture. Any tap starts MANJU speaking.
    return (
      <button
        type="button"
        onClick={start}
        className="fixed inset-0 flex flex-col items-center justify-center gap-8 bg-paper p-6"
        aria-label="Tap to start / शुरू करने के लिए दबाइए"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icon.svg" alt="" width={84} height={84} className="rounded-3xl shadow-lg" />
        <span className="relative flex h-56 w-56 items-center justify-center">
          <span className="ring bg-blue-500/30" aria-hidden="true" />
          <span className="ring ring-2 bg-blue-500/20" aria-hidden="true" />
          <span className="mic-idle relative flex h-56 w-56 items-center justify-center rounded-full bg-gradient-to-br from-blue-600 to-blue-900 text-[96px]">
            <span aria-hidden="true">👆</span>
          </span>
        </span>
        <span className="flex items-center gap-3 text-5xl" aria-hidden="true">
          🔊 <span className="text-3xl text-gray-400">→</span> 🗣️
        </span>
        <span className="text-center text-lg font-semibold text-gray-600">
          <span lang="en">Tap to start</span> · <span lang="hi">शुरू करने के लिए दबाइए</span>
        </span>
      </button>
    );
  }

  if (step === 0) {
    const available = (m: MenuItem) => canDetect || worksWithoutKey(m.lang);
    const NumberButton = ({ m }: { m: MenuItem }) => (
      <button
        type="button"
        onClick={() => choose(m.lang)}
        disabled={!available(m)}
        lang={m.lang.split("-")[0]}
        className={`press flex min-h-20 items-center gap-3 rounded-2xl bg-white px-4 text-left shadow-sm ring-1 ring-black/10 transition-transform disabled:opacity-40 ${
          saying === m.n ? "scale-[1.04] ring-4 ring-blue-600" : ""
        }`}
      >
        <span
          className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-full text-[28px] font-extrabold ${
            saying === m.n ? "bg-blue-600 text-white" : "bg-blue-50 text-brand"
          }`}
        >
          {m.n}
        </span>
        <span className="text-[24px] font-bold">{m.native}</span>
        {saying === m.n ? (
          <span className="ml-auto text-2xl" aria-hidden="true">
            🔊
          </span>
        ) : null}
      </button>
    );
    return (
      <main className="mx-auto flex min-h-screen max-w-xl flex-col gap-5 p-6 desk:max-w-4xl">
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icon.svg" alt="" width={48} height={48} className="rounded-xl shadow-sm" />
          <span className="text-[28px] font-extrabold tracking-wide text-brand">MANJU</span>
          <button
            type="button"
            onClick={() => {
              stopVoice();
              setShowMore(false);
              repeatsLeft.current = 0;
              playMenu(MAIN_MENU, canDetectRef.current);
            }}
            className={`press ml-auto flex min-h-12 items-center gap-2 rounded-full bg-white px-4 text-xl shadow-sm ring-1 ring-black/10 ${
              replayHint ? "guide-pulse ring-4 ring-blue-500" : ""
            }`}
            aria-label="Listen again / फिर से सुनिए"
          >
            🔁 🔊
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 desk:grid-cols-2">
          {MAIN_MENU.map((m) => (
            <NumberButton key={m.n} m={m} />
          ))}
          {canDetect && !showMore ? (
            <button
              type="button"
              onClick={more}
              className={`press flex min-h-20 items-center gap-3 rounded-2xl bg-white px-4 text-left shadow-sm ring-1 ring-black/10 ${
                saying === MORE_NUMBER ? "scale-[1.04] ring-4 ring-blue-600" : ""
              }`}
            >
              <span
                className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-full text-[28px] font-extrabold ${
                  saying === MORE_NUMBER ? "bg-blue-600 text-white" : "bg-gray-100 text-gray-700"
                }`}
              >
                {MORE_NUMBER}
              </span>
              <span className="text-[24px] font-bold" aria-hidden="true">
                🌐 …
              </span>
            </button>
          ) : null}
          {showMore ? MORE_MENU.map((m) => <NumberButton key={m.n} m={m} />) : null}
        </div>

        {/* For judges and demos only (a real caregiver sets up once, by voice). Never spoken. */}
        <div className="mt-auto flex flex-col items-center gap-1 border-t border-black/10 pt-4">
          <button
            type="button"
            onClick={() => {
              stopVoice();
              onDemo(DEMO_PROFILE); // a sample family + 21 days of check-ins
            }}
            className="press min-h-12 rounded-full bg-white px-5 text-base font-bold text-brand ring-2 ring-brand"
          >
            ▶ <span lang="en">{enHints.tryDemo}</span> / <span lang="hi">{hi.tryDemo}</span>
          </button>
          <p lang="en" className="text-center text-sm text-gray-500">
            {ui.demoHint}
          </p>
        </div>
      </main>
    );
  }

  if (step === 4) {
    // Everything read back aloud; she says (or taps) हाँ.
    return (
      <main className="mx-auto flex min-h-screen max-w-xl flex-col gap-5 p-6">
        <Readback
          line={readbackLine(d)}
          chips={[
            { icon: "🙋‍♀️", hi: d.name, en: d.name },
            { icon: "👵", hi: patientTerm, en: patientTermEn(patientTerm) },
            ...(d.hospital ? [{ icon: "🏥", hi: d.hospital, en: d.hospital }] : []),
            { icon: "📞", hi: d.phone, en: d.phone },
          ]}
          transcript={null}
          askedWhatIsWrong={false}
          hints={hints}
          onYes={finish}
          onNo={() => ask("name")}
        />
        {listeningQ === "confirm" ? (
          <HindiLine className="text-center text-[22px] font-semibold text-red-800" hi={hi.listening} en={enHints.listening} hints={hints} />
        ) : null}
      </main>
    );
  }

  const q = qForStep();
  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col gap-6 p-6">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => {
            stopVoice();
            setStep(step - 1);
          }}
          className="press min-h-12 rounded-full bg-white px-4 text-lg font-semibold shadow-sm ring-1 ring-black/10"
        >
          ← <InlineLine hi={hiUi.back} en={ui.back} />
        </button>
        <StepDots total={3} current={step - 1} />
      </div>

      {/* The question, spoken; tap the mic to answer (again). */}
      <section data-question={q} data-listening={listeningQ === q ? "yes" : "no"} className="rise flex items-center gap-4 rounded-3xl bg-gradient-to-br from-blue-50 to-white p-4 shadow-sm ring-1 ring-blue-900/10">
        <MicButton size="sm" listening={listeningQ === q} onClick={() => (listeningQ === q ? listener.current?.stop() : ask(q))} label={QUESTION[q as Exclude<Q, "confirm" | "termConfirm">]?.en ?? ""} />
        <HindiLine
          className={`text-[21px] font-semibold leading-snug ${listeningQ === q ? "text-red-800" : "text-blue-950"}`}
          hi={listeningQ === q ? hi.listening : QUESTION[q as Exclude<Q, "confirm" | "termConfirm">].hi}
          en={listeningQ === q ? enHints.listening : QUESTION[q as Exclude<Q, "confirm" | "termConfirm">].en}
          hints={hints}
        />
      </section>

      {termCheck ? (
        <section className="rise flex flex-col gap-4 rounded-3xl bg-white p-5 shadow-sm ring-2 ring-blue-900/20" data-question="termConfirm">
          <HindiLine
            className="text-[24px] font-bold leading-snug"
            hi={fill(hi.readback, { items: termCheck })}
            en={fill(enHints.readback, { items: termCheck })}
            hints={hints}
          />
          <div className="grid grid-cols-2 gap-3">
            <button type="button" onClick={() => confirmTerm(true)} className="press min-h-16 rounded-2xl bg-gradient-to-br from-emerald-600 to-emerald-800 text-[26px] font-bold text-white">
              ✓ <InlineLine hi={hi.yes} en={enHints.yes} />
            </button>
            <button type="button" onClick={() => confirmTerm(false)} className="press min-h-16 rounded-2xl bg-white text-[26px] font-bold ring-2 ring-gray-800">
              ✗ <InlineLine hi={hi.no} en={enHints.no} />
            </button>
          </div>
        </section>
      ) : null}

      {live ? (
        <div className="rise rounded-3xl rounded-tl-md bg-white p-4 text-[22px] shadow-sm ring-1 ring-black/5" aria-live="polite">
          {live}
        </div>
      ) : null}

      <form key={step} onSubmit={next} className="rise flex flex-col gap-6 rounded-3xl bg-white p-6 shadow-sm ring-1 ring-black/5" noValidate>
        {step === 1 ? (
          <label className="block text-[24px] font-bold">
            <span className="mb-2 block text-4xl" aria-hidden="true">🙋‍♀️</span>
            {L("yourName")}
            <div className="relative">
              <input className={`${inputClass} ${filled === "name" ? "ring-4 ring-emerald-500 border-emerald-500" : ""}`} value={d.name} onFocus={quietForTyping} onChange={(e) => update({ name: e.target.value })} autoComplete="name" />
              {filled === "name" ? <Tick /> : null}
            </div>
            {error(missing.name)}
          </label>
        ) : null}

        {step === 2 ? (
          <>
            <fieldset>
              <legend className="text-[24px] font-bold">
                <span className="mb-2 block text-4xl" aria-hidden="true">👵</span>
                {L("patientTerm")}
              </legend>
              <div className="mt-3 flex flex-wrap gap-3">
                {patientTerms.map((p) => (
                  <button
                    key={p.value}
                    type="button"
                    className={`${choiceClass(d.term === p.value)} ${filled === "term" && d.term === p.value ? "ring-4 ring-emerald-500" : ""}`}
                    onClick={() => chooseTerm(p.value)}
                  >
                    <span lang="hi">{p.value}</span> <span className="text-base font-normal opacity-80">({p.en})</span>
                  </button>
                ))}
                <button type="button" className={choiceClass(d.term === OTHER)} onClick={() => chooseTerm(OTHER)}>
                  {L("other")}
                </button>
              </div>
              {d.term === OTHER ? (
                <input
                  className={inputClass}
                  lang="hi"
                  value={d.otherTerm}
                  onFocus={quietForTyping}
                  onChange={(e) => update({ otherTerm: e.target.value })}
                  placeholder={lang === ENGLISH ? ui.otherPlaceholder : t(hiUi.otherPlaceholder)}
                  aria-label={lang === ENGLISH ? ui.other : t(hiUi.other)}
                />
              ) : null}
              {error(missing.term)}
            </fieldset>

            <fieldset>
              <legend className="text-xl font-semibold">{L("patientGender")}</legend>
              <div className="mt-3 flex gap-3">
                <button type="button" className={choiceClass(d.gender === "f")} onClick={() => update({ gender: "f" })}>
                  👩 {L("female")}
                </button>
                <button type="button" className={choiceClass(d.gender === "m")} onClick={() => update({ gender: "m" })}>
                  👨 {L("male")}
                </button>
              </div>
              {error(missing.gender)}
            </fieldset>
          </>
        ) : null}

        {step === 3 ? (
          <>
            <span className="text-4xl" aria-hidden="true">🏥</span>
            <label className="block text-[22px] font-bold">
              {L("hospitalName")}
              <div className="relative">
                <input className={`${inputClass} ${filled === "hospital" ? "ring-4 ring-emerald-500 border-emerald-500" : ""}`} value={d.hospital} onFocus={quietForTyping} onChange={(e) => update({ hospital: e.target.value })} />
                {filled === "hospital" ? <Tick /> : null}
              </div>
            </label>
            <label className="block text-[22px] font-bold">
              📞 {L("hospitalPhone")}
              <div className="relative">
              <input
                className={`${inputClass} ${filled === "phone" ? "ring-4 ring-emerald-500 border-emerald-500" : ""}`}
                type="tel"
                inputMode="tel"
                value={d.phone}
                onFocus={quietForTyping}
                onChange={(e) => update({ phone: e.target.value })}
                autoComplete="tel"
              />
              {filled === "phone" ? <Tick /> : null}
              </div>
              {error(missing.phone)}
            </label>
          </>
        ) : null}

        <button
          type="submit"
          className="press min-h-18 rounded-2xl bg-gradient-to-br from-blue-600 to-blue-900 px-6 py-4 text-[24px] font-bold text-white"
        >
          {L("next")} →
        </button>
      </form>
    </main>
  );
}

/** Green check mark on a field MANJU just filled from her voice. */
function Tick() {
  return (
    <span
      className="pop absolute right-3 top-1/2 mt-1.5 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-emerald-600 text-xl font-bold text-white"
      aria-hidden="true"
    >
      ✓
    </span>
  );
}
