"use client";

import { useState } from "react";
import { hi, hiUi, patientTerms, type Gender } from "@/lib/strings/hi";
import { enHints, ui } from "@/lib/strings/en";
import { DEMO_PROFILE } from "@/lib/demo";
import type { Profile } from "@/lib/storage";
import { ENGLISH, setReplyLang, useT } from "@/lib/lang";
import LanguagePicker from "./LanguagePicker";

const OTHER = "__other__";

const inputClass =
  "mt-2 block w-full rounded-xl border-2 border-gray-400 px-4 py-4 text-xl focus:border-blue-700 focus:outline-none";
const choiceClass = (selected: boolean) =>
  `min-h-16 rounded-xl border-2 px-5 text-xl font-semibold ${
    selected ? "border-blue-800 bg-blue-800 text-white" : "border-gray-400 bg-white text-gray-900"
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
  const [name, setName] = useState("");
  const [term, setTerm] = useState("");
  const [otherTerm, setOtherTerm] = useState("");
  const [gender, setGender] = useState<Gender | null>(null);
  const [hospitalName, setHospitalName] = useState("");
  const [hospitalPhone, setHospitalPhone] = useState("");
  const [triedSubmit, setTriedSubmit] = useState(false);

  const patientTerm = term === OTHER ? otherTerm.trim() : term;
  const missing = {
    name: name.trim() === "",
    term: patientTerm === "",
    gender: gender === null,
    phone: hospitalPhone.replace(/[^\d]/g, "") === "",
  };
  const valid = !missing.name && !missing.term && !missing.gender && !missing.phone;

  const chooseTerm = (value: string) => {
    setTerm(value);
    const preset = patientTerms.find((t) => t.value === value);
    if (preset) setGender(preset.gender);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTriedSubmit(true);
    if (!valid || gender === null) return;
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
    triedSubmit && show ? <p className="mt-1 text-base font-semibold text-red-700">{L("required")}</p> : null;

  return (
    <main className="mx-auto flex max-w-xl flex-col gap-8 p-6">
      <section className="rounded-2xl border-2 border-blue-800 bg-blue-50 p-5 text-center">
        <button
          type="button"
          onClick={() => onDemo(DEMO_PROFILE)} // profile + 21 days of demo data + English hints
          className="min-h-20 w-full rounded-xl bg-blue-800 px-6 text-2xl font-bold text-white"
        >
          <span lang="en">{enHints.tryDemo}</span> / <span lang="hi">{hi.tryDemo}</span>
        </button>
        <p className="mt-3 text-base text-gray-700">{ui.demoHint}</p>
      </section>

      <div>
        <h1 className="text-3xl font-bold">{L("setupTitle")}</h1>
        <p className="mt-1 text-lg text-gray-700">{L("setupSubtitle")}</p>
      </div>

      <form onSubmit={submit} className="flex flex-col gap-7" noValidate>
        {/* First: the language. The rest of this form, and the whole app, switch to it at once. */}
        <LanguagePicker value={lang} onChange={setReplyLang} />

        <label className="block text-xl font-semibold">
          {L("yourName")}
          <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
          {error(missing.name)}
        </label>

        <fieldset>
          <legend className="text-xl font-semibold">{L("patientTerm")}</legend>
          <div className="mt-2 flex flex-wrap gap-3">
            {patientTerms.map((t) => (
              <button key={t.value} type="button" className={choiceClass(term === t.value)} onClick={() => chooseTerm(t.value)}>
                <span lang="hi">{t.value}</span> <span className="text-base font-normal">({t.en})</span>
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
            />
          ) : null}
          {error(missing.term)}
        </fieldset>

        <fieldset>
          <legend className="text-xl font-semibold">{L("patientGender")}</legend>
          <div className="mt-2 flex gap-3">
            <button type="button" className={choiceClass(gender === "f")} onClick={() => setGender("f")}>
              {L("female")}
            </button>
            <button type="button" className={choiceClass(gender === "m")} onClick={() => setGender("m")}>
              {L("male")}
            </button>
          </div>
          {error(missing.gender)}
        </fieldset>

        <label className="block text-xl font-semibold">
          {L("hospitalName")}
          <input className={inputClass} value={hospitalName} onChange={(e) => setHospitalName(e.target.value)} />
        </label>

        <label className="block text-xl font-semibold">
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

        <button type="submit" className="min-h-16 rounded-xl bg-green-800 px-6 text-2xl font-bold text-white">
          {L("save")}
        </button>
      </form>
    </main>
  );
}
