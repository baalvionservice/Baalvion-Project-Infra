"use client";
import { useEffect } from "react";

// Central sign-in (auth.baalvion.com) sends the browser back here as /auth/sso-callback?next=<url>#token=<jwt>.
// This site is on *.baalvion.com, so the shared session cookie already reaches it and the app signs in from that
// cookie through /auth-bff. The token in the hash is not stored anywhere: we only send the visitor on, which also
// drops the hash from the address bar and history.
export const dynamic = "force-dynamic";

function safeNext(next: string | null): string {
  if (!next) return "/dashboard";
  try {
    const u = new URL(next, window.location.origin);
    if (u.origin === window.location.origin) return u.pathname + u.search;
  } catch { /* invalid URL */ }
  return "/dashboard";
}

export default function SsoCallback() {
  useEffect(() => {
    window.location.replace(safeNext(new URLSearchParams(window.location.search).get("next")));
  }, []);
  return <main style={{ minHeight: "60vh", display: "grid", placeItems: "center", color: "#e8e6e1" }}>Signing you in…</main>;
}
