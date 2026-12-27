// Atlas fork: telemetry REMOVED. Same API as upstream so call sites compile;
// every method is a no-op and nothing is stored or sent. See docs/atlas/REMOVED.md.
type Middleware = (
  name: string,
  properties?: Record<string, unknown>
) => Record<string, unknown>;

export const tracker = {
  init() {},
  register(_props: Record<string, unknown>) {},
  reset() {},
  track(_eventName: string, _properties?: Record<string, unknown> | object) {},
  track_pageview(_properties?: {
    location?: string;
    [key: string]: unknown;
  }) {},
  middleware(_cb: Middleware): () => void {
    return () => {};
  },
  opt_out_tracking() {},
  opt_in_tracking() {},
  has_opted_in_tracking() {
    return false;
  },
  has_opted_out_tracking() {
    return true;
  },
  identify(_nextUserId?: string) {},
  get people() {
    return { set: (_props: Record<string, unknown>) => {} };
  },
};
