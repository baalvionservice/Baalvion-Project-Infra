import { ImageResponse } from 'next/og';

export const alt = 'Baalvion AI — Your Imagination. Infinite Possibilities.';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function OgImage() {
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: 80, backgroundColor: '#0d0e12', backgroundImage: 'radial-gradient(circle at 20% 10%, #2b3a0e 0%, #0d0e12 55%)', color: '#f6f4ef' }}>
        <div style={{ fontSize: 28, letterSpacing: 6, textTransform: 'uppercase', color: '#b9f23a' }}>Baalvion AI</div>
        <div style={{ fontSize: 76, fontWeight: 700, lineHeight: 1.05, marginTop: 24 }}>Your Imagination.</div>
        <div style={{ fontSize: 76, fontWeight: 700, lineHeight: 1.05, color: '#b9f23a' }}>Infinite Possibilities.</div>
        <div style={{ fontSize: 30, marginTop: 32, color: '#a3a6b3' }}>Images · Video · Audio · 3D</div>
      </div>
    ),
    size,
  );
}
