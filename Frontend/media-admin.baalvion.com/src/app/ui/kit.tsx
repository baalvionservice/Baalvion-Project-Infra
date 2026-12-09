import type { ReactNode } from 'react';
import { Icon, type IconName } from './icons';

const GOOD = ['approved', 'verified', 'active', 'accepted', 'resolved', 'done', 'linked', 'paid', 'ok', 'on', 'configured', 'allowed', 'clean', 'linked'];
const WARN = ['new', 'applied', 'screening', 'onboarding', 'pending', 'submitted', 'open', 'waiting', 'prepared', 'invited', 'evidence_needed', 'under_review', 'declared', 'sent', 'not_scanned', 'terms_not_accepted', 'to_check'];
const BAD = ['rejected', 'refused', 'terminated', 'overdue', 'unreachable', 'blocked', 'infected'];

export const label = (value: string) => value.replaceAll('_', ' ');
/** A stored value as it reads in a menu or badge: "pre_production" becomes "Pre production". */
export const title = (value: string) => label(value).replace(/^./, (c) => c.toUpperCase());

export function Badge({ value }: { value: string }) {
  if (!value) return null;
  const tone = GOOD.includes(value) ? 'good' : WARN.includes(value) ? 'warn' : BAD.includes(value) ? 'bad' : '';
  return <span className={`badge ${tone}`}>{title(value)}</span>;
}

export function Avatar({ name }: { name: string }) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map((word) => word[0]?.toUpperCase() ?? '').join('');
  return <span className="avatar" aria-hidden="true">{initials || '?'}</span>;
}

export function PageHeader({ title, description, children }: { title: string; description?: ReactNode; children?: ReactNode }) {
  return (
    <header className="pageheader">
      <div>
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {children && <div className="actions">{children}</div>}
    </header>
  );
}

export function RefreshButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick}>
      <Icon name="refresh" /> Refresh
    </button>
  );
}

export function Alert({ tone = 'bad', children }: { tone?: 'bad' | 'warn'; children: ReactNode }) {
  return (
    <div role="alert" className={`alert ${tone}`}>
      <Icon name="alert" />
      <div>{children}</div>
    </div>
  );
}

export function Empty({ icon = 'inbox', title, children }: { icon?: IconName; title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <Icon name={icon} size={28} />
      <b>{title}</b>
      {children}
    </div>
  );
}

export function Loading({ rows = 4 }: { rows?: number }) {
  return (
    <div className="skeleton" role="status" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => <span key={i} />)}
    </div>
  );
}

export function SearchField({ value, onChange, placeholder }: { value: string; onChange: (value: string) => void; placeholder: string }) {
  return (
    <div className="searchfield">
      <Icon name="search" size={15} />
      <input type="search" aria-label={placeholder} placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

/** One-click status filter. An empty value means every status. */
export function Segmented({ value, options, onChange, all = true }: { value: string; options: readonly string[]; onChange: (value: string) => void; all?: boolean }) {
  return (
    <div className="segmented" role="group" aria-label="Show">
      {[...(all ? [''] : []), ...options].map((option) => (
        <button key={option} type="button" aria-pressed={value === option} onClick={() => onChange(option)}>
          {option ? label(option) : 'All'}
        </button>
      ))}
    </div>
  );
}
