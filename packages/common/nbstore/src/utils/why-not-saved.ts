/** Browsers give a full disk a name, but often no message. */
export function isDiskFull(error: unknown) {
  return error instanceof Error && error.name === 'QuotaExceededError';
}

/** The reason in words when this device cannot store something. */
export function whyNotSaved(error: unknown) {
  if (isDiskFull(error)) return 'The storage of this device is full';
  return error instanceof Error ? error.message : String(error);
}
