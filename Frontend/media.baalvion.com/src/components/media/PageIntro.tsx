export function PageIntro({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="container mx-auto px-4 pb-6 pt-16 text-center md:px-6 md:pt-24">
      <h1 className="text-4xl tracking-tight md:text-7xl">{title}</h1>
      <p className="mx-auto mt-5 max-w-2xl text-lg text-zinc-400">{children}</p>
    </section>
  );
}
