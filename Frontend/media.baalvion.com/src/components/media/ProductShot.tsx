import Image from 'next/image';
import campaigns from '@/assets/product/campaigns.webp';
import channels from '@/assets/product/channels.webp';
import earnings from '@/assets/product/earnings.webp';

const SHOTS = {
  earnings: { src: earnings, alt: 'Earnings screen listing each entry with gross, commission, net and paid status', caption: 'Creator dashboard: earnings' },
  campaigns: { src: campaigns, alt: 'Brand screen showing a campaign brief, the invited creator and deliverables', caption: 'Brand dashboard: campaigns' },
  channels: { src: channels, alt: 'Channels screen showing verified ownership and the agreed share', caption: 'Creator dashboard: channels' },
};

/** A screen from our own dashboards, always labelled as sample data. */
export function ProductShot({ name }: { name: keyof typeof SHOTS }) {
  const shot = SHOTS[name];
  return (
    <figure>
      <div className="border border-slate-200 bg-white p-3 shadow-[0_30px_70px_-35px_rgba(13,11,24,0.55)]">
        <Image src={shot.src} alt={shot.alt} sizes="(min-width: 1024px) 640px, 100vw" className="h-auto w-full" />
      </div>
      <figcaption className="mt-3 text-sm text-slate-500">{shot.caption}. Sample data.</figcaption>
    </figure>
  );
}
