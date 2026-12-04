import { cx } from '@baalvion/design';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import type { Stage } from '@/lib/types';
import { STAGE_LABEL } from '@/lib/text';

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { tone?: 'primary' | 'plain' | 'danger'; busy?: boolean };

export function Button({ tone = 'plain', busy, disabled, className, children, type = 'button', ...rest }: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      className={cx(
        'inline-flex min-h-10 items-center justify-center rounded-[3px] border px-4 font-medium transition-colors duration-bv-base disabled:cursor-not-allowed disabled:opacity-55',
        tone === 'primary' && 'border-teal bg-teal text-white hover:bg-navy hover:border-navy',
        tone === 'plain' && 'border-line bg-surface text-ink hover:border-ink',
        tone === 'danger' && 'border-danger/40 bg-surface text-danger hover:border-danger',
        className,
      )}
      {...rest}
    >
      {busy ? 'Working…' : children}
    </button>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[13px] font-medium text-ink">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[13px] text-muted">{hint}</span>}
    </label>
  );
}

export function Notice({ tone = 'info', children }: { tone?: 'info' | 'warn' | 'error'; children: ReactNode }) {
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cx(
        'border-l-[3px] bg-surface px-4 py-3',
        tone === 'info' && 'border-teal',
        tone === 'warn' && 'border-warn text-warn',
        tone === 'error' && 'border-danger text-danger',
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
        stage === 'do_not_contact' ? 'border-danger' : stage === 'consent_pending' ? 'border-warn' : stage === 'lost' ? 'border-line' : 'border-teal',
      )}
    >
      {STAGE_LABEL[stage]}
    </span>
  );
}

export function PageHeader({ title, note, actions }: { title: ReactNode; note?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-line pb-4">
      <div>
        <h1 className="text-[26px] font-semibold leading-tight tracking-[-0.01em]">{title}</h1>
        {note && <p className="mt-1 text-muted">{note}</p>}
      </div>
      {actions}
    </header>
  );
}

export function Panel({ title, children, className }: { title: string; children: ReactNode; className?: string }) {
  return (
    <section className={cx('panel', className)}>
      <h2 className="panel-title">{title}</h2>
      {children}
    </section>
  );
}
