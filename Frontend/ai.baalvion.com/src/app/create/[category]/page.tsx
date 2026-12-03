import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { LoadingState } from '@/components/ui';
import { Workspace } from '@/components/studio/workspace';
import type { Category } from '@/lib/types';
import { pageMeta } from '@/lib/seo';

const CATS: Record<Category, string> = { image: 'Image studio', video: 'Video studio', audio: 'Audio studio', '3d': '3D studio' };

export const dynamicParams = false;
export const generateStaticParams = () => Object.keys(CATS).map((category) => ({ category }));

export async function generateMetadata({ params }: { params: Promise<{ category: string }> }) {
  const c = (await params).category as Category;
  return CATS[c] ? pageMeta(CATS[c], `Generate ${c === '3d' ? '3D models' : c} with Baalvion AI.`, `/create/${c}`) : {};
}

export default async function StudioPage({ params }: { params: Promise<{ category: string }> }) {
  const c = (await params).category as Category;
  if (!CATS[c]) notFound();
  return (
    <>
      <h1 className="sr-only">{CATS[c]}</h1>
      <Suspense fallback={<div className="p-8"><LoadingState rows={3} /></div>}>
        <Workspace category={c} />
      </Suspense>
    </>
  );
}
