
"use client"

import React, { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { Eye, EyeOff, Lock, Loader2 } from 'lucide-react'
import { AuthShell, authButton, authInput, authLabel } from '@/components/auth/auth-shell'
import { useToast } from '@/hooks/use-toast'
import { useAuth } from '@/context/auth-context'
import { isAdminIdentity, type GatewayIdentity, type MfaSetup } from '@/lib/auth/gateway-session'
import { ApiError } from '@baalvion/auth-sdk'
import { pathAfterLogin } from '@/lib/setup'

// Allowlist for the post-login OAuth bounce-back. Two legitimate shapes reach here:
//  1. oauth-service's own /oauth/authorize (cross-origin, absolute) — its interactive-login
//     redirect lands here first since /oauth/authorize needs the hub session cookie, which
//     is scoped to baalvion.com and invisible on marketunderworld.com. We never navigate to
//     it directly; its params get decomposed and forwarded to our own /api/oauth-bridge,
//     which can read this site's httpOnly access_token cookie server-side and complete the
//     exchange itself.
//  2. our own /api/oauth-bridge (same-origin, relative) — the bridge's loop-back when it
//     found no cookie the first time (e.g. cookie expired mid-flow); just re-enter it as-is.
// Anything else is treated as an open-redirect attempt and ignored.
function isOAuthServiceAuthorizeUrl(url: string): boolean {
  try {
    const parsed = new URL(url)
    return (
      parsed.protocol === 'https:' &&
      parsed.pathname.endsWith('/oauth/authorize')
    )
  } catch {
    return false
  }
}

// Where the OAuth bounce-back goes, or null when the value is neither of the two allowed shapes.
function oauthBounceBackTarget(redirect: string): string | null {
  return isOAuthServiceAuthorizeUrl(redirect) ? toBridgeUrl(redirect) : ownOAuthBridgeTarget(redirect)
}

// The bridge address rebuilt from its parsed parts, or null when the value is anything else. Only this site's own
// /api/oauth-bridge qualifies, so the browser is never sent to a value taken straight from the address bar.
function ownOAuthBridgeTarget(path: string): string | null {
  try {
    const parsed = new URL(path, window.location.origin)
    if (parsed.origin !== window.location.origin || parsed.pathname !== '/api/oauth-bridge') return null
    return `/api/oauth-bridge${parsed.search}`
  } catch {
    return null
  }
}

const FORWARDED_OAUTH_PARAMS = ['client_id', 'redirect_uri', 'scope', 'state', 'code_challenge', 'code_challenge_method', 'nonce']

function toBridgeUrl(oauthAuthorizeUrl: string): string {
  const source = new URL(oauthAuthorizeUrl)
  const bridge = new URL('/api/oauth-bridge', window.location.origin)
  for (const key of FORWARDED_OAUTH_PARAMS) {
    const value = source.searchParams.get(key)
    if (value) bridge.searchParams.set(key, value)
  }
  return bridge.toString()
}

export default function SignIn() {
  const [showPassword, setShowPassword] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const { toast } = useToast()
  const { login, completeMfa, mfaEnrollStart, mfaEnroll } = useAuth()
  // 'password' first. Accounts with two-step sign-in then ask for a code ('code'), or for first-time set-up ('enroll').
  const [step, setStep] = useState<'password' | 'code' | 'enroll'>('password')
  const [challenge, setChallenge] = useState('')
  const [code, setCode] = useState('')
  const [setup, setSetup] = useState<MfaSetup | null>(null)
  const router = useRouter()

  // Where to go once a session exists.
  const finish = async (identity: GatewayIdentity | null) => {
    toast({ title: "Access Granted", description: "Welcome back to the network." })

    // OAuth bounce-back — see the allowlist functions above for the two legitimate shapes. The address bar only picks
    // where the browser goes; the usual landing page is worked out first either way.
    const redirect = new URLSearchParams(window.location.search).get('redirect')
    const landing = await pathAfterLogin(redirect, isAdminIdentity(identity))
    const bounceBack = redirect ? oauthBounceBackTarget(redirect) : null
    if (bounceBack) window.location.href = bounceBack
    else router.push(landing)
  }

  const fail = (err: unknown, fallback: string) => {
    const message = err instanceof ApiError ? err.message : fallback;
    toast({ variant: 'destructive', title: "Authentication Failed", description: message })
  }

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsSubmitting(true)
    try {
      const outcome = await login(email, password)
      if (outcome.kind === 'signedIn') { await finish(outcome.identity); return }
      setChallenge(outcome.challengeToken)
      setCode('')
      if (outcome.kind === 'enroll') { setSetup(await mfaEnrollStart(outcome.challengeToken)); setStep('enroll') } else setStep('code')
    } catch (err) {
      fail(err, "Invalid credentials. Try again.")
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleCode = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsSubmitting(true)
    try {
      await finish(step === 'enroll' ? await mfaEnroll(challenge, code.trim()) : await completeMfa(challenge, code.trim()))
    } catch (err) {
      fail(err, "That code was not accepted. Check the code and try again.")
    } finally {
      setIsSubmitting(false)
    }
  }

  const back = () => { setStep('password'); setChallenge(''); setCode(''); setSetup(null) }

  if (step !== 'password') {
    return (
      <AuthShell title={step === 'enroll' ? "Set up two-step sign-in" : "Enter your code"}
        subtitle={step === 'enroll' ? "This account needs an authenticator app before it can sign in." : "Open your authenticator app and enter the 6-digit code for this account."}
        footer={<button type="button" onClick={back} className="font-semibold text-red-400 hover:underline underline-offset-4">Use a different account</button>}>
        <form onSubmit={handleCode} className="space-y-5">
          {step === 'enroll' && setup && (
            <div className="space-y-4 text-sm text-gray-300">
              <ol className="list-decimal pl-5 space-y-1">
                <li>Install an authenticator app (Google Authenticator, Microsoft Authenticator or similar).</li>
                <li>Scan this code, or type the key in by hand.</li>
                <li>Save the recovery codes somewhere safe. Each works once if you lose the phone.</li>
                <li>Enter the 6-digit code the app shows.</li>
              </ol>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={setup.qrCodeUrl} alt="Authenticator QR code" className="mx-auto h-44 w-44 rounded-lg bg-white p-2" />
              <p>Key: <code className="break-all rounded bg-black/60 px-2 py-1 text-white">{setup.secret}</code></p>
              <div>
                <p className="mb-1 font-semibold text-white">Recovery codes</p>
                <ul className="grid grid-cols-2 gap-1 font-mono text-xs text-white">{setup.recoveryCodes.map((c) => <li key={c} className="rounded bg-black/60 px-2 py-1">{c}</li>)}</ul>
              </div>
            </div>
          )}
          <label htmlFor="code" className={authLabel}>6-digit code
            <input id="code" required autoFocus autoComplete="one-time-code" inputMode="numeric" value={code} onChange={(e) => setCode(e.target.value)} placeholder="123456" className={authInput} />
          </label>
          <button type="submit" disabled={isSubmitting || code.trim().length < 6} className={authButton}>
            {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
            {isSubmitting ? "Checking..." : step === 'enroll' ? "Turn on and sign in" : "Sign in"}
          </button>
        </form>
      </AuthShell>
    )
  }

  return (
    <AuthShell title="Sign in" subtitle="Welcome back to Hell Road."
      footer={<>New here? <Link href="/auth/registration" className="font-semibold text-red-400 hover:underline underline-offset-4">Create an account</Link></>}>
      <form onSubmit={handleLogin} className="space-y-5">
        <label htmlFor="email" className={authLabel}>Email
          <input id="email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" className={authInput} />
        </label>
        <div>
          <div className="flex items-center justify-between">
            <label htmlFor="password" className={authLabel}>Password</label>
            <Link href="/auth/forgot-password" className="text-sm text-red-400 hover:underline underline-offset-4">Forgot password?</Link>
          </div>
            <div className="relative">
              <input id="password" type={showPassword ? "text" : "password"} required autoComplete="current-password" value={password}
                onChange={(e) => setPassword(e.target.value)} placeholder="Your password" className={`${authInput} pr-12`} />
              <button type="button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? "Hide password" : "Show password"} className="absolute right-3.5 top-1/2 mt-0.5 -translate-y-1/2 text-gray-400 hover:text-white">
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
        </div>
        <button type="submit" disabled={isSubmitting} className={authButton}>
          {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
          {isSubmitting ? "Signing in..." : "Sign in"}
        </button>
      </form>
    </AuthShell>
  )
}
