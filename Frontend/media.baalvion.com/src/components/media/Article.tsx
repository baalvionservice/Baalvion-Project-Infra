import { Breadcrumbs, type Crumb } from './Breadcrumbs';

const withLinks = (text: string) =>
  text.split(/(https:\/\/[^\s,]+[^\s,.])/).map((part, i) =>
    i % 2 ? (
      <a key={i} href={part} target="_blank" rel="noopener noreferrer" className="break-all text-violet-700 underline">{part}</a>
    ) : (
      part
    ),
  );

export function Article({
  title,
  intro,
  trail,
  sections,
  children,
}: {
  title: string;
  intro: string;
  trail?: Crumb[];
  sections: [string, string[]][];
  children?: React.ReactNode;
}) {
  return (
    <main id="main-content" className="bg-white text-slate-900">
      <header className="bg-[#0d0b18] text-white">
        {trail && <Breadcrumbs trail={trail} />}
        <div className="mx-auto max-w-3xl px-5 py-14 md:py-20">
          <h1 className="text-4xl leading-[1.12] tracking-tight md:text-5xl">{title}</h1>
          <p className="mt-5 text-lg leading-relaxed text-white/70">{intro}</p>
        </div>
      </header>
      <article className="mx-auto max-w-3xl px-5 py-14">
        {sections.map(([heading, paragraphs]) => (
          <section key={heading} className="mb-10 border-t border-slate-900 pt-6">
            <h2 className="text-2xl">{heading}</h2>
            {paragraphs.map((text) => <p key={text} className="mt-3 leading-relaxed text-slate-700">{withLinks(text)}</p>)}
          </section>
        ))}
        {children}
      </article>
    </main>
  );
}
