"use client";

// "पैसों की मदद" — help with treatment costs (the team's Round-1 idea).
// Four short questions, answered by voice (हाँ / नहीं / पता नहीं) or by tapping, then the schemes she
// may qualify for: what it gives, what to bring, where to go, and the official source.
// Information only — never a promise. Her answers stay on this phone.

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { detectCommand } from "@/lib/parser/commands";
import { closeFinanceOffer, clearFinance, loadFinance, loadProfile, loadSettings, saveFinance, type Profile } from "@/lib/storage";
import { financeQuestions, financeUi, type Line, type SchemeCard } from "@/lib/strings/finance";
import { matchSchemes, parseAnswer, spoken, type Answer, type FinanceAnswers } from "@/lib/finance";
import { fill, hi, hiUi } from "@/lib/strings/hi";
import { enHints, patientTermEn, ui } from "@/lib/strings/en";
import { ENGLISH, getReplyLang, HINDI } from "@/lib/lang";
import { SILENCE_SHORT_MS, speak, startListening, stopSpeaking, sttSupported, warmUpVoices, type Listener, type Say } from "@/lib/speech";
import HindiLine, { InlineLine } from "../HindiLine";
import { CallBar, PhoneIcon, StepDots } from "../ui";
import { logCallTap } from "@/lib/storage";

type Step = "loading" | number | "results";

export default function HelpPage() {
  const router = useRouter();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [open, setOpen] = useState<string | null>(null); // the card whose details are shown
  const [hints, setHints] = useState(false);
  const [step, setStep] = useState<Step>("loading");
  const [answers, setAnswers] = useState<FinanceAnswers>({});
  const [listening, setListening] = useState(false);
  const listener = useRef<Listener | null>(null);
  const answersRef = useRef<FinanceAnswers>({});
  const stepRef = useRef<Step>("loading");

  const patient = profile?.patientTerm ?? "";
  const question = (i: number): Line => {
    const q = financeQuestions[i].line;
    return { hi: fill(q.hi, { patient }), en: fill(q.en, { patient: patientTermEn(patient) }) };
  };

  const stopListening = () => {
    listener.current?.cancel();
    listener.current = null;
    setListening(false);
  };

  const listen = (i: number) => {
    stopListening();
    if (!sttSupported()) return; // the buttons are always there
    const l = startListening(
      {
        onUpdate: () => {},
        onEnd: ({ text }) => {
          listener.current = null;
          setListening(false);
          if (stepRef.current !== i) return;
          // "वापस", "रहने दो", "फिर से बोलिए", "रिपोर्ट दिखाओ", "अस्पताल को फ़ोन" … (a real yes / no / don't know wins).
          const a = text ? parseAnswer(text) : null;
          const cmd = !a && text ? detectCommand(text) : null;
          if (cmd) {
            if (cmd.kind === "home" || cmd.kind === "cancel") return leave("/");
            if (cmd.kind === "report") return leave("/report");
            if (cmd.kind === "call") return speak({ hi: hi.callNow, en: enHints.callNow });
            return ask(i); // repeat / help / anything else: ask this question again
          }
          if (a) answer(i, a); // unclear or silence: she can tap
        },
      },
      // Other languages: Sarvam gives short answers back in English ("I don't know" is understood).
      { sarvam: getReplyLang() !== HINDI, sttMode: "translate", silenceMs: SILENCE_SHORT_MS },
    );
    if (l) {
      listener.current = l;
      setListening(true);
    }
  };

  const leave = (to: string) => {
    stopListening();
    stopSpeaking();
    router.push(to);
  };

  const ask = (i: number, first = false) => {
    stepRef.current = i;
    setStep(i);
    const lines: Say[] = first ? [financeUi.intro, question(i)] : [question(i)];
    speak(lines, () => listen(i));
  };

  const showResults = (a: FinanceAnswers) => {
    stepRef.current = "results";
    setStep("results");
    const schemes = matchSchemes(a);
    const n = String(schemes.length);
    speak([
      { hi: fill(financeUi.resultsSpokenIntro.hi, { n }), en: fill(financeUi.resultsSpokenIntro.en, { n }) },
      // Each title on its own, with a pause after it (not one run-on sentence).
      ...schemes.map((s) => ({ hi: spoken(s.title.hi), en: spoken(s.title.en, "en") })),
      financeUi.resultsSpokenOutro,
      financeUi.disclaimer,
    ]);
  };

  const answer = (i: number, a: Answer) => {
    if (stepRef.current !== i) return; // double tap
    stopListening();
    const next = { ...answersRef.current, [financeQuestions[i].id]: a };
    answersRef.current = next;
    setAnswers(next);
    if (i + 1 < financeQuestions.length) ask(i + 1);
    else {
      saveFinance(next as Record<string, Answer>);
      showResults(next);
    }
  };

  const startAgain = () => {
    clearFinance();
    answersRef.current = {};
    setAnswers({});
    ask(0, true);
  };

  const hear = (s: SchemeCard) => {
    stopListening();
    const say = (hiText: string, enText: string) => ({ hi: spoken(hiText), en: spoken(enText, "en") });
    const lines: Say[] = [
      say(s.title.hi, s.title.en),
      say(s.gives.hi, s.gives.en),
      say(`${financeUi.where.hi}: ${s.where.hi}`, `${financeUi.where.en}: ${s.where.en}`),
    ];
    if (s.bring) lines.push(say(`${financeUi.bring.hi}: ${s.bring.hi}`, `${financeUi.bring.en}: ${s.bring.en}`));
    speak(lines);
  };

  // localStorage only exists in the browser: start after the first render.
  useEffect(() => {
    const p = loadProfile();
    setProfile(p);
    // The next questions and the results' fixed lines, ready before they are needed (no wait between).
    const term = p?.patientTerm ?? "";
    void warmUpVoices([
      ...financeQuestions.slice(1).map((q) => [{ hi: fill(q.line.hi, { patient: term }), en: fill(q.line.en, { patient: patientTermEn(term) }) }]),
      [financeUi.resultsSpokenOutro],
      [financeUi.disclaimer],
      ...matchSchemes({}).map((s) => [{ hi: spoken(s.title.hi), en: spoken(s.title.en, "en") }]),
    ]);
    setHints(false); // no English hint lines: the chosen language decides everything
    closeFinanceOffer(); // she opened it: Home stops offering
    const saved = loadFinance();
    if (saved) {
      answersRef.current = saved.answers;
      setAnswers(saved.answers);
      stepRef.current = "results";
      setStep("results");
    } else {
      ask(0, true);
    }
    return () => {
      listener.current?.cancel();
      stopSpeaking();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (step === "loading") return null;

  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col gap-5 p-5 pb-32">
      <Link
        href="/"
        onClick={() => stopSpeaking()}
        className="press flex min-h-12 w-fit items-center rounded-full bg-white px-5 text-xl font-semibold shadow-sm ring-1 ring-black/10"
      >
        <HindiLine hi={`← ${hiUi.back}`} en={ui.back} hints={hints} />
      </Link>

      <div role="heading" aria-level={1} className="flex items-center gap-3 text-[28px] font-bold">
        <span aria-hidden="true" className="flex h-12 w-12 items-center justify-center rounded-full bg-green-700 text-2xl text-white">
          ₹
        </span>
        <HindiLine hi={financeUi.homeButton.hi} en={financeUi.homeButton.en} hints={hints} />
      </div>

      {typeof step === "number" ? (
        <section key={step} className="rise flex flex-col gap-5 rounded-3xl bg-white p-5 shadow-sm ring-1 ring-black/5">
          <div className="flex items-center justify-between">
            <StepDots total={financeQuestions.length} current={step} />
            <p className="text-lg text-gray-600" aria-label={`Question ${step + 1} of ${financeQuestions.length}`}>
              {step + 1} / {financeQuestions.length}
            </p>
          </div>
          <HindiLine className="text-[26px] font-bold leading-snug" hi={question(step).hi} en={question(step).en} hints={hints} />
          <div className="grid grid-cols-2 gap-4">
            <button type="button" onClick={() => answer(step, "yes")} className="press min-h-24 rounded-2xl bg-gradient-to-br from-emerald-600 to-emerald-800 px-4 text-[30px] font-bold text-white">
              <HindiLine hi={hi.yes} en={enHints.yes} hints={hints} hintClassName="text-white" />
            </button>
            <button type="button" onClick={() => answer(step, "no")} className="press min-h-24 rounded-2xl bg-white px-4 text-[30px] font-bold ring-2 ring-gray-800">
              <HindiLine hi={hi.no} en={enHints.no} hints={hints} />
            </button>
            <button type="button" onClick={() => answer(step, "unknown")} className="press col-span-2 min-h-20 rounded-2xl bg-gray-100 px-4 text-[24px] font-semibold ring-1 ring-black/10">
              <HindiLine hi={financeUi.dontKnow.hi} en={financeUi.dontKnow.en} hints={hints} />
            </button>
          </div>
          {listening ? (
            <HindiLine className="text-center text-[22px] font-semibold text-red-800" hi={hi.listening} en={enHints.listening} hints={hints} />
          ) : null}
        </section>
      ) : (
        <section className="flex flex-col gap-4">
          <HindiLine className="text-[24px] font-bold leading-snug" hi={financeUi.results.hi} en={financeUi.results.en} hints={hints} />
          <HindiLine
            className="rounded-2xl border-2 border-amber-600 bg-amber-50 p-4 text-lg font-semibold"
            hi={financeUi.disclaimer.hi}
            en={financeUi.disclaimer.en}
            hints={hints}
          />
          {matchSchemes(answers).map((s) => {
            const isOpen = open === s.id;
            return (
              <article key={s.id} className="rise rounded-3xl bg-white p-4 shadow-sm ring-1 ring-emerald-800/20">
                {/* Tap the card: hear it, and see the details. */}
                <button
                  type="button"
                  onClick={() => {
                    setOpen(isOpen ? null : s.id);
                    if (!isOpen) hear(s);
                  }}
                  aria-expanded={isOpen}
                  className="press flex w-full items-center gap-3 text-left"
                  aria-label={`Listen: ${s.title.en}`}
                >
                  <span aria-hidden="true" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-2xl">
                    🔊
                  </span>
                  <HindiLine className="flex-1 text-[21px] font-bold leading-snug text-green-900" hi={s.title.hi} en={s.title.en} hints={hints} />
                  <span aria-hidden="true" className={`text-xl text-gray-400 transition-transform ${isOpen ? "rotate-180" : ""}`}>
                    ▾
                  </span>
                </button>
                {/* One tap to call the helpline (she may not read the number). */}
                {s.call ? (
                  <a
                    href={`tel:${s.call}`}
                    className="press mt-3 flex min-h-14 items-center justify-center gap-3 rounded-2xl bg-emerald-700 px-4 text-[22px] font-bold text-white"
                  >
                    <PhoneIcon size={24} /> {s.call}
                  </a>
                ) : null}
                {isOpen ? (
                  <div className="rise mt-3 flex flex-col gap-2 border-t border-gray-100 pt-3">
                    <HindiLine className="text-lg" hi={s.gives.hi} en={s.gives.en} hints={hints} />
                    <HindiLine className="text-lg" hi={`📍 ${financeUi.where.hi}: ${s.where.hi}`} en={`${financeUi.where.en}: ${s.where.en}`} hints={hints} />
                    {s.bring ? (
                      <HindiLine className="text-lg" hi={`📄 ${financeUi.bring.hi}: ${s.bring.hi}`} en={`${financeUi.bring.en}: ${s.bring.en}`} hints={hints} />
                    ) : null}
                    {s.source ? (
                      <p lang="en" className="text-sm text-gray-600">
                        {financeUi.source.en}:{" "}
                        <a href={s.source.url} target="_blank" rel="noopener noreferrer" className="underline">
                          {s.source.name}
                        </a>
                        {(s.more ?? []).map((m) => (
                          <span key={m.url}>
                            {" · "}
                            <a href={m.url} target="_blank" rel="noopener noreferrer" className="underline">
                              {m.name}
                            </a>
                          </span>
                        ))}
                      </p>
                    ) : null}
                  </div>
                ) : null}
              </article>
            );
          })}
          <button type="button" onClick={startAgain} className="min-h-16 rounded-xl border-2 border-gray-400 px-4 text-xl font-semibold">
            <HindiLine hi={financeUi.again.hi} en={financeUi.again.en} hints={hints} />
          </button>
          <Link href="/sources" className="text-center text-base text-gray-700 underline">
            <InlineLine hi={hiUi.sourcesLink} en={ui.sourcesLink} />
            {getReplyLang() !== ENGLISH ? <span lang="en"> · {ui.sourcesLink}</span> : null}
          </Link>
        </section>
      )}

      {profile ? (
        <CallBar
          href={`tel:${profile.hospitalPhone.replace(/[^\d+]/g, "")}`}
          onCall={() => logCallTap("home")}
          line={{ hi: hi.callHospitalButton, en: enHints.callHospitalButton }}
          hints={hints}
        />
      ) : null}
    </main>
  );
}
