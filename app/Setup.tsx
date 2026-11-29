"use client";

// First open: a short wizard, one question per screen (easier than a long form for Sunita).
//   0 welcome (language, Try the demo)  →  1 her name  →  2 the patient  →  3 the hospital.
// "Try the demo" is on the first screen, for judges who open the app cold.

import { useEffect, useRef, useState } from "react";
import { hi, hiUi, patientTerms, type Gender } from "@/lib/strings/hi";
import { enHints, ui } from "@/lib/strings/en";
import { DEMO_PROFILE } from "@/lib/demo";
import type { Profile } from "@/lib/storage";
import { ENGLISH, HINDI, REPLY_LANGS, setReplyLang, translate, useT, type ReplyLang } from "@/lib/lang";
import { checkSarvam, sarvamReady, speak, startListening, stopSpeaking, type Listener } from "@/lib/speech";
import LanguagePicker from "./LanguagePicker";
import HindiLine from "./HindiLine";
import { MicButton, StepDots } from "./ui";

const OTHER = "__other__";

// "Hello" in each language MANJU speaks, in its own script — so every person sees, within seconds,
// an invitation in their own language, without reading Hindi. (Standard greetings, not new text.)
const GREETINGS: Record<ReplyLang, string> = {
  "hi-IN": "नमस्ते",
  "bn-IN": "নমস্কার",
  "od-IN": "ନମସ୍କାର",
  "ta-IN": "வணக்கம்",
  "te-IN": "నమస్కారం",
  "kn-IN": "ನಮಸ್ಕಾರ",
  "ml-IN": "നമസ്കാരം",
  "mr-IN": "नमस्कार",
  "gu-IN": "નમસ્તે",
  "pa-IN": "ਸਤ ਸ੍ਰੀ ਅਕਾਲ",
  "en-IN": "Hello",
};

const inputClass =
  "mt-3 block w-full rounded-2xl border-2 border-gray-300 bg-white px-5 py-4 text-[22px] shadow-sm focus:border-blue-700 focus:outline-none";
const choiceClass = (selected: boolean) =>
  `press min-h-16 rounded-2xl px-5 text-xl font-semibold shadow-sm ${
    selected ? "bg-brand text-white ring-2 ring-brand" : "bg-white text-gray-900 ring-1 ring-black/15"
  }`;

export default function Setup({
  hints,
  onDone,
  onDemo,
}: {
  hints: boolean;
  onDone: (profile: Profile) => void;
  onDemo: (profile: Profile) => void;
}) {
  // Labels follow the chosen language: English uses MANJU's own English; Hindi as written;
  // other languages are Sarvam translations of the Hindi (with the English hint when hints are on).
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
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [term, setTerm] = useState("");
  const [otherTerm, setOtherTerm] = useState("");
  const [gender, setGender] = useState<Gender | null>(null);
  const [hospitalName, setHospitalName] = useState("");
  const [hospitalPhone, setHospitalPhone] = useState("");
  const [triedStep, setTriedStep] = useState(-1);

  // "Or just say something in your language": Sarvam detects the language, the app switches to it
  // and greets her in it — choosing a language without reading. Only with the Sarvam key.
  const [canDetect, setCanDetect] = useState(sarvamReady());
  const [detecting, setDetecting] = useState(false);
  const listener = useRef<Listener | null>(null);
  useEffect(() => {
    void checkSarvam().then(setCanDetect);
    return () => listener.current?.cancel();
  }, []);

  const welcome = () => speak({ hi: hiUi.tagline, en: ui.tagline }); // in the (new) app language

  // The instruction "say something in your language", in each language (Sarvam translations),
  // shown in turn under the matching greeting.
  const [instruction, setInstruction] = useState<Partial<Record<ReplyLang, string>>>({
    [HINDI]: hiUi.speakLanguage,
    [ENGLISH]: ui.speakLanguage,
  });
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    if (!canDetect) return;
    let alive = true;
    void (async () => {
      for (const l of REPLY_LANGS) {
        if (l === HINDI || l === ENGLISH) continue;
        const text = await translate(hiUi.speakLanguage, l);
        if (!alive) return;
        if (text) setInstruction((m) => ({ ...m, [l]: text }));
      }
    })();
    const id = setInterval(() => setTurn((n) => n + 1), 2200);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [canDetect]);
  const shownLang = REPLY_LANGS[turn % REPLY_LANGS.length];

  const detectLanguage = () => {
    if (detecting) {
      listener.current?.stop(); // second tap: stop and use what was heard
      return;
    }
    const l = startListening(
      {
        onUpdate: () => {},
        onEnd: ({ text, languageCode }) => {
          listener.current = null;
          setDetecting(false);
          if (text && languageCode && (REPLY_LANGS as readonly string[]).includes(languageCode)) {
            setReplyLang(languageCode);
            welcome();
          } else {
            speak({ hi: hi.notHeard, en: enHints.notHeard });
          }
        },
      },
      { sarvam: true, sttMode: "transcribe", detectLanguage: true },
    );
    if (l) {
      listener.current = l;
      setDetecting(true);
    }
  };

  const patientTerm = term === OTHER ? otherTerm.trim() : term;
  const missing = {
    name: name.trim() === "",
    term: patientTerm === "",
    gender: gender === null,
    phone: hospitalPhone.replace(/[^\d]/g, "") === "",
  };
  const stepOk = [true, !missing.name, !missing.term && !missing.gender, !missing.phone];

  const chooseTerm = (value: string) => {
    setTerm(value);
    const preset = patientTerms.find((p) => p.value === value);
    if (preset) setGender(preset.gender);
  };

  const next = (e?: React.FormEvent) => {
    e?.preventDefault();
    setTriedStep(step);
    if (!stepOk[step]) return;
    if (step < 3) {
      setStep(step + 1);
      return;
    }
    if (gender === null) return;
    onDone({
      caregiverName: name.trim(),
      patientTerm,
      patientGender: gender,
      hospitalName: hospitalName.trim(),
      hospitalPhone: hospitalPhone.trim(),
      isDemo: false,
    });
  };

  const error = (show: boolean) =>
    triedStep === step && show ? <p className="mt-2 text-base font-semibold text-red-700">{L("required")}</p> : null;

  if (step === 0) {
    return (
      <main className="mx-auto flex min-h-screen max-w-xl flex-col gap-7 p-6">
        <section className="rise flex flex-col items-center gap-3 pt-6 text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icon.svg" alt="" width={96} height={96} className="rounded-3xl shadow-lg" />
          <h1 className="text-[40px] font-extrabold tracking-wide text-brand">MANJU</h1>
          <HindiLine className="text-[21px] font-semibold leading-snug text-gray-800" hi={hiUi.tagline} en={ui.tagline} hints={hints} />
        </section>

        {canDetect ? (
          // Voice first, and not tied to any one language: a big mic, and "hello" + "say something in
          // your language" cycling through every language in its own script. She taps and speaks.
          <section className="rise flex flex-col items-center gap-4 rounded-3xl bg-gradient-to-br from-blue-50 to-white p-6 shadow-sm ring-1 ring-blue-900/10">
            <MicButton listening={detecting} onClick={detectLanguage} label={ui.speakLanguage} />
            {detecting ? (
              <HindiLine className="text-center text-[24px] font-semibold text-red-800" hi={hi.listening} en={enHints.listening} hints={false} />
            ) : (
              <div key={shownLang} className="rise min-h-24 text-center" aria-live="off">
                <p lang={shownLang.split("-")[0]} className="text-[34px] font-extrabold text-brand">
                  {GREETINGS[shownLang]}
                </p>
                <p lang={instruction[shownLang] ? shownLang.split("-")[0] : "hi"} className="text-[19px] font-semibold text-gray-700">
                  {instruction[shownLang] ?? hiUi.speakLanguage}
                </p>
              </div>
            )}
          </section>
        ) : null}

        <section className="rise rounded-3xl bg-white p-5 shadow-sm ring-1 ring-black/5">
          <LanguagePicker value={lang} onChange={setReplyLang} />
        </section>

        <div className="flex flex-col gap-3">
          <button
            type="button"
            onClick={() => {
              listener.current?.cancel();
              stopSpeaking();
              setStep(1);
            }}
            className="press min-h-20 rounded-2xl bg-gradient-to-br from-emerald-600 to-emerald-800 px-6 text-[26px] font-bold text-white shadow-[0_12px_28px_-12px_rgba(4,120,87,0.9)]"
          >
            {L("setupTitle")} →
          </button>
          <button
            type="button"
            onClick={() => onDemo(DEMO_PROFILE)} // profile + 21 days of demo data + English hints
            className="press min-h-16 rounded-2xl bg-white px-6 text-xl font-bold text-brand ring-2 ring-brand"
          >
            ▶ <span lang="en">{enHints.tryDemo}</span> / <span lang="hi">{hi.tryDemo}</span>
          </button>
          <p lang="en" className="text-center text-base text-gray-600">
            {ui.demoHint}
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col gap-6 p-6">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => setStep(step - 1)}
          className="press min-h-12 rounded-full bg-white px-4 text-lg font-semibold shadow-sm ring-1 ring-black/10"
        >
          ← <span lang="hi">{hiUi.back}</span>
        </button>
        <StepDots total={3} current={step - 1} />
      </div>

      <form key={step} onSubmit={next} className="rise flex flex-col gap-6 rounded-3xl bg-white p-6 shadow-sm ring-1 ring-black/5" noValidate>
        {step === 1 ? (
          <label className="block text-[24px] font-bold">
            <span className="mb-2 block text-4xl" aria-hidden="true">🙋‍♀️</span>
            {L("yourName")}
            <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" autoFocus />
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
                  <button key={p.value} type="button" className={choiceClass(term === p.value)} onClick={() => chooseTerm(p.value)}>
                    <span lang="hi">{p.value}</span> <span className="text-base font-normal opacity-80">({p.en})</span>
                  </button>
                ))}
                <button type="button" className={choiceClass(term === OTHER)} onClick={() => chooseTerm(OTHER)}>
                  {L("other")}
                </button>
              </div>
              {term === OTHER ? (
                <input
                  className={inputClass}
                  lang="hi"
                  value={otherTerm}
                  onChange={(e) => setOtherTerm(e.target.value)}
                  placeholder={lang === ENGLISH ? ui.otherPlaceholder : t(hiUi.otherPlaceholder)}
                  aria-label={lang === ENGLISH ? ui.other : t(hiUi.other)}
                  autoFocus
                />
              ) : null}
              {error(missing.term)}
            </fieldset>

            <fieldset>
              <legend className="text-xl font-semibold">{L("patientGender")}</legend>
              <div className="mt-3 flex gap-3">
                <button type="button" className={choiceClass(gender === "f")} onClick={() => setGender("f")}>
                  {L("female")}
                </button>
                <button type="button" className={choiceClass(gender === "m")} onClick={() => setGender("m")}>
                  {L("male")}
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
              <input className={inputClass} value={hospitalName} onChange={(e) => setHospitalName(e.target.value)} autoFocus />
            </label>
            <label className="block text-[22px] font-bold">
              {L("hospitalPhone")}
              <input
                className={inputClass}
                type="tel"
                inputMode="tel"
                value={hospitalPhone}
                onChange={(e) => setHospitalPhone(e.target.value)}
                autoComplete="tel"
              />
              {error(missing.phone)}
            </label>
          </>
        ) : null}

        <button
          type="submit"
          className={`press min-h-18 rounded-2xl px-6 py-4 text-[24px] font-bold text-white ${
            step === 3 ? "bg-gradient-to-br from-emerald-600 to-emerald-800" : "bg-gradient-to-br from-blue-600 to-blue-900"
          }`}
        >
          {step === 3 ? <>✓ {L("save")}</> : <>{L("next")} →</>}
        </button>
      </form>
    </main>
  );
}
