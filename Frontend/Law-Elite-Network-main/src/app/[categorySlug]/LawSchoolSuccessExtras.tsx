import React from 'react';
import Link from 'next/link';
import { StudyHourPlanner } from './StudyHourPlanner';

/**
 * law-school-success-only content: real, hand-curated groupings of this
 * category's actual 10 articles (verified live via their own titles before
 * writing this, not guessed from slugs) into three topic clusters, plus a
 * "start here" roadmap for incoming 1Ls and the study-hour calculator. Not a
 * generic per-category feature -- gated by slug in page.tsx -- because no
 * other current category has enough real articles to cluster meaningfully.
 */

const BASE = '/law-school-success';

const CLUSTERS = [
  {
    title: '1L Survival & Mindset',
    blurb: 'Start here in your first weeks -- what the semester actually looks like and how to handle being called on before you feel ready.',
    articles: [
      { href: `${BASE}/1l-survival-guide-month-by-month-timeline`, title: '1L Survival Guide: A Month-by-Month First Year Timeline' },
      { href: `${BASE}/cold-calling-in-law-school-what-to-say-when-not-ready`, title: "Cold Calling in Law School: What to Say When You're Not Ready" },
    ],
  },
  {
    title: 'Case Reading & Class Prep',
    blurb: 'The daily work of law school -- reading assigned cases efficiently, briefing them, and finding real research tools instead of guessing.',
    articles: [
      { href: `${BASE}/how-to-read-a-law-school-casebook`, title: 'How to Read a Law School Casebook (Without Drowning)' },
      { href: `${BASE}/how-to-brief-a-case-annotated-examples`, title: 'How to Brief a Case: Annotated Examples Across 4 Subjects' },
      { href: `${BASE}/legal-research-for-beginners-free-tools`, title: 'Legal Research for Beginners: Free Tools That Actually Work' },
      { href: `${BASE}/common-law-vs-civil-law`, title: 'Common Law vs. Civil Law: What Actually Separates the Two Systems' },
    ],
  },
  {
    title: 'Outlining & Exam Execution',
    blurb: 'Turning a semester of case reading into an exam answer -- outlining templates, the CREAC/IRAC writing framework, and how much study time actually correlates with results.',
    articles: [
      { href: `${BASE}/how-to-outline-for-law-school-exams`, title: 'How to Outline for Law School Exams: A Working Template' },
      { href: `${BASE}/legal-writing-basics-before-and-after-creac-examples`, title: 'Legal Writing Basics: Before-and-After CREAC Examples' },
      { href: `${BASE}/how-to-think-like-a-lawyer-worked-example`, title: 'How to Think Like a Lawyer: A Worked Example of Legal Reasoning' },
      { href: `${BASE}/how-many-hours-should-you-study-in-law-school`, title: 'How Many Hours Should You Actually Study in Law School?' },
    ],
  },
];

const START_HERE = [
  { href: `${BASE}/1l-survival-guide-month-by-month-timeline`, title: '1L Survival Guide: A Month-by-Month First Year Timeline' },
  { href: `${BASE}/how-to-read-a-law-school-casebook`, title: 'How to Read a Law School Casebook (Without Drowning)' },
  { href: `${BASE}/how-to-brief-a-case-annotated-examples`, title: 'How to Brief a Case: Annotated Examples Across 4 Subjects' },
];

export function LawSchoolStartHere() {
  return (
    <div className="bg-slate-900 text-white p-6 md:p-8 rounded-sm">
      <p className="text-[11px] font-black uppercase tracking-widest text-[#E13131] mb-2">New to 1L?</p>
      <h2 className="font-headline text-xl md:text-2xl font-extrabold mb-4">Start with these 3 guides in your first week</h2>
      <ol className="space-y-2.5">
        {START_HERE.map((a, i) => (
          <li key={a.href}>
            <Link href={a.href} className="flex items-baseline gap-3 hover:text-[#E13131] transition-colors">
              <span className="text-[#E13131] font-black">{i + 1}.</span>
              <span className="font-semibold">{a.title}</span>
            </Link>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function LawSchoolTopicClusters() {
  return (
    <div className="space-y-10">
      {CLUSTERS.map((cluster) => (
        <div key={cluster.title}>
          <h2 className="font-serif text-2xl font-black text-slate-900 uppercase tracking-tight border-b-4 border-[#E13131] pb-2 mb-2">
            {cluster.title}
          </h2>
          <p className="text-sm text-slate-600 mb-4 max-w-2xl">{cluster.blurb}</p>
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2">
            {cluster.articles.map((a) => (
              <li key={a.href}>
                <Link href={a.href} className="text-[15px] font-semibold text-blue-700 hover:text-blue-900 hover:underline">
                  {a.title}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}

      <div className="bg-slate-50 border border-slate-200 rounded-sm p-6">
        <h2 className="font-serif text-lg font-black text-slate-900 uppercase tracking-tight mb-1">Downloadable Templates</h2>
        <p className="text-sm text-slate-600 mb-4">Plain-text templates, ready to copy into your own notes app or Google Doc.</p>
        <div className="flex flex-wrap gap-3">
          <a
            href="/templates/case-brief-template.txt"
            download
            className="inline-block text-[13px] font-bold text-blue-700 hover:text-blue-900 border border-blue-200 hover:border-blue-400 rounded-sm px-4 py-2 transition-colors"
          >
            ↓ Case Brief Template (.txt)
          </a>
          <a
            href="/templates/exam-outline-structure.txt"
            download
            className="inline-block text-[13px] font-bold text-blue-700 hover:text-blue-900 border border-blue-200 hover:border-blue-400 rounded-sm px-4 py-2 transition-colors"
          >
            ↓ Exam Outline Structure (.txt)
          </a>
        </div>
      </div>
    </div>
  );
}

export { StudyHourPlanner };
