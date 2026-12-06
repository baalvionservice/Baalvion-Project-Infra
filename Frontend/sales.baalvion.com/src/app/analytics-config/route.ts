import { NextResponse } from 'next/server';

// Read when asked, so one build runs anywhere and the id can be set without rebuilding.
export function GET() {
  const id = process.env.GA_MEASUREMENT_ID ?? '';
  return NextResponse.json({ id: /^G-[A-Z0-9]{6,14}$/.test(id) ? id : null }, { headers: { 'Cache-Control': 'public, max-age=300' } });
}

export const dynamic = 'force-dynamic';
