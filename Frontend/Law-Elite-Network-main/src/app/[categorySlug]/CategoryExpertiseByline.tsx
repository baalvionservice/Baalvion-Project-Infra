import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { ACTIVE_LAW_AUTHORS } from '@/data/authors';
import { resolvePersonImage } from '@/lib/article-art';

/**
 * E-E-A-T signal for a category hub: shows the real contributor whose
 * `expertise` covers this practice area directly and visibly -- a photo,
 * name, title and full bio on the page itself, not tucked behind a hover
 * card the way an article byline is. The point is to put a real, named
 * authority in front of every reader, not to disclaim the content. Renders
 * nothing when no active author's `expertise` lists this category name,
 * rather than guessing.
 */
export function CategoryExpertiseByline({ categoryName }: { categoryName: string }) {
  const author = ACTIVE_LAW_AUTHORS.find((a) => a.expertise.includes(categoryName));
  if (!author) return null;

  return (
    <div className="max-w-3xl -mt-4 mb-8 flex gap-4 sm:gap-5 items-start bg-slate-50 border border-slate-200 rounded-sm p-5">
      <div className="relative w-16 h-16 sm:w-20 sm:h-20 shrink-0 rounded-lg overflow-hidden bg-slate-100">
        <Image
          src={resolvePersonImage({ avatarUrl: author.avatarUrl, name: author.name, avatarSeed: author.avatarSeed })}
          alt={author.name}
          fill
          className="object-cover grayscale"
        />
      </div>
      <div className="min-w-0 space-y-1.5">
        <Link href={`/author/${author.slug}`} className="font-headline text-lg font-extrabold text-slate-900 hover:text-elite-600 transition-colors">
          {author.name}
        </Link>
        <p className="text-[12px] font-bold uppercase tracking-wider text-slate-500">{author.title}</p>
        <p className="text-[13.5px] leading-relaxed text-slate-600">{author.bio}</p>
      </div>
    </div>
  );
}
