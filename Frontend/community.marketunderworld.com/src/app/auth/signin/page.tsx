
"use client"

import React, { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { Eye, EyeOff, Lock, Loader2 } from 'lucide-react'
import { AuthShell, authButton, authInput, authLabel } from '@/components/auth/auth-shell'
import { useToast } from '@/hooks/use-toast'
import { useAuth } from '@/context/auth-context'
import { isAdminIdentity } from '@/lib/auth/gateway-session'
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

function isOwnOAuthBridgePath(path: string): boolean {
  return path.startsWith('/api/oauth-bridge?') || path === '/api/oauth-bridge'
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
  const { login } = useAuth()
  const router = useRouter()

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsSubmitting(true)
    try {
      const identity = await login(email, password)
      toast({ title: "Access Granted", description: "Welcome back to the network." })

      // OAuth bounce-back — see the allowlist functions above for the two legitimate shapes.
      const redirect = new URLSearchParams(window.location.search).get('redirect')
      if (redirect && isOAuthServiceAuthorizeUrl(redirect)) {
        window.location.href = toBridgeUrl(redirect)
        return
      }
      if (redirect && isOwnOAuthBridgePath(redirect)) {
        window.location.href = redirect
        return
      }

      router.push(await pathAfterLogin(redirect, isAdminIdentity(identity)))
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Invalid credentials. Try again.";
      toast({ variant: 'destructive', title: "Authentication Failed", description: message })
    } finally {
      setIsSubmitting(false)
    }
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
