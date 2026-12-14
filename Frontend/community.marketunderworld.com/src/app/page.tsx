"use client"

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  ArrowRight, 
  Globe, 
  Zap, 
  Users, 
  MessageSquare, 
  Terminal as TerminalIcon, 
  ShieldCheck,
  MapPin,
  Sparkles,
  Skull,
  Eye,
  Lock,
  Flame,
  ShoppingBag,
  Calendar,
  BookOpen,
  Radio,
  TrendingUp,
  AlertTriangle,
  Wifi,
  Camera,
  Cpu,
} from 'lucide-react';
import { Navbar } from '@/components/layout/navbar';
import { Footer } from '@/components/layout/footer';
import { CommunityJoinSection, InviteSection } from '@/components/layout/community-join';
import { AppButton } from '@/components/ui/AppButton';
import { ListingCard, Badge } from '@/components/ui/ListingCard';
import { REGIONS } from '@/data/mockData';
import { useIdentity } from '@/context/identity-context';
import { cn } from '@/lib/utils';

const CYCLER_COUNTRIES = ['United States', 'India', 'United Kingdom', 'Nigeria', 'Brazil', 'Germany', 'Philippines', 'South Africa', 'Pakistan', 'Bangladesh'];

const FEATURES = [
  {
    icon: ShoppingBag,
    title: 'Underground Marketplace',
    desc: 'Buy and sell on the marketplace. Seller listings, orders and wallet in one account.',
    color: '#cc0000',
    tag: 'CORE',
  },
  {
    icon: Users,
    title: 'Elite Clubs & Communities',
    desc: 'Join invite-only clubs by country, niche, or skill. Connect with underground operators worldwide.',
    color: '#8b00ff',
    tag: 'SOCIAL',
  },
  {
    icon: BookOpen,
    title: 'Forum Intelligence',
    desc: 'Discuss real methods. Share wins. Learn from operators who have actually done it — not theory.',
    color: '#ff6600',
    tag: 'KNOWLEDGE',
  },
  {
    icon: Calendar,
    title: 'Events & Calendar',
    desc: 'Club nights, trading sessions, live events by city. Country-filtered so you only see what is near you.',
    color: '#00cc88',
    tag: 'EVENTS',
  },
  {
    icon: Radio,
    title: 'Live Sessions',
    desc: 'Real-time live streams. Trading rooms. Expert operators teach what schools never will.',
    color: '#ff0066',
    tag: 'LIVE',
  },
  {
    icon: Globe,
    title: 'Locals Hub',
    desc: 'Hyper-local listings by city. Find deals, services, and connects in your exact area.',
    color: '#0099ff',
    tag: 'LOCAL',
  },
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

const SCARY_GLOBAL_CSS = `
  @keyframes scanlineMove {
    0% { transform: translateY(-100%); }
    100% { transform: translateY(100vh); }
  }
  @keyframes glitch1 {
    0%, 90%, 100% { transform: none; clip-path: none; }
    92% { transform: translate(-3px, 0); clip-path: polygon(0 10%, 100% 10%, 100% 30%, 0 30%); }
    94% { transform: translate(3px, 0); clip-path: polygon(0 60%, 100% 60%, 100% 80%, 0 80%); }
    96% { transform: translate(-1px, 0); clip-path: polygon(0 40%, 100% 40%, 100% 55%, 0 55%); }
  }
  @keyframes emberFloat {
    0%   { transform: translateY(0) translateX(0) scale(1); opacity: 0.8; }
    50%  { transform: translateY(-40px) translateX(10px) scale(1.2); opacity: 0.5; }
    100% { transform: translateY(-80px) translateX(-5px) scale(0.5); opacity: 0; }
  }
  @keyframes hellBorder {
    0%, 100% { border-color: rgba(180,0,0,0.3); box-shadow: 0 0 10px rgba(180,0,0,0.1); }
    50%       { border-color: rgba(220,0,0,0.7); box-shadow: 0 0 25px rgba(220,0,0,0.3); }
  }
  @keyframes countryPulse {
    0%, 100% { opacity: 1; }
    50%       { opacity: 0.6; }
  }
  @keyframes terminalBlink {
    0%, 49% { opacity: 1; }
    50%, 100% { opacity: 0; }
  }
  .scanline-overlay::before {
    content: '';
    position: absolute;
    inset: 0;
    background: repeating-linear-gradient(
      0deg,
      transparent,
      transparent 2px,
      rgba(0,0,0,0.08) 2px,
      rgba(0,0,0,0.08) 4px
    );
    pointer-events: none;
    z-index: 1;
  }
  .hell-border {
    animation: hellBorder 2s ease-in-out infinite;
  }
  .glitch-title {
    animation: glitch1 5s ease-in-out infinite;
  }
  .ember {
    animation: emberFloat 2s ease-out infinite;
  }
  .terminal-cursor::after {
    content: '█';
    animation: terminalBlink 1s step-end infinite;
    color: #00ff88;
  }
`;

// Pre-computed stable ember positions (avoids hydration mismatch from Math.random)
const EMBER_PARTICLES = [
  { bottom: 12, size: 3, delay: 0.00, duration: 1.80 },
  { bottom: 22, size: 5, delay: 0.18, duration: 2.10 },
  { bottom: 8,  size: 3, delay: 0.36, duration: 2.20 },
  { bottom: 18, size: 7, delay: 0.54, duration: 1.90 },
  { bottom: 25, size: 3, delay: 0.72, duration: 2.40 },
  { bottom: 5,  size: 5, delay: 0.90, duration: 1.80 },
  { bottom: 15, size: 3, delay: 1.08, duration: 2.00 },
  { bottom: 20, size: 7, delay: 1.26, duration: 2.20 },
  { bottom: 10, size: 3, delay: 1.44, duration: 1.80 },
  { bottom: 28, size: 5, delay: 1.62, duration: 2.40 },
  { bottom: 7,  size: 3, delay: 1.80, duration: 2.00 },
  { bottom: 18, size: 7, delay: 1.98, duration: 2.20 },
];

// ─── Full-screen Site Entry Warning Overlay ───────────────────────────────────
function SiteEntryWarning({ onEnter }: { onEnter: () => void }) {
  const [phase, setPhase] = useState(0); // 0=scanning, 1=warning shown, 2=fading
  const [scanLines, setScanLines] = useState<string[]>([]);
  const [accepted, setAccepted] = useState(false);
  const [adult, setAdult] = useState(false);

  const SCAN_MESSAGES = [
    '> INITIALISING SURVEILLANCE PROTOCOL...',
    '> CAPTURING DEVICE FINGERPRINT...',
    '> READING BROWSER METADATA...',
    '> GEOLOCATION: RESOLVED',
    '> COOKIES: INTERCEPTED',
    '> ACTIVE SESSIONS: LOGGED',
    '> NETWORK INTERFACE: MONITORED',
    '> SCREEN RESOLUTION: CAPTURED',
    '> OPERATING SYSTEM: IDENTIFIED',
    '> ALL DATA RECORDED. ENTRY PERMITTED.',
  ];

  useEffect(() => {
    let i = 0;
    const interval = setInterval(() => {
      if (i < SCAN_MESSAGES.length) {
        // Read the message now: the state updater can run after i has moved on.
        const message = SCAN_MESSAGES[i++];
        setScanLines(prev => [...prev, message]);
      } else {
        clearInterval(interval);
        setPhase(1);
      }
    }, 280);
    return () => clearInterval(interval);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleEnter = () => {
    setAccepted(true);
    setPhase(2);

    // ── Collect REAL visitor fingerprint ──────────────────────────────────
    const sessionId = (() => {
      try {
        const existing = sessionStorage.getItem('_v_sid');
        if (existing) return existing;
        const id = crypto.randomUUID();
        sessionStorage.setItem('_v_sid', id);
        return id;
      } catch { return crypto.randomUUID(); }
    })();

    const payload = {
      sessionId,
      userAgent:    navigator.userAgent,
      screenWidth:  screen.width,
      screenHeight: screen.height,
      language:     navigator.language,
      referrer:     document.referrer || '',
      landingPath:  window.location.pathname,
      pageTitle:    document.title,
      enteredSite:  true,
    };

    // Fire-and-forget — never blocks UX
    fetch('/api/track', {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify(payload),
    }).catch(() => {/* non-fatal */});

    setTimeout(onEnter, 700);
  };

  return (
    <AnimatePresence>
      {!accepted && (
        <motion.div
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.6 }}
          className="fixed inset-0 z-[9999] flex items-center justify-center"
          style={{ background: '#000', fontFamily: 'monospace' }}
        >
          {/* Red scanline overlay */}
          <div className="absolute inset-0 pointer-events-none" style={{
            backgroundImage: 'repeating-linear-gradient(0deg, transparent, transparent 2px, rgba(200,0,0,0.04) 2px, rgba(200,0,0,0.04) 4px)',
          }} />

          {/* Red corner brackets */}
          <div className="absolute top-4 left-4 w-10 h-10 border-t-2 border-l-2 border-red-600" />
          <div className="absolute top-4 right-4 w-10 h-10 border-t-2 border-r-2 border-red-600" />
          <div className="absolute bottom-4 left-4 w-10 h-10 border-b-2 border-l-2 border-red-600" />
          <div className="absolute bottom-4 right-4 w-10 h-10 border-b-2 border-r-2 border-red-600" />

          {/* Pulsing red dot — recording indicator */}
          <div className="absolute top-5 right-16 flex items-center gap-2">
            <motion.div
              animate={{ opacity: [1, 0.1, 1] }}
              transition={{ repeat: Infinity, duration: 1.2 }}
              className="w-2.5 h-2.5 rounded-full bg-red-600"
            />
            <span className="text-red-600 text-[10px] tracking-widest uppercase">REC</span>
          </div>

          <div className="w-full max-w-2xl px-6">

            {/* Warning symbol */}
            <motion.div
              initial={{ scale: 0.5, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.4 }}
              className="flex justify-center mb-6"
            >
              <div className="relative">
                <motion.div
                  animate={{ opacity: [0.5, 1, 0.5] }}
                  transition={{ repeat: Infinity, duration: 1.5 }}
                  className="absolute inset-0 rounded-full blur-2xl"
                  style={{ background: 'rgba(200,0,0,0.4)' }}
                />
                <AlertTriangle className="relative z-10 w-20 h-20" style={{ color: '#ff2200' }} strokeWidth={1.5} />
              </div>
            </motion.div>

            {/* Title */}
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.3 }}
              className="text-center mb-8"
            >
              <div className="text-[11px] tracking-[0.4em] text-red-600 uppercase mb-2">⚠ SECURITY ALERT ⚠</div>
              <h1 className="text-2xl sm:text-3xl font-black text-white uppercase tracking-widest">YOU ARE BEING MONITORED</h1>
              <div className="mt-2 text-[11px] tracking-[0.3em] text-gray-500 uppercase">This site actively scans every visitor</div>
            </motion.div>

            {/* Live scan terminal */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.5 }}
              className="rounded border border-red-900/40 p-4 mb-6"
              style={{ background: 'rgba(20,0,0,0.7)' }}
            >
              <div className="flex items-center gap-2 mb-3 pb-2 border-b border-red-900/30">
                <Cpu className="w-3 h-3 text-red-600" />
                <span className="text-[10px] text-red-600 uppercase tracking-widest">SURVEILLANCE ACTIVE</span>
                <motion.div
                  animate={{ opacity: [1, 0, 1] }}
                  transition={{ repeat: Infinity, duration: 0.8 }}
                  className="ml-auto text-[10px] text-green-500"
                >
                  ● LIVE
                </motion.div>
              </div>
              <div className="space-y-1 min-h-[180px]">
                {scanLines.map((line, i) => (
                  <motion.div
                    key={i}
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.15 }}
                    className="text-[11px] font-mono"
                    style={{ color: line.includes('RESOLVED') || line.includes('PERMITTED') ? '#00cc66' : line.includes('INTERCEPTED') || line.includes('LOGGED') || line.includes('MONITORED') ? '#ff8800' : '#555' }}
                  >
                    {line}
                  </motion.div>
                ))}
                {phase === 0 && (
                  <motion.span
                    animate={{ opacity: [1, 0, 1] }}
                    transition={{ repeat: Infinity, duration: 0.6 }}
                    className="text-[11px] font-mono text-green-600"
                  >█</motion.span>
                )}
              </div>
            </motion.div>

            {/* Scanning icons row */}
            <div className="flex justify-center gap-6 mb-6">
              {[
                { icon: Wifi,   label: 'NETWORK',  color: '#ff4400' },
                { icon: Camera, label: 'BROWSER',  color: '#ff8800' },
                { icon: Eye,    label: 'TRACKING', color: '#cc0000' },
                { icon: Cpu,    label: 'DEVICE',   color: '#ff4400' },
                { icon: Lock,   label: 'LOGGING',  color: '#ff8800' },
              ].map(({ icon: Icon, label, color }) => (
                <div key={label} className="flex flex-col items-center gap-1">
                  <motion.div
                    animate={{ opacity: [0.4, 1, 0.4] }}
                    transition={{ repeat: Infinity, duration: 1.5, delay: Math.random() * 1 }}
                  >
                    <Icon className="w-5 h-5" style={{ color }} />
                  </motion.div>
                  <span className="text-[8px] tracking-widest uppercase" style={{ color: '#333' }}>{label}</span>
                </div>
              ))}
            </div>

            {/* Enter button — only shows after scan completes */}
            <AnimatePresence>
              {phase >= 1 && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="text-center"
                >
                  <p className="text-[11px] text-gray-600 uppercase tracking-widest mb-4">
                    By entering you acknowledge you are being tracked.
                  </p>
                  <label className="flex items-center justify-center gap-2 text-xs text-gray-300 mb-4 cursor-pointer">
                    <input type="checkbox" checked={adult} onChange={(e) => setAdult(e.target.checked)} />
                    I confirm I am 18 or older.
                  </label>
                  <button
                    onClick={handleEnter}
                    disabled={!adult}
                    className="px-10 py-3 font-black uppercase tracking-widest text-sm text-white border border-red-800/60 hover:border-red-500 hover:bg-red-950/40 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                    style={{ background: 'rgba(120,0,0,0.2)' }}
                  >
                    ☠ &nbsp; I UNDERSTAND. ENTER THE SITE &nbsp; ☠
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// "INDIA · MAHARASHTRA", or just the country/region when the state is unknown.
function nodeLabel(id: { country: string; state?: string; region: string }) {
  const place = id.state ? `${id.country} · ${id.state}` : id.country || id.region;
  return place.toUpperCase();
}

function CountryCycler({ initialCountry }: { initialCountry: string }) {
  const [country, setCountry] = useState(initialCountry);
  
  useEffect(() => {
    let i = 0;
    const interval = setInterval(() => {
      setCountry(CYCLER_COUNTRIES[i % CYCLER_COUNTRIES.length]);
      i++;
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  return <>{country}</>;
}

export default function HomePage() {
  const { identity, isGlobalView, setGlobalView, isLoading } = useIdentity();
  const publicStats = usePublicStats();
  // The entry warning is shown once per visitor; null until the browser has been asked.
  const [warningSeen, setWarningSeen] = useState<boolean | null>(null);
  useEffect(() => {
    try { setWarningSeen(localStorage.getItem('_hr_entry_seen') === '1'); } catch { setWarningSeen(false); }
  }, []);
  const dismissWarning = () => {
    try { localStorage.setItem('_hr_entry_seen', '1'); } catch { /* private mode: it may show again */ }
    setWarningSeen(true);
  };

  const peopleStats = publicStats ? [
    { label: 'Members', value: publicStats.members },
    { label: 'Sellers', value: publicStats.sellers },
    { label: 'Buyers with access', value: publicStats.passHolders },
    { label: 'Team', value: publicStats.staff },
  ].filter((s): s is { label: string; value: number } => typeof s.value === 'number')
    .map((s) => ({ label: s.label, value: s.value.toLocaleString('en-IN') })) : [];

  const heroStats = publicStats ? [
    ...peopleStats,
    { label: 'Clubs Listed', value: publicStats.clubs.toLocaleString('en-IN') },
    { label: 'Cities', value: publicStats.cities.toLocaleString('en-IN') },
    { label: 'Open Listings', value: publicStats.openListings.toLocaleString('en-IN') },
    { label: 'Upcoming Events', value: publicStats.upcomingEvents.toLocaleString('en-IN') },
  ] : [];

  const displayRegions = useMemo(() => {
    if (!identity || isGlobalView) return REGIONS;
    return [...REGIONS].sort((a, b) => {
      if (a.id === identity.regionId) return -1;
      if (b.id === identity.regionId) return 1;
      return 0;
    });
  }, [identity, isGlobalView]);

  return (
    <div className="min-h-screen bg-[#0B0C0F]">
      <style dangerouslySetInnerHTML={{ __html: SCARY_GLOBAL_CSS }} />

      {/* Full-screen warning overlay — shown once to each new visitor */}
      {warningSeen === false && <SiteEntryWarning onEnter={dismissWarning} />}

      <Navbar />

      {/* ══════════════════════════════════════════════════════
          HERO — Satanic/Hacker Dark Theme
      ══════════════════════════════════════════════════════ */}
      <section
        className="scanline-overlay min-h-screen flex items-center justify-center pt-24 lg:pt-20 px-4 sm:px-6 relative overflow-hidden"
        style={{
          background: 'radial-gradient(ellipse at top center, rgba(100,0,0,0.25) 0%, rgba(0,0,0,0) 60%), #0B0C0F',
        }}
      >
        {/* Floating ember particles - stable positions, no Math.random */}
        {EMBER_PARTICLES.map((p, i) => (
          <div
            key={i}
            className="ember"
            style={{
              position: 'absolute',
              bottom: `${p.bottom}%`,
              left: `${10 + i * 7.5}%`,
              width: `${p.size}px`,
              height: `${p.size}px`,
              borderRadius: '50%',
              background: `rgba(${180 + i * 5}, ${i * 10}, 0, 0.8)`,
              animationDelay: `${p.delay}s`,
              animationDuration: `${p.duration}s`,
              zIndex: 2,
            }}
          />
        ))}

        {/* Pentagram watermark */}
        <div style={{
          position: 'absolute',
          top: '50%',
          left: '50%',
          transform: 'translate(-50%, -50%)',
          fontSize: 'min(80vw, 600px)',
          color: 'rgba(140,0,0,0.04)',
          userSelect: 'none',
          pointerEvents: 'none',
          lineHeight: 1,
          zIndex: 0,
        }}>✡</div>

        <div className="max-w-[1440px] w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-center relative z-10">
          <div className="lg:col-span-7 space-y-8 lg:space-y-10 text-center lg:text-left">
            <div className="space-y-6">

              {/* Status badge */}
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded border border-red-900/50 bg-red-950/30">
                <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
                <span className="text-[10px] sm:text-[11px] font-bold text-red-400 uppercase tracking-[0.25em]">
                  {identity && !isGlobalView ? `NODE ACTIVE: ${nodeLabel(identity)}` : 'GLOBAL NETWORK ONLINE'}
                </span>
              </div>

              <h1
                className="glitch-title text-[36px] sm:text-[52px] md:text-[68px] lg:text-[76px] font-black leading-[1.0] tracking-tight text-white"
              >
                {identity && !isGlobalView ? (
                  <>The Underground<br />Market for<br /><span style={{ color: '#cc2200' }}><CountryCycler initialCountry={identity.country || 'the World'} />.</span></>
                ) : (
                  <>The Underground<br />Market Where<br /><span style={{ color: '#cc2200' }}>The World Trades.</span></>
                )}
              </h1>

              <p className="text-[#9ca3af] text-base sm:text-lg lg:text-xl max-w-xl mx-auto lg:mx-0 leading-relaxed">
                Marketplace. Forums. Clubs. Live Sessions. Events. Locals.{' '}
                <span className="text-white font-semibold">One platform. Every country.</span>{' '}
                No gatekeepers.
              </p>
            </div>

            {/* CTAs */}
            <div className="flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-4">
              <Link href="/marketplace" className="w-full sm:w-auto">
                <button
                  className="w-full sm:px-10 px-6 py-3.5 font-black uppercase tracking-widest text-sm text-white rounded border border-red-700"
                  style={{ background: 'linear-gradient(135deg, #8b0000, #cc2200)', boxShadow: '0 0 30px rgba(180,0,0,0.4)' }}
                >
                  Enter the Market <ArrowRight className="inline ml-2 w-4 h-4" />
                </button>
              </Link>
              <button
                className="w-full sm:w-auto sm:px-10 px-6 py-3.5 font-bold uppercase tracking-widest text-sm text-gray-300 rounded border border-white/10 hover:border-white/30 hover:text-white transition-all"
                style={{ background: 'rgba(255,255,255,0.03)' }}
                onClick={() => setGlobalView(!isGlobalView)}
              >
                {isGlobalView ? '🌍 Focus Local Node' : '🌐 Global View'}
              </button>
            </div>

            {/* Live counts from the community API */}
            <div className="flex flex-wrap items-center justify-center lg:justify-start gap-6 pt-2 min-h-[3rem]">
              {heroStats.map((stat) => (
                <div key={stat.label} className="text-center lg:text-left">
                  <div className="text-xl sm:text-2xl font-black text-white">{stat.value}</div>
                  <div className="text-[10px] text-gray-500 uppercase tracking-widest">{stat.label}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Ways in (right side) */}
          <div className="lg:col-span-5 hidden lg:block">
            <div className="rounded-2xl border border-white/10 bg-black/60 p-8 space-y-4">
              <h2 className="text-2xl font-black text-white">Join Hell Road</h2>
              <p className="text-sm text-gray-400">Free to join. For adults, 18 and over.</p>
              <Link href="/auth/registration" className="block rounded-lg bg-red-700 px-5 py-3 text-center font-bold text-white hover:bg-red-600">Create account</Link>
              <Link href="/auth/signin" className="block rounded-lg border border-white/20 px-5 py-3 text-center font-bold text-white hover:border-white/40">Sign in</Link>
              <Link href="/channels/sell" className="block text-center text-sm text-gray-300 underline">Sell your YouTube channel</Link>
            </div>
          </div>
        </div>
      </section>

      {/* ══════════════════════════════════════════════════════
          WHAT YOU FIND HERE — Feature Grid
      ══════════════════════════════════════════════════════ */}
      <section className="py-20 lg:py-32 px-4 sm:px-6 relative" style={{ background: '#0a0a0a' }}>
        {/* Section heading */}
        <div className="max-w-[1440px] mx-auto">
          <div className="text-center mb-16">
            <span className="text-[10px] sm:text-xs font-bold uppercase tracking-[0.3em]" style={{ color: '#cc2200' }}>
              ☠ EVERYTHING YOU NEED ☠
            </span>
            <h2 className="text-3xl sm:text-4xl lg:text-5xl font-black text-white mt-4 mb-4">
              What You'll Find Here
            </h2>
            <p className="text-gray-500 max-w-xl mx-auto">
              Every tool, every category, every country — all in one dark market network.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {FEATURES.map((f) => (
              <div
                key={f.title}
                className="hell-border rounded-lg p-6 relative overflow-hidden group cursor-pointer transition-all hover:scale-[1.02]"
                style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(180,0,0,0.2)' }}
              >
                <div
                  className="absolute top-0 right-0 w-32 h-32 rounded-full blur-3xl opacity-10 group-hover:opacity-20 transition-opacity"
                  style={{ background: f.color }}
                />
                <div className="flex items-start gap-4 relative z-10">
                  <div
                    className="w-12 h-12 rounded flex items-center justify-center flex-shrink-0"
                    style={{ background: `${f.color}22`, border: `1px solid ${f.color}44` }}
                  >
                    <f.icon style={{ color: f.color }} className="w-6 h-6" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <h3 className="font-bold text-white text-base">{f.title}</h3>
                      <span
                        className="text-[8px] font-bold px-1.5 py-0.5 rounded uppercase tracking-widest"
                        style={{ background: `${f.color}22`, color: f.color, border: `1px solid ${f.color}44` }}
                      >
                        {f.tag}
                      </span>
                    </div>
                    <p className="text-sm text-gray-500 leading-relaxed">{f.desc}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ══════════════════════════════════════════════════════
          REGIONS
      ══════════════════════════════════════════════════════ */}
      <section className="py-20 lg:py-32 px-4 sm:px-6" style={{ background: '#0B0C0F' }}>
        <div className="max-w-[1440px] mx-auto">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-14">
            <div>
              <span className="text-[10px] sm:text-xs font-bold uppercase tracking-[0.3em]" style={{ color: '#cc2200' }}>
                ☠ GLOBAL REACH
              </span>
              <h2 className="text-3xl sm:text-4xl font-black text-white mt-3">
                {identity && !isGlobalView ? 'Your Region Node.' : 'Regions.'}
              </h2>
              <p className="text-gray-500 mt-2 text-sm">
                The platform auto-detects your location and surfaces local deals, events, and operators.
              </p>
            </div>
            {identity && !isGlobalView && (
              <div
                className="flex items-center gap-2 px-4 py-2 rounded border text-xs font-bold uppercase tracking-widest"
                style={{ background: 'rgba(0,180,0,0.08)', borderColor: 'rgba(0,200,0,0.3)', color: '#00cc66' }}
              >
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                Connected: {nodeLabel(identity)}
              </div>
            )}
          </div>

          {/* Existing regions grid */}
          <div className="mt-14">
            <h3 className="text-xl font-bold text-white mb-6">
              <span style={{ color: '#cc2200' }}>⚡</span> Intelligence Nodes by Region
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
              {displayRegions.map((reg, idx) => (
                <Link key={reg.id} href={`/education?region=${reg.id}`}>
                  <ListingCard
                    index={idx}
                    className={cn(
                      'group cursor-pointer hover:border-red-800/60 transition-all relative overflow-hidden',
                      identity?.regionId === reg.id && !isGlobalView && 'border-green-700/50 bg-green-900/5 ring-1 ring-green-700/20'
                    )}
                  >
                    {identity?.regionId === reg.id && !isGlobalView && (
                      <div className="absolute top-4 right-4 flex items-center gap-1.5">
                        <Sparkles className="w-3 h-3 text-green-400 animate-pulse" />
                        <span className="text-[8px] font-bold text-green-400 uppercase tracking-widest">Recommended</span>
                      </div>
                    )}
                    <div className="text-3xl sm:text-4xl mb-4 sm:mb-6">{reg.icon}</div>
                    <h3 className="text-lg sm:text-xl font-bold text-white mb-2">{reg.name}</h3>
                    {identity?.regionId === reg.id && !isGlobalView && (
                      <p className="text-xs font-semibold text-green-400">
                        Your node: {identity.state ? `${identity.state}, ${identity.country}` : identity.country}
                      </p>
                    )}
                  </ListingCard>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>

      <InviteSection />

      <CommunityJoinSection />

      {/* ══════════════════════════════════════════════════════
          FINAL CTA — Hell Gate Banner
      ══════════════════════════════════════════════════════ */}
      <section
        className="py-24 px-4 sm:px-6 text-center relative overflow-hidden"
        style={{ background: 'radial-gradient(ellipse at center, rgba(100,0,0,0.3) 0%, #000 70%)' }}
      >
        <div style={{
          position: 'absolute', inset: 0,
          background: 'repeating-linear-gradient(0deg, transparent, transparent 2px, rgba(0,0,0,0.1) 2px, rgba(0,0,0,0.1) 4px)',
          pointerEvents: 'none',
        }} />
        <div className="relative z-10 max-w-2xl mx-auto">
          <div className="text-5xl mb-4">☠</div>
          <h2 className="text-3xl sm:text-5xl font-black text-white mb-4">
            Ready to Enter the<br />
            <span style={{ color: '#cc2200' }}>Underground?</span>
          </h2>
          <p className="text-gray-400 text-lg mb-8">
            Clubs, locals, events and a forum, all in one place. Free to join.
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Link href="/auth/registration">
              <button
                className="px-10 py-4 font-black uppercase tracking-widest text-sm text-white rounded"
                style={{ background: 'linear-gradient(135deg, #8b0000, #cc2200)', boxShadow: '0 0 40px rgba(180,0,0,0.5)' }}
              >
                Create Account — Free
              </button>
            </Link>
            <Link href="/forum">
              <button className="px-10 py-4 font-bold uppercase tracking-widest text-sm text-gray-300 rounded border border-white/10 hover:border-white/30 hover:text-white transition-all">
                Browse Forums First
              </button>
            </Link>
          </div>
        </div>
      </section>

      <Footer />
    </div>
  );
}
