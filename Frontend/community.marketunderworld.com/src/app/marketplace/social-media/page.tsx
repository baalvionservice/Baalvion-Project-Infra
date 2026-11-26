"use client";

import React, { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Lock,
  Key,
  ShieldCheck,
  Search,
  CheckCircle2,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  TrendingUp,
  FileText,
  User,
  Layers,
  Wrench,
  MoreHorizontal,
  Bot,
  Sparkles,
  Zap,
  Globe,
  SlidersHorizontal,
  DollarSign,
  Heart,
  MessageSquare,
  BadgeCheck,
  ShieldAlert,
  Flame,
  ArrowUpRight,
  Shield,
  Star,
  CheckCircle,
  BarChart2,
  Award,
  AlertTriangle,
  Clock,
  Tag,
  Filter,
  Play,
  Pause,
  Plus,
} from 'lucide-react';
import { Navbar } from '@/components/layout/navbar';
import { Footer } from '@/components/layout/footer';

// ─── 16 PLATFORMS EXACTLY AS IN VERIFIEDFLIP ────────────────────────────
interface PlatformItem {
  id: string;
  name: string;
  badge: number;
  bg: string;
  iconType: string;
}

const ALL_PLATFORMS: PlatformItem[] = [
  { id: 'facebook',        name: 'Facebook',               badge: 50, bg: 'bg-[#1877F2]',                                                     iconType: 'facebook' },
  { id: 'youtube',         name: 'YouTube',                badge: 8,  bg: 'bg-[#FF0000]',                                                     iconType: 'youtube' },
  { id: 'tiktok',          name: 'TikTok',                 badge: 13, bg: 'bg-black border border-white/20',                                  iconType: 'tiktok' },
  { id: 'instagram',       name: 'Instagram',              badge: 2,  bg: 'bg-gradient-to-tr from-[#f09433] via-[#dc2743] to-[#bc1888]',     iconType: 'instagram' },
  { id: 'gmail',           name: 'Gmail & email',          badge: 3,  bg: 'bg-[#ea4335]',                                                     iconType: 'gmail' },
  { id: 'chatgpt',         name: 'ChatGPT',                badge: 2,  bg: 'bg-[#10a37f]',                                                     iconType: 'chatgpt' },
  { id: 'claude',          name: 'Claude',                 badge: 1,  bg: 'bg-[#d97706]',                                                     iconType: 'claude' },
  { id: 'grok',            name: 'Grok',                   badge: 0,  bg: 'bg-black border border-white/20',                                  iconType: 'grok' },
  { id: 'muse',            name: 'Muse',                   badge: 9,  bg: 'bg-[#2563eb]',                                                     iconType: 'muse' },
  { id: 'hark',            name: 'Hark',                   badge: 1,  bg: 'bg-[#0284c7]',                                                     iconType: 'hark' },
  { id: 'twitter',         name: 'X (Twitter)',            badge: 0,  bg: 'bg-black border border-white/20',                                  iconType: 'twitter' },
  { id: 'telegram',        name: 'Telegram',               badge: 1,  bg: 'bg-[#229ED9]',                                                     iconType: 'telegram' },
  { id: 'subscriptions',   name: 'Subscriptions & tools',  badge: 9,  bg: 'bg-[#7c3aed]',                                                     iconType: 'grid' },
  { id: 'social-services', name: 'Social media services',  badge: 0,  bg: 'bg-[#f59e0b]',                                                     iconType: 'chart' },
  { id: 'freelance',       name: 'Freelance services',     badge: 1,  bg: 'bg-[#06b6d4]',                                                     iconType: 'tools' },
  { id: 'other',           name: 'Other',                  badge: 1,  bg: 'bg-[#4b5563]',                                                     iconType: 'other' },
];

function PlatformIcon({ type }: { type: string }) {
  switch (type) {
    case 'facebook':
      return (
        <svg className="w-6 h-6 fill-white" viewBox="0 0 24 24">
          <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
        </svg>
      );
    case 'youtube':
      return (
        <svg className="w-6 h-6 fill-white" viewBox="0 0 24 24">
          <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
        </svg>
      );
    case 'tiktok':
      return (
        <svg className="w-6 h-6 fill-white" viewBox="0 0 24 24">
          <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1.04-.1z" />
        </svg>
      );
    case 'instagram':
      return (
        <svg className="w-6 h-6 fill-white" viewBox="0 0 24 24">
          <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z" />
        </svg>
      );
    case 'gmail':
      return (
        <svg className="w-6 h-6 fill-white" viewBox="0 0 24 24">
          <path d="M24 5.457v13.909c0 .904-.732 1.636-1.636 1.636h-3.819V11.73L12 16.64l-6.545-4.91v9.273H1.636A1.636 1.636 0 0 1 0 19.366V5.457c0-2.023 2.309-3.178 3.927-1.964L12 9.49l8.073-5.997C21.69 2.28 24 3.434 24 5.457z" />
        </svg>
      );
    case 'chatgpt':
      return (
        <svg className="w-6 h-6 fill-white" viewBox="0 0 24 24">
          <path d="M22.28 10.14a5.86 5.86 0 0 0-.49-4.78 5.99 5.99 0 0 0-4.05-3 5.93 5.93 0 0 0-5.18 1.45 5.9 5.9 0 0 0-4.48-.44 5.97 5.97 0 0 0-3.64 3.48 5.92 5.92 0 0 0-1.8 4.7 5.86 5.86 0 0 0 .5 4.78 5.99 5.99 0 0 0 4.04 3 5.93 5.93 0 0 0 5.18-1.45 5.9 5.9 0 0 0 4.48.44 5.97 5.97 0 0 0 3.64-3.48 5.92 5.92 0 0 0 1.8-4.7zm-7.6 10.42a4.4 4.4 0 0 1-2.92.05l.33-1.89 3.05-1.76a.75.75 0 0 0 .37-.65v-3.78l1.45.84a.06.06 0 0 1 .03.05v4.21a4.43 4.43 0 0 1-2.31 2.93zm-8.68-3.42a4.42 4.42 0 0 1-1.07-2.73 4.48 4.48 0 0 1 .53-2.69l1.64.95v3.52a.75.75 0 0 0 .38.65l3.27 1.89-1.45.84a.06.06 0 0 1-.06 0l-4.24-2.43zm-1.08-8.9a4.4 4.4 0 0 1 1.85-2.07 4.48 4.48 0 0 1 2.73-.39l-.33 1.89-3.05 1.76a.75.75 0 0 0-.37.65v3.78l-1.45-.84a.06.06 0 0 1-.03-.05v-4.21a4.43 4.43 0 0 1 .65-.61zm13.1 3.51l-3.27-1.89 1.45-.84a.06.06 0 0 1 .06 0l4.24 2.43a4.42 4.42 0 0 1 1.07 2.73 4.48 4.48 0 0 1-.53 2.69l-1.64-.95v-3.52a.75.75 0 0 0-.38-.65zm-2.82-3.15l-3.53 2.04v-4.08l1.45-.84a.06.06 0 0 1 .06 0l4.24 2.45a4.43 4.43 0 0 1-.78 1.43 4.4 4.4 0 0 1-1.44-1z" />
        </svg>
      );
    case 'claude':
      return <Sparkles className="w-6 h-6 text-white" />;
    case 'grok':
      return <span className="font-black text-xl text-white font-mono leading-none">/</span>;
    case 'muse':
      return <span className="font-black italic text-xl text-white font-serif leading-none">m</span>;
    case 'hark':
      return (
        <svg className="w-6 h-6 fill-white" viewBox="0 0 24 24">
          <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 14H9v-2h2v2zm0-4H9V7h2v5zm4 4h-2v-2h2v2zm0-4h-2V7h2v5z" />
        </svg>
      );
    case 'twitter':
      return (
        <svg className="w-5 h-5 fill-white" viewBox="0 0 24 24">
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
        </svg>
      );
    case 'telegram':
      return (
        <svg className="w-6 h-6 fill-white" viewBox="0 0 24 24">
          <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm4.64 6.8c-.15 1.58-.8 5.42-1.13 7.19-.14.75-.42 1-.68 1.03-.58.05-1.02-.38-1.58-.75-.88-.58-1.38-.94-2.23-1.5-.99-.65-.35-1.01.22-1.59.15-.15 2.71-2.48 2.76-2.69a.2.2 0 0 0-.05-.18c-.06-.05-.14-.03-.21-.02-.09.02-1.49.95-4.22 2.79-.4.27-.76.41-1.08.4-.36-.01-1.04-.2-1.55-.37-.63-.2-1.12-.31-1.08-.66.02-.18.27-.36.75-.55 2.92-1.27 4.86-2.11 5.83-2.51 2.78-1.16 3.35-1.36 3.73-1.36.08 0 .27.02.39.12.1.08.13.19.14.27-.01.06.01.24 0 .38z" />
        </svg>
      );
    case 'grid':
      return <Layers className="w-6 h-6 text-white" />;
    case 'chart':
      return <TrendingUp className="w-6 h-6 text-white" />;
    case 'tools':
      return <Wrench className="w-6 h-6 text-white" />;
    default:
      return <MoreHorizontal className="w-6 h-6 text-white" />;
  }
}

// ─── LISTINGS DATA WITH REAL DEDICATED VECTOR GRAPHICS ───────────────────────────
interface ListingCardData {
  id: string;
  slug: string;
  platform: string;
  platformLabel: string;
  platformType: string;
  stock?: string;
  imageSrc: string;
  title: string;
  entityType: string;
  followers?: string;
  niche: string;
  price: string;
  priceNum: number;
  idVerified: boolean;
  ownerVerified: boolean;
  analyticsVerified: boolean;
  monetized: boolean;
  country: string;
  revenue: string;
  engagement: string;
}

const ALL_LISTINGS: ListingCardData[] = [
  {
    id: '101', slug: '101-chatgpt-plus-private-1-month', platform: 'chatgpt', platformLabel: 'ChatGPT', platformType: 'chatgpt',
    stock: '15 in stock', imageSrc: '/marketplace/social-media/chatgpt-card.svg',
    title: 'ChatGPT Plus Private Account 1 Month | Full Access + 25 Days Warranty',
    entityType: 'Monthly plan', niche: 'AI Tools', price: '$18', priceNum: 18,
    idVerified: true, ownerVerified: true, analyticsVerified: false, monetized: false, country: 'International', revenue: '—', engagement: '—'
  },
  {
    id: '102', slug: '102-facebook-old-ids-stable', platform: 'facebook', platformLabel: 'Facebook', platformType: 'facebook',
    stock: '25 in stock', imageSrc: '/marketplace/social-media/facebook-card.svg',
    title: 'Facebook Random Country Stable And Old IDs for Sale | Verified + 2FA',
    entityType: 'Profile / ID', followers: '1 followers', niche: 'Tech', price: '$25', priceNum: 25,
    idVerified: true, ownerVerified: false, analyticsVerified: false, monetized: false, country: 'International', revenue: '—', engagement: '—'
  },
  {
    id: '103', slug: '103-facebook-monetization-criteria-page', platform: 'facebook', platformLabel: 'Facebook', platformType: 'facebook',
    stock: '300 in stock', imageSrc: '/marketplace/social-media/facebook-monetized-card.svg',
    title: 'Facebook Monetization Criteria Page | 3/6 Criteria Completed',
    entityType: 'Page', followers: '1 followers', niche: 'Tech', price: '$45', priceNum: 45,
    idVerified: true, ownerVerified: true, analyticsVerified: true, monetized: true, country: 'India', revenue: '₹45K/mo', engagement: '3.1%'
  },
  {
    id: '104', slug: '104-facebook-location-confirmed-ids', platform: 'facebook', platformLabel: 'Facebook', platformType: 'facebook',
    stock: '95 in stock', imageSrc: '/marketplace/social-media/facebook-location-card.svg',
    title: 'Facebook Location Confirmed IDs for Sale | USA & Philippines',
    entityType: 'Profile / ID', followers: '1 followers', niche: 'Education', price: '$35', priceNum: 35,
    idVerified: true, ownerVerified: true, analyticsVerified: false, monetized: false, country: 'USA/Philippines', revenue: '—', engagement: '—'
  },
  {
    id: '106', slug: '106-claude-ai-monthly-subscription-for-sale', platform: 'claude', platformLabel: 'Claude', platformType: 'claude',
    stock: '12 in stock', imageSrc: '/marketplace/social-media/claude-card.svg',
    title: 'Claude Pro ~ Shared 1 Month Subscription (Sonnet 3.5 & Opus)',
    entityType: 'Monthly plan', niche: 'AI Tools', price: '$13', priceNum: 13,
    idVerified: true, ownerVerified: true, analyticsVerified: false, monetized: false, country: 'International', revenue: '—', engagement: '—'
  },
  {
    id: '105', slug: '105-youtube-150k-subscribers-monetized', platform: 'youtube', platformLabel: 'YouTube', platformType: 'youtube',
    stock: '1 in stock', imageSrc: '/marketplace/social-media/youtube/yt-monetized-partner.jpg',
    title: 'YouTube 150K Monetized Partner Channel | AdSense Active | US/UK Audience | YPP',
    entityType: 'Channel', followers: '150,000 subscribers', niche: 'Mixed Niche · YPP', price: '$2,800', priceNum: 2800,
    idVerified: true, ownerVerified: true, analyticsVerified: true, monetized: true, country: 'India/Global', revenue: '₹85K/mo', engagement: '6.2%'
  },
  {
    id: '201', slug: '201-youtube-63k-unfiltered-fame-factsgalaxy', platform: 'youtube', platformLabel: 'YouTube', platformType: 'youtube',
    stock: '1 in stock', imageSrc: '/marketplace/social-media/youtube/yt-unfiltered-fame-63k.jpg',
    title: 'Unfiltered Fame (@FactoGalaxy0) | 63.2K Subs | Education & Motivation Shorts',
    entityType: 'Channel', followers: '63,200 subscribers', niche: 'Education · Motivation', price: '$890', priceNum: 890,
    idVerified: true, ownerVerified: true, analyticsVerified: true, monetized: false, country: 'India', revenue: '—', engagement: '—'
  },
  {
    id: '202', slug: '202-youtube-62k-roblox-animation-gaming', platform: 'youtube', platformLabel: 'YouTube', platformType: 'youtube',
    stock: '1 in stock', imageSrc: '/marketplace/social-media/youtube/yt-roblox-62k.jpg',
    title: 'Roblox Story & Animation Hub | 62.7K Subs | 1.2M 28d Views | 1/3 Strike Disclosed',
    entityType: 'Channel', followers: '62,764 subscribers', niche: 'Gaming · Animation', price: '$750', priceNum: 750,
    idVerified: true, ownerVerified: true, analyticsVerified: true, monetized: false, country: 'India', revenue: '—', engagement: '—'
  },
  {
    id: '109', slug: '109-tiktok-creator-rewards-account', platform: 'tiktok', platformLabel: 'TikTok', platformType: 'tiktok',
    stock: '4 in stock', imageSrc: '/marketplace/social-media/tiktok-card.svg',
    title: 'TikTok 450K Creator Rewards USA/UK Account with High Organic Engagement',
    entityType: 'Profile / ID', followers: '450,000 followers', niche: 'Entertainment', price: '$1,200', priceNum: 1200,
    idVerified: true, ownerVerified: true, analyticsVerified: true, monetized: true, country: 'USA', revenue: '₹40K/mo', engagement: '9.3%'
  },
  {
    id: '107', slug: '107-claude-ai-yearly-private-account', platform: 'claude', platformLabel: 'Claude', platformType: 'claude',
    stock: '3 in stock', imageSrc: '/marketplace/social-media/claude-card.svg',
    title: 'Claude 3.5 Sonnet & Opus ~ 1 Year Dedicated Private Account',
    entityType: 'Yearly plan', niche: 'AI Tools', price: '$120', priceNum: 120,
    idVerified: true, ownerVerified: true, analyticsVerified: true, monetized: false, country: 'International', revenue: '—', engagement: '—'
  },
  {
    id: '110', slug: '110-gmail-aged-bulk-accounts', platform: 'gmail', platformLabel: 'Gmail & email', platformType: 'gmail',
    stock: '80 in stock', imageSrc: '/marketplace/social-media/gmail-card.svg',
    title: 'Aged Gmail Accounts (2014-2018) | Forwarding Enabled | Clean IP History',
    entityType: 'Profile / ID', followers: '0 followers', niche: 'Tools', price: '$8', priceNum: 8,
    idVerified: true, ownerVerified: true, analyticsVerified: false, monetized: false, country: 'International', revenue: '—', engagement: '—'
  },
  {
    id: '111', slug: '111-telegram-crypto-channel-members', platform: 'telegram', platformLabel: 'Telegram', platformType: 'telegram',
    stock: '2 in stock', imageSrc: '/marketplace/social-media/telegram-card.svg',
    title: 'Telegram 32K Stock & Trading Community | High Daily Retention',
    entityType: 'Channel', followers: '32,000 members', niche: 'Finance', price: '$950', priceNum: 950,
    idVerified: true, ownerVerified: true, analyticsVerified: true, monetized: true, country: 'India', revenue: '₹55K/mo', engagement: '11.0%'
  },
  {
    id: '112', slug: '112-design-suite-subscriptions-bundle', platform: 'subscriptions', platformLabel: 'Subscriptions & tools', platformType: 'grid',
    stock: '5 in stock', imageSrc: '/marketplace/social-media/tools-card.svg',
    title: 'Canva Pro + Envato Elements + Freepik Premium Bundle (12 Months)',
    entityType: 'Subscription', niche: 'Design', price: '$49', priceNum: 49,
    idVerified: true, ownerVerified: true, analyticsVerified: false, monetized: false, country: 'International', revenue: '—', engagement: '—'
  },
];

// ─── TRUST & VERIFICATION LEVELS ───────────────────────────────────────────────
const TRUST_LEVELS = [
  { icon: BadgeCheck, label: 'Identity Verified', desc: 'Government photo ID & selfie check', color: '#0099ff' },
  { icon: Shield,     label: 'Ownership Verified', desc: 'Real-time 2FA control evidence reviewed', color: '#00cc88' },
  { icon: BarChart2,  label: 'Analytics Verified', desc: 'Historical reach & revenue independently audited', color: '#8b00ff' },
  { icon: CheckCircle,label: 'Transfer Eligible',  desc: 'Meta / YouTube / TikTok policy screened', color: '#ff9900' },
];

// ─── WHY CHOOSE US ─────────────────────────────────────────────────────────────
const WHY_US = [
  { icon: Shield,       title: 'Escrow Protection',       desc: 'Funds are held locked in trust vaults until you confirm complete account ownership. Zero buyer fraud risk.' },
  { icon: Lock,         title: 'Encrypted Handover Box',  desc: 'Credentials and 2FA backup codes are transferred through a one-time encrypted key box — never in open chat.' },
  { icon: BadgeCheck,   title: 'Identity Verification',   desc: 'Every vendor is strictly screened with identity authentication, eliminating throwaway burner scammers.' },
  { icon: MessageSquare,title: 'In-Platform Messaging',   desc: 'Communicate directly with counterparties inside HELL ROAD without sharing personal phone numbers or socials.' },
  { icon: Award,        title: 'Policy Moderation',       desc: 'Every listing is screened to comply with platform access guidelines. Prohibited transfers are blocked.' },
  { icon: AlertTriangle,title: 'Dispute Arbitration',     desc: 'Dedicated dispute arbitration team steps in to inspect logs, resolve mismatches, or enforce full refunds.' },
];

// ─── TESTIMONIALS / TRADER REVIEWS ─────────────────────────────────────────────
const TESTIMONIALS = [
  { name: 'Rahul M.', country: '🇮🇳 India', rating: 5, text: 'Sold my monetized YouTube channel in 3 days. Escrow gave both of us peace of mind. Payout arrived smoothly.', role: 'YouTube Seller' },
  { name: 'Arjun K.', country: '🇮🇳 India', rating: 5, text: 'Acquired an Instagram page with 220K followers. Analytics were pre-verified by the team. Zero surprises.', role: 'Brand Buyer' },
  { name: 'David O.', country: '🇳🇬 Nigeria', rating: 5, text: 'The encrypted handover box is brilliant. Passwords and recovery emails were never visible in plain text. Top notch.', role: 'Agency Director' },
  { name: 'Marcus B.', country: '🇺🇸 USA', rating: 5, text: 'Bought TikTok Creator accounts for our media brand. Transfer went through without policy flags. Highly recommend.', role: 'TikTok Creator' },
];

// ─── STATS ─────────────────────────────────────────────────────────────────────
const STATS = [
  { label: 'Active Listings', value: '1,240+', icon: Tag },
  { label: 'Verified Sellers', value: '380+',  icon: BadgeCheck },
  { label: 'Escrow Trades',   value: '$4.2M+', icon: DollarSign },
  { label: 'Global Reach',    value: '42 Countries', icon: Globe },
];

export default function VerifiedFlipStyleMarketplace() {
  const router = useRouter();
  const [selectedPlatform, setSelectedPlatform] = useState<string>('all');
  const [searchQuery, setSearchQuery]           = useState('');
  const [monetizedOnly, setMonetizedOnly]       = useState(false);
  const [verifiedOnly, setVerifiedOnly]         = useState(false);
  const [sortBy, setSortBy]                     = useState('newest');
  const [showFilters, setShowFilters]           = useState(false);
  const [savedIds, setSavedIds]                 = useState<string[]>([]);
  const [isAutoScrolling, setIsAutoScrolling]   = useState(true);

  // ─── AUTOMATIC CONTINUOUS SCROLL EFFECT ───────────────────────────────────
  const sliderRef = useRef<HTMLDivElement>(null);
  const isHoveredRef = useRef(false);
  const isDraggingRef = useRef(false);
  const startXRef = useRef(0);
  const scrollLeftRef = useRef(0);

  // Duplicate platforms for seamless continuous looping
  const DISPLAY_PLATFORMS = [...ALL_PLATFORMS, ...ALL_PLATFORMS];

  useEffect(() => {
    let animationFrameId: number;
    let lastTime = performance.now();

    const loop = (currentTime: number) => {
      const delta = (currentTime - lastTime) / 1000;
      lastTime = currentTime;

      if (sliderRef.current && isAutoScrolling && !isHoveredRef.current && !isDraggingRef.current) {
        // Continuous smooth auto-glide: 35 pixels per second
        sliderRef.current.scrollLeft += 35 * delta;

        // Loop seamlessly when half of track is traversed
        const halfWidth = sliderRef.current.scrollWidth / 2;
        if (sliderRef.current.scrollLeft >= halfWidth) {
          sliderRef.current.scrollLeft -= halfWidth;
        }
      }

      animationFrameId = requestAnimationFrame(loop);
    };

    animationFrameId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animationFrameId);
  }, [isAutoScrolling]);

  const scrollSlider = (direction: 'left' | 'right') => {
    if (sliderRef.current) {
      const scrollAmount = direction === 'left' ? -380 : 380;
      sliderRef.current.scrollBy({ left: scrollAmount, behavior: 'smooth' });
    }
  };

  // Drag to scroll functionality
  const handleMouseDown = (e: React.MouseEvent) => {
    if (!sliderRef.current) return;
    isDraggingRef.current = true;
    startXRef.current = e.pageX - sliderRef.current.offsetLeft;
    scrollLeftRef.current = sliderRef.current.scrollLeft;
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDraggingRef.current || !sliderRef.current) return;
    e.preventDefault();
    const x = e.pageX - sliderRef.current.offsetLeft;
    const walk = (x - startXRef.current) * 1.5;
    sliderRef.current.scrollLeft = scrollLeftRef.current - walk;
  };

  const handleMouseUpOrLeave = () => {
    isDraggingRef.current = false;
  };

  const toggleSave = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setSavedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const filteredListings = ALL_LISTINGS.filter((item) => {
    if (selectedPlatform !== 'all' && item.platform !== selectedPlatform) return false;
    if (monetizedOnly && !item.monetized) return false;
    if (verifiedOnly && !item.idVerified) return false;
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      const match =
        item.title.toLowerCase().includes(q) ||
        item.platformLabel.toLowerCase().includes(q) ||
        item.niche.toLowerCase().includes(q) ||
        item.country.toLowerCase().includes(q);
      if (!match) return false;
    }
    return true;
  }).sort((a, b) => {
    if (sortBy === 'price_low') return a.priceNum - b.priceNum;
    if (sortBy === 'price_high') return b.priceNum - a.priceNum;
    return 0;
  });

  return (
    <div className="min-h-screen bg-[#07090e] text-[#e2e8f0] font-sans antialiased selection:bg-indigo-600 selection:text-white">
      {/* Existing App Navbar (Untouched) */}
      <Navbar />

      {/* Main Container */}
      <main className="pt-28 pb-20 px-4 sm:px-6 lg:px-8 max-w-[1400px] mx-auto space-y-16">

        {/* ═══ 1. HERO SECTION (100% VERIFIEDFLIP MATCH) ══════════════════════ */}
        <div className="relative rounded-[28px] overflow-hidden p-8 sm:p-12 lg:p-14 bg-gradient-to-r from-[#20287a] via-[#1a2063] to-[#121645] border border-white/10 shadow-2xl">
          {/* Subtle background glow */}
          <div className="absolute -top-32 -left-32 w-96 h-96 rounded-full bg-blue-500/20 blur-[100px] pointer-events-none" />
          <div className="absolute -bottom-32 -right-32 w-96 h-96 rounded-full bg-indigo-500/20 blur-[100px] pointer-events-none" />

          <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            {/* Left Column (Hero Content) */}
            <div className="lg:col-span-7 space-y-6">
              {/* Badge */}
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 backdrop-blur-md border border-white/15 text-xs font-semibold text-white/90">
                <Lock className="w-3.5 h-3.5 text-blue-300" />
                <span>100% escrow-protected deals</span>
              </div>

              {/* Headline */}
              <h1 className="text-3xl sm:text-5xl lg:text-[54px] font-black tracking-tight text-white leading-[1.12]">
                Buy & sell social media accounts — <br className="hidden sm:block" />
                safely.
              </h1>

              {/* Subtitle */}
              <p className="text-white/80 text-base sm:text-lg max-w-xl leading-relaxed">
                YouTube channels, Instagram, TikTok, Facebook pages and more. Your money stays locked in escrow until
                you receive the account.
              </p>

              {/* Search Box Pill */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (searchQuery.trim()) {
                    router.push(`/marketplace/social-media/browse?q=${encodeURIComponent(searchQuery.trim())}`);
                  } else {
                    router.push('/marketplace/social-media/browse');
                  }
                }}
                className="relative max-w-xl"
              >
                <div className="relative flex items-center bg-white rounded-full shadow-lg p-1.5 pr-2 focus-within:ring-4 focus-within:ring-blue-400/30 transition-all">
                  <Search className="w-5 h-5 text-gray-400 ml-4 mr-2 flex-shrink-0" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search channels, pages, niches..."
                    className="w-full bg-transparent text-gray-900 placeholder-gray-400 text-sm sm:text-base focus:outline-none py-2"
                  />
                  <button
                    type="submit"
                    aria-label="Search"
                    className="w-10 h-10 rounded-full bg-[#3b49df] hover:bg-[#3240cf] text-white flex items-center justify-center flex-shrink-0 transition-colors shadow-md active:scale-95"
                  >
                    <ArrowRight className="w-5 h-5" />
                  </button>
                </div>
              </form>

              {/* 3 Green Checkmarks */}
              <div className="pt-2 flex flex-wrap items-center gap-y-2 gap-x-6 text-xs sm:text-sm font-medium text-white/90">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span>Money held in escrow</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span>Every deal safety-checked</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span>Private details protected</span>
                </div>
              </div>
            </div>

            {/* Right Column (Escrow Stepper Card) */}
            <div className="lg:col-span-5">
              <div className="bg-white/[0.08] backdrop-blur-xl border border-white/15 rounded-3xl p-6 sm:p-7 shadow-xl relative">
                <div className="relative space-y-6">
                  {/* Vertical connector line */}
                  <div className="absolute left-[21px] top-6 bottom-6 w-0.5 bg-white/20 -z-0" />

                  {/* Step 1 */}
                  <div className="relative z-10 flex items-start gap-4">
                    <div className="w-11 h-11 rounded-xl bg-white/10 backdrop-blur-md border border-white/20 flex items-center justify-center flex-shrink-0 shadow-inner">
                      <Lock className="w-5 h-5 text-white/90" />
                    </div>
                    <div>
                      <h3 className="text-white font-bold text-base leading-snug">Pay into escrow</h3>
                      <p className="text-white/70 text-xs sm:text-sm mt-0.5 leading-relaxed">
                        Your money is locked. The seller can see it, but can't touch it.
                      </p>
                    </div>
                  </div>

                  {/* Step 2 */}
                  <div className="relative z-10 flex items-start gap-4">
                    <div className="w-11 h-11 rounded-xl bg-white/10 backdrop-blur-md border border-white/20 flex items-center justify-center flex-shrink-0 shadow-inner">
                      <Key className="w-5 h-5 text-white/90" />
                    </div>
                    <div>
                      <h3 className="text-white font-bold text-base leading-snug">Get the account</h3>
                      <p className="text-white/70 text-xs sm:text-sm mt-0.5 leading-relaxed">
                        Login details arrive in a private, encrypted box — never in chat.
                      </p>
                    </div>
                  </div>

                  {/* Step 3 */}
                  <div className="relative z-10 flex items-start gap-4">
                    <div className="w-11 h-11 rounded-xl bg-white/10 backdrop-blur-md border border-white/20 flex items-center justify-center flex-shrink-0 shadow-inner">
                      <ShieldCheck className="w-5 h-5 text-white/90" />
                    </div>
                    <div>
                      <h3 className="text-white font-bold text-base leading-snug">Confirm & we release</h3>
                      <p className="text-white/70 text-xs sm:text-sm mt-0.5 leading-relaxed">
                        Both sides confirm, our team does a final check, then the seller is paid.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ═══ 2. BROWSE BY PLATFORM (AUTOMATIC CONTINUOUS SMOOTH SCROLL) ═════ */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div>
                <h2 className="text-lg sm:text-xl font-bold text-white tracking-tight">Browse by platform</h2>
                <p className="text-xs text-white/50">Explore 16 dedicated categories & asset types (Hover to pause auto-scroll)</p>
              </div>
            </div>

            {/* Controls: Play/Pause indicator & Manual arrows */}
            <div className="flex items-center gap-2">
              <button
                onClick={() => setIsAutoScrolling(!isAutoScrolling)}
                className="px-2.5 py-1 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] font-semibold text-white/70 hover:text-white flex items-center gap-1.5 transition-colors"
                title={isAutoScrolling ? 'Pause Auto Scroll' : 'Resume Auto Scroll'}
              >
                {isAutoScrolling ? <Pause className="w-3 h-3 text-emerald-400" /> : <Play className="w-3 h-3 text-blue-400" />}
                <span className="hidden sm:inline">{isAutoScrolling ? 'Auto-Scrolling' : 'Paused'}</span>
              </button>

              <button
                onClick={() => scrollSlider('left')}
                className="w-8 h-8 rounded-full border border-white/10 bg-white/5 hover:bg-white/15 text-white flex items-center justify-center transition-all active:scale-95"
                aria-label="Scroll left"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                onClick={() => scrollSlider('right')}
                className="w-8 h-8 rounded-full border border-white/10 bg-white/5 hover:bg-white/15 text-white flex items-center justify-center transition-all active:scale-95"
                aria-label="Scroll right"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Smooth Continuous Marquee Container */}
          <div
            className="relative group overflow-hidden"
            onMouseEnter={() => { isHoveredRef.current = true; }}
            onMouseLeave={() => { isHoveredRef.current = false; }}
          >
            {/* Visual gradient edge fades */}
            <div className="absolute left-0 top-0 bottom-3 w-12 bg-gradient-to-r from-[#07090e] to-transparent z-10 pointer-events-none" />
            <div className="absolute right-0 top-0 bottom-3 w-12 bg-gradient-to-l from-[#07090e] to-transparent z-10 pointer-events-none" />

            <div
              ref={sliderRef}
              onMouseDown={handleMouseDown}
              onMouseMove={handleMouseMove}
              onMouseUp={handleMouseUpOrLeave}
              onMouseLeave={handleMouseUpOrLeave}
              className="flex items-center gap-4 overflow-x-scroll pb-4 pt-2 select-none cursor-grab active:cursor-grabbing no-scrollbar"
              style={{
                scrollbarWidth: 'none',
                msOverflowStyle: 'none',
                WebkitOverflowScrolling: 'touch',
              }}
            >
              {/* "All" button */}
              <Link
                href="/marketplace/social-media/browse?platform=all"
                className="flex-shrink-0 flex flex-col items-center gap-2 group transition-all opacity-85 hover:opacity-100"
              >
                <div
                  className="w-[68px] h-[68px] rounded-[22px] flex items-center justify-center transition-all shadow-md bg-[#151926] border border-white/10 hover:border-white/25"
                >
                  <Globe className="w-7 h-7 text-white" />
                </div>
                <span className="text-xs font-semibold text-white/90 group-hover:text-white truncate max-w-[80px]">
                  All
                </span>
              </Link>

              {/* 16 platforms with infinite auto-glide */}
              {DISPLAY_PLATFORMS.map((platform, idx) => {
                return (
                  <Link
                    key={`${platform.id}-${idx}`}
                    href={`/marketplace/social-media/browse?platform=${platform.id}`}
                    className="flex-shrink-0 flex flex-col items-center gap-2 group transition-all opacity-90 hover:opacity-100"
                  >
                    <div className="relative">
                      <div
                        className={`w-[68px] h-[68px] rounded-[22px] ${platform.bg} flex items-center justify-center shadow-lg transition-all hover:scale-[1.03]`}
                      >
                        <PlatformIcon type={platform.iconType} />
                      </div>

                      {/* Count badge exactly matching Screenshot 1 & 2 */}
                      {platform.badge > 0 && (
                        <span className="absolute -top-1.5 -right-1.5 min-w-[20px] h-[20px] px-1 rounded-full bg-[#1877F2] text-white text-[10px] font-black flex items-center justify-center ring-2 ring-[#07090e] shadow-md">
                          {platform.badge}
                        </span>
                      )}
                    </div>

                    <span className="text-xs font-semibold text-white/80 group-hover:text-white truncate max-w-[85px] text-center">
                      {platform.name}
                    </span>
                  </Link>
                );
              })}
            </div>
          </div>
        </div>

        {/* ═══ 3. FRESH LISTINGS (ORIGINAL ASSET IMAGES IN FOLDER) ═════════════ */}
        <div id="listings" className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg sm:text-xl font-bold text-white tracking-tight">Fresh listings</h2>
                <p className="text-xs text-white/50">Verified active listings ({filteredListings.length} available)</p>
              </div>
              <Link
                href="/marketplace/social-media/browse"
                className="text-xs font-semibold text-emerald-400 hover:text-emerald-300 transition-colors flex items-center gap-1"
              >
                <span>See all accounts</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {/* Quick Filters Toolbar */}
            <div className="flex items-center gap-3">
              <button
                onClick={() => setShowFilters(!showFilters)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all ${
                  showFilters
                    ? 'bg-blue-600/20 border-blue-500/40 text-blue-300'
                    : 'bg-white/5 border-white/10 text-white/70 hover:text-white'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Filters</span>
              </button>

              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="bg-[#0f131f] border border-white/10 text-white/80 text-xs rounded-xl px-3 py-1.5 focus:outline-none focus:border-blue-400"
              >
                <option value="newest">Newest First</option>
                <option value="price_low">Price: Low → High</option>
                <option value="price_high">Price: High → Low</option>
              </select>
            </div>
          </div>

          {/* Toggleable Advanced Filters Panel */}
          <AnimatePresence>
            {showFilters && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="overflow-hidden"
              >
                <div className="p-4 rounded-2xl bg-[#0f131f] border border-white/10 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={monetizedOnly}
                      onChange={(e) => setMonetizedOnly(e.target.checked)}
                      className="rounded border-white/20 bg-white/5 text-blue-600"
                    />
                    <span className="text-white/80 font-medium">Monetized channels / accounts only</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={verifiedOnly}
                      onChange={(e) => setVerifiedOnly(e.target.checked)}
                      className="rounded border-white/20 bg-white/5 text-blue-600"
                    />
                    <span className="text-white/80 font-medium">Identity verified sellers only</span>
                  </label>

                  <button
                    onClick={() => {
                      setMonetizedOnly(false);
                      setVerifiedOnly(false);
                      setSelectedPlatform('all');
                      setSearchQuery('');
                    }}
                    className="text-blue-400 hover:text-blue-300 font-medium text-right sm:text-center"
                  >
                    Reset all filters
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Cards Grid */}
          {filteredListings.length === 0 ? (
            <div className="text-center py-16 text-white/50 space-y-2">
              <Search className="w-10 h-10 mx-auto opacity-30" />
              <p className="font-semibold text-base">No listings match your criteria.</p>
              <p className="text-xs">Try selecting "All" platforms or clearing your search filter.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {filteredListings.map((item) => {
                const isSaved = savedIds.includes(item.id);
                const listingSlug = item.slug || (item.platform === 'claude'
                  ? '106-claude-ai-monthly-subscription-for-sale'
                  : item.id);
                return (
                  <Link
                    key={item.id}
                    href={`/marketplace/social-media/listings/${listingSlug}`}
                    className="block group"
                  >
                    <motion.div
                      whileHover={{ y: -4 }}
                      transition={{ duration: 0.2 }}
                      className="bg-[#0f131f] border border-white/10 rounded-2xl overflow-hidden hover:border-white/20 transition-all flex flex-col shadow-xl group cursor-pointer relative"
                    >
                      {/* Visual Banner Area with Original Image from public/marketplace/social-media/ */}
                      <div className="h-44 w-full relative overflow-hidden bg-black flex items-center justify-center">
                        <img
                          src={item.imageSrc}
                          alt={item.title}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300 select-none"
                        />

                        {/* Top Left Platform Tag */}
                        <div className="absolute top-3 left-3 z-10 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/60 backdrop-blur-md border border-white/15 text-white text-[11px] font-medium shadow-md">
                          <div className="w-3.5 h-3.5">
                            <PlatformIcon type={item.platformType} />
                          </div>
                          <span>{item.platformLabel}</span>
                        </div>

                        {/* Top Right Stock Badge & Save Heart */}
                        <div className="absolute top-3 right-3 z-10 flex items-center gap-1.5">
                          {item.stock && (
                            <div className="px-2.5 py-1 rounded-full bg-black/60 backdrop-blur-md border border-white/15 text-white text-[11px] font-medium shadow-md">
                              {item.stock}
                            </div>
                          )}
                          <button
                            onClick={(e) => { e.preventDefault(); toggleSave(item.id, e); }}
                            className="w-7 h-7 rounded-full bg-black/60 backdrop-blur-md border border-white/15 flex items-center justify-center text-white/70 hover:text-red-400 transition-colors shadow-md"
                          >
                            <Heart className={`w-3.5 h-3.5 ${isSaved ? 'text-red-500 fill-red-500' : ''}`} />
                          </button>
                        </div>
                      </div>

                      {/* Card Body */}
                      <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                        {/* Title */}
                        <h3 className="font-semibold text-sm text-white/95 line-clamp-2 leading-snug group-hover:text-blue-300 transition-colors">
                          {item.title}
                        </h3>

                        {/* Metadata Row: EntityType, Followers, Niche */}
                        <div className="flex flex-wrap items-center gap-y-1.5 gap-x-3 text-xs text-white/50 pt-1">
                          <div className="flex items-center gap-1">
                            <FileText className="w-3.5 h-3.5 text-white/40" />
                            <span>{item.entityType}</span>
                          </div>
                          {item.followers && (
                            <div className="flex items-center gap-1">
                              <User className="w-3.5 h-3.5 text-white/40" />
                              <span>{item.followers}</span>
                            </div>
                          )}
                          <div className="flex items-center gap-1">
                            <Layers className="w-3.5 h-3.5 text-white/40" />
                            <span>{item.niche}</span>
                          </div>
                        </div>

                        {/* Verification Badges Row */}
                        <div className="flex flex-wrap gap-1 pt-1">
                          {item.idVerified && (
                            <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-blue-500/10 border border-blue-500/30 text-blue-300">
                              ID Checked
                            </span>
                          )}
                          {item.ownerVerified && (
                            <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300">
                              Ownership
                            </span>
                          )}
                          {item.analyticsVerified && (
                            <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-purple-500/10 border border-purple-500/30 text-purple-300">
                              Analytics
                            </span>
                          )}
                        </div>

                        {/* Footer Price & Action */}
                        <div className="pt-2 border-t border-white/5 flex items-center justify-between">
                          <div>
                            <span className="text-[10px] text-white/40 uppercase tracking-wider block">Price</span>
                            <span className="text-lg font-black text-white">{item.price}</span>
                          </div>

                          <div className="px-3.5 py-1.5 rounded-lg bg-blue-600 group-hover:bg-blue-500 text-white text-xs font-semibold flex items-center gap-1 transition-colors shadow-md">
                            <span>View</span>
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          </div>
                        </div>
                      </div>
                    </motion.div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>

        {/* ═══ 3B. YOUTUBE NICHE CHANNELS FEATURED SECTION ═══════════════════ */}
        <div className="rounded-3xl overflow-hidden border border-red-500/20 bg-gradient-to-br from-[#0d0a0a] via-[#120d0d] to-[#0a0a10] shadow-2xl">
          {/* Header */}
          <div className="px-6 py-5 flex flex-wrap items-center justify-between gap-4 border-b border-red-500/15">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-red-600 flex items-center justify-center shadow-lg flex-shrink-0">
                <svg className="w-5 h-5 fill-white" viewBox="0 0 24 24"><path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/></svg>
              </div>
              <div>
                <h2 className="text-base sm:text-lg font-black text-white">YouTube Niche Channel Exchange</h2>
                <p className="text-xs text-white/50">8 real channels · 15-min live inspection · Arbiter-escrow protected</p>
              </div>
            </div>
            <Link
              href="/marketplace/social-media/browse?platform=youtube"
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-600/20 hover:bg-red-600/30 border border-red-500/30 text-red-300 hover:text-white text-xs font-bold transition-all"
            >
              <span>Browse All 8 Channels</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {/* Channel Cards Row */}
          <div className="p-5 grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { slug: '201-youtube-63k-unfiltered-fame-factsgalaxy', name: 'Unfiltered Fame', handle: '@FactoGalaxy0', subs: '63.2K', views: '360K+/mo', niche: 'Education·Motivation', price: '$890', img: '/marketplace/social-media/youtube/yt-unfiltered-fame-63k.jpg', clean: true },
              { slug: '202-youtube-62k-roblox-animation-gaming', name: 'Roblox Hub', handle: '@RobloxAnimates', subs: '62.7K', views: '1.2M/mo', niche: 'Gaming·Animation', price: '$750', img: '/marketplace/social-media/youtube/yt-roblox-62k.jpg', strike: true },
              { slug: '203-youtube-17k-bla-games-viral-shorts', name: 'bla games 1m', handle: '@blagames', subs: '17.3K', views: '112.5K/mo', niche: 'Gaming·Slime', price: '$280', img: '/marketplace/social-media/youtube/yt-blagames-17k.jpg', clean: true },
              { slug: '105-youtube-150k-subscribers-monetized', name: '150K Monetized', handle: '@CreatorStudios', subs: '150K', views: '2.4M/mo', niche: 'Mixed·YPP Active', price: '$2,800', img: '/marketplace/social-media/youtube/yt-monetized-partner.jpg', monetized: true },
            ].map((ch) => (
              <Link key={ch.slug} href={`/marketplace/social-media/listings/${ch.slug}`} className="group block">
                <div className="bg-[#0f1217] border border-white/5 hover:border-red-500/30 rounded-2xl overflow-hidden transition-all hover:shadow-lg hover:shadow-red-900/20">
                  {/* Thumbnail */}
                  <div className="relative h-28 overflow-hidden bg-black">
                    <img src={ch.img} alt={ch.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
                    {/* Badges */}
                    <div className="absolute top-2 left-2 flex flex-col gap-1">
                      {ch.monetized && (
                        <span className="text-[8px] font-black px-1.5 py-0.5 rounded-md bg-amber-500/90 text-black">💰 YPP</span>
                      )}
                      {ch.strike && (
                        <span className="text-[8px] font-black px-1.5 py-0.5 rounded-md bg-orange-500/90 text-black">⚠ 1/3 Strike</span>
                      )}
                      {ch.clean && (
                        <span className="text-[8px] font-black px-1.5 py-0.5 rounded-md bg-emerald-500/90 text-black">✓ Clean</span>
                      )}
                    </div>
                    {/* 15min badge */}
                    <div className="absolute bottom-2 right-2 text-[8px] font-bold px-1.5 py-0.5 rounded bg-black/80 text-red-400 border border-red-500/30">
                      ⏱ 15m Inspect
                    </div>
                  </div>
                  {/* Info */}
                  <div className="p-3 space-y-1.5">
                    <p className="text-xs font-bold text-white group-hover:text-red-400 transition-colors line-clamp-1">{ch.name}</p>
                    <p className="text-[10px] text-white/40 font-mono">{ch.handle}</p>
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="text-sm font-black text-red-400">{ch.subs}</span>
                        <span className="text-[9px] text-white/40 ml-1">subs</span>
                      </div>
                      <span className="text-xs font-black text-white">{ch.price}</span>
                    </div>
                    <div className="text-[9px] text-white/40 leading-tight">
                      {ch.views} · {ch.niche}
                    </div>
                  </div>
                </div>
              </Link>
            ))}
          </div>

          {/* Footer CTA row */}
          <div className="px-5 pb-5 grid grid-cols-3 sm:grid-cols-3 gap-3 text-xs text-white/60">
            <div className="flex items-center gap-2 p-3 rounded-xl bg-white/[0.02] border border-white/5">
              <Shield className="w-4 h-4 text-purple-400 flex-shrink-0" />
              <span>All deals escrow-protected by @arbiter_dan</span>
            </div>
            <div className="flex items-center gap-2 p-3 rounded-xl bg-white/[0.02] border border-white/5">
              <Clock className="w-4 h-4 text-red-400 flex-shrink-0" />
              <span>15-min live YouTube Studio inspection before you pay</span>
            </div>
            <div className="flex items-center gap-2 p-3 rounded-xl bg-white/[0.02] border border-white/5">
              <ShieldCheck className="w-4 h-4 text-emerald-400 flex-shrink-0" />
              <span>Full transparency: subscribers + strikes + AdSense disclosed</span>
            </div>
          </div>
        </div>

        {/* ═══ 4. STATS BAR ═══════════════════════════════════════════════════ */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 p-6 rounded-3xl bg-[#0f131f] border border-white/10">
          {STATS.map(({ label, value, icon: Icon }) => (
            <div key={label} className="flex items-center gap-3.5 p-2">
              <div className="w-11 h-11 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center flex-shrink-0 text-blue-400">
                <Icon className="w-5 h-5" />
              </div>
              <div>
                <p className="text-xl sm:text-2xl font-black text-white leading-tight">{value}</p>
                <p className="text-xs text-white/50 font-medium">{label}</p>
              </div>
            </div>
          ))}
        </div>

        {/* ═══ 5. TRUST & VERIFICATION LEVELS ═════════════════════════════════ */}
        <div className="space-y-8">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <span className="text-xs font-bold uppercase tracking-widest text-blue-400">Trust & Safety Engine</span>
            <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight">Multi-Tier Verification Badges</h2>
            <p className="text-white/60 text-sm">
              We never issue single misleading badges. Each asset is audited on 4 independent parameters before handover.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {TRUST_LEVELS.map(({ icon: Icon, label, desc, color }) => (
              <div
                key={label}
                className="p-6 rounded-2xl bg-[#0f131f] border border-white/10 hover:border-white/20 transition-all text-center space-y-3"
              >
                <div
                  className="w-12 h-12 rounded-2xl mx-auto flex items-center justify-center"
                  style={{ background: `${color}15`, border: `1px solid ${color}30` }}
                >
                  <Icon className="w-6 h-6" style={{ color }} />
                </div>
                <h3 className="font-bold text-white text-base">{label}</h3>
                <p className="text-xs text-white/50 leading-relaxed">{desc}</p>
              </div>
            ))}
          </div>

          {/* Policy Compliance Notice Banner */}
          <div className="p-5 rounded-2xl bg-amber-500/5 border border-amber-500/20 flex items-start gap-3.5 text-xs text-amber-200/90 leading-relaxed">
            <AlertTriangle className="w-5 h-5 text-amber-400 flex-shrink-0 mt-0.5" />
            <div>
              <strong className="text-amber-300 font-semibold block mb-0.5">Platform Policy Compliance</strong>
              Each third-party platform (Meta, Google/YouTube, ByteDance) maintains distinct rules for administrative access and page ownership. Facebook pages support business asset transfers; YouTube channels use primary owner delegation. Prohibited actions, credential breaches, and stolen accounts are strictly forbidden and terminated immediately.
            </div>
          </div>
        </div>

        {/* ═══ 6. WHY BUY & SELL HERE (6 REASONS) ═════════════════════════════ */}
        <div className="rounded-3xl bg-[#0f131f] border border-white/10 p-8 sm:p-12 relative overflow-hidden space-y-10">
          <div className="max-w-2xl space-y-2">
            <span className="text-xs font-bold uppercase tracking-widest text-blue-400">Security Architecture</span>
            <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight">Why Choose HELL ROAD Escrow?</h2>
            <p className="text-white/60 text-sm">
              Trading high-value digital properties requires specialized escrow protection designed to eliminate fraud.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {WHY_US.map(({ icon: Icon, title, desc }) => (
              <div key={title} className="p-5 rounded-2xl bg-white/[0.02] border border-white/5 space-y-2.5">
                <div className="w-10 h-10 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400">
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="font-bold text-white text-base">{title}</h3>
                <p className="text-xs text-white/60 leading-relaxed">{desc}</p>
              </div>
            ))}
          </div>
        </div>

        {/* ═══ 7. TRADER REVIEWS & TESTIMONIALS ═══════════════════════════════ */}
        <div className="space-y-8">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <span className="text-xs font-bold uppercase tracking-widest text-blue-400">Community Trust</span>
            <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight">Verified Trader Feedback</h2>
            <p className="text-white/60 text-sm">Real reviews from buyers and sellers who completed escrow trades.</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {TESTIMONIALS.map((t) => (
              <div
                key={t.name}
                className="p-6 rounded-2xl bg-[#0f131f] border border-white/10 flex flex-col justify-between space-y-4"
              >
                <div className="space-y-3">
                  <div className="flex items-center gap-1">
                    {Array.from({ length: t.rating }).map((_, i) => (
                      <Star key={i} className="w-4 h-4 text-amber-400 fill-amber-400" />
                    ))}
                  </div>
                  <p className="text-xs sm:text-sm text-white/80 leading-relaxed">"{t.text}"</p>
                </div>

                <div className="pt-3 border-t border-white/5 flex items-center justify-between">
                  <div>
                    <h4 className="font-bold text-white text-xs">{t.name}</h4>
                    <p className="text-[10px] text-white/40">{t.role} · {t.country}</p>
                  </div>
                  <BadgeCheck className="w-4 h-4 text-blue-400" />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* ═══ 8. SELL YOUR ACCOUNT / BECOME A SELLER CTA ═════════════════════ */}
        <div className="rounded-[28px] bg-gradient-to-br from-[#121645] via-[#0f131f] to-[#07090e] border border-white/10 p-8 sm:p-12 lg:p-14 text-center space-y-8">
          <div className="max-w-2xl mx-auto space-y-3">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/10 border border-blue-500/20 text-xs font-semibold text-blue-400">
              <Zap className="w-3.5 h-3.5" />
              <span>Monetize Your Assets</span>
            </div>
            <h2 className="text-3xl sm:text-4xl font-black text-white tracking-tight">
              Ready to Sell Your Account or Digital Property?
            </h2>
            <p className="text-white/70 text-sm sm:text-base leading-relaxed">
              List your YouTube channels, Facebook pages, Instagram handles, or digital tools on HELL ROAD. Reach global verified buyers with guaranteed escrow payouts.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-4">
            <Link
              href="/marketplace/social-media/admin?tab=create"
              className="px-8 py-3.5 rounded-full bg-blue-600 hover:bg-blue-500 text-white font-bold text-sm transition-all shadow-lg hover:shadow-blue-500/25 flex items-center gap-2 active:scale-95"
            >
              <Plus className="w-4 h-4" />
              <span>Create Seller Listing (All 16 Categories)</span>
              <ArrowRight className="w-4 h-4" />
            </Link>

            <Link
              href="/marketplace/social-media/admin"
              className="px-8 py-3.5 rounded-full bg-white/5 hover:bg-white/10 border border-white/15 text-white/90 font-bold text-sm transition-all flex items-center gap-2"
            >
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <span>Admin &amp; Vendor Command (118 Admins)</span>
            </Link>
          </div>

          {/* Revenue Model Breakdown */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-3xl mx-auto pt-6 border-t border-white/5 text-left">
            <div className="p-4 rounded-xl bg-white/[0.02] border border-white/5">
              <DollarSign className="w-4 h-4 text-emerald-400 mb-1" />
              <h4 className="font-bold text-white text-xs">5–10% Escrow Fee</h4>
              <p className="text-[11px] text-white/50 mt-0.5">Only charged upon successful verified completion</p>
            </div>
            <div className="p-4 rounded-xl bg-white/[0.02] border border-white/5">
              <Sparkles className="w-4 h-4 text-blue-400 mb-1" />
              <h4 className="font-bold text-white text-xs">Featured Promotions</h4>
              <p className="text-[11px] text-white/50 mt-0.5">Boost listings to top carousel & search ranks</p>
            </div>
            <div className="p-4 rounded-xl bg-white/[0.02] border border-white/5">
              <BadgeCheck className="w-4 h-4 text-purple-400 mb-1" />
              <h4 className="font-bold text-white text-xs">Verified Vendor Badges</h4>
              <p className="text-[11px] text-white/50 mt-0.5">Earn higher conversion rates with ID credentials</p>
            </div>
          </div>
        </div>

      </main>

      {/* Existing App Footer */}
      <Footer />
    </div>
  );
}
