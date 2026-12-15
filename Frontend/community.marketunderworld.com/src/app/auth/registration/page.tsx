
"use client"

import React, { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { Eye, EyeOff, ArrowRight, Loader2 } from 'lucide-react'
import { AuthShell, authButton, authInput, authLabel } from '@/components/auth/auth-shell'
import { useToast } from '@/hooks/use-toast'
import { useAuth } from '@/context/auth-context'
import { ApiError } from '@baalvion/auth-sdk'
import { SIGNUP_PREFILL_KEY } from '@/components/clubs/booking-follow-up'

export default function Registration() {
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [agreedToTerms, setAgreedToTerms] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const { toast } = useToast()
  const { register } = useAuth()
  const router = useRouter()

  // Someone who just sent a guest list or VIP request arrives with their name and email filled in.
  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(SIGNUP_PREFILL_KEY) || 'null')
      if (saved && typeof saved === 'object') {
        if (typeof saved.name === 'string') setFullName((v) => v || saved.name.trim().slice(0, 120))
        if (typeof saved.email === 'string') setEmail((v) => v || saved.email.trim().slice(0, 320))
      }
    } catch {
      /* nothing saved */
    }
  }, [])

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsSubmitting(true)
    try {
      await register(email, password, fullName)
      toast({ title: "Access Authorized", description: "Your node is now live." })
      // Someone who came to sell a channel goes straight back to the seller page.
      const redirect = new URLSearchParams(window.location.search).get('redirect')
      router.push(redirect && redirect.startsWith('/channels/') ? redirect : '/onboarding')
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Could not create your account. Try again.";
      toast({ variant: 'destructive', title: "Registration Failed", description: message })
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <AuthShell title="Create your account" subtitle="One free account to buy, sell and join the community."
      footer={<>Already have an account? <Link href="/auth/signin" className="font-semibold text-red-400 hover:underline underline-offset-4">Sign in</Link></>}>
      <form onSubmit={handleRegister} className="space-y-5">
        <label htmlFor="fullName" className={authLabel}>Full name
          <input id="fullName" type="text" required autoComplete="name" value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Your name" className={authInput} />
        </label>
        <label htmlFor="email" className={authLabel}>Email
          <input id="email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" className={authInput} />
        </label>
        <div>
          <label htmlFor="password" className={authLabel}>Password</label>
            <div className="relative">
              <input id="password" type={showPassword ? "text" : "password"} required minLength={8} autoComplete="new-password" value={password}
                onChange={(e) => setPassword(e.target.value)} placeholder="At least 8 characters" className={`${authInput} pr-12`} />
              <button type="button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? "Hide password" : "Show password"} className="absolute right-1.5 top-1/2 mt-0.5 -translate-y-1/2 p-2 text-gray-400 hover:text-white">
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
        </div>
        <label className="flex items-start gap-3 cursor-pointer text-sm text-gray-300">
          <input type="checkbox" required checked={agreedToTerms} onChange={(e) => setAgreedToTerms(e.target.checked)} className="mt-0.5 accent-red-600 w-4 h-4" />
          <span>I agree to the <Link href="/terms" target="_blank" className="underline">Terms of use</Link> and <Link href="/privacy" target="_blank" className="underline">Privacy policy</Link>.</span>
        </label>
        <button type="submit" disabled={isSubmitting || !agreedToTerms} className={authButton}>
          {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4" />}
          {isSubmitting ? "Creating account..." : "Create account"}
        </button>
      </form>
    </AuthShell>
  )
}
