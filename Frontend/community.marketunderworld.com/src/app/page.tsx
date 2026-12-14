"use client"

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import {
  ArrowRight, ArrowUpRight, BookOpen, Calendar, GraduationCap, Handshake, MapPin,
  MonitorPlay, Music, Radio, ShoppingBag,
} from 'lucide-react';
import { Navbar } from '@/components/layout/navbar';
import { Footer } from '@/components/layout/footer';
import { CommunityJoinSection, InviteSection } from '@/components/layout/community-join';
import { REGIONS } from '@/data/mockData';
import { useIdentity } from '@/context/identity-context';

const FEATURES = [
  { icon: ShoppingBag, title: 'Marketplace', href: '/marketplace', desc: 'Buy and sell products, with your orders and wallet in one account.' },
  { icon: MonitorPlay, title: 'Channels for sale', href: '/channels', desc: 'YouTube and social accounts listed by approved creators, with recent figures.' },
  { icon: Music, title: 'Clubs', href: '/clubs', desc: 'Find clubs and pubs by city, join guest lists and book tables.' },
  { icon: Calendar, title: 'Events', href: '/calendar', desc: 'See club nights and events by date and venue.' },
  { icon: GraduationCap, title: 'Classes', href: '/education', desc: 'Learn from approved teachers and request a place.' },
  { icon: Radio, title: 'Live sessions', href: '/live-sessions', desc: 'Join sessions while they are running.' },
  { icon: BookOpen, title: 'Forum', href: '/forum', desc: 'Ask questions and share experience with other members.' },
  { icon: MapPin, title: 'Locals', href: '/locals', desc: 'Casting calls, jobs and events in your city.' },
  { icon: Handshake, title: 'Intermediaries', href: '/escrow/intermediaries', desc: 'Approved people who help with trades and account setup.' },
];

interface PublicStats {
  clubs: number;
  cities: number;
  openListings: number;
  upcomingEvents: number;
  // Head counts; null (or missing, on an older API) means the figure could not be read, so it is left out.
  members?: number | null;
  sellers?: number | null;
  passHolders?: number | null;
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
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#cc2200]">Hell Road</p>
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
  const { identity } = useIdentity();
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

  // Only figures above zero are shown.
  const heroStats = stats ? [
    { label: 'Members', value: stats.members },
    { label: 'Sellers', value: stats.sellers },
    { label: 'Clubs listed', value: stats.clubs },
    { label: 'Cities', value: stats.cities },
    { label: 'Open listings', value: stats.openListings },
    { label: 'Upcoming events', value: stats.upcomingEvents },
  ].filter((s): s is { label: string; value: number } => typeof s.value === 'number' && s.value > 0) : [];

  const regions = useMemo(
    () => [...REGIONS].sort((a, b) => Number(b.id === identity?.regionId) - Number(a.id === identity?.regionId)),
    [identity],
  );

  return (
    <div className="min-h-screen bg-[#0B0C0F]">
      {confirmed === false && <AgeGate onEnter={confirm} />}
      <Navbar />

      <section className="px-4 sm:px-6 pt-32 lg:pt-40 pb-16 lg:pb-24" style={{ background: 'radial-gradient(ellipse at top, rgba(120,0,0,0.18) 0%, transparent 60%)' }}>
        <div className="mx-auto grid max-w-[1200px] grid-cols-1 items-center gap-12 lg:grid-cols-12">
          <div className="text-center lg:col-span-7 lg:text-left">
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold leading-tight tracking-tight text-white">
              Buy, sell and go out, <span className="block text-[#e0331a]">all in one place.</span>
            </h1>
            <p className="mx-auto mt-6 max-w-xl text-base sm:text-lg leading-relaxed text-gray-400 lg:mx-0">
              Hell Road brings a marketplace, club nights, classes and a forum together in one account. Free to join for adults.
            </p>
            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row lg:justify-start">
              <Link href="/marketplace" className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-red-700 px-7 py-3.5 font-bold text-white hover:bg-red-600 sm:w-auto">
                Browse the marketplace <ArrowRight className="h-4 w-4" />
              </Link>
              <Link href="/sell" className="inline-flex w-full items-center justify-center rounded-lg border border-white/20 px-7 py-3.5 font-bold text-white hover:border-white/40 sm:w-auto">
                Start selling
              </Link>
            </div>
            <dl className="mt-10 flex min-h-[3rem] flex-wrap justify-center gap-x-10 gap-y-4 lg:justify-start">
              {heroStats.map((s) => (
                <div key={s.label}>
                  <dd className="text-2xl font-bold text-white">{s.value.toLocaleString('en-IN')}</dd>
                  <dt className="text-xs text-gray-400">{s.label}</dt>
                </div>
              ))}
            </dl>
          </div>

          <div className="hidden lg:col-span-5 lg:block">
            <div className="space-y-4 rounded-2xl border border-white/10 bg-white/[0.03] p-8">
              <h2 className="text-2xl font-bold text-white">Join Hell Road</h2>
              <p className="text-sm text-gray-400">Free to join. For adults, 18 and over.</p>
              <Link href="/auth/registration" className="block rounded-lg bg-red-700 px-5 py-3 text-center font-bold text-white hover:bg-red-600">Create account</Link>
              <Link href="/auth/signin" className="block rounded-lg border border-white/20 px-5 py-3 text-center font-bold text-white hover:border-white/40">Sign in</Link>
              <Link href="/channels/sell" className="block text-center text-sm text-gray-300 underline">Sell your YouTube channel</Link>
            </div>
          </div>
        </div>
      </section>

      <section className="border-t border-white/5 px-4 sm:px-6 py-16 sm:py-20">
        <div className="mx-auto max-w-[1200px]">
          <h2 className="text-center text-3xl sm:text-4xl font-bold text-white">What you can do here</h2>
          <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => (
              <Link key={f.href} href={f.href} className="group flex items-start gap-4 rounded-xl border border-white/10 bg-white/[0.02] p-6 transition-colors hover:border-red-700/60">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-red-600/10 text-red-500"><f.icon className="h-5 w-5" /></span>
                <span className="flex-1">
                  <span className="flex items-center justify-between gap-2 font-bold text-white">{f.title}<ArrowUpRight className="h-4 w-4 text-gray-600 group-hover:text-white" /></span>
                  <span className="mt-1 block text-sm leading-relaxed text-gray-400">{f.desc}</span>
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="border-t border-white/5 px-4 sm:px-6 py-16 sm:py-20">
        <div className="mx-auto max-w-[1200px]">
          <h2 className="text-center text-3xl sm:text-4xl font-bold text-white">Classes by region</h2>
          <p className="mt-3 text-center text-sm text-gray-400">Choose a region to see its teachers.</p>
          <div className="mt-10 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {regions.map((r) => (
              <Link key={r.id} href={`/education?region=${r.id}`} className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.02] p-5 hover:border-red-700/60">
                <span className="text-2xl" aria-hidden>{r.icon}</span>
                <span className="font-semibold text-white">{r.name}</span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <InviteSection />
      <CommunityJoinSection />

      <section className="px-4 sm:px-6 py-20 text-center">
        <h2 className="text-3xl sm:text-4xl font-bold text-white">Create your free account</h2>
        <p className="mt-4 text-gray-400">Marketplace, clubs, classes and forum with one sign-in.</p>
        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <Link href="/auth/registration" className="rounded-lg bg-red-700 px-7 py-3.5 font-bold text-white hover:bg-red-600">Create account</Link>
          <Link href="/forum" className="rounded-lg border border-white/20 px-7 py-3.5 font-bold text-white hover:border-white/40">Read the forum</Link>
        </div>
      </section>

      <Footer />
    </div>
  );
}
