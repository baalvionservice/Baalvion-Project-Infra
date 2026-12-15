import { ImageResponse } from 'next/og';
import { site } from '@/config/site';

export const alt = `${site.name}: ${site.tagline}`;
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: 72, color: 'white', background: 'linear-gradient(135deg, #0e2a5c 0%, #0b1631 60%, #0f3b4a 100%)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 18, fontSize: 34, fontWeight: 700 }}>
          <svg width="56" height="56" viewBox="0 0 128 128"><rect width="128" height="128" rx="30" fill="#17409a" /><rect x="35" y="21" width="16" height="85" rx="8" fill="#fff" /><circle cx="75" cy="78" r="21" fill="none" stroke="#fff" strokeWidth="15" /><rect x="43" y="62" width="14" height="32" fill="#fff" /><circle cx="75" cy="78" r="13.5" fill="#d8404c" /></svg>
          {site.name}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
          <div style={{ fontSize: 84, fontWeight: 800, lineHeight: 1.02, letterSpacing: -3, maxWidth: 980 }}>Know what to make next, in any niche.</div>
          <div style={{ fontSize: 32, color: '#c4d3f2', maxWidth: 900 }}>Keywords, hashtags, posting times and trends. Free, with official YouTube data.</div>
        </div>
      </div>
    ),
    size,
  );
}
