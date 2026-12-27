// Node's timers stand still while a laptop sleeps. Looking at the clock at least once a minute
// keeps an alarm at most this late after wake-up.
const MAX_WAIT_MS = 60_000;

/** Run `fn` once when the clock reaches `atMs`. Returns a cancel function. */
export function runAt(atMs: number, fn: () => void): () => void {
  let timer: ReturnType<typeof setTimeout>;
  const wait = () => {
    timer = setTimeout(
      () => (Date.now() >= atMs ? fn() : wait()),
      Math.min(atMs - Date.now(), MAX_WAIT_MS)
    );
  };
  wait();
  return () => clearTimeout(timer);
}
