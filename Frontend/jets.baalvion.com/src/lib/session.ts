"use client";
import { useEffect, useState } from "react";
// Central sign-in (auth.baalvion.com). The browser gets a short-lived token from the shared session cookie
// through the same-origin /auth-bff proxy; the server then asks the identity service to confirm it.
export type User = { id: string; email: string; fullName: string | null; emailVerified: boolean };
export type Sess = { state: "loading" | "out" | "in"; token: string; user: User | null };
let inflight: Promise<{ token: string; user: User } | null> | null = null;

export function signInUrl(returnPath: string) {
  return `https://auth.baalvion.com/?brand=jets&return_to=${encodeURIComponent(location.origin + returnPath)}`;
}
async function load() {
  const r = await fetch("/auth-bff/refresh", { method: "POST", credentials: "same-origin" }).catch(() => null);
  if (!r || !r.ok) return null;
  const token = ((await r.json().catch(() => null))?.data?.accessToken as string) || "";
  if (!token) return null;
  const m = await fetch("/auth-bff/me", { headers: { authorization: `Bearer ${token}` } }).catch(() => null);
  const user = m && m.ok ? (await m.json()).data : null;
  return user ? { token, user: user as User } : null;
}
export function useSession(): Sess {
  const [s, set] = useState<Sess>({ state: "loading", token: "", user: null });
  useEffect(() => {
    let on = true;
    (inflight ??= load().finally(() => setTimeout(() => (inflight = null), 2000))).then(r => on && set(r ? { state: "in", ...r } : { state: "out", token: "", user: null }));
    return () => { on = false; };
  }, []);
  return s;
}
// When an assistant views a client's account, member calls carry that client's id. The server checks the access every time.
let actingFor = "";
export const setActingFor = (id: string) => { actingFor = id; if (typeof sessionStorage !== "undefined") id ? sessionStorage.setItem("jets-acting", id) : sessionStorage.removeItem("jets-acting"); };
export const getActingFor = () => actingFor || (typeof sessionStorage !== "undefined" ? sessionStorage.getItem("jets-acting") || "" : "");
export async function api<T = unknown>(token: string, path: string, init: RequestInit = {}): Promise<{ ok: boolean; status: number; data: T & { error?: string } }> {
  const r = await fetch(path, { ...init, headers: { "content-type": "application/json", authorization: `Bearer ${token}`, ...(path.startsWith("/api/member/") && getActingFor() ? { "x-acting-for": getActingFor() } : {}), ...(init.headers || {}) } });
  return { ok: r.ok, status: r.status, data: (await r.json().catch(() => ({}))) as T & { error?: string } };
}
export async function signOut(token: string) {
  await fetch("/auth-bff/logout", { method: "POST", headers: { authorization: `Bearer ${token}` }, credentials: "same-origin" }).catch(() => {});
  location.href = "/";
}
