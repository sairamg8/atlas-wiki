import type { ClassifiedSyncError } from "./types.ts";

/** Longest wait for the answer to a request without a body. */
const BASE_TIMEOUT_MS = 20_000;
/** A slow line that still works: 32 KB/s. */
const MIN_BYTES_PER_MS = 32;

export interface ResilientFetchInit extends RequestInit {
  /** Default: 20 s, plus the time the body needs on a slow line. */
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

export async function resilientFetch(
  input: string | URL | Request,
  init: ResilientFetchInit = {}
): Promise<Response> {
  const bodyLength = typeof init.body === "string" ? init.body.length : 0;
  const {
    timeoutMs = BASE_TIMEOUT_MS + bodyLength / MIN_BYTES_PER_MS,
    fetchImpl = fetch,
    signal,
    ...rest
  } = init;
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let onExternalAbort: (() => void) | null = null;

  if (controller && signal) {
    if (signal.aborted) {
      controller.abort(signal.reason);
    } else {
      onExternalAbort = () => controller.abort(signal.reason);
      signal.addEventListener("abort", onExternalAbort, { once: true });
    }
  }
  if (controller && timeoutMs > 0) {
    timer = setTimeout(() => controller.abort(new Error("Request timed out")), timeoutMs);
  }

  try {
    return await fetchImpl(input, {
      ...rest,
      signal: controller?.signal ?? signal,
    });
  } finally {
    if (timer) clearTimeout(timer);
    if (signal && onExternalAbort) {
      signal.removeEventListener("abort", onExternalAbort);
    }
  }
}

export function parseRetryAfterMs(headerVal: string | null | undefined): number | null {
  if (!headerVal) return null;
  const trimmed = headerVal.trim();
  const seconds = Number(trimmed);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.min(300_000, Math.round(seconds * 1000));
  }
  const parsedDate = Date.parse(trimmed);
  if (Number.isFinite(parsedDate)) {
    return Math.min(300_000, Math.max(0, parsedDate - Date.now()));
  }
  return null;
}

export function classifySyncError(
  errOrMessage: unknown,
  explicitStatus?: number | null,
  retryAfterHeader?: string | null
): ClassifiedSyncError {
  const rawMessage =
    errOrMessage instanceof Error
      ? errOrMessage.message
      : typeof errOrMessage === "string"
      ? errOrMessage
      : String(errOrMessage ?? "Sync failed");
  const lower = rawMessage.toLowerCase();
  const statusMatch = rawMessage.match(/\((\d{3})\)|\bhttp\s*(\d{3})\b/i);
  const status =
    explicitStatus ??
    (statusMatch ? Number(statusMatch[1] || statusMatch[2]) : null);
  const retryAfterMs = parseRetryAfterMs(retryAfterHeader);

  if (
    lower.includes("passphrase") ||
    rawMessage.includes("PASSPHRASE_REQUIRED") ||
    rawMessage.includes("WRONG_PASSPHRASE")
  ) {
    return {
      kind: "passphrase",
      retriable: false,
      status,
      retryAfterMs: null,
      message: rawMessage,
    };
  }

  if (
    status === 401 ||
    lower.includes("invalid_grant") ||
    lower.includes("not signed in") ||
    lower.includes("unauthorized") ||
    lower.includes("token expired")
  ) {
    return {
      kind: "auth",
      retriable: false,
      status: status ?? 401,
      retryAfterMs: null,
      message: rawMessage,
    };
  }

  if (
    status === 429 ||
    (status === 403 &&
      (lower.includes("ratelimit") ||
        lower.includes("rate limit") ||
        lower.includes("quota")))
  ) {
    return {
      kind: "rate_limit",
      retriable: true,
      status,
      retryAfterMs: retryAfterMs ?? 15_000,
      message: rawMessage,
    };
  }

  if (
    (status !== null && status >= 500 && status < 600) ||
    lower.includes("failed to fetch") ||
    lower.includes("networkerror") ||
    lower.includes("network error") ||
    lower.includes("econn") ||
    lower.includes("enotfound") ||
    lower.includes("timed out") ||
    lower.includes("timeout") ||
    lower.includes("offline")
  ) {
    return {
      kind: "network",
      retriable: true,
      status,
      retryAfterMs,
      message: rawMessage,
    };
  }

  return {
    kind: "other",
    retriable: true,
    status,
    retryAfterMs,
    message: rawMessage,
  };
}
