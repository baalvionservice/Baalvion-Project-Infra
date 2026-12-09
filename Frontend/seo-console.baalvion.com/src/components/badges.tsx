import { cx } from '@baalvion/design';
import type { Severity } from '@/lib/types';

export const SEVERITIES: Severity[] = ['critical', 'high', 'medium', 'low'];

const TONE: Record<Severity, string> = {
  critical: 'border-danger bg-danger text-white',
  high: 'border-danger/40 text-danger',
  medium: 'border-gold/50 text-warn',
  low: 'border-line text-muted',
};

export function Tag({ severity, count }: { severity: Severity; count?: number }) {
  return (
    <span className={cx('inline-block whitespace-nowrap rounded border px-2 py-0.5 text-[12px] font-semibold capitalize', TONE[severity])}>
      {count === undefined ? severity : `${count} ${severity}`}
    </span>
  );
}
