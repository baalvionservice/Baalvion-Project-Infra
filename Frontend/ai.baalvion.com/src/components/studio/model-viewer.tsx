'use client';

import { createElement, useEffect, useState } from 'react';
import { Box } from 'lucide-react';

// Turns a GLB file you can drag to look around. The viewer is only loaded when a 3D result is on screen.
export function ModelViewer({ src, label = '3D result' }: { src: string; label?: string }) {
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    import('@google/model-viewer').then(() => alive && setReady(true), () => alive && setFailed(true));
    return () => { alive = false; };
  }, []);

  if (failed) return <div className="grid h-full place-items-center gap-2 text-sm text-muted"><Box className="h-10 w-10 text-accent" /><span>This browser cannot show 3D. Download the GLB file.</span></div>;
  if (!ready) return <div className="grid h-full place-items-center text-sm text-muted">Loading the 3D viewer…</div>;
  return createElement('model-viewer', {
    src, alt: label, 'camera-controls': true, 'touch-action': 'pan-y', 'shadow-intensity': '1', 'environment-image': 'neutral',
    style: { width: '100%', height: '100%', background: 'transparent' },
  });
}
