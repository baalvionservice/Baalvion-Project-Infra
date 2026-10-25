"use client"

import React from 'react';
import { usePathname } from 'next/navigation';
import { ArrowUpRight, Gamepad2, MessageCircle, Send, Users } from 'lucide-react';
import { COMMUNITY_LINKS, type CommunityLink } from '@/lib/community-links';

const ICONS: Record<CommunityLink['id'], React.ComponentType<{ className?: string }>> = {
  telegram: Send,
  whatsapp: MessageCircle,
  potato: Users,
  discord: Gamepad2,
};

const linkProps = { target: '_blank', rel: 'noopener noreferrer' } as const;

/** Large block for the homepage. */
export function CommunityJoinSection() {
  return (
    <section className="py-20 px-4 sm:px-6 border-y border-white/5" style={{ background: '#08090c' }}>
      <div className="max-w-5xl mx-auto text-center">
        <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-[#cc2200] mb-3">Join the community</p>
        <h2 className="text-3xl sm:text-4xl font-black text-white mb-3">Don&apos;t miss a thing. Join us.</h2>
        <p className="text-gray-400 max-w-xl mx-auto mb-10">
          Updates, support and member chat happen in our community channels. Pick the one you use.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {COMMUNITY_LINKS.map((l) => {
            const Icon = ICONS[l.id];
            return (
              <a
                key={l.id}
                href={l.href}
                {...linkProps}
                className="group text-left p-5 rounded-lg border border-white/10 bg-white/[0.02] hover:bg-white/[0.05] transition-colors"
                style={{ borderTopColor: l.color, borderTopWidth: 2 }}
              >
                <div className="flex items-center justify-between mb-3">
                  <span style={{ color: l.color }}><Icon className="w-6 h-6" /></span>
                  <ArrowUpRight className="w-4 h-4 text-gray-600 group-hover:text-white transition-colors" />
                </div>
                <div className="text-white font-bold mb-1">Join on {l.label}</div>
                <p className="text-xs text-gray-500 leading-relaxed">{l.blurb}</p>
              </a>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/** Compact icon row, used in the footer. */
export function CommunityJoinLinks() {
  return (
    <div className="flex flex-wrap gap-2">
      {COMMUNITY_LINKS.map((l) => {
        const Icon = ICONS[l.id];
        return (
          <a
            key={l.id}
            href={l.href}
            {...linkProps}
            aria-label={`Join Hell Road on ${l.label}`}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded border border-white/10 text-[10px] font-bold uppercase tracking-widest text-gray-400 hover:text-white hover:border-white/30 transition-colors"
          >
            <Icon className="w-3.5 h-3.5" />
            {l.label}
          </a>
        );
      })}
    </div>
  );
}

const DASHBOARD_ROOTS = new Set(['dashboard', 'admin', 'seller', 'student', 'teacher']);

function isDashboardPath(pathname: string | null) {
  if (!pathname) return false;
  const segments = pathname.split('/').filter(Boolean);
  if (segments.length === 0) return false;
  return DASHBOARD_ROOTS.has(segments[0]) || segments.some((s) => s.endsWith('dashboard'));
}

/** Persistent join bar shown on every dashboard route. */
export function DashboardCommunityBar() {
  const pathname = usePathname();
  if (!isDashboardPath(pathname)) return null;

  return (
    <>
      <div aria-hidden className="h-28 sm:h-14 shrink-0" />
      <aside
        aria-label="Join the Hell Road community"
        className="fixed z-[9990] left-3 right-3 bottom-24 sm:bottom-3 sm:left-3 sm:right-72 flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2 rounded-lg border border-white/10 bg-[#0B0C0F]/95 backdrop-blur"
      >
        <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#cc2200]">Join the community</span>
        <div className="flex flex-wrap gap-2">
          {COMMUNITY_LINKS.map((l) => {
            const Icon = ICONS[l.id];
            return (
              <a
                key={l.id}
                href={l.href}
                {...linkProps}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-bold text-white hover:opacity-80 transition-opacity"
                style={{ background: l.color }}
              >
                <Icon className="w-3.5 h-3.5" />
                {l.label}
              </a>
            );
          })}
        </div>
      </aside>
    </>
  );
}
