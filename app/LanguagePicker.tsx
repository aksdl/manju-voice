"use client";

// Language choice: big buttons, each language written in its own script (so she can find hers
// without reading English). The whole app follows it: screens, voice, and the language the mic listens for.
// Without a Sarvam key only हिंदी and English are offered — both work fully with no key.

import { useEffect, useState } from "react";
import { LANG_NAMES, NO_KEY_LANGS, REPLY_LANGS, type ReplyLang } from "@/lib/lang";
import { checkSarvam, sarvamReady } from "@/lib/speech";

export default function LanguagePicker({
  value,
  onChange,
}: {
  value: ReplyLang;
  onChange: (lang: ReplyLang) => void;
}) {
  const [sarvam, setSarvam] = useState(sarvamReady());
  useEffect(() => {
    void checkSarvam().then(setSarvam);
  }, []);
  const langs: readonly ReplyLang[] = sarvam ? REPLY_LANGS : NO_KEY_LANGS;

  return (
    <fieldset>
      <legend className="text-xl font-semibold">
        <span aria-hidden="true">🌐 </span>
        <span lang="en">Language</span>
      </legend>
      <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {langs.map((l) => (
          <button
            key={l}
            type="button"
            lang={l.split("-")[0]}
            aria-pressed={value === l}
            onClick={() => onChange(l)}
            className={`press min-h-16 rounded-2xl px-3 text-[22px] font-semibold shadow-sm ${
              value === l ? "bg-brand text-white ring-2 ring-brand" : "bg-white text-gray-900 ring-1 ring-black/15"
            }`}
          >
            {LANG_NAMES[l]}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
