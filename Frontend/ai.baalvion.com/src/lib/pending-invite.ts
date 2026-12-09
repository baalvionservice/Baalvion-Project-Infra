// An invitation opened by someone without an account is remembered in this browser until it is
// accepted, so it survives signing up and verifying an email address.
const KEY = 'bv_ai_invite';

export const rememberInvite = (token: string) => { try { localStorage.setItem(KEY, token); } catch { /* the link still works if opened again */ } };
export const forgetInvite = () => { try { localStorage.removeItem(KEY); } catch { /* nothing stored */ } };
export const pendingInvite = (): string | null => { try { return localStorage.getItem(KEY); } catch { return null; } };
