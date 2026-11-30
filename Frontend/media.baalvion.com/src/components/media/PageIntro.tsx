import { Breadcrumbs, type Crumb } from './Breadcrumbs';

export function PageIntro({ title, trail, children }: { title: string; trail?: Crumb[]; children: React.ReactNode }) {
  return (
    <>
      {trail && <Breadcrumbs trail={trail} />}
      <section className="container mx-auto px-4 pb-6 pt-12 text-center md:px-6 md:pt-16">
        <h1 className="text-4xl tracking-tight md:text-6xl">{title}</h1>
        <p className="mx-auto mt-5 max-w-2xl text-lg text-zinc-400">{children}</p>
      </section>
    </>
  );
}
