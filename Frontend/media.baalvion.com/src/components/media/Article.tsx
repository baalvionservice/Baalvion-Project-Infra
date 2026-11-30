import type { Crumb } from './Breadcrumbs';
import { PageIntro } from './PageIntro';

const withLinks = (text: string) =>
  text.split(/(https:\/\/[^\s,]+[^\s,.])/).map((part, i) =>
    i % 2 ? (
      <a key={i} href={part} target="_blank" rel="noopener noreferrer" className="break-all text-primary underline">{part}</a>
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
    <main id="main-content" className="bg-[#121214] pb-16 text-white">
      <PageIntro title={title} trail={trail}>{intro}</PageIntro>
      <article className="mx-auto mt-6 max-w-3xl rounded-3xl bg-white p-6 text-slate-900 md:p-10">
        {sections.map(([heading, paragraphs]) => (
          <section key={heading} className="mb-8">
            <h2 className="text-2xl">{heading}</h2>
            {paragraphs.map((text) => <p key={text} className="mt-3 leading-relaxed text-slate-700">{withLinks(text)}</p>)}
          </section>
        ))}
        {children}
      </article>
    </main>
  );
}
