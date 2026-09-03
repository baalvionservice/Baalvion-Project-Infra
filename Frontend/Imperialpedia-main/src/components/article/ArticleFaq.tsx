import React from "react";

interface ArticleFaqProps {
  items: { question: string; answer: string }[];
}

/**
 * Renders the per-article FAQ that until now existed only in `customFields.faq`
 * and was emitted as FAQPage JSON-LD without ever appearing on the page —
 * structured data Google requires to be visible to readers. Answers render open
 * rather than behind an accordion so the text counts as on-page content.
 */
export const ArticleFaq = ({ items }: ArticleFaqProps) => {
  if (!items.length) return null;

  return (
    <section className="mt-14 pt-8 border-t border-gray-200 dark:border-gray-700">
      <h2 className="font-headline text-[22px] sm:text-[24px] font-bold tracking-tight text-gray-900 dark:text-white mb-6 scroll-mt-28">
        Frequently Asked Questions
      </h2>
      <dl className="space-y-7">
        {items.map((item) => (
          <div key={item.question}>
            <dt className="font-headline text-[19px] sm:text-[20px] font-bold tracking-tight text-gray-900 dark:text-white mb-2">
              {item.question}
            </dt>
            <dd className="text-[17px] sm:text-[17.5px] leading-[1.85] text-[#222222] dark:text-gray-200">
              {item.answer}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
};
