// How often a page asks whether there is something new.
const QUIET = 10 * 60_000, REST = 2 * 60_000;

/** often: how long it waits while things happen. After ten minutes without anything it waits two: many leave it open all day. */
export function pace(now = Date.now) {
  let last = now(), asked = 0;
  return {
    /** Something changed, or somebody is here. */
    stir() { last = now(); },
    asked() { asked = now(); },
    due: (often) => now() - asked >= (now() - last > QUIET ? REST : often),
  };
}
