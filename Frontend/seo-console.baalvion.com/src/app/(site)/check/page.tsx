import Link from 'next/link';
import { CheckForm } from '@/components/checkForm';
import { meta } from '@/lib/site';

export const metadata = meta('/check', 'Free website check', 'Check any web page for search problems, see whether search engines and AI search can read it, and get a list of fixes.');

const POINTS = [
  ['Problems in order', 'The page is checked for things that hold it back in search, worst first.'],
  ['How to fix each one', 'Plain instructions you can follow yourself or hand to whoever looks after the site.'],
  ['Search and AI access', 'See whether robots.txt lets in Google, Bing, ChatGPT search, Claude search and Perplexity.'],
  ['Proof it worked', 'Check the same page again after your changes and see what is now fixed.'],
] as const;

export default function CheckPage() {
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="text-[34px] leading-tight">Check any website. Get the fixes.</h1>
      <p className="mt-3 max-w-xl text-muted">Free, and no account needed. Enter a page address. <Link className="link" href="/how-we-score">See how we score</Link>.</p>
      <div className="panel mt-7 p-6"><CheckForm /></div>
      <dl className="mt-9 grid gap-6 sm:grid-cols-2">
        {POINTS.map(([title, text]) => (
          <div key={title}><dt className="font-semibold text-ink">{title}</dt><dd className="mt-1 text-muted">{text}</dd></div>
        ))}
      </dl>
      <p className="mt-10 border-t border-line pt-5 text-muted">Run an agency? This check can sit on your own website under your name, and send you the people who use it. <Link className="link" href="/leads">Sign in to set it up</Link>.</p>
    </div>
  );
}
