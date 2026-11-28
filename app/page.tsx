"use client";

// Single-page state machine: setup → home. The check-in flow (listen → readback → saved)
// lives in Home.tsx; the warning screen arrives in session 4.

import { useEffect, useState } from "react";
import { loadProfile, loadSettings, saveProfile, saveSettings, type Profile } from "@/lib/storage";
import Setup from "./Setup";
import Home from "./Home";

type Screen = "loading" | "setup" | "home";

export default function Page() {
  const [screen, setScreen] = useState<Screen>("loading");
  const [profile, setProfile] = useState<Profile | null>(null);
  const [hints, setHints] = useState(false);

  // localStorage only exists in the browser, so read it after the first render.
  useEffect(() => {
    const p = loadProfile();
    setProfile(p);
    setHints(loadSettings().englishHints);
    setScreen(p ? "home" : "setup");
  }, []);

  const finishSetup = (p: Profile, englishHints: boolean) => {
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
    return <Setup hints={hints} onDone={(p) => finishSetup(p, hints)} onDemo={(p) => finishSetup(p, true)} />;
  }
  return <Home profile={profile} hints={hints} onHintsChange={changeHints} />;
}
