import Link from 'next/link';
import { categoryOf, type Service } from '@/lib/media/content';
import { CategoryArt } from './CategoryArt';

export function ServiceCard({ service }: { service: Service }) {
  const category = categoryOf(service.category);
  return (
    <article className="flex flex-col overflow-hidden rounded-3xl bg-white text-slate-900 transition-transform hover:-translate-y-1">
      <div className={`relative h-40 overflow-hidden bg-gradient-to-br ${category.gradient}`}>
        <span className="absolute left-4 top-4 z-10 rounded-full bg-black/60 px-3 py-1.5 text-xs font-semibold text-white">
          {service.category}
        </span>
        <CategoryArt art={category.art} className="absolute -bottom-8 right-2 h-44 w-44 -rotate-6" />
      </div>
      <div className="flex flex-1 flex-col p-6">
        <h3 className="text-xl">{service.name}</h3>
        <ul className="mt-3 flex flex-wrap gap-2">
          {service.benefits.map((benefit) => (
            <li key={benefit} className="rounded-full border border-slate-400 px-3 py-1 text-xs">↑ {benefit}</li>
          ))}
        </ul>
        <p className="mt-4 flex-1 text-sm leading-relaxed text-slate-600">{service.summary}</p>
        <p className="mt-4 text-sm text-slate-500">
          {service.audience === 'brands' ? 'For brands' : 'For creators'} · {service.available ? 'Available' : 'Coming soon'}
        </p>
        <Link href={`/contact?service=${service.slug}`} className="mt-4 rounded-xl bg-primary py-3.5 text-center text-sm font-bold uppercase tracking-wide text-white hover:brightness-110">
          {service.available ? 'Request' : 'Register interest'}
        </Link>
        <Link href={`/marketplace/${service.slug}`} className="mt-2 rounded-xl border border-slate-300 py-3 text-center text-sm font-bold uppercase tracking-wide hover:border-slate-900">
          Read more<span className="sr-only"> about {service.name}</span>
        </Link>
      </div>
    </article>
  );
}
