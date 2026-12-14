'use client';
import { useEffect, useRef, useState } from 'react';

// Versions are made with the service's own version maker (scripts/make-samples.mjs). The product, app and
// podcast are drawn demos; the presenter in the UGC set is AI-generated (fal.ai) and must stay labelled as such.
const SETS = [
  { id: 'ugc', label: 'UGC', name: 'a lipstick concept from Amarisé Maison Avenue', note: 'The presenter is AI-generated and the lipstick is a concept, not on sale.', says: 'She says: Meet the new lipstick concept from Amarisé Maison Avenue. Black case, gold band. Take a closer look.' },
  { id: 'product', label: 'Product', name: 'Lima, a demo drink we drew', note: 'Not a real brand.' },
  { id: 'app', label: 'App', name: 'Tickday, a demo app we drew', note: 'Not a real brand.' },
  { id: 'podcast', label: 'Podcast', name: 'Side Street Talks, a demo show we drew', note: 'Not a real brand.' },
];
// Where each version sits beside the original: negative is left, larger is further away.
const PLACES: [version: number, place: number][] = [[5, -3], [3, -2], [1, -1], [4, 1], [2, 2], [6, 3]];

export function Showcase() {
  const [at, setAt] = useState(0);
  const [auto, setAuto] = useState(true); // until the visitor picks a kind or turns the sound on
  const [seen, setSeen] = useState(false);
  const [moving, setMoving] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const active = SETS[at];

  // Clips load only once the section is near, and never for people who ask for less movement.
  useEffect(() => {
    setMoving(!window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    const watch = new IntersectionObserver(([entry]) => setSeen(entry.isIntersecting), { rootMargin: '200px' });
    watch.observe(box.current!);
    return () => watch.disconnect();
  }, []);
  const play = moving && seen;

  return (
    <div ref={box} className="show">
      <div className="seg" role="group" aria-label="Kind of video">
        {SETS.map((s, i) => (
          <button key={s.id} type="button" aria-pressed={i === at} onClick={() => { setAt(i); setAuto(false); }}>
            {s.label}
            {i === at && auto && play && <span className="timer" aria-hidden="true" onAnimationEnd={() => setAt((at + 1) % SETS.length)} />}
          </button>
        ))}
      </div>
      <div className="fan" key={active.id}>
        {PLACES.map(([version, place]) => (
          <figure key={place} className={`at${Math.abs(place)} ${place < 0 ? 'left' : 'right'}`} style={{ animationDelay: `${Math.abs(place) * 90}ms` }}>
            <video src={play ? `/samples/${active.id}/v${version}.mp4` : undefined} poster={`/samples/${active.id}/v${version}.webp`}
              autoPlay muted loop playsInline preload="none" aria-label={`Version ${version} of ${active.name}`} />
          </figure>
        ))}
        <figure className="source">
          <figcaption>Your video</figcaption>
          <video key={String(play)} src={play || active.says ? `/samples/${active.id}/source.mp4` : undefined} poster={`/samples/${active.id}/source.webp`}
            autoPlay={play} muted loop playsInline preload="none" controls={Boolean(active.says)}
            onVolumeChange={(e) => { if (!e.currentTarget.muted) setAuto(false); }}
            aria-label={`The original video: ${active.name}.${active.says ? ` ${active.says}` : ''}`} />
        </figure>
      </div>
      <p className="muted small">Made by our version maker from one video of <strong>{active.name}</strong>. {active.note}</p>
    </div>
  );
}
