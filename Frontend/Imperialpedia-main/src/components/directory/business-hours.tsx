import { Clock } from 'lucide-react';
import type { BusinessHours } from '@/lib/directory/types';

/**
 * Opening hours.
 *
 * The rule this component exists to enforce: a day we know nothing about is rendered as
 * "Not published", NEVER as "Closed". A visitor acts on opening hours — driving to a shop
 * because the page said it was open, or not going because it said closed — so an inferred
 * "Closed" is the most consequential thing a directory listing can get wrong.
 *
 * Rendered as a <table> because it is tabular data: seven rows, each a day and its hours.
 * Screen readers then announce the day alongside the hours instead of reading a flat list of
 * times with no headers.
 */
export function BusinessHoursTable({ hours }: { hours: BusinessHours }) {
  // The whole section disappears when nothing is known — no empty state, no placeholder that
  // looks like missing information.
  if (!hours?.hasHours) return null;

  return (
    <section className="mb-8" aria-labelledby="hours-heading">
      <h2 id="hours-heading" className="flex items-center gap-2 mb-4 border-t-2 border-foreground pt-3 font-ui text-xs font-bold uppercase tracking-[0.14em]">
        <Clock className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
        Opening hours
      </h2>

      <table className="w-full max-w-md text-sm">
        <caption className="sr-only">
          Opening hours by day of the week
          {hours.timezone ? `, in the ${hours.timezone} timezone` : ''}
        </caption>
        <tbody>
          {hours.week.map((day) => (
            <tr key={day.day} className="border-b last:border-0">
              <th scope="row" className="py-2 pr-4 text-left font-normal text-muted-foreground">
                {day.name}
              </th>
              <td className="py-2 text-right tabular-nums">
                {day.state === 'unknown' && (
                  <span className="text-muted-foreground/70">Not published</span>
                )}
                {day.state === 'closed' && <span>Closed</span>}
                {day.state === 'open_24h' && <span>Open 24 hours</span>}
                {day.state === 'open' &&
                  day.intervals.map((interval, i) => (
                    <span key={`${interval.opens}-${interval.closes}`} className="block">
                      <time>{interval.opens}</time> – <time>{interval.closes}</time>
                      {interval.overnight && (
                        <span className="ml-1 text-xs text-muted-foreground">(next day)</span>
                      )}
                      {i < day.intervals.length - 1 && <span className="sr-only">, and</span>}
                    </span>
                  ))}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {hours.timezone && (
        <p className="mt-2 text-xs text-muted-foreground">Times shown in {hours.timezone}.</p>
      )}
      {/* Said plainly, so a half-filled week is not mistaken for a business that shuts on the
          days we happen to have no data for. */}
      {!hours.isComplete && (
        <p className="mt-1 text-xs text-muted-foreground">
          Hours have not been published for every day.
        </p>
      )}

      {hours.special.length > 0 && (
        <div className="mt-4">
          <h3 className="mb-2 text-sm font-semibold">Upcoming exceptions</h3>
          <ul className="space-y-1 text-sm text-muted-foreground">
            {hours.special.map((entry, i) => (
              <li key={`${entry.from}-${entry.label ?? i}`}>
                <span className="font-medium text-foreground">{entry.label || entry.from}</span>
                {': '}
                {entry.state === 'closed' && 'Closed'}
                {entry.state === 'open_24h' && 'Open 24 hours'}
                {entry.state === 'open' &&
                  entry.intervals.map((iv) => `${iv.opens} – ${iv.closes}`).join(', ')}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
