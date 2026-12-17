"use client";
import { useState } from "react";
export default function OperatorForm() {
  const [st, setSt] = useState<"idle" | "sending" | "done" | "error">("idle"); const [msg, setMsg] = useState("");
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); setSt("sending"); setMsg("");
    const r = await fetch("/api/operators", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(Object.fromEntries(new FormData(e.currentTarget))) });
    const j = await r.json().catch(() => ({})); if (r.ok) setSt("done"); else { setSt("error"); setMsg(j.error || "Something went wrong. Please try again."); }
  }
  if (st === "done") return <p className="note" role="status">Thank you. We will review your details and write to you. We verify every operator before listing it.</p>;
  return (<form className="fm" onSubmit={submit}>
    <label>Company<input name="company" required maxLength={120} /></label>
    <div className="row"><label>Contact person<input name="contact" required maxLength={100} /></label><label>Email<input name="email" type="email" required maxLength={120} /></label></div>
    <div className="row"><label>Phone / WhatsApp<input name="phone" maxLength={30} /></label><label>Country<input name="country" maxLength={60} /></label></div>
    <label>Your fleet and where it is based<textarea name="fleet" rows={4} maxLength={800} /></label>
    <input name="website" tabIndex={-1} autoComplete="off" aria-hidden style={{ position: "absolute", left: "-9999px" }} />
    {msg && <p className="err" role="alert">{msg}</p>}<button className="btn" type="submit" disabled={st === "sending"}>{st === "sending" ? "Sending…" : "Send details"}</button></form>);
}
