'use client';

import { useEffect, useRef, useState } from 'react';
import { IDLE_MS, WARN_MS, idleFor, markActive } from '@/lib/idle';

export function IdleGuard({ onIdle }: { onIdle: () => void }) {
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const expired = useRef(false);

  useEffect(() => {
    let marked = 0;
    const check = () => {
      if (expired.current) return true;
      if (idleFor() < IDLE_MS) return false;
      expired.current = true;
      onIdle();
      return true;
    };
    const used = () => {
      // After sleep, the first movement must not count as use of an expired session.
      if (check() || Date.now() - marked < 5000) return;
      marked = Date.now();
      markActive();
    };
    const events = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'scroll'];
    events.forEach((name) => window.addEventListener(name, used, { capture: true, passive: true }));
    const timer = window.setInterval(() => {
      if (check()) return;
      const left = IDLE_MS - idleFor();
      setSecondsLeft(left <= WARN_MS ? Math.ceil(left / 1000) : null);
    }, 1000);
    return () => {
      events.forEach((name) => window.removeEventListener(name, used, { capture: true }));
      window.clearInterval(timer);
    };
  }, [onIdle]);

  if (secondsLeft === null) return null;
  return (
    <div className="idlewarning" role="alert">
      <span>No activity. Signing out in {secondsLeft} seconds.</span>
      <button type="button" className="primary" onClick={() => { markActive(); setSecondsLeft(null); }}>Stay signed in</button>
    </div>
  );
}
