import { notFound } from 'next/navigation';
import { CheckForm } from '@/components/checkForm';
import { publicData } from '@/lib/publicApi';

export const dynamic = 'force-dynamic';

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function EmbedPage({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  if (!ID.test(key)) notFound();
  const business = await publicData<{ name: string; color: string | null }>(`/widgets/${key}`);
  if (!business) notFound();
  return (
    <main className="mx-auto max-w-md p-4">
      <div className="panel space-y-4 p-5">
        <h1 className="text-[20px]">Free website check from {business.name}</h1>
        <CheckForm business={{ key, ...business }} label="Check my website" />
      </div>
    </main>
  );
}
