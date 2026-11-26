import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import type { Category } from '@/lib/media/content';
import { CategoryArt } from './CategoryArt';

export function CategoryTile({ category }: { category: Category }) {
  return (
    <Link
      href={`/marketplace?category=${encodeURIComponent(category.name)}`}
      className={`group relative flex min-h-[22rem] flex-col overflow-hidden rounded-3xl bg-gradient-to-br p-7 text-white ${category.gradient}`}
    >
      <h3 className="relative z-10 text-3xl leading-tight">{category.name}</h3>
      <p className="relative z-10 mt-3 max-w-[16rem] text-sm text-white/90">{category.pitch}</p>
      <CategoryArt art={category.art} className="absolute -bottom-4 left-4 h-52 w-52 transition-transform duration-300 group-hover:-rotate-6 group-hover:scale-110" />
      <span className="absolute bottom-5 right-5 grid h-11 w-11 place-items-center rounded-full bg-black/70" aria-hidden="true">
        <ArrowUpRight className="h-5 w-5" />
      </span>
    </Link>
  );
}
