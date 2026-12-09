import { ImageResponse } from 'next/og';
import { site } from '@/config/site';

export const alt = `${site.name}: ${site.tagline}`;
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: 72, color: 'white', background: 'linear-gradient(135deg, #1a1244 0%, #0e0b24 55%, #11324a 100%)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 18, fontSize: 34, fontWeight: 700 }}>
          <div style={{ width: 56, height: 56, borderRadius: 16, background: 'linear-gradient(135deg, #7a5cff, #4a2fe0)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4 }}><div style={{ width: 6, height: 16, background: '#fff', borderRadius: 3 }} /><div style={{ width: 6, height: 28, background: '#fff', borderRadius: 3 }} /><div style={{ width: 6, height: 22, background: '#fff', borderRadius: 3 }} /></div>
          {site.name}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
          <div style={{ fontSize: 84, fontWeight: 800, lineHeight: 1.02, letterSpacing: -3, maxWidth: 980 }}>Know what to make next, in any niche.</div>
          <div style={{ fontSize: 32, color: '#c9c4ee', maxWidth: 900 }}>Keywords, hashtags, posting times and trends. Free, with official YouTube data.</div>
        </div>
      </div>
    ),
    size,
  );
}
