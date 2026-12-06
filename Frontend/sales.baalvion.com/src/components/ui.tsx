import { cx } from '@baalvion/design';
import Link from 'next/link';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import type { Stage } from '@/lib/types';
import { STAGE_LABEL } from '@/lib/text';

const BUTTON = 'inline-flex min-h-11 items-center justify-center rounded-md border px-5 text-[13.5px] font-semibold transition-colors duration-bv-base disabled:cursor-not-allowed disabled:opacity-55';
const TONE = {
  primary: 'border-accent bg-accent text-[#04120b] shadow-card hover:border-deep hover:bg-deep',
  plain: 'border-line bg-surface text-ink hover:border-gold',
  danger: 'border-danger/30 bg-surface text-danger hover:border-danger',
};

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { tone?: keyof typeof TONE; busy?: boolean };

export function Button({ tone = 'plain', busy, disabled, className, children, type = 'button', ...rest }: ButtonProps) {
  return (
    <button type={type} disabled={disabled || busy} aria-busy={busy || undefined} className={cx(BUTTON, TONE[tone], className)} {...rest}>
      {busy ? 'Working…' : children}
    </button>
  );
}

export function ButtonLink({ href, tone = 'primary', children }: { href: string; tone?: keyof typeof TONE; children: ReactNode }) {
  return <Link href={href} className={cx(BUTTON, TONE[tone])}>{children}</Link>;
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[13px] font-medium text-ink">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[12.5px] text-muted">{hint}</span>}
    </label>
  );
}

export function Notice({ tone = 'info', children }: { tone?: 'info' | 'warn' | 'error'; children: ReactNode }) {
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cx(
        'rounded-md border bg-surface px-4 py-3',
        tone === 'info' && 'border-accent/25 bg-soft',
        tone === 'warn' && 'border-warn/50 text-warn',
        tone === 'error' && 'border-danger/40 text-danger',
      )}
    >
      {children}
    </div>
  );
}

export function StageTag({ stage }: { stage: Stage }) {
  return (
    <span
      className={cx(
        'inline-block whitespace-nowrap border-l-[3px] pl-2 text-[13px] font-medium text-ink',
        stage === 'do_not_contact' ? 'border-danger' : stage === 'consent_pending' ? 'border-warn' : stage === 'lost' ? 'border-line' : 'border-accent',
      )}
    >
      {STAGE_LABEL[stage]}
    </span>
  );
}

export function PageHeader({ title, note, actions }: { title: ReactNode; note?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-[32px] leading-tight tracking-[-0.01em]">{title}</h1>
        <span aria-hidden="true" className="mt-3 block h-[2px] w-12 bg-gold" />
        {note && <p className="mt-3 max-w-2xl text-muted">{note}</p>}
      </div>
      {actions}
    </header>
  );
}

export function Panel({ title, note, children, className }: { title: string; note?: string; children: ReactNode; className?: string }) {
  return (
    <section className={cx('panel', className)}>
      <h2 className="panel-title">
        {title}
        {note && <span className="block font-sans text-[12.5px] font-normal text-muted">{note}</span>}
      </h2>
      {children}
    </section>
  );
}

export function Figures({ items }: { items: { label: string; value: ReactNode; note?: ReactNode }[] }) {
  return (
    <dl className="panel grid grid-cols-2 gap-px bg-line xl:grid-cols-4">
      {items.map((f) => (
        <div key={f.label} className="bg-surface px-4 py-4 sm:px-5 sm:py-5">
          <dt className="text-[12.5px] font-medium text-muted">{f.label}</dt>
          <dd className="mt-1 font-display text-[30px] leading-tight text-ink">{f.value}</dd>
          {f.note && <dd className="mt-1 text-[12.5px] text-muted">{f.note}</dd>}
        </div>
      ))}
    </dl>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="px-5 py-6 text-muted">{children}</p>;
}
