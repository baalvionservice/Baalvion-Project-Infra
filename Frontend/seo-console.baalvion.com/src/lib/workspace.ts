'use client';

import { BASE_PATH } from './session';

// Which workspace this browser is looking at. Only a preference: the service checks membership.
const KEY = 'seo-workspace';

export const chosenWorkspace = () => (typeof window === 'undefined' ? null : window.localStorage.getItem(KEY));

export const forgetWorkspace = () => window.localStorage.removeItem(KEY);

/** A full load, so nothing read from the previous workspace stays on screen. */
export function openWorkspace(id: string) {
  window.localStorage.setItem(KEY, id);
  window.location.assign(`${BASE_PATH}/`);
}
