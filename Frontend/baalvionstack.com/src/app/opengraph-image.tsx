import { ImageResponse } from 'next/og';

export const alt = 'Baalvion Stack — every product Baalvion builds and operates';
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
          background: '#161616',
          color: '#ffffff',
        }}
      >
        <div style={{ fontSize: 84 }}>Baalvion Stack</div>
        <div style={{ marginTop: 24, fontSize: 34, color: '#c6c6c6' }}>
          Every product we build, and what it does.
        </div>
      </div>
    ),
    size,
  );
}
