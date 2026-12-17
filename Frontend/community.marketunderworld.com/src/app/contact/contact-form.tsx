"use client"

import { useState } from "react"

const field = "mt-1 w-full rounded-lg border border-[#1F232B] bg-black/40 px-3 py-2 text-sm text-white outline-none focus:border-[#39FF14]/60"

export function ContactForm() {
  const [f, setF] = useState({ name: "", email: "", subject: "", message: "", website: "" })
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState("")
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF((p) => ({ ...p, [k]: e.target.value }))

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSending(true)
    setError("")
    try {
      const res = await fetch("/api/community-proxy/support/contact", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(f) })
      const body = await res.json().catch(() => null)
      if (!res.ok || !body?.success) throw new Error(body?.error?.message || "Your message was not sent. Please email support@baalvion.com.")
      setSent(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Your message was not sent. Please email support@baalvion.com.")
    } finally {
      setSending(false)
    }
  }

  if (sent) return <p role="status" className="rounded-lg border border-[#39FF14]/30 bg-[#39FF14]/5 p-4 text-sm text-white">Thank you. We have your message and will reply to {f.email}.</p>

  return (
    <form onSubmit={submit} className="space-y-4">
      <h2 className="text-sm font-bold uppercase tracking-[0.2em] text-white border-b border-[#1F232B] pb-2">Send us a message</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm text-[#9CA3AF]">Name<input className={field} value={f.name} onChange={set("name")} required minLength={2} maxLength={120} autoComplete="name" /></label>
        <label className="block text-sm text-[#9CA3AF]">Email<input type="email" className={field} value={f.email} onChange={set("email")} required maxLength={160} autoComplete="email" /></label>
      </div>
      <label className="block text-sm text-[#9CA3AF]">Subject<input className={field} value={f.subject} onChange={set("subject")} required minLength={5} maxLength={200} /></label>
      <label className="block text-sm text-[#9CA3AF]">Message<textarea className={field} rows={5} value={f.message} onChange={set("message")} required minLength={10} maxLength={3500} /></label>
      <input type="text" name="website" value={f.website} onChange={set("website")} tabIndex={-1} autoComplete="off" aria-hidden="true" className="absolute -left-[9999px] h-0 w-0" />
      {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
      <button type="submit" disabled={sending} className="h-11 rounded-lg bg-[#39FF14] px-6 text-sm font-bold text-black disabled:opacity-60">{sending ? "Sending…" : "Send message"}</button>
    </form>
  )
}
