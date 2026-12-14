"use client"

import React, { useEffect, useState } from "react"
import Image from "next/image"
import Link from "next/link"
import { ChevronLeft, X } from "lucide-react"

export const authLabel = "block text-sm font-medium text-gray-200"
export const authInput = "mt-1.5 w-full h-12 rounded-lg border border-white/15 bg-black/60 px-3.5 text-base text-white placeholder:text-gray-600 outline-none focus:border-red-500 focus:ring-1 focus:ring-red-500"
export const authButton = "w-full h-12 rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold flex items-center justify-center gap-2 disabled:opacity-50"

const SEEN_KEY = "hr_bounty_notice_seen"

// The hacker challenge, shown once per device as a notification instead of a block inside the page.
function BountyNotice() {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    try { setOpen(!localStorage.getItem(SEEN_KEY)) } catch { setOpen(true) }
  }, [])
  const close = () => {
    try { localStorage.setItem(SEEN_KEY, "1") } catch { /* private browsing */ }
    setOpen(false)
  }
  if (!open) return null
  return (
    <div role="status" className="fixed top-10 right-3 left-3 sm:left-auto sm:w-80 z-[1100] rounded-xl border border-red-600/50 bg-[#1a0b0e] p-4 shadow-2xl">
      <div className="flex items-start gap-3">
        <p className="text-sm leading-relaxed text-gray-200">
          <strong className="block text-red-400">Attention hackers</strong>
          Whoever can crack any password on this website and fix the bugs will be awarded <strong className="text-white">$500 in BTC</strong>. Take the challenge and enter.
        </p>
        <button type="button" onClick={close} aria-label="Close notification" className="shrink-0 rounded p-1 text-gray-400 hover:text-white">
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  )
}

export function AuthShell({ title, subtitle, children, footer }: { title: string; subtitle: string; children: React.ReactNode; footer: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-[#0B0C0F] text-white px-4 pt-14 pb-24">
      <BountyNotice />
      <Link href="/" className="inline-flex items-center gap-1.5 text-sm text-gray-400 hover:text-white">
        <ChevronLeft className="w-4 h-4" /> Back to Hell Road
      </Link>
      <div className="mx-auto mt-4 w-full max-w-md">
        <div className="flex flex-col items-center text-center">
          <Image src="/logo.jpg" alt="Hell Road" width={56} height={56} priority className="rounded-xl border border-white/10" />
          <h1 className="mt-4 text-2xl font-bold">{title}</h1>
          <p className="mt-1.5 text-sm text-gray-400">{subtitle}</p>
        </div>
        <div className="mt-6 rounded-2xl border border-white/10 bg-white/[0.03] p-5 sm:p-7">{children}</div>
        <p className="mt-5 text-center text-sm text-gray-400">{footer}</p>
      </div>
    </div>
  )
}
