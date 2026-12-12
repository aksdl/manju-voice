// On/off switches for features that are built but not shown yet.
// Turning one off only hides it; its code and any saved data stay untouched.

export const FEATURES = {
  // Record the doctor's spoken instructions (Home button + card, report section, doctor link).
  // Hidden for the finale (12 Dec 2026): the prompt asks the caregiver to repeat the doctor's words,
  // so her interpretation could creep in, and it does not yet give per-patient warning signs.
  // Next step (pitch): the doctor sets the patient's warning signs; MANJU only follows them.
  doctorNotes: false,
} as const;
