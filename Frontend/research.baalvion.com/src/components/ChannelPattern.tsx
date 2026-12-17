'use client';

import { useState } from 'react';
import { patternLines, type ChannelPattern as Pattern } from '@/lib/timing';
import { useViewerClock } from '@/lib/useNow';

/** A button under a video that reads how that channel posts (when, how often, which formats and title styles do better). Public data only. */
export function ChannelPattern({ channelId, channel }: { channelId: string; channel: string }) {
  const clock = useViewerClock();
  const [state, setState] = useState<'idle' | 'busy' | 'error'>('idle');
  const [pattern, setPattern] = useState<Pattern | null>(null);
  const load = async () => {
    setState('busy');
    try {
      const res = await fetch(`/api/research/channel-patterns?${new URLSearchParams({ channel: channelId })}`);
      const body = await res.json();
      if (!body.success) throw new Error(body.error?.message ?? 'failed');
      setPattern(body.data); setState('idle');
    } catch { setState('error'); }
  };
  if (pattern && clock) {
    return (
      <div className="cp-box" role="region" aria-label={`How ${channel} posts`}>
        <b>How {pattern.channel || channel} posts</b>
        <ul>{patternLines(pattern, clock.tz, clock.now).map((l) => <li key={l}>{l}</li>)}</ul>
        <small>Read from this channel’s recent public uploads. A pattern, not a rule or a promise of views.</small>
      </div>
    );
  }
  return (
    <>
      <button type="button" className="btn btn-sm cp-btn" onClick={load} disabled={state === 'busy'}>{state === 'busy' ? 'Reading…' : "See this channel's pattern"}</button>
      {state === 'error' && <small role="alert" className="cp-err"> Could not read that channel just now.</small>}
    </>
  );
}
