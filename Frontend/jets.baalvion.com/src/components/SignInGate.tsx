"use client";
import { signInUrl, type Sess } from "@/lib/session";
export default function SignInGate({ s, path, what }: { s: Sess; path: string; what: string }) {
  if (s.state === "loading") return <p className="muted">Checking your sign-in…</p>;
  return (<div className="card" style={{ maxWidth: 560 }}><h3>Sign in to {what}</h3>
    <p>Baalvion Jets uses your Baalvion account. After you sign in you come straight back here.</p>
    <p style={{ marginTop: 16 }}><a className="btn" href={signInUrl(path)}>Sign in</a></p></div>);
}
