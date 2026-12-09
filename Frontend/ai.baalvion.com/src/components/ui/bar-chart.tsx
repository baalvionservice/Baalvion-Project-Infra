import { cn } from './cn';

// Dependency-free bars: one per day, tallest bar = 100%. Each bar carries its value in a title
// and the whole chart has a text summary, so it is readable without a mouse or without sight.
export function BarChart({ data, label, format = (n) => n.toLocaleString('en-IN'), tone = 'accent', height = 120 }: {
  data: { day: string; value: number }[];
  label: string;
  format?: (n: number) => string;
  tone?: 'accent' | 'iris' | 'ok' | 'danger';
  height?: number;
}) {
  const max = Math.max(1, ...data.map((d) => d.value));
  const total = data.reduce((s, d) => s + d.value, 0);
  const fill = { accent: 'bg-accent', iris: 'bg-iris', ok: 'bg-ok', danger: 'bg-danger' }[tone];
  const day = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  return (
    <figure>
      <figcaption className="mb-3 flex items-baseline justify-between gap-3">
        <span className="text-sm font-medium">{label}</span>
        <span className="font-mono text-xs text-muted">{format(total)} over {data.length} days</span>
      </figcaption>
      <div className="flex items-end gap-[3px]" style={{ height }} role="img" aria-label={`${label}: ${format(total)} over ${data.length} days`}>
        {data.map((d) => (
          <div key={d.day} className="group relative flex h-full flex-1 items-end" title={`${day(d.day)}: ${format(d.value)}`}>
            <div className={cn('w-full min-h-[2px] transition-opacity group-hover:opacity-80', d.value ? fill : 'bg-line')} style={{ height: `${(d.value / max) * 100}%` }} />
          </div>
        ))}
      </div>
      {data.length > 1 && (
        <div className="mt-2 flex justify-between font-mono text-[0.65rem] text-muted">
          <span>{day(data[0]!.day)}</span><span>{day(data[data.length - 1]!.day)}</span>
        </div>
      )}
    </figure>
  );
}
