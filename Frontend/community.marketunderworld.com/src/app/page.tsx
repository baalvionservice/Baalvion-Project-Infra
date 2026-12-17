"use client"

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { ArrowRight, Check, MessageSquare, Music, ShoppingBag, Store } from 'lucide-react';
import { Navbar } from '@/components/layout/navbar';
import { Footer } from '@/components/layout/footer';
import { CommunityJoinSection } from '@/components/layout/community-join';

/** The four reasons someone comes here, each with what they get and what it costs. */
const PATHS = [
  {
    id: 'go-out', icon: Music, choice: 'Go out', hint: 'Guest lists and tables',
    title: 'If you want to go out',
    lead: 'Clubs, pubs and bars in India and Dubai.',
    gets: [
      { text: 'Search venues by country, city and area', cost: 'Free' },
      { text: 'Ask for a free guest list spot or a VIP table', cost: 'Free' },
      { text: 'See club nights and events by date', cost: 'Free' },
    ],
    cta: 'Find a club', href: '/clubs',
  },
  {
    id: 'buy', icon: ShoppingBag, choice: 'Buy', hint: 'Products and channels',
    title: 'If you want to buy',
    lead: 'A marketplace for members, and social media channels offered by creators.',
    gets: [
      { text: 'Look through the marketplace and channel listings', cost: 'Free' },
      { text: 'Ask to buy a YouTube channel or social account', cost: 'Free account' },
      { text: 'Buy from sellers in the marketplace', cost: 'Membership' },
    ],
    cta: 'See what is on sale', href: '/marketplace',
  },
  {
    id: 'sell', icon: Store, choice: 'Sell or earn', hint: 'Channels, products, events, classes',
    title: 'If you want to sell or earn',
    lead: 'Offer your channel, products, events or lessons. Our team approves sellers first.',
    gets: [
      { text: 'List your channel at no charge', cost: 'Free account' },
      { text: 'Post your club event or apply to teach', cost: 'Free account' },
      { text: 'Sell physical products', cost: 'One-time fee per category' },
    ],
    cta: 'Start selling', href: '/sell',
  },
  {
    id: 'meet', icon: MessageSquare, choice: 'Meet and talk', hint: 'Forum, jobs and dating',
    title: 'If you want to meet people',
    lead: 'A forum, local casting calls and jobs, and dating for verified adults.',
    gets: [
      { text: 'Read the forum and local listings', cost: 'Free' },
      { text: 'Dating: message only when you both like each other', cost: 'Free account' },
      { text: 'Apply to casting calls and jobs', cost: 'Free account' },
      { text: 'Post in the forum', cost: 'Membership' },
    ],
    cta: 'Open the forum', href: '/forum',
  },
];

const PLANS = [
  { name: 'Just looking', price: 'Free', note: 'No account needed', items: ['Browse clubs, channels and the marketplace', 'Ask for a guest list spot or VIP table', 'Read the forum'], cta: 'Browse clubs', href: '/clubs' },
  { name: 'Member', price: 'Free', note: 'With an account', items: ['Everything above', 'List your channel, post events, apply to teach', 'Apply to casting calls and jobs', 'Ask to buy a channel', 'Private profile and dating'], cta: 'Create free account', href: '/auth/registration' },
  { name: 'Membership', price: '$100 to $3,000', note: 'Paid once. Four levels: $100, $250, $1,000 and $3,000', items: ['Everything above', 'Buy from marketplace sellers', 'Post in the forum and community chat'], cta: 'See membership levels', href: '/access' },
];

interface PublicStats {
  clubs: number;
  cities: number;
  openListings: number;
  upcomingEvents: number;
  // Head counts; null (or missing, on an older API) means the figure could not be read, so it is left out.
  members?: number | null;
  sellers?: number | null;
  paidMembers?: number | null;
  staff?: number | null;
}

// Real counts from the community API; shown only once loaded, never as placeholders.
function usePublicStats(): PublicStats | null {
  const [stats, setStats] = useState<PublicStats | null>(null);
  useEffect(() => {
    let alive = true;
    fetch('/api/community-proxy/nightlife/stats')
      .then((r) => (r.ok ? r.json() : null))
      .then((body) => { if (alive && body?.success) setStats(body.data); })
      .catch(() => {});
    return () => { alive = false; };
  }, []);
  return stats;
}

/** Shown once to each new visitor: the site is for adults. */
function AgeGate({ onEnter }: { onEnter: () => void }) {
  const [agreed, setAgreed] = useState(false);
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="age-title" className="fixed inset-0 z-[1200] flex items-start sm:items-center justify-center overflow-y-auto bg-black/90 px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#111318] p-8">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#ff5c3d]">Hell Road</p>
        <h2 id="age-title" className="mt-3 text-2xl font-bold text-white">This site is for adults</h2>
        <p className="mt-2 text-sm leading-relaxed text-gray-400">Please confirm your age before you continue.</p>
        <label className="mt-6 flex items-start gap-3 text-sm text-gray-200">
          <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-1 h-4 w-4 accent-red-600" />
          <span>
            I am 18 or older and I accept the <Link href="/terms" className="underline">Terms of use</Link> and <Link href="/privacy" className="underline">Privacy policy</Link>.
          </span>
        </label>
        <button type="button" onClick={onEnter} disabled={!agreed} className="mt-6 w-full rounded-lg bg-red-700 px-5 py-3 font-bold text-white hover:bg-red-600 disabled:cursor-not-allowed disabled:opacity-40">
          Continue
        </button>
      </div>
    </div>
  );
}

export default function HomePage() {
  const stats = usePublicStats();
  // null until the browser has been asked whether this visitor has confirmed before.
  const [confirmed, setConfirmed] = useState<boolean | null>(null);
  useEffect(() => {
    try { setConfirmed(localStorage.getItem('_hr_entry_seen') === '1'); } catch { setConfirmed(false); }
  }, []);
  const confirm = () => {
    try { localStorage.setItem('_hr_entry_seen', '1'); } catch { /* private mode: it may show again */ }
    setConfirmed(true);
  };

  const clubLine = stats && stats.clubs > 0 ? `${stats.clubs.toLocaleString('en-IN')} venues in ${stats.cities} cities are listed today.` : '';

  return (
    <div className="min-h-screen bg-[#0B0C0F]">
      {confirmed === false && <AgeGate onEnter={confirm} />}
      <Navbar />

      <section className="px-4 sm:px-6 pt-28 lg:pt-36 pb-16" style={{ background: 'radial-gradient(ellipse at top, rgba(120,0,0,0.18) 0%, transparent 60%)' }}>
        <div className="mx-auto grid max-w-[1200px] grid-cols-1 items-center gap-10 lg:grid-cols-2">
          <div className="text-center lg:text-left">
            <h1 className="text-4xl sm:text-5xl font-bold leading-tight tracking-tight text-white">
              Club guest lists, creator channels and a members&apos; marketplace.
            </h1>
            <p className="mx-auto mt-5 max-w-xl text-base sm:text-lg leading-relaxed text-gray-300 lg:mx-0">
              Hell Road is for adults who want to go out in India and Dubai, buy and sell online, or earn from their channel, events or lessons.
            </p>
            {clubLine && <p className="mt-3 text-sm text-gray-400">{clubLine}</p>}
            <div className="mt-7 flex flex-col items-center gap-3 sm:flex-row lg:justify-start justify-center">
              <Link href="/auth/registration" className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-red-700 px-7 py-3.5 font-bold text-white hover:bg-red-600 sm:w-auto">
                Create free account <ArrowRight className="h-4 w-4" />
              </Link>
              <Link href="/auth/signin" className="inline-flex w-full items-center justify-center rounded-lg border border-white/20 px-7 py-3.5 font-bold text-white hover:border-white/40 sm:w-auto">
                Sign in
              </Link>
            </div>
          </div>

          <nav aria-label="What do you want to do?" className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 sm:p-6">
            <h2 className="text-lg font-bold text-white">What do you want to do?</h2>
            <ul className="mt-4 grid gap-3 sm:grid-cols-2">
              {PATHS.map((p) => (
                <li key={p.id}>
                  <a href={`#${p.id}`} className="flex h-full flex-col gap-2 rounded-xl border border-white/10 bg-black/30 p-4 hover:border-red-600">
                    <p.icon className="h-6 w-6 text-red-500" aria-hidden />
                    <span className="font-bold text-white">{p.choice}</span>
                    <span className="text-sm text-gray-400">{p.hint}</span>
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </section>

      <section className="border-t border-white/5 px-4 sm:px-6 py-16">
        <div className="mx-auto max-w-[1200px]">
          <h2 className="text-center text-3xl sm:text-4xl font-bold text-white">What you get</h2>
          <div className="mt-10 grid gap-5 md:grid-cols-2">
            {PATHS.map((p) => (
              <article key={p.id} id={p.id} className="flex scroll-mt-28 flex-col rounded-2xl border border-white/10 bg-white/[0.02] p-6">
                <h3 className="flex items-center gap-3 text-xl font-bold text-white"><p.icon className="h-6 w-6 text-red-500" aria-hidden />{p.title}</h3>
                <p className="mt-2 text-sm text-gray-400">{p.lead}</p>
                <ul className="mt-5 space-y-3">
                  {p.gets.map((g) => (
                    <li key={g.text} className="flex items-start gap-3 text-sm text-gray-200">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-red-500" aria-hidden />
                      <span className="flex-1">{g.text}</span>
                      <span className="shrink-0 rounded-full border border-white/15 px-2.5 py-0.5 text-xs text-gray-300">{g.cost}</span>
                    </li>
                  ))}
                </ul>
                <Link href={p.href} className="mt-6 inline-flex items-center gap-2 self-start font-bold text-red-400 hover:text-red-300">
                  {p.cta} <ArrowRight className="h-4 w-4" />
                </Link>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="border-t border-white/5 px-4 sm:px-6 py-16">
        <div className="mx-auto max-w-[1100px]">
          <h2 className="text-center text-3xl sm:text-4xl font-bold text-white">What it costs</h2>
          <div className="mt-10 grid gap-5 md:grid-cols-3">
            {PLANS.map((plan) => (
              <div key={plan.name} className="flex flex-col rounded-2xl border border-white/10 bg-white/[0.02] p-6">
                <h3 className="text-sm font-bold uppercase tracking-wide text-gray-400">{plan.name}</h3>
                <p className="mt-2 text-4xl font-bold text-white">{plan.price}</p>
                <p className="text-sm text-gray-400">{plan.note}</p>
                <ul className="mt-5 flex-1 space-y-2.5">
                  {plan.items.map((i) => (
                    <li key={i} className="flex gap-2.5 text-sm text-gray-200"><Check className="mt-0.5 h-4 w-4 shrink-0 text-red-500" aria-hidden />{i}</li>
                  ))}
                </ul>
                <Link href={plan.href} className="mt-6 rounded-lg border border-white/20 px-4 py-2.5 text-center text-sm font-bold text-white hover:border-red-600">{plan.cta}</Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      <CommunityJoinSection />

      <Footer />
    </div>
  );
}
