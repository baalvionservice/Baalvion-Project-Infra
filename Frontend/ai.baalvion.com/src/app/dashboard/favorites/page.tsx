'use client';

import { useEffect, useState } from 'react';
import { HeartOff } from 'lucide-react';
import { api } from '@/lib/api/client';
import { ButtonLink, EmptyState, ErrorState, LoadingState, PageHeader, useToast } from '@/components/ui';
import { OutputGrid, type GridItem } from '@/components/dashboard/output-grid';

export default function FavoritesPage() {
  const toast = useToast();
  const [items, setItems] = useState<GridItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { api.get<GridItem[]>('/favorites').then((r) => (r.ok ? setItems(r.data) : setError(r.error.message))); }, []);
  const unfav = async (id: string) => {
    const r = await api.delete(`/favorites/${id}`);
    if (!r.ok) return toast('error', r.error.message);
    setItems((l) => l!.filter((x) => x.id !== id));
  };
  return (
    <>
      <PageHeader eyebrow="Favourites" title="Saved for later" />
      {error ? <ErrorState message={error} /> : !items ? <LoadingState rows={3} /> : items.length === 0 ? (
        <EmptyState title="No favourites yet" body="Tap the heart on any result to keep it here." action={<ButtonLink href="/dashboard/history" size="sm" variant="secondary">Browse history</ButtonLink>} />
      ) : <OutputGrid items={items} action={(it) => <button type="button" onClick={() => unfav(it.id)} className="focus-ring rounded-md p-1.5 text-muted hover:text-foreground" aria-label="Remove from favourites"><HeartOff className="h-4 w-4" /></button>} />}
    </>
  );
}
