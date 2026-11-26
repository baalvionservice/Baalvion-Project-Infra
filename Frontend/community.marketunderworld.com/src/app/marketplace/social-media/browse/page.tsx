"use client";

import React, { useState, useEffect, useRef, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams, useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search,
  SlidersHorizontal,
  ChevronRight,
  ChevronLeft,
  FileText,
  User,
  ArrowRight,
  ShieldCheck,
  Check,
  ArrowUpDown,
  Lock,
  Star,
  CheckCircle2,
  Sparkles,
  Layers,
  ChevronDown,
  X,
  Shield,
  Zap,
  Tag,
  DollarSign,
  TrendingUp,
  Wrench,
  MoreHorizontal,
  Monitor,
  BarChart2,
  Clock,
} from 'lucide-react';
import { Navbar } from '@/components/layout/navbar';
import { Footer } from '@/components/layout/footer';

// ─── SVG ICONS MATCHING VERIFIEDFLIP ──────────────────────────────────────────
function PlatformSvgIcon({ type, className = "w-4 h-4 fill-current" }: { type: string; className?: string }) {
  switch (type) {
    case 'facebook':
      return (
        <svg className={className} viewBox="0 0 24 24">
          <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
        </svg>
      );
    case 'youtube':
      return (
        <svg className={className} viewBox="0 0 24 24">
          <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
        </svg>
      );
    case 'tiktok':
      return (
        <svg className={className} viewBox="0 0 24 24">
          <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1.04-.1z" />
        </svg>
      );
    case 'instagram':
      return (
        <svg className={className} viewBox="0 0 24 24">
          <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z" />
        </svg>
      );
    case 'gmail':
      return (
        <svg className={className} viewBox="0 0 24 24">
          <path d="M24 5.457v13.909c0 .904-.732 1.636-1.636 1.636h-3.819V11.73L12 16.64l-6.545-4.91v9.273H1.636A1.636 1.636 0 0 1 0 19.366V5.457c0-2.023 2.309-3.178 3.927-1.964L12 9.49l8.073-5.997C21.69 2.28 24 3.434 24 5.457z" />
        </svg>
      );
    case 'chatgpt':
      return (
        <svg className={className} viewBox="0 0 24 24">
          <path d="M22.28 10.14a5.86 5.86 0 0 0-.49-4.78 5.99 5.99 0 0 0-4.05-3 5.93 5.93 0 0 0-5.18 1.45 5.9 5.9 0 0 0-4.48-.44 5.97 5.97 0 0 0-3.64 3.48 5.92 5.92 0 0 0-1.8 4.7 5.86 5.86 0 0 0 .5 4.78 5.99 5.99 0 0 0 4.04 3 5.93 5.93 0 0 0 5.18-1.45 5.9 5.9 0 0 0 4.48.44 5.97 5.97 0 0 0 3.64-3.48 5.92 5.92 0 0 0 1.8-4.7zm-7.6 10.42a4.4 4.4 0 0 1-2.92.05l.33-1.89 3.05-1.76a.75.75 0 0 0 .37-.65v-3.78l1.45.84a.06.06 0 0 1 .03.05v4.21a4.43 4.43 0 0 1-2.31 2.93zm-8.68-3.42a4.42 4.42 0 0 1-1.07-2.73 4.48 4.48 0 0 1 .53-2.69l1.64.95v3.52a.75.75 0 0 0 .38.65l3.27 1.89-1.45.84a.06.06 0 0 1-.06 0l-4.24-2.43zm-1.08-8.9a4.4 4.4 0 0 1 1.85-2.07 4.48 4.48 0 0 1 2.73-.39l-.33 1.89-3.05 1.76a.75.75 0 0 0-.37.65v3.78l-1.45-.84a.06.06 0 0 1-.03-.05v-4.21a4.43 4.43 0 0 1 .65-.61zm13.1 3.51l-3.27-1.89 1.45-.84a.06.06 0 0 1 .06 0l4.24 2.43a4.42 4.42 0 0 1 1.07 2.73 4.48 4.48 0 0 1-.53 2.69l-1.64-.95v-3.52a.75.75 0 0 0-.38-.65zm-2.82-3.15l-3.53 2.04v-4.08l1.45-.84a.06.06 0 0 1 .06 0l4.24 2.45a4.43 4.43 0 0 1-.78 1.43 4.4 4.4 0 0 1-1.44-1z" />
        </svg>
      );
    case 'claude':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
          <circle cx="12" cy="12" r="3" fill="currentColor" />
          <path d="M12 2v4M12 18v4M2 12h4M18 12h4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" />
        </svg>
      );
    case 'grok':
      return <span className="font-mono font-black text-sm">/</span>;
    case 'muse':
      return <span className="font-serif italic font-bold text-sm">m</span>;
    case 'hark':
      return (
        <svg className={className} viewBox="0 0 24 24">
          <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 14H9v-2h2v2zm0-4H9V7h2v5zm4 4h-2v-2h2v2zm0-4h-2V7h2v5z" />
        </svg>
      );
    case 'twitter':
      return (
        <svg className={className} viewBox="0 0 24 24">
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
        </svg>
      );
    case 'telegram':
      return (
        <svg className={className} viewBox="0 0 24 24">
          <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm4.64 6.8c-.15 1.58-.8 5.42-1.13 7.19-.14.75-.42 1-.68 1.03-.58.05-1.02-.38-1.58-.75-.88-.58-1.38-.94-2.23-1.5-.99-.65-.35-1.01.22-1.59.15-.15 2.71-2.48 2.76-2.69a.2.2 0 0 0-.05-.18c-.06-.05-.14-.03-.21-.02-.09.02-1.49.95-4.22 2.79-.4.27-.76.41-1.08.4-.36-.01-1.04-.2-1.55-.37-.63-.2-1.12-.31-1.08-.66.02-.18.27-.36.75-.55 2.92-1.27 4.86-2.11 5.83-2.51 2.78-1.16 3.35-1.36 3.73-1.36.08 0 .27.02.39.12.1.08.13.19.14.27-.01.06.01.24 0 .38z" />
        </svg>
      );
    case 'grid':
      return <Layers className={className} />;
    case 'chart':
      return <TrendingUp className={className} />;
    case 'tools':
      return <Wrench className={className} />;
    default:
      return <MoreHorizontal className={className} />;
  }
}

// ─── 16 PLATFORMS EXACTLY AS IN SCREENSHOT 3 ──────────────────────────────────
const ALL_PLATFORMS = [
  { id: 'all',          name: 'All',                  badge: 0,  iconType: 'all',     color: '#64748b' },
  { id: 'facebook',     name: 'Facebook',             badge: 50, iconType: 'facebook',color: '#1877F2' },
  { id: 'youtube',      name: 'YouTube',              badge: 8,  iconType: 'youtube', color: '#ef4444' },
  { id: 'tiktok',       name: 'TikTok',               badge: 13, iconType: 'tiktok',  color: '#ffffff' },
  { id: 'instagram',    name: 'Instagram',           badge: 2,  iconType: 'instagram',color: '#e1306c' },
  { id: 'gmail',        name: 'Gmail & email',        badge: 3,  iconType: 'gmail',   color: '#ea4335' },
  { id: 'chatgpt',      name: 'ChatGPT',              badge: 2,  iconType: 'chatgpt', color: '#10a37f' },
  { id: 'claude',       name: 'Claude',               badge: 3,  iconType: 'claude',  color: '#ea580c' },
  { id: 'grok',         name: 'Grok',                 badge: 0,  iconType: 'grok',    color: '#ffffff' },
  { id: 'muse',         name: 'Muse',                 badge: 9,  iconType: 'muse',    color: '#2563eb' },
  { id: 'hark',         name: 'Hark',                 badge: 0,  iconType: 'hark',    color: '#0284c7' },
  { id: 'twitter',      name: 'X (Twitter)',         badge: 0,  iconType: 'twitter', color: '#ffffff' },
  { id: 'telegram',     name: 'Telegram',             badge: 1,  iconType: 'telegram',color: '#229ED9' },
  { id: 'subscriptions',name: 'Subscriptions & tools',badge: 9,  iconType: 'grid',    color: '#9333ea' },
  { id: 'social-services',name:'Social media services',badge: 0, iconType: 'chart',   color: '#f59e0b' },
  { id: 'freelance',    name: 'Freelance services',   badge: 1,  iconType: 'tools',   color: '#06b6d4' },
  { id: 'other',        name: 'Other',                badge: 1,  iconType: 'other',   color: '#6b7280' },
];

// ─── SUB-CATEGORY / PLAN PILLS (MATCHING SCREENSHOT 3) ──────────────────────────
const PLAN_TYPES = [
  { id: 'all',          label: 'All kinds' },
  { id: 'monthly',      label: 'Monthly plan' },
  { id: 'yearly',       label: 'Yearly plan' },
  { id: 'full-account', label: 'Full account' },
  { id: 'credits-api',  label: 'Credits / API' },
  { id: 'team-access',  label: 'Team access' },
];

// ─── LISTINGS REPOSITORY ────────────────────────────────────────────────────────
interface ListingItem {
  id: string;
  slug: string;
  platform: string;
  platformLabel: string;
  planType: string;
  title: string;
  price: string;
  priceNum: number;
  seller: string;
  sellerAvatar: string;
  sellerVerified: boolean;
  imageSrc: string;
  badge?: string;
  stock?: string;
  testAccountAvailable: boolean;
  // YouTube-specific extras
  subscribers?: string;
  subscribersRaw?: number;
  monthlyViews?: string;
  strikeAlert?: boolean;
  monetized?: boolean;
}

const BROWSE_LISTINGS: ListingItem[] = [
  {
    id: '106',
    slug: '106-claude-ai-monthly-subscription-for-sale',
    platform: 'claude',
    platformLabel: 'Claude',
    planType: 'monthly',
    title: 'Claude Pro ~ Shared 1 Month Subscription',
    price: '$13',
    priceNum: 13,
    seller: '@shami',
    sellerAvatar: 'S',
    sellerVerified: true,
    imageSrc: '/marketplace/social-media/claude-card.svg',
    stock: '12 in stock',
    testAccountAvailable: true,
  },
  {
    id: '107',
    slug: '107-claude-ai-yearly-private-account',
    platform: 'claude',
    platformLabel: 'Claude',
    planType: 'yearly',
    title: 'Claude 3.5 Sonnet & Opus ~ 1 Year Dedicated Private Account',
    price: '$120',
    priceNum: 120,
    seller: '@nexus_ai',
    sellerAvatar: 'N',
    sellerVerified: true,
    imageSrc: '/marketplace/social-media/claude-card.svg',
    stock: '3 in stock',
    testAccountAvailable: true,
  },
  {
    id: '108',
    slug: '108-claude-developer-api-credits',
    platform: 'claude',
    platformLabel: 'Claude',
    planType: 'credits-api',
    title: 'Anthropic Claude Tier-3 API Console Account with $500 Credits',
    price: '$190',
    priceNum: 190,
    seller: '@apiexpert',
    sellerAvatar: 'A',
    sellerVerified: true,
    imageSrc: '/marketplace/social-media/claude-card.svg',
    stock: '2 in stock',
    testAccountAvailable: false,
  },
  {
    id: '101',
    slug: '101-chatgpt-plus-private-1-month',
    platform: 'chatgpt',
    platformLabel: 'ChatGPT',
    planType: 'monthly',
    title: 'ChatGPT Plus Private Account 1 Month | Full Access + 25 Days Warranty',
    price: '$18',
    priceNum: 18,
    seller: '@cloudmaster',
    sellerAvatar: 'C',
    sellerVerified: true,
    imageSrc: '/marketplace/social-media/chatgpt-card.svg',
    stock: '15 in stock',
    testAccountAvailable: true,
  },
  {
    id: '102',
    slug: '102-facebook-old-ids-stable',
    platform: 'facebook',
    platformLabel: 'Facebook',
    planType: 'full-account',
    title: 'Facebook Random Country Stable And Old IDs for Sale | Verified + 2FA',
    price: '$15',
    priceNum: 15,
    seller: '@fb_vault',
    sellerAvatar: 'F',
    sellerVerified: true,
    imageSrc: '/marketplace/social-media/facebook-card.svg',
    stock: '150 in stock',
    testAccountAvailable: true,
  },
  {
    id: '103',
    slug: '103-facebook-monetization-criteria-page',
    platform: 'facebook',
    platformLabel: 'Facebook',
    planType: 'full-account',
    title: 'Facebook Monetization Criteria Page | 3/6 Criteria Completed',
    price: '$45',
    priceNum: 45,
    seller: '@mediahub',
    sellerAvatar: 'M',
    sellerVerified: true,
    imageSrc: '/marketplace/social-media/facebook-monetized-card.svg',
    stock: '300 in stock',
    testAccountAvailable: true,
  },
  {
    id: '104',
    slug: '104-facebook-location-confirmed-ids',
    platform: 'facebook',
    platformLabel: 'Facebook',
    planType: 'full-account',
    title: 'Facebook Location Confirmed IDs for Sale | USA & Philippines',
    price: '$35',
    priceNum: 35,
    seller: '@idvault',
    sellerAvatar: 'I',
    sellerVerified: true,
    imageSrc: '/marketplace/social-media/facebook-location-card.svg',
    stock: '95 in stock',
    testAccountAvailable: true,
  },
  {
    id: '201',
    slug: '201-youtube-63k-unfiltered-fame-factsgalaxy',
    platform: 'youtube',
    platformLabel: 'YouTube',
    planType: 'full-account',
    title: 'Unfiltered Fame (@FactoGalaxy0) | 63.2K Subs | Viral Education & Motivation Shorts',
    price: '$890',
    priceNum: 890,
    seller: '@factogalaxy',
    sellerAvatar: 'U',
    sellerVerified: true,
    imageSrc: '/marketplace/social-media/youtube/yt-unfiltered-fame-63k.jpg',
    badge: '63.2K Subs • Viral Shorts',
    stock: '1 in stock',
    testAccountAvailable: true,
    subscribers: '63.2K',
    subscribersRaw: 63200,
    monthlyViews: '360K+',
    monetized: false,
  },
  {
    id: '202',
    slug: '202-youtube-62k-roblox-animation-gaming',
    platform: 'youtube',
    platformLabel: 'YouTube',
    planType: 'full-account',
    title: 'Roblox Story & Animation Hub | 62.7K Subs | 1.2M 28d Views | 1/3 Strike Disclosed',
    price: '$750',
    priceNum: 750,
    seller: '@robloxhub',
    sellerAvatar: 'R',
    sellerVerified: true,
    imageSrc: '/marketplace/social-media/youtube/yt-roblox-62k.jpg',
    badge: '1.2M Monthly Views',
    stock: '1 in stock',
    testAccountAvailable: true,
    subscribers: '62.7K',
    subscribersRaw: 62764,
    monthlyViews: '1.2M',
    strikeAlert: true,
    monetized: false,
  },
  {
    id: '203',
    slug: '203-youtube-17k-bla-games-viral-shorts',
    platform: 'youtube',
    platformLabel: 'YouTube',
    planType: 'full-account',
    title: 'bla games 1m | 17.3K Subs | Gaming & Slime Shorts (112K Views/mo)',
    price: '$280',
    priceNum: 280,
    seller: '@blagames',
    sellerAvatar: 'B',
    sellerVerified: true,
    imageSrc: '/marketplace/social-media/youtube/yt-blagames-17k.jpg',
    badge: '17.3K Subs • 661h Watch',
    stock: '1 in stock',
    testAccountAvailable: true,
    subscribers: '17.3K',
    subscribersRaw: 17379,
    monthlyViews: '112.5K',
    monetized: false,
  },
  {
    id: '204',
    slug: '204-youtube-5k-shorts-x-style-diy-woodworking',
    platform: 'youtube',
    platformLabel: 'YouTube',
    planType: 'full-account',
    title: 'Shorts X Style | 5,751 Subs | Woodworking & DIY Viral Clips (262K Views)',
    price: '$190',
    priceNum: 190,
    seller: '@xstyle',
    sellerAvatar: 'X',
    sellerVerified: true,
    imageSrc: '/marketplace/social-media/youtube/yt-shorts-style-5k.jpg',
    badge: '262K Views • DIY Niche',
    stock: '1 in stock',
    testAccountAvailable: true,
    subscribers: '5,751',
    subscribersRaw: 5751,
    monthlyViews: '262.7K',
    monetized: false,
  },
  {
    id: '105',
    slug: '105-youtube-150k-subscribers-monetized',
    platform: 'youtube',
    platformLabel: 'YouTube',
    planType: 'full-account',
    title: 'YouTube 150K Monetized Partner Channel | AdSense Active | US/UK Audience',
    price: '$2,800',
    priceNum: 2800,
    seller: '@creatorstudios',
    sellerAvatar: 'C',
    sellerVerified: true,
    imageSrc: '/marketplace/social-media/youtube/yt-monetized-partner.jpg',
    badge: 'AdSense Monetized',
    stock: '1 in stock',
    testAccountAvailable: true,
    subscribers: '150K',
    subscribersRaw: 150000,
    monthlyViews: '2.4M',
    monetized: true,
  },
  {
    id: '206',
    slug: '206-youtube-28k-crypto-trading-finance',
    platform: 'youtube',
    platformLabel: 'YouTube',
    planType: 'full-account',
    title: 'Crypto & Wealth Alpha Hub | 28.4K Subs | High-CPM Finance Niche ($14 RPM)',
    price: '$640',
    priceNum: 640,
    seller: '@cryptotube',
    sellerAvatar: 'C',
    sellerVerified: true,
    imageSrc: '/marketplace/social-media/youtube-card.svg',
    badge: 'High CPM ($14 RPM)',
    stock: '1 in stock',
    testAccountAvailable: true,
    subscribers: '28.4K',
    subscribersRaw: 28400,
    monthlyViews: '540K',
    monetized: true,
  },
  {
    id: '207',
    slug: '207-youtube-42k-luxury-motivation-quotes',
    platform: 'youtube',
    platformLabel: 'YouTube',
    planType: 'full-account',
    title: 'Billionaire Mindset & Luxury Shorts | 42.0K Subs | 800K Monthly Shorts Views',
    price: '$480',
    priceNum: 480,
    seller: '@luxurymindset',
    sellerAvatar: 'L',
    sellerVerified: true,
    imageSrc: '/marketplace/social-media/youtube-card.svg',
    badge: '800K Monthly Views',
    stock: '1 in stock',
    testAccountAvailable: true,
    subscribers: '42.0K',
    subscribersRaw: 42000,
    monthlyViews: '800K',
    monetized: false,
  },
  {
    id: '208',
    slug: '208-youtube-34k-street-food-recipes',
    platform: 'youtube',
    platformLabel: 'YouTube',
    planType: 'full-account',
    title: 'Global Street Food & Taste Secrets | 34.5K Subs | Food & Culinary Viral Shorts',
    price: '$390',
    priceNum: 390,
    seller: '@tastefoodies',
    sellerAvatar: 'F',
    sellerVerified: true,
    imageSrc: '/marketplace/social-media/youtube-card.svg',
    badge: 'Viral Food Niche',
    stock: '1 in stock',
    testAccountAvailable: true,
    subscribers: '34.5K',
    subscribersRaw: 34500,
    monthlyViews: '620K',
    monetized: false,
  },
  {
    id: '109',
    slug: '109-tiktok-creator-rewards-account',
    platform: 'tiktok',
    platformLabel: 'TikTok',
    planType: 'full-account',
    title: 'TikTok Creator Rewards Beta Account | 85K Followers | France / EU Tax Setup',
    price: '$420',
    priceNum: 420,
    seller: '@tiktokgrowth',
    sellerAvatar: 'T',
    sellerVerified: true,
    imageSrc: '/marketplace/social-media/tiktok-card.svg',
    stock: '4 in stock',
    testAccountAvailable: true,
  },
  {
    id: '110',
    slug: '110-gmail-aged-bulk-accounts',
    platform: 'gmail',
    platformLabel: 'Gmail & email',
    planType: 'full-account',
    title: 'Aged Gmail Accounts (2015-2018) | Phone Verified + Recovery Mail',
    price: '$8',
    priceNum: 8,
    seller: '@inboxhero',
    sellerAvatar: 'H',
    sellerVerified: true,
    imageSrc: '/marketplace/social-media/gmail-card.svg',
    stock: '80 in stock',
    testAccountAvailable: false,
  },
  {
    id: '111',
    slug: '111-telegram-crypto-channel-members',
    platform: 'telegram',
    platformLabel: 'Telegram',
    planType: 'full-account',
    title: 'Telegram 32K Stock & Trading Community | High Daily Retention',
    price: '$950',
    priceNum: 950,
    seller: '@cryptoalpha',
    sellerAvatar: 'C',
    sellerVerified: true,
    imageSrc: '/marketplace/social-media/telegram-card.svg',
    stock: '2 in stock',
    testAccountAvailable: true,
  },
  {
    id: '112',
    slug: '112-design-suite-subscriptions-bundle',
    platform: 'subscriptions',
    platformLabel: 'Subscriptions & tools',
    planType: 'yearly',
    title: 'Canva Pro + Envato Elements + Freepik Premium Bundle (12 Months)',
    price: '$49',
    priceNum: 49,
    seller: '@toolvault',
    sellerAvatar: 'V',
    sellerVerified: true,
    imageSrc: '/marketplace/social-media/tools-card.svg',
    stock: '5 in stock',
    testAccountAvailable: false,
  },
];

function getPlatformBadgeBg(platform: string) {
  switch (platform) {
    case 'youtube': return 'bg-[#dc2626]';
    case 'claude': return 'bg-[#d97706]';
    case 'facebook': return 'bg-[#1877F2]';
    case 'chatgpt': return 'bg-[#10a37f]';
    case 'tiktok': return 'bg-black/90 border border-white/20';
    case 'instagram': return 'bg-[#e1306c]';
    case 'gmail': return 'bg-[#ea4335]';
    case 'telegram': return 'bg-[#0284c7]';
    default: return 'bg-[#6366f1]';
  }
}

function BrowseAccountsContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const initialPlatform = searchParams.get('platform') || 'all';
  const initialQuery = searchParams.get('q') || '';

  const [activePlatform, setActivePlatform] = useState(initialPlatform);
  const [activePlan, setActivePlan]         = useState('all');
  const [searchQuery, setSearchQuery]       = useState(initialQuery);
  const [sortBy, setSortBy]                 = useState('best_match');
  const [showFilterDrawer, setShowFilterDrawer] = useState(false);

  // Advanced filters inside green drawer
  const [testTrialOnly, setTestTrialOnly] = useState(false);
  const [verifiedOnly, setVerifiedOnly]   = useState(false);
  const [priceRange, setPriceRange]       = useState<'all' | 'under50' | 'under500' | 'above500'>('all');

  const scrollContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const p = searchParams.get('platform');
    if (p) setActivePlatform(p);
    const q = searchParams.get('q');
    if (q) setSearchQuery(q);
  }, [searchParams]);

  const scrollPlatforms = (direction: 'left' | 'right') => {
    if (scrollContainerRef.current) {
      const scrollAmount = direction === 'left' ? -260 : 260;
      scrollContainerRef.current.scrollBy({ left: scrollAmount, behavior: 'smooth' });
    }
  };

  // Calculate active filters count
  const activeFiltersCount =
    (activePlatform !== 'all' ? 1 : 0) +
    (activePlan !== 'all' ? 1 : 0) +
    (testTrialOnly ? 1 : 0) +
    (verifiedOnly ? 1 : 0) +
    (priceRange !== 'all' ? 1 : 0);

  const filtered = BROWSE_LISTINGS.filter((item) => {
    if (activePlatform !== 'all' && item.platform !== activePlatform) return false;
    if (activePlan !== 'all' && item.planType !== activePlan) return false;
    if (testTrialOnly && !item.testAccountAvailable) return false;
    if (verifiedOnly && !item.sellerVerified) return false;
    if (priceRange === 'under50' && item.priceNum > 50) return false;
    if (priceRange === 'under500' && (item.priceNum < 50 || item.priceNum > 500)) return false;
    if (priceRange === 'above500' && item.priceNum <= 500) return false;

    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      const matches =
        item.title.toLowerCase().includes(q) ||
        item.platformLabel.toLowerCase().includes(q) ||
        item.seller.toLowerCase().includes(q);
      if (!matches) return false;
    }
    return true;
  }).sort((a, b) => {
    if (sortBy === 'price_low') return a.priceNum - b.priceNum;
    if (sortBy === 'price_high') return b.priceNum - a.priceNum;
    return 0;
  });

  return (
    <div className="min-h-screen bg-[#07090e] text-[#e2e8f0] font-sans antialiased selection:bg-indigo-600 selection:text-white">
      <Navbar />

      <main className="pt-24 sm:pt-28 pb-20 px-4 sm:px-6 lg:px-8 max-w-[1300px] mx-auto space-y-6 sm:space-y-8">
        {/* Title */}
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">Browse accounts</h1>
          <p className="text-xs text-white/50 mt-1">Escrow protected digital accounts, API keys & subscriptions</p>
        </div>

        {/* ═══ 1. SEARCH INPUT WITH GREEN FILTER BUTTON (SCREENSHOT 3 EXACT PARITY) ═══ */}
        <div className="relative flex items-center gap-3">
          <div className="relative flex-1">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search channels, pages, niches..."
              className="w-full bg-[#0c101c] border border-white/10 rounded-2xl py-3.5 pl-11 pr-4 text-sm text-white placeholder-white/40 focus:outline-none focus:border-blue-500/50 shadow-inner"
            />
            <Search className="w-4 h-4 text-white/40 absolute left-4 top-1/2 -translate-y-1/2" />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-4 top-1/2 -translate-y-1/2 text-white/40 hover:text-white p-1"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Green filter button matching Screenshot 3 */}
          <button
            onClick={() => setShowFilterDrawer(!showFilterDrawer)}
            aria-label="Filter Options"
            className="h-[48px] px-4 rounded-2xl bg-[#10b981] hover:bg-[#059669] text-white flex items-center justify-center gap-1.5 transition-colors relative shadow-lg active:scale-95 flex-shrink-0"
          >
            <SlidersHorizontal className="w-4 h-4" />
            {activeFiltersCount > 0 && (
              <span className="w-5 h-5 rounded-full bg-red-500 text-[10px] font-black text-white flex items-center justify-center absolute -top-1.5 -right-1.5 border-2 border-[#07090e]">
                {activeFiltersCount}
              </span>
            )}
          </button>
        </div>

        {/* ═══ EXPANDABLE FILTER DRAWER ═════════════════════════════════════════ */}
        <AnimatePresence>
          {showFilterDrawer && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="bg-[#0d1222] border border-emerald-500/30 rounded-2xl p-4 sm:p-5 shadow-xl space-y-4 overflow-hidden"
            >
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <div className="flex items-center gap-2">
                  <SlidersHorizontal className="w-4 h-4 text-emerald-400" />
                  <span className="text-sm font-bold text-white">Filter Criteria & Buyer Protection</span>
                </div>
                <button
                  onClick={() => {
                    setTestTrialOnly(false);
                    setVerifiedOnly(false);
                    setPriceRange('all');
                    setActivePlan('all');
                  }}
                  className="text-xs text-white/50 hover:text-white underline"
                >
                  Reset all
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                {/* 15-Minute Test Account Toggle */}
                <label className="flex items-center gap-2.5 bg-white/5 p-3 rounded-xl border border-white/10 cursor-pointer hover:border-emerald-500/40 transition-colors">
                  <input
                    type="checkbox"
                    checked={testTrialOnly}
                    onChange={(e) => setTestTrialOnly(e.target.checked)}
                    className="w-4 h-4 rounded text-emerald-500 focus:ring-emerald-400 bg-black/40 border-white/20"
                  />
                  <div>
                    <div className="font-bold text-white flex items-center gap-1">
                      <Zap className="w-3.5 h-3.5 text-amber-400" />
                      <span>15m Test Trial Available</span>
                    </div>
                    <p className="text-[10px] text-white/50 mt-0.5">Test account before paying full amount</p>
                  </div>
                </label>

                {/* Verified Sellers Only */}
                <label className="flex items-center gap-2.5 bg-white/5 p-3 rounded-xl border border-white/10 cursor-pointer hover:border-blue-500/40 transition-colors">
                  <input
                    type="checkbox"
                    checked={verifiedOnly}
                    onChange={(e) => setVerifiedOnly(e.target.checked)}
                    className="w-4 h-4 rounded text-blue-500 focus:ring-blue-400 bg-black/40 border-white/20"
                  />
                  <div>
                    <div className="font-bold text-white flex items-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5 text-blue-400" />
                      <span>Verified Sellers Only</span>
                    </div>
                    <p className="text-[10px] text-white/50 mt-0.5">Govt ID &amp; 2FA ownership screened</p>
                  </div>
                </label>

                {/* Price Budget Filter */}
                <div className="bg-white/5 p-3 rounded-xl border border-white/10 space-y-1.5">
                  <span className="font-bold text-white block">Budget Tier</span>
                  <div className="flex items-center gap-1.5">
                    {[
                      { id: 'all', label: 'All' },
                      { id: 'under50', label: '< $50' },
                      { id: 'under500', label: '$50-$500' },
                      { id: 'above500', label: '> $500' },
                    ].map((tier) => (
                      <button
                        key={tier.id}
                        onClick={() => setPriceRange(tier.id as any)}
                        className={`px-2 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                          priceRange === tier.id
                            ? 'bg-emerald-500 text-white'
                            : 'bg-black/30 text-white/70 hover:text-white'
                        }`}
                      >
                        {tier.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ═══ 2. PLATFORM PILLS ROW (MATCHING SCREENSHOT 3 EXACTLY) ═════════════ */}
        <div className="relative group">
          {/* Scroll arrow buttons for desktop & mobile */}
          <button
            onClick={() => scrollPlatforms('left')}
            aria-label="Scroll platforms left"
            className="hidden sm:flex absolute left-0 top-1/2 -translate-y-1/2 -translate-x-3 w-8 h-8 rounded-full bg-[#121829] border border-white/20 text-white items-center justify-center z-10 shadow-lg hover:bg-white/20"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            onClick={() => scrollPlatforms('right')}
            aria-label="Scroll platforms right"
            className="hidden sm:flex absolute right-0 top-1/2 -translate-y-1/2 translate-x-3 w-8 h-8 rounded-full bg-[#121829] border border-white/20 text-white items-center justify-center z-10 shadow-lg hover:bg-white/20"
          >
            <ChevronRight className="w-4 h-4" />
          </button>

          <div
            ref={scrollContainerRef}
            className="flex items-center gap-2 overflow-x-auto pb-2 px-1 no-scrollbar scroll-smooth"
            style={{ scrollbarWidth: 'none' }}
          >
            {ALL_PLATFORMS.map((p) => {
              const isSelected = activePlatform === p.id;
              return (
                <button
                  key={p.id}
                  onClick={() => {
                    setActivePlatform(p.id);
                    router.push(`/marketplace/social-media/browse?platform=${p.id}`);
                  }}
                  className={`flex-shrink-0 flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all ${
                    isSelected
                      ? p.id === 'claude'
                        ? 'bg-[#d97706] text-white shadow-lg shadow-orange-950/40 border border-orange-400'
                        : p.id === 'facebook'
                        ? 'bg-[#1877F2] text-white shadow-lg border border-blue-400'
                        : p.id === 'chatgpt'
                        ? 'bg-[#10a37f] text-white shadow-lg border border-emerald-400'
                        : 'bg-white/20 text-white border border-white/30 shadow-lg'
                      : 'bg-[#0f1422] border border-white/10 text-white/70 hover:text-white hover:border-white/25'
                  }`}
                >
                  {p.iconType !== 'all' && (
                    <span className="flex-shrink-0">
                      <PlatformSvgIcon type={p.iconType} className="w-3.5 h-3.5" />
                    </span>
                  )}
                  <span>{p.name}</span>
                  {p.badge > 0 && (
                    <span
                      className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                        isSelected ? 'bg-black/30 text-white' : 'bg-white/10 text-white/60'
                      }`}
                    >
                      {p.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* ═══ 3. SUB-FILTER PILLS ROW (MONTHLY, YEARLY, FULL ACCOUNT, API) ═══ */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar" style={{ scrollbarWidth: 'none' }}>
          {PLAN_TYPES.map((plan) => {
            const isSelected = activePlan === plan.id;
            return (
              <button
                key={plan.id}
                onClick={() => setActivePlan(plan.id)}
                className={`flex-shrink-0 flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all ${
                  isSelected
                    ? 'bg-[#10b981] text-white font-bold shadow-md shadow-emerald-950/40'
                    : 'bg-[#0f1422] border border-white/10 text-white/70 hover:text-white hover:border-white/20'
                }`}
              >
                {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                <span>{plan.label}</span>
              </button>
            );
          })}
        </div>

        {/* ═══ 3B. YOUTUBE NICHE QUICK-FILTERS (shown only when YouTube is active) ═══ */}
        {activePlatform === 'youtube' && (
          <div className="p-4 rounded-2xl bg-red-500/5 border border-red-500/15 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-5 h-5 rounded bg-red-600 flex items-center justify-center">
                  <svg className="w-3 h-3 fill-white" viewBox="0 0 24 24"><path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/></svg>
                </div>
                <span className="text-xs font-bold text-red-300">YouTube Channel Niches</span>
              </div>
              <span className="text-[10px] text-white/40">8 channels available</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {[
                { label: '🎓 Education / Facts', q: 'education' },
                { label: '🎮 Gaming / Roblox', q: 'gaming' },
                { label: '🏗️ DIY / Woodworking', q: 'woodworking' },
                { label: '💰 Finance / Crypto', q: 'crypto' },
                { label: '🍜 Food / Recipes', q: 'food' },
                { label: '💎 Luxury / Motivation', q: 'luxury' },
                { label: '💸 Monetized (YPP)', q: 'monetized' },
                { label: '✅ Clean (0 Strikes)', q: 'clean' },
              ].map((niche) => {
                const isActive = searchQuery === niche.q;
                return (
                  <button
                    key={niche.q}
                    onClick={() => setSearchQuery(isActive ? '' : niche.q)}
                    className={`px-3 py-1 rounded-full text-[11px] font-semibold transition-all ${
                      isActive
                        ? 'bg-red-600 text-white border border-red-500 shadow-md'
                        : 'bg-white/[0.04] border border-white/10 text-white/70 hover:text-white hover:border-red-500/40 hover:bg-red-500/5'
                    }`}
                  >
                    {niche.label}
                  </button>
                );
              })}
            </div>
            <div className="flex items-center gap-4 text-[10px] text-white/40 pt-1">
              <span className="flex items-center gap-1"><Clock className="w-3 h-3 text-red-400" /> 15-min live inspection included</span>
              <span className="flex items-center gap-1"><ShieldCheck className="w-3 h-3 text-emerald-400" /> Arbiter @arbiter_dan on all deals</span>
            </div>
          </div>
        )}

        {/* ═══ 4. ITEM COUNT & SORT BUTTON ═════════════════════════════════════ */}
        <div className="flex items-center justify-between text-xs text-white/60 pt-2 border-t border-white/5">
          <span className="font-semibold text-white/80">
            {filtered.length} account{filtered.length === 1 ? '' : 's'} found
          </span>

          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                setSortBy((prev) =>
                  prev === 'best_match'
                    ? 'price_low'
                    : prev === 'price_low'
                    ? 'price_high'
                    : 'best_match'
                );
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0f1422] border border-white/10 text-white/80 hover:text-white font-medium transition-colors"
            >
              <ArrowUpDown className="w-3 h-3 text-blue-400" />
              <span>
                {sortBy === 'best_match' && 'Best match'}
                {sortBy === 'price_low' && 'Price: Low → High'}
                {sortBy === 'price_high' && 'Price: High → Low'}
              </span>
            </button>
          </div>
        </div>

        {/* ═══ 5. LISTINGS GRID (MATCHING SCREENSHOT 3 CARD LAYOUT) ════════════ */}
        {filtered.length === 0 ? (
          <div className="py-20 text-center text-white/40 space-y-3 bg-[#0d1222] border border-white/5 rounded-3xl p-8">
            <Search className="w-12 h-12 mx-auto opacity-30 text-blue-400" />
            <h3 className="font-bold text-lg text-white">No accounts found in this category</h3>
            <p className="text-xs text-white/60 max-w-sm mx-auto">
              Try selecting "All kinds" or switching platforms above. You can also clear search queries.
            </p>
            <button
              onClick={() => {
                setActivePlatform('all');
                setActivePlan('all');
                setSearchQuery('');
                setTestTrialOnly(false);
                setVerifiedOnly(false);
                setPriceRange('all');
              }}
              className="mt-3 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold shadow-md"
            >
              View All Categories
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
            {filtered.map((item) => (
              <Link
                key={item.id}
                href={`/marketplace/social-media/listings/${item.slug}`}
                className="group block"
              >
                <div className="bg-[#0f1424] border border-white/10 rounded-2xl overflow-hidden hover:border-white/25 hover:shadow-2xl hover:shadow-black/60 transition-all flex flex-col h-full">
                  {/* Top Banner Image with Platform Badge */}
                  <div className="h-44 w-full relative overflow-hidden bg-black flex items-center justify-center">
                    <img
                      src={item.imageSrc}
                      alt={item.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />

                    {/* Top Left Tag: Dynamic platform brand color */}
                    <div className={`absolute top-3 left-3 px-2.5 py-1 rounded-lg ${getPlatformBadgeBg(item.platform)} text-white text-[11px] font-bold flex items-center gap-1.5 shadow-md`}>
                      <PlatformSvgIcon type={item.platform} className="w-3.5 h-3.5" />
                      <span>{item.platformLabel}</span>
                    </div>

                    {/* Stock pill */}
                    {item.stock && (
                      <div className="absolute top-3 right-3 px-2.5 py-1 rounded-full bg-black/70 backdrop-blur-md border border-white/15 text-white/90 text-[10px] font-semibold shadow-md">
                        {item.stock}
                      </div>
                    )}

                    {/* Test Account Available Badge */}
                    {item.testAccountAvailable && (
                      <div className="absolute bottom-2 left-2 px-2 py-0.5 rounded-md bg-emerald-500/90 backdrop-blur-md text-white text-[9px] font-black tracking-wider uppercase shadow-md flex items-center gap-1">
                        <Zap className="w-2.5 h-2.5" />
                        <span>15m Test Trial Available</span>
                      </div>
                    )}
                  </div>

                  {/* Card Content Body */}
                  <div className="p-4 flex-1 flex flex-col justify-between space-y-2.5">
                    <h3 className="font-semibold text-sm text-white/95 line-clamp-2 leading-snug group-hover:text-amber-400 transition-colors">
                      {item.title}
                    </h3>

                    {/* YouTube-specific stats row OR plan type */}
                    {item.platform === 'youtube' && item.subscribers ? (
                      <div className="space-y-1.5">
                        {/* Subscribers + Views pills */}
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-red-500/15 border border-red-500/25 text-red-300 text-[10px] font-bold">
                            <svg className="w-2.5 h-2.5 fill-current" viewBox="0 0 24 24"><path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/></svg>
                            {item.subscribers} Subs
                          </span>
                          {item.monthlyViews && (
                            <span className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/5 border border-white/10 text-white/60 text-[10px] font-semibold">
                              <BarChart2 className="w-2.5 h-2.5" />
                              {item.monthlyViews}/mo
                            </span>
                          )}
                          {item.monetized && (
                            <span className="px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/25 text-amber-300 text-[10px] font-bold">
                              💰 Monetized
                            </span>
                          )}
                          {item.strikeAlert && (
                            <span className="px-2 py-0.5 rounded-md bg-orange-500/15 border border-orange-500/25 text-orange-300 text-[10px] font-bold">
                              ⚠ 1/3 Strike
                            </span>
                          )}
                        </div>
                        {/* Subscriber progress bar (visual) */}
                        <div className="w-full h-1 rounded-full bg-white/5 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-red-500 to-red-400"
                            style={{ width: `${Math.min(100, Math.round(((item.subscribersRaw || 0) / 150000) * 100))}%` }}
                          />
                        </div>
                        <span className="text-[9px] text-white/30 font-mono">
                          {Math.round(((item.subscribersRaw || 0) / 150000) * 100)}% of platform max (150K)
                        </span>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1.5 text-xs text-white/50">
                        <Monitor className="w-3.5 h-3.5 text-white/40" />
                        <span className="capitalize">{item.planType.replace('-', ' ')}</span>
                      </div>
                    )}

                    {/* Price + 15m inspection badge for YouTube */}
                    <div className="flex items-end justify-between pt-0.5">
                      <div className="text-2xl font-black text-white">
                        {item.price}
                      </div>
                      {item.platform === 'youtube' && item.testAccountAvailable && (
                        <span className="text-[9px] text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 px-2 py-1 rounded-lg font-bold flex items-center gap-1">
                          <Clock className="w-2.5 h-2.5" />
                          15-Min Live
                        </span>
                      )}
                    </div>

                    {/* Seller row */}
                    <div className="pt-2 border-t border-white/5 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className="w-6 h-6 rounded-full bg-[#10b981]/20 border border-[#10b981]/40 text-[#10b981] font-bold text-xs flex items-center justify-center">
                          {item.sellerAvatar}
                        </div>
                        <span className="text-xs text-white/70 font-medium group-hover:text-white transition-colors">
                          {item.seller}
                        </span>
                        {item.sellerVerified && (
                          <ShieldCheck className="w-3.5 h-3.5 text-blue-400" />
                        )}
                      </div>

                      <span className="text-xs text-emerald-400 font-semibold group-hover:translate-x-0.5 transition-transform">
                        View →
                      </span>
                    </div>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}

export default function BrowseAccountsPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#07090e] flex items-center justify-center text-white">
          <div className="w-8 h-8 border-2 border-emerald-400 border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <BrowseAccountsContent />
    </Suspense>
  );
}
