// The admin signs out after a period without use. The time of last use is shared by all tabs,
// and survives closing the browser, so reopening it later does not resume the session.
export const IDLE_MS = 15 * 60_000;
export const WARN_MS = 60_000;
const KEY = 'media-admin-last-active';
let fallback = 0;

export function markActive() {
  fallback = Date.now();
  try { localStorage.setItem(KEY, String(fallback)); } catch { /* private browsing */ }
}

/** Milliseconds since the admin was last used; 0 if that is unknown. */
export function idleFor() {
  let stored = 0;
  try { stored = Number(localStorage.getItem(KEY)); } catch { /* private browsing */ }
  const last = stored || fallback;
  return last ? Date.now() - last : 0;
}
