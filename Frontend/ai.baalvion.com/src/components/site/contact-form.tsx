'use client';

import { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { Button, ErrorState, Field, Input, Select, Textarea } from '@/components/ui';
import { bff } from '@/lib/auth/session';

// Sent through the platform's contact intake (auth-gateway -> auth-service mail), which routes
// `technical` to the integration support inbox and everything else to onboarding.
export function ContactForm({ defaultTopic = 'support' }: { defaultTopic?: 'support' | 'sales' | 'billing' | 'other' }) {
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const topic = String(f.get('topic'));
    setState('sending');
    setError(null);
    const r = await bff('/auth/contact-inquiry', {
      name: String(f.get('name')),
      email: String(f.get('email')),
      institution: `Baalvion AI — ${String(f.get('company') || 'individual')} (${topic})`,
      subject: topic === 'support' ? 'technical' : 'other',
      message: String(f.get('message')),
    });
    if (!r.ok) {
      setError(r.message ?? 'Your message could not be sent. Please try again.');
      setState('idle');
      return;
    }
    setState('sent');
  }

  if (state === 'sent') {
    return (
      <div className="card flex items-start gap-3 p-6">
        <CheckCircle2 className="h-5 w-5 text-ok" aria-hidden />
        <div><p className="font-medium">Message sent.</p><p className="mt-1 text-sm text-muted">We will reply to the email address you gave us.</p></div>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="card space-y-4 p-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Your name" htmlFor="c-name"><Input id="c-name" name="name" required maxLength={200} autoComplete="name" /></Field>
        <Field label="Email" htmlFor="c-email"><Input id="c-email" name="email" type="email" required maxLength={255} autoComplete="email" /></Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Company (optional)" htmlFor="c-company"><Input id="c-company" name="company" maxLength={120} autoComplete="organization" /></Field>
        <Field label="Topic" htmlFor="c-topic">
          <Select id="c-topic" name="topic" defaultValue={defaultTopic}>
            <option value="support">Product support</option>
            <option value="sales">Enterprise and sales</option>
            <option value="billing">Billing</option>
            <option value="other">Something else</option>
          </Select>
        </Field>
      </div>
      <Field label="Message" htmlFor="c-message"><Textarea id="c-message" name="message" required maxLength={4000} rows={6} /></Field>
      {error && <ErrorState title="Not sent" message={error} />}
      <Button type="submit" loading={state === 'sending'}>Send message</Button>
    </form>
  );
}
