// Atlas fork: telemetry REMOVED. Types and functions kept as no-ops so callers compile.
export type TelemetryEvent = Record<string, unknown>;
export type TelemetryContext = Record<string, unknown>;
export type TelemetryAck = { ok: true; accepted: number; dropped: number };
export type TelemetryTransport = {
  setContext: (context: TelemetryContext) => Promise<void> | void;
  track: (event: TelemetryEvent) => Promise<{ queued: boolean }> | void;
  pageview?: (event: TelemetryEvent) => Promise<{ queued: boolean }> | void;
  flush?: () => Promise<TelemetryAck> | void;
};

// Accepts any client (web/mobile/electron pass their own TelemetryClient classes).
export function setTelemetryTransport(_next: unknown) {}
export function setTelemetryContext(_update: unknown, _options?: unknown) {}
export function getTelemetryContext(): TelemetryContext {
  return {};
}
export async function sendTelemetryEvent(_event: TelemetryEvent) {}
export async function flushTelemetry(): Promise<TelemetryAck> {
  return { ok: true, accepted: 0, dropped: 0 };
}
