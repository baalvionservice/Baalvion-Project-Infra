import Image from 'next/image';

/** A real screenshot of the product, in a browser frame. Pre-sized so the page does not jump. */
export function Frame({ src, alt, width, height, priority = false, address }: { src: string; alt: string; width: number; height: number; priority?: boolean; address?: string }) {
  return (
    <figure className="overflow-hidden rounded-xl border border-line bg-white shadow-[0_30px_80px_-30px_rgba(24,28,40,0.45)]">
      <div className="flex items-center gap-2 border-b border-line bg-[#f3f4f8] px-4 py-2.5" aria-hidden="true">
        <span className="h-2.5 w-2.5 rounded-full bg-[#ff5f57]" /><span className="h-2.5 w-2.5 rounded-full bg-[#febc2e]" /><span className="h-2.5 w-2.5 rounded-full bg-[#28c840]" />
        {address && <span className="ml-3 truncate rounded-md bg-white px-3 py-0.5 text-[11.5px] text-muted">{address}</span>}
      </div>
      <Image src={src} alt={alt} width={width} height={height} unoptimized priority={priority} sizes="(min-width: 1024px) 640px, 100vw" className="h-auto w-full" />
    </figure>
  );
}
