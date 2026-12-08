/** Sends a key action to Google Analytics. /consent-analytics.js drops it without consent. */
export function trackKeyEvent(name: string, params?: Record<string, string>) {
  (window as { baalvionConsent?: { track?: (n: string, p?: Record<string, string>) => void } })
    .baalvionConsent?.track?.(name, params);
}
