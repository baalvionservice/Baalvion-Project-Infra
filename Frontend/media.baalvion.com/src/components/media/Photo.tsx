import Image from 'next/image';
import type { Picture } from '@/lib/media/photos';

/** Fills the box given by `className`; `sizes` tells the browser how wide that box is. */
export function Photo({ picture, className = '', sizes = '100vw', priority = false }: {
  picture: Picture;
  className?: string;
  sizes?: string;
  priority?: boolean;
}) {
  return (
    <div className={`relative overflow-hidden rounded-3xl bg-white/5 ${className}`}>
      <Image src={picture.src} alt={picture.alt} fill sizes={sizes} priority={priority} placeholder="blur" className="object-cover" />
    </div>
  );
}
