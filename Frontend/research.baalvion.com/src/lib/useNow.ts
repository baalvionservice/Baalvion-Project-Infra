import { useEffect, useState } from 'react';
import { viewerZone } from './timing';

/** The visitor's own time zone and the current moment, known only after the page loads (the server cannot know them), so the first paint matches the server's. */
export function useViewerClock(): { tz: string; now: number } | null {
  const [clock, setClock] = useState<{ tz: string; now: number } | null>(null);
  useEffect(() => setClock({ tz: viewerZone(), now: Date.now() }), []);
  return clock;
}
