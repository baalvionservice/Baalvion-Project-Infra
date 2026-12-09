import { ImageResponse } from 'next/og';
import { SITE } from '@/lib/site';

// Platform artwork only: nothing member-written ever appears in a link preview.
export const alt = SITE.name;
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          padding: 96,
          background: '#12181d',
          color: '#fbfaf7',
        }}
      >
        <div style={{ fontSize: 84 }}>{SITE.name}</div>
        <div style={{ marginTop: 24, fontSize: 34 }}>{SITE.tagline}</div>
      </div>
    ),
    size,
  );
}
