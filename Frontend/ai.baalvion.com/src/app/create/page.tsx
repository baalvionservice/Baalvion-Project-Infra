import Link from 'next/link';
import { AudioLines, Box, Clapperboard, ImageIcon } from 'lucide-react';
import { Container, PageHeader } from '@/components/ui';
import { pageMeta } from '@/lib/seo';

export const metadata = pageMeta('Creative Studio', 'Generate images, video, audio and 3D from one workspace.', '/create');

const AREAS = [
  { href: '/create/image', icon: ImageIcon, title: 'Image', body: 'Text to image, image to image, inpainting, upscaling and background removal.' },
  { href: '/create/video', icon: Clapperboard, title: 'Video', body: 'Text to video and image to video, rendered in the background.' },
  { href: '/create/audio', icon: AudioLines, title: 'Audio', body: 'Voiceovers, transcription and sound effects.' },
  { href: '/create/3d', icon: Box, title: '3D', body: 'Turn a single image into a downloadable GLB mesh.' },
];

export default function StudioHub() {
  return (
    <Container className="py-16">
      <PageHeader eyebrow="Creative Studio" title="What are you making?" description="Pick a medium. You can move a result between them at any time, for example animating an image you just generated." />
      <Link href="/create/auto" className="mb-4 flex flex-col gap-1 border border-foreground bg-surface p-6 transition-colors hover:border-accent sm:flex-row sm:items-center sm:justify-between">
        <span><span className="heading block text-xl">Not sure which model? Choose for me</span><span className="mt-1.5 block text-sm text-muted">Set a task and a budget. Compare price and capability, and see why one model is recommended.</span></span>
        <span className="text-sm font-semibold text-accent">Auto · Best quality · Lowest cost</span>
      </Link>
      <div className="grid gap-4 sm:grid-cols-2">
        {AREAS.map((a) => (
          <Link key={a.href} href={a.href} className="card group flex gap-5 p-6 transition-colors hover:border-accent/50">
            <div className="grid h-12 w-12 shrink-0 place-items-center rounded-[3px] bg-accent-soft text-accent"><a.icon className="h-6 w-6" aria-hidden /></div>
            <div>
              <h2 className="heading text-xl">{a.title}</h2>
              <p className="mt-1.5 text-sm text-muted">{a.body}</p>
            </div>
          </Link>
        ))}
      </div>
    </Container>
  );
}
