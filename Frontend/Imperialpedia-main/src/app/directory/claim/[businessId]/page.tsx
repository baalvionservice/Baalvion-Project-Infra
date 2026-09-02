'use client';

import { useState, use } from 'react';
import Link from 'next/link';
import { useAuth } from '@/providers/AuthProvider';
import { authClient } from '@/lib/auth-client';
import { Card } from '@/components/ui/card';

/**
 * Claim submission.
 *
 * A client component because it is a personalised, authenticated action — and because it must
 * never be cached or prerendered. Nothing about a claim is shared between users.
 *
 * What this form deliberately does NOT do is decide anything. It collects an intent and a
 * verification method and posts them; the server refuses unauthenticated callers, refuses
 * competing claims, issues the challenge and keeps the claim pending until a reviewer acts.
 * Knowing the business's public details gets you exactly this form and no further.
 */

const METHODS = [
  {
    value: 'email_domain',
    label: 'Email at the business domain',
    help: 'We send a one-time code to an address at the website domain on this listing.',
  },
  {
    value: 'phone_code',
    label: 'Phone call or SMS',
    help: 'We send a one-time code to the phone number on this listing.',
  },
  {
    value: 'document_review',
    label: 'Business documents',
    help: 'A reviewer checks registration documents you supply. Slower, but works without a matching domain or number.',
  },
] as const;

/**
 * The visible stages. They exist as distinct states because the difference between them is
 * exactly what the claimant misreads if the UI blurs it: a delivered code is not a completed
 * verification, and a completed verification is not an approved claim.
 */
type ClaimState =
  | { status: 'idle' }
  | { status: 'submitting' }
  | { status: 'submitted'; needsCode: boolean; claimId: string }
  | { status: 'code-sent'; claimId: string; destination: string; channel: string }
  | { status: 'verifying'; claimId: string; destination: string; channel: string }
  | { status: 'verified' }
  | { status: 'error'; message: string };

export default function ClaimBusinessPage({
  params,
}: {
  params: Promise<{ businessId: string }>;
}) {
  const { businessId } = use(params);
  const { isAuthenticated, loading } = useAuth();
  const [method, setMethod] = useState<string>(METHODS[0].value);
  const [note, setNote] = useState('');
  const [state, setState] = useState<ClaimState>({ status: 'idle' });
  const [code, setCode] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  /** Sends (or resends) the verification code. The code never comes back to this page. */
  async function sendCode(claimId: string) {
    setNotice(null);
    const token = authClient.getToken();
    const response = await fetch(`/api/directory/claims/${claimId}/verification/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    }).catch(() => null);
    const payload = await response?.json().catch(() => null);

    if (!response?.ok) {
      // A rate limit or an unavailable provider is not a dead end — the claim is still
      // pending and the request can be retried.
      setNotice(payload?.error?.message || 'We could not send a code right now. Please try again shortly.');
      return;
    }
    setState({
      status: 'code-sent',
      claimId,
      destination: payload.data.delivery.destination,
      channel: payload.data.delivery.channel,
    });
  }

  async function submitCode(event: React.FormEvent) {
    event.preventDefault();
    if (state.status !== 'code-sent' && state.status !== 'verifying') return;
    const { claimId, destination, channel } = state;
    setState({ status: 'verifying', claimId, destination, channel });
    setNotice(null);

    const token = authClient.getToken();
    const response = await fetch(`/api/directory/claims/${claimId}/verification/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ code: code.trim() }),
    }).catch(() => null);
    const payload = await response?.json().catch(() => null);

    if (!response?.ok) {
      setState({ status: 'code-sent', claimId, destination, channel });
      setNotice(payload?.error?.message || 'That code is not correct.');
      return;
    }
    setState({ status: 'verified' });
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setState({ status: 'submitting' });

    const token = authClient.getToken();
    if (!token) {
      setState({ status: 'error', message: 'Your session has expired. Please sign in again.' });
      return;
    }

    const response = await fetch('/api/directory/claims', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ businessId, verificationMethod: method, note: note || undefined }),
    }).catch(() => null);

    const payload = await response?.json().catch(() => null);

    if (!response?.ok) {
      setState({
        status: 'error',
        message: payload?.error?.message || 'We could not submit your claim. Please try again.',
      });
      return;
    }

    const claimId = payload?.data?.claim?.id;
    const needsCode = Boolean(payload?.data?.verification?.required);
    setState({ status: 'submitted', needsCode, claimId });
    // Methods with a challenge continue immediately; document review has nothing to send.
    if (needsCode && claimId) await sendCode(claimId);
  }

  if (loading) {
    return <main className="mx-auto max-w-2xl px-4 py-12"><p className="text-sm text-muted-foreground">Loading…</p></main>;
  }

  if (!isAuthenticated) {
    return (
      <main className="mx-auto max-w-2xl px-4 py-12">
        <h1 className="text-2xl font-bold">Claim this listing</h1>
        <p className="mt-3 text-muted-foreground">
          You need an account to claim a business listing.
        </p>
        <Link
          href="/auth/sign-in"
          className="mt-5 inline-flex rounded-md bg-foreground px-4 py-2 text-sm font-medium text-background"
        >
          Sign in to continue
        </Link>
      </main>
    );
  }

  // Enter the code we sent.
  if (state.status === 'code-sent' || state.status === 'verifying') {
    return (
      <main className="mx-auto max-w-2xl px-4 py-12">
        <ClaimSteps current={2} />
        <h1 className="text-2xl font-bold tracking-tight">Enter your verification code</h1>
        <p className="mt-3 text-muted-foreground">
          We sent a code to <strong>{state.destination}</strong>. It expires shortly and can be
          used once.
        </p>

        <form onSubmit={submitCode} className="mt-6 space-y-4">
          <div>
            <label htmlFor="code" className="mb-1.5 block text-sm font-medium">
              Verification code
            </label>
            <input
              id="code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={12}
              className="w-44 rounded-md border bg-background p-2.5 text-lg tracking-[0.3em]"
            />
          </div>

          {notice && (
            <p role="alert" className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200">
              {notice}
            </p>
          )}

          <div className="flex items-center gap-3">
            <button
              type="submit"
              disabled={state.status === 'verifying' || code.trim().length === 0}
              className="rounded-md bg-foreground px-4 py-2 text-sm font-medium text-background disabled:opacity-60"
            >
              {state.status === 'verifying' ? 'Checking…' : 'Confirm code'}
            </button>
            <button
              type="button"
              onClick={() => sendCode(state.claimId)}
              className="text-sm text-muted-foreground hover:underline"
            >
              Send a new code
            </button>
          </div>
        </form>

        {/* Said before they finish, not after, so the outcome is never a surprise. */}
        <p className="mt-6 text-sm text-muted-foreground">
          Confirming this code verifies your contact details. A reviewer then checks your claim
          before it is approved.
        </p>
      </main>
    );
  }

  // Verification done — the claim is still pending.
  if (state.status === 'verified') {
    return (
      <main className="mx-auto max-w-2xl px-4 py-12">
        <ClaimSteps current={3} />
        <h1 className="text-2xl font-bold">Contact verification completed</h1>
        <Card className="mt-5 p-5">
          {/* Deliberate wording. NOT "your business is verified" — that would claim something
              nobody has checked yet, and the listing shows no badge until a reviewer approves. */}
          <p className="text-sm leading-relaxed text-muted-foreground">
            Your claim is awaiting review. We will let you know once a reviewer has looked at it.
          </p>
        </Card>
        <Link href="/directory" className="mt-5 inline-block text-sm hover:underline">
          Back to the directory
        </Link>
      </main>
    );
  }

  // Submitted with a method that has no code to send (document review).
  if (state.status === 'submitted') {
    return (
      <main className="mx-auto max-w-2xl px-4 py-12">
        <ClaimSteps current={3} />
        <h1 className="text-2xl font-bold">Claim submitted</h1>
        <Card className="mt-5 p-5">
          <p className="text-sm leading-relaxed text-muted-foreground">
            A reviewer will check your claim and get back to you.
          </p>
          {notice && <p className="mt-3 text-sm text-amber-700 dark:text-amber-400">{notice}</p>}
        </Card>
        <Link href="/directory" className="mt-5 inline-block text-sm hover:underline">
          Back to the directory
        </Link>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-2xl px-4 py-12">
      <ClaimSteps current={1} />
      <h1 className="text-2xl font-bold tracking-tight">Claim this listing</h1>
      <p className="mt-3 leading-relaxed text-muted-foreground">
        Claiming lets you keep this business&apos;s details accurate. We verify every claim
        before approving it, so choose the method you can complete.
      </p>

      <form onSubmit={submit} className="mt-8 space-y-6">
        <fieldset>
          <legend className="mb-3 text-sm font-semibold">How would you like to verify?</legend>
          <div className="space-y-3">
            {METHODS.map((option) => (
              <label
                key={option.value}
                className="flex cursor-pointer gap-3 rounded-md border p-4 hover:bg-muted/50 has-[:checked]:border-foreground"
              >
                <input
                  type="radio"
                  name="verificationMethod"
                  value={option.value}
                  checked={method === option.value}
                  onChange={(e) => setMethod(e.target.value)}
                  className="mt-1"
                />
                <span>
                  <span className="block text-sm font-medium">{option.label}</span>
                  <span className="mt-0.5 block text-sm text-muted-foreground">{option.help}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <div>
          <label htmlFor="claim-note" className="mb-1.5 block text-sm font-medium">
            Anything the reviewer should know? <span className="text-muted-foreground">(optional)</span>
          </label>
          <textarea
            id="claim-note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={4}
            maxLength={2000}
            className="w-full rounded-md border bg-background p-3 text-sm"
            placeholder="Your role at the business, or anything that helps us confirm ownership."
          />
        </div>

        {state.status === 'error' && (
          <p role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
            {state.message}
          </p>
        )}

        <button
          type="submit"
          disabled={state.status === 'submitting'}
          className="rounded-md bg-foreground px-4 py-2 text-sm font-medium text-background disabled:opacity-60"
        >
          {state.status === 'submitting' ? 'Submitting…' : 'Submit claim'}
        </button>
      </form>
    </main>
  );
}

/**
 * Where the claimant is in the flow.
 *
 * Approval is shown as its own final step, and never merged with verification, so the page
 * cannot imply that entering a code finished the process.
 */
const STEPS = ['Submit claim', 'Verify contact', 'Awaiting review', 'Approved'];

function ClaimSteps({ current }: { current: number }) {
  return (
    <ol className="mb-8 flex flex-wrap gap-x-2 gap-y-1 text-xs text-muted-foreground">
      {STEPS.map((label, i) => {
        const step = i + 1;
        const done = step < current;
        const active = step === current;
        return (
          <li key={label} className="flex items-center gap-2">
            <span
              className={
                active ? 'font-semibold text-foreground'
                  : done ? 'text-foreground' : 'text-muted-foreground'
              }
              aria-current={active ? 'step' : undefined}
            >
              {done ? '✓ ' : ''}{label}
            </span>
            {step < STEPS.length && <span aria-hidden>→</span>}
          </li>
        );
      })}
    </ol>
  );
}
