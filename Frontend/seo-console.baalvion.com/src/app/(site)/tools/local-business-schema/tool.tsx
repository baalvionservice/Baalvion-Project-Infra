'use client';

import { useState } from 'react';
import { Button, Field, Notice, Panel } from '@/components/ui';
import { problems, snippet, TYPES, type Business } from '@/lib/localSchema';

const EMPTY: Business = { type: 'LocalBusiness', name: '', url: '', phone: '', image: '', street: '', city: '', region: '', postalCode: '', country: '', latitude: '', longitude: '', hours: '', profiles: '' };
const FIELDS: [keyof Business, string, string?][] = [
  ['name', 'Business name'], ['url', 'Website', 'https://…'], ['phone', 'Phone', 'With the country code'], ['image', 'Picture address', 'https://…'],
  ['street', 'Street'], ['city', 'City'], ['region', 'State or region'], ['postalCode', 'Postal code'], ['country', 'Country', 'Two letters, such as IN or US'],
  ['latitude', 'Latitude', 'Optional'], ['longitude', 'Longitude', 'Optional'],
];

export function SchemaTool() {
  const [b, setB] = useState(EMPTY);
  const [made, setMade] = useState<string | null>(null);
  const [wrong, setWrong] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);
  const set = (key: keyof Business) => (e: { target: { value: string } }) => { setB({ ...b, [key]: e.target.value }); setMade(null); setCopied(false); };

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const found = problems(b);
    setWrong(found);
    setMade(found.length ? null : snippet(b));
  }

  return (
    <div className="space-y-6">
      <form onSubmit={submit} className="panel grid gap-4 p-5 sm:grid-cols-2">
        <Field label="Kind of business"><select className="control" value={b.type} onChange={set('type')}>{TYPES.map((t) => <option key={t}>{t}</option>)}</select></Field>
        {FIELDS.map(([key, label, hint]) => <Field key={key} label={label} hint={hint}><input className="control" value={b[key]} onChange={set(key)} /></Field>)}
        <Field label="Opening hours" hint='One per line, such as "Mo-Fr 09:00-18:00"'><textarea className="control py-2" rows={3} value={b.hours} onChange={set('hours')} /></Field>
        <Field label="Profiles elsewhere" hint="One full address per line"><textarea className="control py-2" rows={3} value={b.profiles} onChange={set('profiles')} /></Field>
        <div className="sm:col-span-2"><Button type="submit" tone="primary">Make the code</Button></div>
      </form>
      {wrong.length > 0 && <Notice tone="error">{wrong.join(' ')}</Notice>}
      {made && (
        <Panel title="Paste this into your home or contact page">
          <div className="space-y-3 p-5">
            <textarea readOnly aria-label="Structured data code" className="control font-mono text-[12.5px]" rows={16} value={made} />
            <Button onClick={() => void navigator.clipboard.writeText(made).then(() => setCopied(true))}>{copied ? 'Copied' : 'Copy'}</Button>
            <p className="text-muted">Only put in what is true and visible on your website. Then test the page with Google’s Rich Results Test. Structured data does not guarantee any special result.</p>
          </div>
        </Panel>
      )}
    </div>
  );
}
