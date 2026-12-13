// Demo switch (for mentors): "keys off on this phone". Tapping the status pills on Home turns it on.
// While on, this browser behaves as if the server had no keys, so the fallbacks can be shown live:
// - /api/parse is asked to skip the LLM → the built-in keyword parser answers
// - Sarvam speech-to-text, voice and translation are not used → Chrome's speech and the phone's voice
// The keys stay on the server; only this phone changes. Saved in localStorage; tap again to undo.

const KEY = "manju.keysOffDemo";

export function keysOff(): boolean {
  try {
    return typeof window !== "undefined" && window.localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

/** Flip the switch, then reload so every part of the app starts again in the new mode. */
export function setKeysOff(off: boolean): void {
  try {
    if (off) window.localStorage.setItem(KEY, "1");
    else window.localStorage.removeItem(KEY);
  } catch {
    return; // storage unavailable: leave things as they are
  }
  window.location.reload();
}
