/** Hand-checked latest readings and annual charts for countries listed in curated.json. */

export interface LatestReading {
  label: string;
  value: string;
  period: string;
  source: string;
  url: string;
}

export interface AnnualChart {
  title: string;
  unit: string;
  indicator: string;
  points: { year: string; value: number }[];
}

export interface CuratedCountry {
  checked: string;
  latest: LatestReading[];
  charts: AnnualChart[];
  chartsUpdated: string;
  exchanges?: string[];
  hideOverview?: boolean;
  /** When set, only these leaders are shown, in this order. The synced list can hold stale entries. */
  leaderSlugs?: string[];
  /** Drops the companies table ranked by headcount. */
  hideStaffTable?: boolean;
  officialLanguage?: string;
}

export function LatestReadings({ readings, checkedLabel }: { readings: LatestReading[]; checkedLabel: string }) {
  return (
    <section aria-labelledby="latest-readings" className="mt-8">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b-2 border-primary pb-2">
        <h2 id="latest-readings" className="text-xs font-bold uppercase tracking-widest text-foreground">
          Latest readings
        </h2>
        <p className="text-xs text-muted-foreground">Checked {checkedLabel}</p>
      </div>
      <dl className="grid grid-cols-2 lg:grid-cols-4">
        {readings.map((r) => (
          <div key={r.label} className="border-b border-border py-4 pr-4">
            <dt className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground">{r.label}</dt>
            <dd className="mt-1 text-3xl font-bold text-foreground">{r.value}</dd>
            <dd className="mt-1 text-xs leading-snug text-muted-foreground">{r.period}</dd>
            <dd className="mt-1 text-xs">
              <a href={r.url} className="text-muted-foreground underline" target="_blank" rel="noopener noreferrer">
                {r.source}
              </a>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

const WIDTH = 360;
const HEIGHT = 200;
const TOP = 22;
const BOTTOM = 24;
/** Extra room under a negative bar so its label clears the year labels. */
const BELOW_ZERO = 16;

/** A bar with its data end rounded and its baseline end square. */
function barPath(x: number, width: number, zero: number, end: number) {
  const radius = Math.min(4, Math.abs(zero - end), width / 2);
  const dir = end < zero ? 1 : -1;
  return `M${x},${zero} V${end + dir * radius} Q${x},${end} ${x + radius},${end} H${x + width - radius} Q${x + width},${end} ${x + width},${end + dir * radius} V${zero} Z`;
}

function BarChart({ chart }: { chart: AnnualChart }) {
  const values = chart.points.map((p) => p.value);
  const max = Math.max(0, ...values);
  const min = Math.min(0, ...values);
  const floor = HEIGHT - BOTTOM - (min < 0 ? BELOW_ZERO : 0);
  const y = (v: number) => TOP + ((max - v) / (max - min)) * (floor - TOP);
  const slot = WIDTH / chart.points.length;
  const bar = Math.min(18, slot - 8);
  const first = chart.points[0];
  const last = chart.points[chart.points.length - 1];
  // Label only the readings a reader looks for: first, latest, highest and lowest.
  const labelled = new Set([
    first.year,
    last.year,
    chart.points[values.indexOf(Math.max(...values))].year,
    chart.points[values.indexOf(Math.min(...values))].year,
  ]);

  return (
    <figure className="min-w-0">
      <figcaption className="text-sm font-bold text-foreground">
        {chart.title} <span className="font-normal text-muted-foreground">({chart.unit})</span>
      </figcaption>
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="mt-2 w-full"
        role="img"
        aria-label={`${chart.title}, ${first.year} to ${last.year}. Latest: ${last.value.toFixed(1)}%.`}
      >
        {chart.points.map((p, i) => {
          const x = i * slot + (slot - bar) / 2;
          return (
            <g key={p.year} className="[&:hover>path]:opacity-70">
              <title>{`${p.year}: ${p.value.toFixed(1)}%`}</title>
              {/* Full-height hit area so short bars are still easy to point at. */}
              <rect x={i * slot} y={0} width={slot} height={HEIGHT} fill="transparent" />
              <path d={barPath(x, bar, y(0), y(p.value))} className="fill-primary" />
              {labelled.has(p.year) && (
                <text
                  x={x + bar / 2}
                  y={p.value < 0 ? y(p.value) + 12 : y(p.value) - 5}
                  textAnchor="middle"
                  className="fill-foreground text-[11px] font-bold"
                >
                  {p.value.toFixed(1)}
                </text>
              )}
              <text x={x + bar / 2} y={HEIGHT - 5} textAnchor="middle" className="fill-muted-foreground text-[10px]">
                {`’${p.year.slice(2)}`}
              </text>
            </g>
          );
        })}
        <line x1={0} x2={WIDTH} y1={y(0)} y2={y(0)} className="stroke-border" strokeWidth={1} />
      </svg>
    </figure>
  );
}

export function AnnualCharts({ charts, updatedLabel }: { charts: AnnualChart[]; updatedLabel: string }) {
  // Series can end in different years, so rows are matched by year rather than by position.
  const years = [...new Set(charts.flatMap((c) => c.points.map((p) => p.year)))].sort();
  const valueFor = (chart: AnnualChart, year: string) => {
    const point = chart.points.find((p) => p.year === year);
    return point ? `${point.value.toFixed(1)}%` : "—";
  };

  return (
    <>
      <div className="grid gap-8 sm:grid-cols-2">
        {charts.map((chart) => (
          <BarChart key={chart.indicator} chart={chart} />
        ))}
      </div>
      <details className="mt-4 text-sm">
        <summary className="cursor-pointer font-medium text-foreground">Show the figures as a table</summary>
        <table className="mt-3 w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-[11px] uppercase tracking-wide text-muted-foreground">
              <th className="py-2">Year</th>
              {charts.map((c) => (
                <th key={c.indicator} className="py-2 text-right">{c.title}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {years.map((year) => (
              <tr key={year} className="border-b border-border/60">
                <td className="py-1.5 tabular-nums">{year}</td>
                {charts.map((c) => (
                  <td key={c.indicator} className="py-1.5 text-right tabular-nums">{valueFor(c, year)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
      <p className="mt-3 text-xs text-muted-foreground">
        Source: World Bank open data, series {charts.map((c) => c.indicator).join(" and ")}, updated {updatedLabel}.
        Years are as the World Bank labels them.
      </p>
    </>
  );
}
