import { ImageResponse } from 'next/og';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

export const runtime = 'nodejs';
export const alt = 'Baalvion Mining — quarry stone and crushed aggregate supply';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default async function OpengraphImage() {
  const logo = await readFile(path.join(process.cwd(), 'public/logo.png'));
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: 80, background: '#020617', color: '#FFFFFF' }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`data:image/png;base64,${logo.toString('base64')}`} width={140} height={140} alt="" />
        <div style={{ display: 'flex', fontSize: 78, fontWeight: 800, marginTop: 36 }}>Baalvion Mining</div>
        <div style={{ display: 'flex', fontSize: 36, color: '#F59E0B', marginTop: 12 }}>Quarry stone and crushed aggregates · Odisha, India</div>
      </div>
    ),
    size,
  );
}
