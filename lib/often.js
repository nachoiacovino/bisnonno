// How often a page asks whether there is something new.
const QUIET = 10 * 60_000, REST = 2 * 60_000, LEFT = 30 * 60_000, GONE = 60 * 60_000;

/** often: how long it waits while things happen. After ten minutes without anything it waits two. After an hour without anybody it stops until somebody comes back: many leave it open for days. */
export function pace(now = Date.now) {
  let last = now(), here = last, asked = 0;
  return {
    /** Something changed. */
    stir() { last = now(); },
    /** Somebody is here. */
    touch() { here = last = now(); },
    asked() { asked = now(); },
    /** Nobody has touched it for a while. */
    quiet: () => now() - here > LEFT,
    due: (often) => now() - here <= GONE && now() - asked >= (now() - last > QUIET ? REST : often),
  };
}
