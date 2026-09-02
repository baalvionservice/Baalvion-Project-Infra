'use client';

import { useState, useEffect, use, useCallback } from 'react';
import Link from 'next/link';
import { useAuth } from '@/providers/AuthProvider';
import { authClient } from '@/lib/auth-client';
import { Card } from '@/components/ui/card';

/**
 * The claimed-business surface: view your listing, correct its details.
 *
 * Deliberately NOT a dashboard — no analytics, no billing, no messaging. The one job is
 * getting a business's own details right, and the form is organised around that: address
 * fields are grouped and led with, because an address is the field customers actually act on
 * and the one most often wrong in third-party data.
 *
 * The editable field list comes from the SERVER (`editableFields`), which is also what
 * enforces it. If the two ever disagree the server wins and the request is refused; this UI
 * only avoids rendering a control that would be rejected.
 */

const FIELD_LABELS: Record<string, string> = {
  name: 'Business name',
  legal_name: 'Registered name',
  description: 'Description',
  short_description: 'Short description',
  website: 'Website',
  email: 'Email',
  phone: 'Phone',
  address_line_1: 'Street address',
  address_line_2: 'Address line 2',
  postal_code: 'Postcode / ZIP',
};

const FIELD_HELP: Record<string, string> = {
  address_line_1: 'Street number and name, as it appears on your signage.',
  address_line_2: 'Unit, suite or floor. Leave blank if you do not have one.',
  postal_code: 'Used to place you correctly on category and city pages.',
  legal_name: 'Only if it differs from your trading name.',
  short_description: 'One line, shown on listing cards.',
  website: 'Include https://',
};

// Grouped so the address is a coherent block rather than three fields scattered among ten.
const SECTIONS: Array<{ title: string; blurb?: string; fields: string[] }> = [
  {
    title: 'Where you are',
    blurb: 'This is what customers use to find you, and what we show on city and category pages.',
    fields: ['address_line_1', 'address_line_2', 'postal_code'],
  },
  { title: 'How to reach you', fields: ['phone', 'email', 'website'] },
  { title: 'Your business', fields: ['name', 'legal_name', 'short_description', 'description'] },
];

const LONG_FIELDS = new Set(['description', 'short_description']);

/**
 * Suggested accents.
 *
 * A free colour picker mostly produces colours too light to read, and rejecting them after
 * the fact is a poor experience. These are the same contrast-checked shades the directory
 * uses for its own category accents, so anything picked here is guaranteed legible — while
 * the free input stays available for a brand that needs an exact value.
 */
const SUGGESTED_ACCENTS = [
  '#b91c1c', '#9a3412', '#92400e', '#065f46', '#0f766e',
  '#155e75', '#1d4ed8', '#3730a3', '#6d28d9', '#86198f', '#be185d', '#334155',
];

/** Client-side hints only. The server re-validates everything and is the authority. */
function validate(field: string, value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null; // empty means "revert to the source value", which is allowed
  if (field === 'website' && !/^https?:\/\/\S+\.\S+/.test(trimmed)) {
    return 'Enter a full web address, starting with https://';
  }
  if (field === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    return 'Enter a valid email address';
  }
  if (field === 'phone' && trimmed.replace(/\D/g, '').length < 6) {
    return 'Enter a full phone number, including the area code';
  }
  if (field === 'name' && trimmed.length < 2) return 'Enter your business name';

  if (field === 'owner_accent_color') {
    if (!/^#[0-9a-fA-F]{6}$/.test(trimmed)) return 'Use a 6-digit hex colour, e.g. #b91c1c';
    // The same WCAG relative-luminance test the server applies, run here so the common
    // mistake — picking something too pale — is caught before a round trip. The SERVER
    // remains the authority; this only saves the owner a failed save.
    const toLinear = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(trimmed.slice(i, i + 2), 16) / 255);
    const lum = 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
    const ratio = 1.05 / (lum + 0.05);
    if (ratio < 4.5) {
      return `Too light to read on the page (${ratio.toFixed(1)}:1, needs 4.5:1). Choose a darker shade.`;
    }
  }
  return null;
}

type LoadState = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready' };

export default function ManageBusinessPage({ params }: { params: Promise<{ businessId: string }> }) {
  const { businessId } = use(params);
  const { isAuthenticated, loading: authLoading } = useAuth();

  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [business, setBusiness] = useState<Record<string, unknown> | null>(null);
  const [editable, setEditable] = useState<string[]>([]);
  const [origins, setOrigins] = useState<Record<string, string>>({});
  const [values, setValues] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<string[] | null>(null);

  const load = useCallback(async () => {
    const token = authClient.getToken();
    if (!token) {
      setState({ status: 'error', message: 'Your session has expired. Please sign in again.' });
      return;
    }
    const response = await fetch(`/api/directory/owned/${businessId}`, {
      headers: { Authorization: `Bearer ${token}` },
    }).catch(() => null);
    const payload = await response?.json().catch(() => null);

    if (!response?.ok) {
      // A 403 here is the normal answer for "not your listing" — ownership is decided by the
      // server from an approved claim, never by this page.
      setState({ status: 'error', message: payload?.error?.message || 'You do not have access to this listing.' });
      return;
    }

    const loaded = payload.data.business as Record<string, unknown>;
    const fields: string[] = payload.data.editableFields ?? [];
    setBusiness(loaded);
    setEditable(fields);
    setOrigins(payload.data.fieldOrigins ?? {});
    setValues({
      ...Object.fromEntries(fields.map((f) => [f, (loaded[f] as string) ?? ''])),
      owner_accent_color: (loaded.accentColor as string) ?? '',
    });
    setState({ status: 'ready' });
  }, [businessId]);

  useEffect(() => {
    if (!authLoading && isAuthenticated) void load();
  }, [authLoading, isAuthenticated, load]);

  const setField = (field: string, value: string) => {
    setValues((v) => ({ ...v, [field]: value }));
    setErrors((e) => ({ ...e, [field]: validate(field, value) }));
  };

  async function save(event: React.FormEvent) {
    event.preventDefault();

    const nextErrors = Object.fromEntries(
      Object.entries(values).map(([field, value]) => [field, validate(field, value)]),
    );
    setErrors(nextErrors);
    if (Object.values(nextErrors).some(Boolean)) return;

    setSaving(true);
    setSaved(null);

    // Only fields the owner actually CHANGED are sent. Posting the whole form back would
    // rewrite untouched fields as owner overrides, permanently outranking the source values
    // for data the owner never asserted.
    const changed = Object.fromEntries(
      Object.entries(values).filter(([field, value]) => (business?.[field] ?? '') !== value),
    );

    if (Object.keys(changed).length === 0) {
      setSaving(false);
      setSaved([]);
      return;
    }

    const token = authClient.getToken();
    const response = await fetch(`/api/directory/owned/${businessId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(changed),
    }).catch(() => null);
    const payload = await response?.json().catch(() => null);
    setSaving(false);

    if (!response?.ok) {
      setState({ status: 'error', message: payload?.error?.message || 'Your changes could not be saved.' });
      return;
    }
    setBusiness(payload.data.business);
    setSaved(payload.data.changedFields ?? []);
    void load();
  }

  if (authLoading || state.status === 'loading') {
    return <main className="mx-auto max-w-3xl px-4 py-12"><p className="text-sm text-muted-foreground">Loading…</p></main>;
  }

  if (!isAuthenticated) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-12">
        <h1 className="text-2xl font-bold">Manage your listing</h1>
        <p className="mt-3 text-muted-foreground">
          Sign in with the account you used to claim this business.
        </p>
        <Link href="/auth/sign-in" className="mt-5 inline-flex rounded-md bg-foreground px-4 py-2 text-sm font-medium text-background">
          Sign in to continue
        </Link>
      </main>
    );
  }

  if (state.status === 'error') {
    return (
      <main className="mx-auto max-w-3xl px-4 py-12">
        <h1 className="text-2xl font-bold">Manage your listing</h1>
        <p role="alert" className="mt-4 rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
          {state.message}
        </p>
        <Link href="/directory" className="mt-5 inline-block text-sm hover:underline">Back to the directory</Link>
      </main>
    );
  }

  const missingAddress = !String(values.address_line_1 ?? '').trim();
  const sections = SECTIONS.map((s) => ({ ...s, fields: s.fields.filter((f) => editable.includes(f)) }))
    .filter((s) => s.fields.length > 0);

  return (
    <main className="mx-auto max-w-3xl px-4 py-12">
      <h1 className="text-2xl font-bold tracking-tight">{String(business?.name ?? 'Your listing')}</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Your changes take precedence over the data our sources supply. Clearing a field reverts
        it to whatever the source says.
      </p>

      {/* A nudge, not a nag: the address is the field customers act on, so its absence is
          worth pointing out once, at the top, rather than being silently missing. */}
      {missingAddress && (
        <p className="mt-4 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200">
          Your listing has no street address. Adding one helps customers find you and helps this
          page appear for local searches.
        </p>
      )}

      <form onSubmit={save} className="mt-8 space-y-8">
        {sections.map((section) => (
          <fieldset key={section.title}>
            <legend className="text-base font-semibold">{section.title}</legend>
            {section.blurb && <p className="mt-1 text-sm text-muted-foreground">{section.blurb}</p>}

            <div className="mt-4 space-y-4">
              {section.fields.map((field) => {
                const error = errors[field];
                const origin = origins[field];
                return (
                  <div key={field}>
                    <div className="mb-1.5 flex items-baseline justify-between gap-3">
                      <label htmlFor={`field-${field}`} className="block text-sm font-medium">
                        {FIELD_LABELS[field] ?? field}
                      </label>
                      {/* Says whether a value is theirs or came from a data source — without
                          naming the vendor, which is commercial information. */}
                      {origin === 'owner' && <span className="text-xs text-emerald-700">Set by you</span>}
                      {origin === 'source' && <span className="text-xs text-muted-foreground">From a data source</span>}
                    </div>

                    {LONG_FIELDS.has(field) ? (
                      <textarea
                        id={`field-${field}`}
                        value={values[field] ?? ''}
                        onChange={(e) => setField(field, e.target.value)}
                        rows={field === 'description' ? 6 : 2}
                        aria-invalid={Boolean(error)}
                        aria-describedby={error ? `${field}-error` : FIELD_HELP[field] ? `${field}-help` : undefined}
                        className="w-full rounded-md border bg-background p-3 text-sm"
                      />
                    ) : (
                      <input
                        id={`field-${field}`}
                        type={field === 'email' ? 'email' : field === 'website' ? 'url' : field === 'phone' ? 'tel' : 'text'}
                        value={values[field] ?? ''}
                        onChange={(e) => setField(field, e.target.value)}
                        autoComplete={
                          field === 'address_line_1' ? 'street-address'
                            : field === 'postal_code' ? 'postal-code'
                              : field === 'phone' ? 'tel'
                                : field === 'email' ? 'email' : 'off'
                        }
                        aria-invalid={Boolean(error)}
                        aria-describedby={error ? `${field}-error` : FIELD_HELP[field] ? `${field}-help` : undefined}
                        className={`w-full rounded-md border bg-background p-2.5 text-sm ${error ? 'border-red-500' : ''}`}
                      />
                    )}

                    {error ? (
                      <p id={`${field}-error`} role="alert" className="mt-1 text-xs text-red-600">{error}</p>
                    ) : FIELD_HELP[field] ? (
                      <p id={`${field}-help`} className="mt-1 text-xs text-muted-foreground">{FIELD_HELP[field]}</p>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </fieldset>
        ))}

        {/* Brand accent — the one piece of PRESENTATION an owner controls. Offered only
            here, on the claimed-listing screen, because it is earned: an unclaimed listing
            has nobody with the standing to choose it. */}
        <fieldset>
          <legend className="text-base font-semibold">Brand accent</legend>
          <p className="mt-1 text-sm text-muted-foreground">
            A single colour used on your listing&apos;s heading rule. Optional — leave it unset
            and your listing uses the standard colour for its category.
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            {SUGGESTED_ACCENTS.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => setField('owner_accent_color', hex)}
                aria-label={`Use ${hex}`}
                aria-pressed={(values.owner_accent_color ?? '').toLowerCase() === hex}
                className={`h-8 w-8 border-2 transition-transform hover:scale-110 ${
                  (values.owner_accent_color ?? '').toLowerCase() === hex
                    ? 'border-foreground'
                    : 'border-transparent'
                }`}
                style={{ backgroundColor: hex }}
              />
            ))}
            <button
              type="button"
              onClick={() => setField('owner_accent_color', '')}
              className="border border-border px-3 py-1.5 text-xs text-muted-foreground hover:border-foreground hover:text-foreground"
            >
              Use category colour
            </button>
          </div>

          <div className="mt-4 flex items-center gap-3">
            <input
              type="color"
              aria-label="Choose a custom accent colour"
              value={values.owner_accent_color || '#b91c1c'}
              onChange={(e) => setField('owner_accent_color', e.target.value)}
              className="h-9 w-14 cursor-pointer border border-border bg-background p-1"
            />
            <input
              type="text"
              value={values.owner_accent_color ?? ''}
              onChange={(e) => setField('owner_accent_color', e.target.value)}
              placeholder="#b91c1c"
              aria-label="Accent colour hex value"
              className="w-32 border border-border bg-background p-2 font-mono text-sm"
            />
            {values.owner_accent_color && (
              <span className="flex items-center gap-2 text-sm text-muted-foreground">
                Preview
                <span
                  aria-hidden
                  className="inline-block h-1 w-12"
                  style={{ backgroundColor: values.owner_accent_color }}
                />
              </span>
            )}
          </div>

          {errors.owner_accent_color && (
            <p role="alert" className="mt-2 text-xs text-red-600">{errors.owner_accent_color}</p>
          )}
          <p className="mt-2 text-xs text-muted-foreground">
            {/* Said up front, because the server WILL reject a colour that fails contrast and
                an unexplained rejection is the worst version of this interaction. */}
            Colours that are too light to read on the page are not accepted.
          </p>
        </fieldset>

        {saved && (
          <p role="status" className="rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-300">
            {saved.length === 0
              ? 'No changes to save.'
              : `Saved: ${saved.map((f) => FIELD_LABELS[f] ?? f).join(', ')}.`}
          </p>
        )}

        <div className="flex items-center gap-3 border-t pt-5">
          <button
            type="submit"
            disabled={saving}
            className="rounded-md bg-foreground px-4 py-2 text-sm font-medium text-background disabled:opacity-60"
          >
            {saving ? 'Saving…' : 'Save changes'}
          </button>
          <Link href="/directory" className="text-sm text-muted-foreground hover:underline">
            Back to the directory
          </Link>
        </div>
      </form>
    </main>
  );
}
