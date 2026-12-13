// TEMPORARY (finale, 13 Dec): logs how long each step of a voice turn takes, in the browser
// console (Chrome → F12 → Console, filter "[timing]"). Remove once the lag is fixed.
// The clock starts at her last words Chrome heard, and stops when MANJU starts to answer.

let start = 0;

/** Her latest words just arrived: restart the clock (the last call before the mic closes wins). */
export function timingStart(): void {
  start = performance.now();
}

/** Log a step, as milliseconds since her last words. */
export function timingMark(step: string): void {
  if (!start) return;
  console.info(`[timing] +${Math.round(performance.now() - start)} ms  ${step}`);
}

/** MANJU starts to answer: log it and stop the clock. */
export function timingEnd(step: string): void {
  timingMark(step);
  start = 0;
}
