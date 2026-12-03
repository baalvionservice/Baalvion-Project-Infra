/** Only a path on this site, never another address, so a login link cannot send people elsewhere. */
export const safeNext = (value: string | null | undefined) => (value && /^\/(?!\/)[^\\\u0000-\u001f\u007f]*$/.test(value) ? value : '/dashboard');
