/** Serialize thumbnail fetches so we do not hammer the API / Telegram session. */
let tail: Promise<void> = Promise.resolve();

export function enqueueThumbnail<T>(fn: () => Promise<T>): Promise<T> {
  const run = tail.then(fn, fn);
  tail = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}
