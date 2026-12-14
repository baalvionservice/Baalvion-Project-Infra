import { ImageResponse } from 'next/og';
import { SITE } from '@/lib/site';

export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';
export const alt = 'Control The Market. One platform. Every creator. Global reach.';

export default function Image() {
  return new ImageResponse(
    (
      <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', width: '100%', height: '100%', padding: 80, background: '#ffffff', color: '#0c110e' }}>
        <div style={{ fontSize: 84, fontWeight: 700 }}>{SITE.name}</div>
        <div style={{ fontSize: 40, color: '#087a3f', marginTop: 20 }}>{SITE.tagline}</div>
        <div style={{ fontSize: 28, color: '#525e58', marginTop: 40 }}>{SITE.poweredBy}</div>
      </div>
    ),
    size,
  );
}
