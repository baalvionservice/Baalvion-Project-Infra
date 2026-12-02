/** Only a path on this site, never another address, so a login link cannot send people elsewhere. */
export const safeNext = (value: string | null | undefined) => (value && /^\/(?!\/)[^\\]*$/.test(value) ? value : '/account');
