import { ImageResponse } from 'next/og';
import { PRODUCT } from '@/lib/text';

export const alt = `${PRODUCT}: an assistant for your business phone`;
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: 80, background: '#06130e', color: '#e8f5ee' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
          <div style={{ width: 64, height: 64, borderRadius: 12, background: '#3ddc97', color: '#04120b', fontSize: 40, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>B</div>
          <div style={{ fontSize: 36 }}>{PRODUCT}</div>
        </div>
        <div style={{ marginTop: 56, fontSize: 76, lineHeight: 1.08, display: 'flex' }}>An assistant for your business phone.</div>
        <div style={{ marginTop: 28, height: 6, width: 96, background: '#3ddc97' }} />
        <div style={{ marginTop: 28, fontSize: 30, color: '#a9c4b6', display: 'flex' }}>For clinics, hospitals and property developers.</div>
      </div>
    ),
    size,
  );
}
