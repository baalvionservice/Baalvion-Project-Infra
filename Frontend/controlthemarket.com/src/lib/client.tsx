'use client';
// Browser side: the access token stays in memory; the refresh cookie is httpOnly.
import { useCallback, useEffect, useState } from 'react';

let token: string | null = null;
let refreshing: Promise<boolean> | null = null;

async function send(url: string, body?: unknown, method = 'POST') {
  const res = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = await res.json().catch(() => null);
  return { ok: res.ok, status: res.status, json };
}
const problem = (r: { json: any }) => new Error(r.json?.error?.message || 'Something went wrong. Please try again.');

export function restore(): Promise<boolean> {
  const renew = async () => {
    const r = await send('/auth-bff/refresh', {});
    token = (r.json?.data ?? r.json)?.accessToken ?? null;
    return Boolean(token);
  };
  // One tab at a time: the login service signs the person out if the same cookie is used twice.
  refreshing ??= Promise.resolve(navigator.locks ? navigator.locks.request('ctm-refresh', renew) : renew())
    .catch(() => false)
    .finally(() => { refreshing = null; });
  return refreshing;
}

export async function auth(path: string, body: unknown) {
  const r = await send(`/auth-bff/${path}`, body);
  if (!r.ok) throw problem(r);
  const data = r.json?.data ?? r.json ?? {};
  if (data.accessToken) token = data.accessToken;
  return data;
}

export async function api<T = any>(path: string, body?: unknown, method = body === undefined ? 'GET' : 'POST'): Promise<T> {
  let r = await send(`/api${path}`, body, method);
  if (r.status === 401 && (await restore())) r = await send(`/api${path}`, body, method);
  if (!r.ok) throw problem(r);
  return r.json as T;
}

export async function signOut() {
  await send('/auth-bff/logout', {}).catch(() => null);
  token = null;
  const side = window.location.pathname.split('/')[1];
  window.location.href = ['creator', 'brand', 'admin', 'affiliate'].includes(side) ? `/login?next=/${side}` : '/login';
}

/** Loads a resource and lets the page reload it after a change. */
export function useData<T = any>(path: string) {
  const [state, setState] = useState<{ data?: T; error?: string }>({});
  const reload = useCallback(() => {
    api<T>(path).then((data) => setState({ data })).catch((e) => setState({ error: e.message }));
  }, [path]);
  useEffect(() => { setState({}); reload(); }, [reload]);
  return { ...state, reload };
}

/** Sends or fetches a file. The token cannot go on a plain link, so files come through fetch. */
async function raw(path: string, init: RequestInit): Promise<Response> {
  const attempt = () => fetch(`/api${path}`, { ...init, headers: { ...init.headers, ...(token ? { Authorization: `Bearer ${token}` } : {}) } });
  let res = await attempt();
  if (res.status === 401 && (await restore())) res = await attempt();
  if (!res.ok) throw problem({ json: await res.json().catch(() => null) });
  return res;
}
export const upload = (path: string, file: File) =>
  raw(path, { method: 'POST', body: file, headers: { 'Content-Type': 'application/octet-stream' } }).then((r) => r.json());
export const blob = (path: string) => raw(path, {}).then((r) => r.blob());

/** The affiliate code a visitor arrived with, if any. It only says who to credit; the server checks it. */
/** The creator invite code a visitor arrived with, if any. The server checks it. */
export const creatorReferral = () => (typeof document === 'undefined' ? undefined : document.cookie.match(/(?:^|; )ctm_cref=([a-z0-9]{3,30})/i)?.[1]);
export const referral = () => (typeof document === 'undefined' ? undefined : document.cookie.match(/(?:^|; )ctm_ref=([a-z0-9]{3,30})/i)?.[1]);
