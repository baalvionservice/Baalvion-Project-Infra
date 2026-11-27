'use client';

import { useState, type FormEvent } from 'react';
import { confirmMfa, enableMfa, openDocument, type Enrolment, type Row } from '@/lib/api';
import { Records } from './Records';
import { Alert, Badge, PageHeader } from './ui/kit';

const codeInput = <input name="code" inputMode="numeric" pattern="\d{6}" maxLength={6} required autoComplete="one-time-code" />;

export function AuthenticatorSetup({ enrolment }: { enrolment: Enrolment }) {
  return (
    <>
      <p>Scan this with an authenticator app, then enter the six-digit code.</p>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={enrolment.qrCodeUrl} alt="Two-factor QR code" width={200} height={200} />
      <p className="muted">Or type this key: <b>{enrolment.secret}</b></p>
      {enrolment.recoveryCodes?.length > 0 && (
        <details>
          <summary>Recovery codes: save them now, they are shown once</summary>
          <p className="message">{enrolment.recoveryCodes.join('\n')}</p>
        </details>
      )}
      <label>Six-digit code{codeInput}</label>
    </>
  );
}

export function Security() {
  const [enrolment, setEnrolment] = useState<Enrolment | null>(null);
  const [message, setMessage] = useState('');

  const fail = (err: unknown) => setMessage(err instanceof Error ? err.message : 'Something went wrong');

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      await confirmMfa(String(new FormData(event.currentTarget).get('code')));
      setEnrolment(null);
      setMessage('Two-factor sign-in is on. You will be asked for a code next time.');
    } catch (err) {
      fail(err);
    }
  }

  return (
    <>
      <PageHeader title="My security" description="Everyone with admin access should use two-factor sign-in." />
      {enrolment ? (
        <form onSubmit={onSubmit} className="card" style={{ maxWidth: '28rem' }}>
          <AuthenticatorSetup enrolment={enrolment} />
          <button className="primary">Turn on</button>
        </form>
      ) : (
        <button className="primary" onClick={() => enableMfa().then((e) => { setEnrolment(e); setMessage(''); }, fail)}>
          Set up two-factor sign-in
        </button>
      )}
      <p role="status">{message}</p>
    </>
  );
}

export function Documents() {
  const [error, setError] = useState('');
  const open = (row: Row) => openDocument(row.id, row.filename).then(() => setError(''), (err) => setError(err.message));
  return (
    <>
      {error && <Alert>{error}</Alert>}
      <Records
        title="Documents"
        description="Private documents. Every opening is recorded. Open files marked “not scanned” with care."
        path="documents"
        columns={[
          ['From', (r) => r.owner],
          ['Type', (r) => r.kind],
          ['File', (r) => <button className="link" onClick={() => open(r)}>{r.filename}</button>],
          ['Size', (r) => `${Math.ceil(r.size / 1024)} KB`],
          ['Virus scan', (r) => <Badge value={r.scan} />],
        ]}
      />
    </>
  );
}
