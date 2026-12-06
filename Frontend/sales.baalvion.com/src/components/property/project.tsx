'use client';

import { cx } from '@baalvion/design';
import { useState } from 'react';
import { Button, Empty, Field, Notice } from '@/components/ui';
import { api } from '@/lib/api';
import { CONFIGURATION_LABEL, floorOf, price, sizeOf, UNIT_STATUS_LABEL, type Home, type PropertyProject } from '@/lib/property';
import { useAction } from '@/lib/useLoad';
import { useWorkspace } from '@/lib/workspace';
import { HomeForm } from './homeForm';
import { PriceList } from './priceList';

const DETAILS = [
  { name: 'city', label: 'City', max: 80 },
  { name: 'locality', label: 'Area or locality', max: 120 },
  { name: 'registrationNumber', label: 'Regulator registration number', max: 80 },
  { name: 'possessionNote', label: 'Possession, as you promise it', max: 200 },
] as const;

function Details({ project, onSaved, onClose }: { project: PropertyProject; onSaved: () => Promise<void>; onClose: () => void }) {
  const { base } = useWorkspace();
  const { busy, error, run } = useAction();

  function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const body = Object.fromEntries([...DETAILS.map((d) => d.name), 'description'].map((name) => [name, String(form.get(name) ?? '').trim()]));
    void run(async () => {
      await api(`${base}/property/projects/${project.id}`, { method: 'PUT', body });
      await onSaved();
      onClose();
    });
  }

  return (
    <form onSubmit={save} aria-label={`Details of ${project.name}`} className="grid gap-3 bg-ground/60 p-4 sm:grid-cols-2">
      {DETAILS.map((d) => <Field key={d.name} label={d.label}><input name={d.name} maxLength={d.max} defaultValue={project[d.name]} className="control" /></Field>)}
      <div className="sm:col-span-2"><Field label="About the project"><textarea name="description" maxLength={1000} rows={3} defaultValue={project.description} className="control py-2" /></Field></div>
      {error && <div className="sm:col-span-2"><Notice tone="error">{error}</Notice></div>}
      <div className="flex gap-2 sm:col-span-2">
        <Button type="submit" tone="primary" busy={busy}>Save details</Button>
        <Button onClick={onClose}>Close</Button>
      </div>
    </form>
  );
}

function HomeRow({ home, onChanged, onEdit }: { home: Home; onChanged: () => Promise<void>; onEdit: () => void }) {
  const { base, canManage } = useWorkspace();
  const { busy, error, run } = useAction();
  const post = (url: string, body: unknown) => void run(async () => {
    await api(url, { method: 'POST', body });
    await onChanged();
  });
  const free = home.status === 'available';
  const about = [CONFIGURATION_LABEL[home.configuration], sizeOf(home.areaSqft), floorOf(home.floor)].filter(Boolean).join(' · ');

  return (
    <li className="px-5 py-3.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1 basis-56">
          <p><span className="name mr-3">{home.code}</span><span className="text-[13px]">{about}</span></p>
          <p className="font-medium text-ink">{price(home.currency, home.price)}</p>
          {home.note && <p className="break-words text-[12.5px] text-muted">{home.note}</p>}
        </div>
        <p className="text-[13px] sm:w-44 sm:text-right">
          <span className="block font-medium text-ink">{UNIT_STATUS_LABEL[home.status]}</span>
          {free && <span className={cx(home.approvedAt ? 'text-accent' : 'text-warn')}>{home.approvedAt ? 'Assistant may quote it' : 'Waiting for approval'}</span>}
        </p>
        {canManage && !home.inDeal && (
          <div className="flex flex-wrap gap-2">
            {free && <Button busy={busy} tone={home.approvedAt ? 'plain' : 'primary'} onClick={() => post(`${base}/property/homes/approval`, { unitIds: [home.id], approved: !home.approvedAt })}>{home.approvedAt ? 'Stop quoting' : 'Approve'}</Button>}
            <Button onClick={onEdit}>Change</Button>
            {free && <Button busy={busy} onClick={() => post(`${base}/property/homes/${home.id}/status`, { status: 'withdrawn' })}>Take off sale</Button>}
            {free && <Button busy={busy} onClick={() => post(`${base}/property/homes/${home.id}/status`, { status: 'sold' })}>Sold elsewhere</Button>}
            {!free && <Button busy={busy} onClick={() => post(`${base}/property/homes/${home.id}/status`, { status: 'available' })}>Put back on sale</Button>}
          </div>
        )}
      </div>
      {error && <div className="mt-2"><Notice tone="error">{error}</Notice></div>}
    </li>
  );
}

type Open = 'details' | 'add' | 'file' | { edit: string } | null;

export function ProjectHomes({ project, homes, onChanged }: { project: PropertyProject; homes: Home[]; onChanged: () => Promise<void> }) {
  const { base, canManage } = useWorkspace();
  const { busy, error, run } = useAction();
  const [open, setOpen] = useState<Open>(null);
  const [checking, setChecking] = useState(false);
  const close = () => setOpen(null);
  const waiting = homes.filter((h) => h.status === 'available' && !h.approvedAt);
  const place = [project.locality, project.city].filter(Boolean).join(', ');

  const approveAll = () => void run(async () => {
    await api(`${base}/property/homes/approval`, { method: 'POST', body: { unitIds: waiting.map((h) => h.id), approved: true } });
    setChecking(false);
    await onChanged();
  });

  return (
    <section aria-label={project.name} className="panel">
      <div className="border-b border-line px-5 py-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="break-words text-[20px]">{project.name}</h2>
            <p className="text-[13px] text-muted">
              {place || 'Place not written yet'}
              {project.registrationNumber && ` · Registration ${project.registrationNumber}`}
              {project.possessionNote && ` · ${project.possessionNote}`}
            </p>
            <p className="mt-1 text-[13px]">{project.homes} homes · {project.available} free, {project.quotable} of them approved · {project.taken} held or booked · {project.sold} sold</p>
          </div>
          {canManage && (
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => setOpen('details')}>Project details</Button>
              <Button onClick={() => setOpen('add')}>Add a home</Button>
              <Button onClick={() => setOpen('file')}>Upload price list</Button>
            </div>
          )}
        </div>
      </div>
      {open === 'details' && <Details project={project} onSaved={onChanged} onClose={close} />}
      {open === 'add' && <HomeForm projectId={project.id} onSaved={onChanged} onClose={close} />}
      {open === 'file' && <PriceList projectId={project.id} onSaved={onChanged} onClose={close} />}
      {canManage && waiting.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 border-b border-line bg-soft px-5 py-3">
          <p className="min-w-0 flex-1 basis-64">{waiting.length} free {waiting.length === 1 ? 'home is' : 'homes are'} not approved, so the assistant will not mention {waiting.length === 1 ? 'it' : 'them'}.</p>
          {!checking && <Button onClick={() => setChecking(true)}>Approve all shown</Button>}
          {checking && (
            <>
              <Button tone="primary" busy={busy} onClick={approveAll}>I have checked these prices</Button>
              <Button onClick={() => setChecking(false)}>Not yet</Button>
            </>
          )}
          {error && <div className="w-full"><Notice tone="error">{error}</Notice></div>}
        </div>
      )}
      {homes.length === 0 ? <Empty>{project.homes ? 'No home here matches what you are showing.' : 'No homes written down yet.'}</Empty> : (
        <ul className="divide-y divide-line">
          {homes.map((home) => (typeof open === 'object' && open?.edit === home.id
            ? <li key={home.id}><HomeForm projectId={project.id} home={home} onSaved={onChanged} onClose={close} /></li>
            : <HomeRow key={home.id} home={home} onChanged={onChanged} onEdit={() => setOpen({ edit: home.id })} />))}
        </ul>
      )}
    </section>
  );
}
