"use client";

// Single-page state machine: setup → home (check-in flow, red screen) → sorry (death rule).
// The check-in flow (listen → questions → readback → saved / warning) lives in Home.tsx.

import { useEffect, useState } from "react";
import {
  clearAllForStartOver,
  clearPatientDied,
  isPatientDied,
  loadProfile,
  loadSettings,
  saveProfile,
  saveSettings,
  type Profile,
} from "@/lib/storage";
import { loadDemoData } from "@/lib/demo";
import { HINDI, setReplyLang } from "@/lib/lang";
import Setup from "./Setup";
import Home from "./Home";
import Sorry from "./Sorry";

type Screen = "loading" | "setup" | "home" | "sorry";

export default function Page() {
  const [screen, setScreen] = useState<Screen>("loading");
  const [profile, setProfile] = useState<Profile | null>(null);
  const [hints, setHints] = useState(false);
  const [announceSorry, setAnnounceSorry] = useState(false);

  // localStorage only exists in the browser, so read it after the first render.
  useEffect(() => {
    const p = loadProfile();
    setProfile(p);
    // No English hint lines: the chosen language decides everything (English is just another language).
    setHints(false);
    if (loadSettings().englishHints) saveSettings({ englishHints: false });
    // After the death rule, the app stays on the sorry screen: no greeting, no daily question.
    setScreen(!p ? "setup" : isPatientDied() ? "sorry" : "home");
  }, []);

  const finishSetup = (p: Profile, englishHints: boolean) => {
    clearPatientDied(); // a new profile starts fresh (the language she picked on setup stays)
    saveProfile(p);
    saveSettings({ englishHints });
    setProfile(p);
    setHints(englishHints);
    setScreen("home");
  };

  const changeHints = (on: boolean) => {
    setHints(on);
    saveSettings({ englishHints: on });
  };

  if (screen === "loading") return null;
  if (screen === "setup" || !profile) {
    return (
      <Setup
        hints={hints}
        onDone={(p) => finishSetup(p, false)}
        onDemo={(p) => {
          finishSetup(p, false);
          loadDemoData(p.patientTerm);
        }}
      />
    );
  }
  if (screen === "sorry") {
    return (
      <Sorry
        hints={hints}
        announce={announceSorry}
        onUndo={() => {
          clearPatientDied();
          setAnnounceSorry(false);
          setScreen("home");
        }}
      />
    );
  }
  return (
    <Home
      profile={profile}
      hints={hints}
      onHintsChange={changeHints}
      onStartOver={() => {
        // Demo only: back to the very first screen (the language menu), as on a new phone.
        clearAllForStartOver();
        setReplyLang(HINDI);
        setProfile(null);
        setScreen("setup");
      }}
      onPatientDied={() => {
        setAnnounceSorry(true);
        setScreen("sorry");
      }}
    />
  );
}
