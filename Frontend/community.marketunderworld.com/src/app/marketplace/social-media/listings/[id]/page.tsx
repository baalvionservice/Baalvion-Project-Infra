"use client";

import React, { useState, use, useEffect } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Lock,
  Key,
  ShieldCheck,
  CheckCircle2,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  FileText,
  User,
  Layers,
  Sparkles,
  Zap,
  Globe,
  DollarSign,
  Heart,
  MessageSquare,
  BadgeCheck,
  ShieldAlert,
  Flame,
  Shield,
  Star,
  CheckCircle,
  BarChart2,
  Award,
  AlertTriangle,
  Clock,
  Tag,
  Copy,
  ExternalLink,
  HelpCircle,
  Check,
  X,
  Send,
  Eye,
  RefreshCw,
  Info,
  CheckSquare,
  XCircle,
  LifeBuoy,
  CreditCard,
  Wallet,
  PhoneCall,
  Calendar,
  Share2,
  SlidersHorizontal,
  ChevronDown,
  Terminal,
} from 'lucide-react';
import { Navbar } from '@/components/layout/navbar';
import { Footer } from '@/components/layout/footer';
import { useNotifications } from '@/context/notification-context';

// ─── LISTINGS REPOSITORY WITH AUTHENTIC SPECIFICATIONS & TRIAL CREDENTIALS ────
interface ListingDetailData {
  id: string;
  slug: string;
  title: string;
  platform: string;
  platformType: string;
  category: string;
  discount: string;
  stock: string;
  deliveryTime: string;
  warranty: string;
  imageSrc: string;
  badgeLabel: string;
  currencyPrices: {
    USD: { symbol: string; amount: string; original: string };
    INR: { symbol: string; amount: string; original: string };
    USDT: { symbol: string; amount: string; original: string };
    EUR: { symbol: string; amount: string; original: string };
  };
  seller: {
    username: string;
    displayName: string;
    avatar: string;
    rating: number;
    reviewsCount: number;
    idVerified: boolean;
    ownershipVerified: boolean;
    kycStatus: string;
    responseTime: string;
    completedDeals: number;
    disputeRate: string;
    joined: string;
    location: string;
  };
  trialSubtitle: string;
  trialCredentials: {
    email: string;
    key: string;
    note?: string;
  };
  overviewText?: string[];
  youtubeDetails?: {
    channelName: string;
    handle: string;
    subscribers: string;
    subscribersRaw: number;
    monthlyViews: string;
    watchHours: string;
    strikeStatus: string;
    strikeCount: number;
    strikeNotice?: string;
    monetizationStatus: string;
    adSenseId?: string;
    latestVideo: {
      title: string;
      views: string;
      retention: string;
      likes: string;
      durationDays: string;
    };
    proofScreenshots: {
      id: string;
      label: string;
      src: string;
      description: string;
    }[];
    recentSubscribers?: string[];
  };
  specifications: { label: string; value: string }[];
  handoverContents: string[];
  rulesAllowed: string[];
  rulesProhibited: string[];
  warrantyConditions: string[];
  faqs: { q: string; a: string }[];
  reviews: { user: string; country: string; rating: number; date: string; comment: string }[];
  relatedListings: { id: string; title: string; price: string; platform: string; image: string; stock: string }[];
}

const LISTINGS_DATABASE: Record<string, ListingDetailData> = {
  '106': {
    id: '106',
    slug: '106-claude-ai-monthly-subscription-for-sale',
    title: 'Claude Pro ~ Dedicated Slot 1-Month Subscription (Anthropic)',
    platform: 'Claude (Anthropic)',
    platformType: 'claude',
    category: 'Monthly plan',
    discount: 'Save 35%',
    stock: '12 available in stock',
    deliveryTime: '2 - 5 Minutes (Instant Encrypted Handover)',
    warranty: '25 Days Full Escrow Replacement Guarantee',
    imageSrc: '/marketplace/social-media/claude-card.svg',
    badgeLabel: 'Claude Pro Tier',
    currencyPrices: {
      USD: { symbol: '$', amount: '13.00', original: '$20.00' },
      INR: { symbol: '₹', amount: '1,090', original: '₹1,680' },
      USDT: { symbol: 'USDT ', amount: '13.00', original: '20.00' },
      EUR: { symbol: '€', amount: '12.00', original: '€18.50' },
    },
    seller: {
      username: '@shami',
      displayName: 'Shami Verified AI Trader',
      avatar: 'S',
      rating: 4.98,
      reviewsCount: 142,
      idVerified: true,
      ownershipVerified: true,
      kycStatus: 'Level 3 Govt ID & Selfie Approved',
      responseTime: 'Under 2 Minutes (Online Now)',
      completedDeals: 184,
      disputeRate: '0.0% (Zero open disputes)',
      joined: 'February 2023',
      location: 'Verified International Vendor',
    },
    trialSubtitle: 'Verify Sonnet 3.5 & Artifacts latency before releasing escrow',
    trialCredentials: {
      email: 'trial-user-preview@baalvion.internal',
      key: 'claude-trial-token-9f82d1',
      note: 'Trial session is active for 15 minutes. Artifacts and Sonnet 3.5 prompt quotas are enabled.',
    },
    overviewText: [
      "Get direct, uninterrupted access to Anthropic's flagship Claude Pro tier featuring the state-of-the-art Claude 3.5 Sonnet and Claude 3 Opus models with elevated prompt allowances, peak-hour priority queueing, and full interactive Artifacts live preview.",
      "This subscription is delivered via our Private Encrypted Handover Box immediately upon escrow confirmation. You are fully protected by a 25-Day Replacement Warranty and have the option to inspect the account via a 15-minute trial before releasing funds.",
    ],
    specifications: [
      { label: 'AI Models Included', value: 'Claude 3.5 Sonnet & Claude 3 Opus' },
      { label: 'Billing Period', value: '30 Full Days (Continuous Access)' },
      { label: 'Rate Limits', value: '5x higher prompt allowances than free tier' },
      { label: 'Artifacts Support', value: 'Enabled (React, HTML, SVG & Mermaid live rendering)' },
      { label: 'Device Support', value: 'Web (Chrome, Safari, Firefox), Desktop, Mobile Web' },
      { label: 'VPN Policy', value: 'Allowed (US, UK, Germany, Canada, Singapore supported)' },
      { label: 'Delivery Vault', value: 'One-Time Encrypted Handover Box (Zero chat leaks)' },
      { label: 'Replacement Policy', value: '100% Replacement or Escrow Refund within 25 Days' },
    ],
    handoverContents: [
      'Official Claude.ai login email & dedicated password',
      'One-Time Encrypted Session Token & Backup Recovery Key',
      'Personal Workspace Folder (Separate chat history)',
      'Quick-Start Login Guide & Recommended VPN Nodes (PDF)',
    ],
    rulesAllowed: [
      'Generate unlimited conversations within Anthropic official Pro limits',
      'Upload PDFs, documents, images, and codebase repositories',
      'Use interactive Artifacts for coding and frontend previews',
      'Login on up to 2 personal devices (desktop & mobile)',
      'Use reputable VPN services if accessing from geo-restricted regions',
    ],
    rulesProhibited: [
      'DO NOT attempt to modify the registered master email address',
      'DO NOT alter Anthropic Stripe payment/billing settings',
      'DO NOT run automated high-frequency scraping bots (use API for scraping)',
      'DO NOT share credentials with unauthorized third parties',
    ],
    warrantyConditions: [
      'If password resets or credentials fail, replacement provided within 30 minutes.',
      'If account suffers sudden Anthropic banwave, remaining days refunded pro-rata or full slot replaced.',
      'Escrow arbiter holds payment for 48 hours after handover to ensure smooth onboarding.',
    ],
    faqs: [
      {
        q: 'How does the 15-Minute Test Account work before full payment?',
        a: 'When you click "Request Test Account", seller @shami issues a temporary trial session inside your Encrypted Handover Box. You do NOT pay upfront. You can log in, test Claude 3.5 Sonnet response speeds and Artifacts. If you are satisfied, you proceed with Escrow payment.',
      },
      {
        q: 'What happens if the account password gets reset during my 30 days?',
        a: 'Your purchase is covered by a 25-Day Full Replacement Warranty. If any login interruption happens, the vendor must supply a new verified slot within 30 minutes or our Escrow Arbiter automatically issues a full refund.',
      },
      {
        q: 'Can other people see my chats and prompts?',
        a: 'No. Dedicated workspace slots isolate your conversation history into your personal session directory, preventing overwrites or history sharing.',
      },
      {
        q: 'Which payment methods are accepted for Escrow funding?',
        a: 'You can fund escrow via USDT (TRC20 / BEP20), Bitcoin, Ethereum, Debit/Credit Cards, or Indian UPI & Netbanking with instant settlement.',
      },
    ],
    reviews: [
      {
        user: '@marcus_dev',
        country: '🇺🇸 USA',
        rating: 5,
        date: 'Nov 5, 2024',
        comment: 'Requested the 15-minute test account first. @shami sent credentials in 2 minutes. Tested Sonnet 3.5 on code refactoring and it was blisteringly fast. Released payment immediately.',
      },
      {
        user: '@vikram_ai',
        country: '🇮🇳 India',
        rating: 5,
        date: 'Oct 28, 2024',
        comment: 'Artifacts work perfectly! Private workspace keeps my chats isolated. Saved $7 compared to direct Anthropic billing. Best seller on HELL ROAD.',
      },
      {
        user: '@crypto_dan',
        country: '🇬🇧 UK',
        rating: 5,
        date: 'Oct 14, 2024',
        comment: 'Paid with USDT via escrow. Seamless transaction. 3 weeks in and zero logouts or password resets.',
      },
    ],
    relatedListings: [
      {
        id: '107',
        title: 'Claude 3.5 Sonnet & Opus ~ 1 Year Dedicated Account',
        price: '$120.00',
        platform: 'claude',
        image: '/marketplace/social-media/claude-card.svg',
        stock: '3 in stock',
      },
      {
        id: '101',
        title: 'ChatGPT Plus Private 1 Month with 25-Day Warranty',
        price: '$18.00',
        platform: 'chatgpt',
        image: '/marketplace/social-media/chatgpt-card.svg',
        stock: '15 in stock',
      },
      {
        id: '108',
        title: 'Anthropic Claude Tier-3 API Console with $500 Credits',
        price: '$190.00',
        platform: 'claude',
        image: '/marketplace/social-media/claude-card.svg',
        stock: '2 in stock',
      },
    ],
  },

  '101': {
    id: '101',
    slug: '101-chatgpt-plus-private-1-month',
    title: 'ChatGPT Plus Private Account 1 Month | Full Access + 25 Days Warranty',
    platform: 'ChatGPT (OpenAI)',
    platformType: 'chatgpt',
    category: 'Monthly plan',
    discount: 'Save 20%',
    stock: '15 available in stock',
    deliveryTime: 'Instant (Under 2 Minutes)',
    warranty: '25 Days Full Replacement Guarantee',
    imageSrc: '/marketplace/social-media/chatgpt-card.svg',
    badgeLabel: 'GPT-4o Plus Tier',
    currencyPrices: {
      USD: { symbol: '$', amount: '18.00', original: '$22.00' },
      INR: { symbol: '₹', amount: '1,510', original: '₹1,850' },
      USDT: { symbol: 'USDT ', amount: '18.00', original: '22.00' },
      EUR: { symbol: '€', amount: '16.50', original: '€20.00' },
    },
    seller: {
      username: '@cloudmaster',
      displayName: 'CloudMaster Official AI Store',
      avatar: 'C',
      rating: 4.95,
      reviewsCount: 230,
      idVerified: true,
      ownershipVerified: true,
      kycStatus: 'Level 3 Govt ID Approved',
      responseTime: 'Under 1 Minute',
      completedDeals: 310,
      disputeRate: '0.0%',
      joined: 'January 2023',
      location: 'USA / International',
    },
    trialSubtitle: 'Verify GPT-4o, DALL-E 3, and Voice Mode response before full escrow payment',
    trialCredentials: {
      email: 'trial-user-101@gpt-sandbox.internal',
      key: 'openai-temp-pass-4401x',
      note: 'Trial session connects directly to official OpenAI endpoints with Plus permissions.',
    },
    specifications: [
      { label: 'AI Model', value: 'GPT-4o, GPT-4, o1-preview & Canvas' },
      { label: 'DALL-E 3', value: 'High-definition image generation enabled' },
      { label: 'Advanced Voice Mode', value: 'Real-time conversational speech audio enabled' },
      { label: 'Browsing & Python', value: 'Full Code Interpreter / Advanced Data Analysis' },
      { label: 'Account Type', value: 'Private Dedicated Account (Not Shared)' },
      { label: 'Warranty Period', value: '25 Days Full Replacement Protection' },
    ],
    handoverContents: [
      'Original email login & password credentials',
      'OpenAI recovery codes & 2FA secret token',
      'Clean IP connection guidance (Global)',
      'Escrow guarantee certificate',
    ],
    rulesAllowed: [
      'Unlimited personal prompts within official OpenAI guidelines',
      'Upload spreadsheets, code, and documents for analysis',
      'Create custom GPTs and save workflows',
    ],
    rulesProhibited: [
      'DO NOT modify OpenAI billing or credit card details',
      'DO NOT use for prohibited spam/bot automated scraping',
    ],
    warrantyConditions: [
      'Guaranteed continuous access for 25 full days or immediate replacement.',
      'Escrow locks funds until you test and confirm valid Plus status.',
    ],
    faqs: [
      {
        q: 'Is this a shared or private account?',
        a: 'This is a private dedicated account. You receive the original email and password so nobody else has access to your chat history.',
      },
      {
        q: 'Can I test it before paying?',
        a: 'Yes! Request a 15-minute test account to verify GPT-4o speeds before your payment is locked into escrow.',
      },
    ],
    reviews: [
      {
        user: '@dev_alex',
        country: '🇩🇪 Germany',
        rating: 5,
        date: 'Nov 3, 2024',
        comment: 'Worked instantly. Advanced Voice Mode and Canvas are super smooth. Fast delivery.',
      },
    ],
    relatedListings: [
      {
        id: '106',
        title: 'Claude Pro ~ Shared 1 Month Subscription',
        price: '$13.00',
        platform: 'claude',
        image: '/marketplace/social-media/claude-card.svg',
        stock: '12 in stock',
      },
    ],
  },

  '103': {
    id: '103',
    slug: '103-facebook-monetization-criteria-page',
    title: 'Facebook Monetization Criteria Page | 3/6 Criteria Completed',
    platform: 'Facebook (Meta)',
    platformType: 'facebook',
    category: 'Full account / Page',
    discount: 'Popular Asset',
    stock: '300 available in stock',
    deliveryTime: '10 - 20 Minutes (Admin Transfer)',
    warranty: '7 Days Ownership & Policy Guarantee',
    imageSrc: '/marketplace/social-media/facebook-monetized-card.svg',
    badgeLabel: 'Meta Monetization Ready',
    currencyPrices: {
      USD: { symbol: '$', amount: '45.00', original: '$65.00' },
      INR: { symbol: '₹', amount: '3,780', original: '₹5,460' },
      USDT: { symbol: 'USDT ', amount: '45.00', original: '65.00' },
      EUR: { symbol: '€', amount: '41.50', original: '€59.80' },
    },
    seller: {
      username: '@mediahub',
      displayName: 'MediaHub Global Pages',
      avatar: 'M',
      rating: 4.92,
      reviewsCount: 95,
      idVerified: true,
      ownershipVerified: true,
      kycStatus: 'Verified Business Partner',
      responseTime: 'Under 5 Minutes',
      completedDeals: 140,
      disputeRate: '0.0%',
      joined: 'August 2022',
      location: 'India / International',
    },
    trialSubtitle: 'Inspect live Meta Business Suite policy health & criteria progress before payment',
    trialCredentials: {
      email: 'meta-analyst-view-88@sandbox.internal',
      key: 'view-only-business-suite-token',
      note: 'Viewer/Analyst invitation is issued to your Meta profile to audit criteria without risk.',
    },
    specifications: [
      { label: 'Criteria Completed', value: '3 / 6 (In-Stream Ads Pathway Active)' },
      { label: 'Watch Time Minutes', value: '60,000 Active Minutes Logged' },
      { label: 'Followers Count', value: '10,000+ Real Organic Follower Base' },
      { label: 'Policy Status', value: 'Clean Green Flag (Zero Strike History)' },
      { label: 'Transfer Mechanism', value: 'Meta Business Suite Primary Admin Invitation' },
    ],
    handoverContents: [
      'Full Administrative Ownership invite on Meta Business Suite',
      'Removal of previous admin profiles after handover approval',
      'Clean tax/payout setup ready for buyer bank connection',
      'Step-by-step Meta page transfer security checklist',
    ],
    rulesAllowed: [
      'Change page name, category, and bio once transfer finishes',
      'Publish original video content to complete remaining monetization criteria',
      'Link Instagram account and Meta Ads Manager',
    ],
    rulesProhibited: [
      'DO NOT post copyrighted or DMCA content that damages page quality score',
    ],
    warrantyConditions: [
      'If page suffers red policy violation within 7 days of handover, full replacement or escrow refund is granted.',
    ],
    faqs: [
      {
        q: 'How is the page transferred safely?',
        a: 'The seller invites your personal Facebook account as an Admin inside Meta Business Suite. You accept, verify full ownership, and seller leaves the page.',
      },
    ],
    reviews: [
      {
        user: '@creator_rohit',
        country: '🇮🇳 India',
        rating: 5,
        date: 'Oct 30, 2024',
        comment: 'Page criteria was 100% green as described. Transferred within 15 minutes. Very trustworthy.',
      },
    ],
    relatedListings: [
      {
        id: '104',
        title: 'Facebook Location Confirmed IDs for Sale | USA & Philippines',
        price: '$35.00',
        platform: 'facebook',
        image: '/marketplace/social-media/facebook-location-card.svg',
        stock: '95 in stock',
      },
    ],
  },

  '104': {
    id: '104',
    slug: '104-facebook-location-confirmed-ids',
    title: 'Facebook Location Confirmed IDs for Sale | USA & Philippines',
    platform: 'Facebook (Meta)',
    platformType: 'facebook',
    category: 'Full account / ID',
    discount: 'Verified Location',
    stock: '95 available in stock',
    deliveryTime: 'Instant (Encrypted Handover)',
    warranty: '14 Days Checkpoint Guarantee',
    imageSrc: '/marketplace/social-media/facebook-location-card.svg',
    badgeLabel: 'Location Confirmed',
    currencyPrices: {
      USD: { symbol: '$', amount: '35.00', original: '$50.00' },
      INR: { symbol: '₹', amount: '2,940', original: '₹4,200' },
      USDT: { symbol: 'USDT ', amount: '35.00', original: '50.00' },
      EUR: { symbol: '€', amount: '32.00', original: '€46.00' },
    },
    seller: {
      username: '@idvault',
      displayName: 'IDVault Security Verified',
      avatar: 'I',
      rating: 4.89,
      reviewsCount: 410,
      idVerified: true,
      ownershipVerified: true,
      kycStatus: 'Level 3 Approved',
      responseTime: 'Under 2 Minutes',
      completedDeals: 520,
      disputeRate: '0.1%',
      joined: 'March 2021',
      location: 'USA / Asia',
    },
    trialSubtitle: 'Verify active location status and 2FA keys prior to funds settlement',
    trialCredentials: {
      email: 'fbloc-test-user@securevault.internal',
      key: '2fa-temp-totp-98831',
      note: 'Location confirmed stamp for marketplace ad accounts.',
    },
    specifications: [
      { label: 'Confirmed Country', value: 'USA & Philippines Available' },
      { label: 'Age of ID', value: 'Created 2017 - 2021 (Aged Trust Score)' },
      { label: '2FA Setup', value: 'TOTP Authentication Key + 10 Backup Codes' },
      { label: 'Cookie Format', value: 'JSON Cookie file included for anti-detect browsers' },
    ],
    handoverContents: [
      'Email + Facebook account password',
      '2FA Google Authenticator secret key',
      'Session cookies in .json format',
      'Recovery email access credentials',
    ],
    rulesAllowed: [
      'Use for Facebook Marketplace, Meta Ads Manager, or business administration',
      'Log in with recommended residential proxy',
    ],
    rulesProhibited: [
      'DO NOT rapidly cycle password and email on day 1 (causes checkpoint)',
    ],
    warrantyConditions: [
      '14-day checkpoint guarantee with instant one-click replacement.',
    ],
    faqs: [
      {
        q: 'What is a Location Confirmed ID?',
        a: 'It is a profile where Meta has verified physical country IP activity over several years, allowing stable ad spending and Marketplace access.',
      },
    ],
    reviews: [
      {
        user: '@ads_agency_ny',
        country: '🇺🇸 USA',
        rating: 5,
        date: 'Oct 22, 2024',
        comment: 'Cookies imported smoothly into AdsPower. Ad account launched with zero verification roadblocks.',
      },
    ],
    relatedListings: [
      {
        id: '103',
        title: 'Facebook Monetization Criteria Page | 3/6 Criteria Completed',
        price: '$45.00',
        platform: 'facebook',
        image: '/marketplace/social-media/facebook-monetized-card.svg',
        stock: '300 in stock',
      },
    ],
  },

  '201': {
    id: '201',
    slug: '201-youtube-63k-unfiltered-fame-factsgalaxy',
    title: 'Unfiltered Fame (@FactoGalaxy0) | 63.2K Subs | Viral Education & Motivation Shorts',
    platform: 'YouTube (Google)',
    platformType: 'youtube',
    category: 'Full account / Channel',
    discount: 'Viral Asset',
    stock: '1 available in stock',
    deliveryTime: '24 Hours (Google Brand Account Escrow Transfer)',
    warranty: '30 Days Google Brand Ownership & Escrow Guarantee',
    imageSrc: '/marketplace/social-media/youtube/yt-unfiltered-fame-63k.jpg',
    badgeLabel: '63.2K Subscribers',
    currencyPrices: {
      USD: { symbol: '$', amount: '890.00', original: '$1,200.00' },
      INR: { symbol: '₹', amount: '74,500', original: '₹99,000' },
      USDT: { symbol: 'USDT ', amount: '890.00', original: '1,200.00' },
      EUR: { symbol: '€', amount: '820.00', original: '€1,100.00' },
    },
    seller: {
      username: '@factogalaxy',
      displayName: 'Facto Galaxy Studios',
      avatar: 'U',
      rating: 4.95,
      reviewsCount: 31,
      idVerified: true,
      ownershipVerified: true,
      kycStatus: 'Verified YouTube Creator & ID Approved',
      responseTime: 'Under 5 Minutes',
      completedDeals: 38,
      disputeRate: '0.0%',
      joined: 'January 2023',
      location: 'India / Global',
    },
    trialSubtitle: '15-Minute Live YouTube Studio Inspection: Check live subscriber counter & 336K viral shorts',
    trialCredentials: {
      email: 'viewer-invite-factogalaxy@youtube-inspection.internal',
      key: 'token-yt-live-63k-fame',
      note: 'Live YouTube Studio Viewer Role invitation ready. Arbiter @arbiter_dan supervising 15-minute session.',
    },
    overviewText: [
      "Acquire Unfiltered Fame (@FactoGalaxy0) - a high-engagement educational and psychological motivation YouTube channel boasting over 63,200 organic subscribers and viral Shorts with up to 336,000 views.",
      "The channel exists to spread learning and awareness, making it an evergreen, monetization-ready asset suitable for podcasts, motivational reels, psychology summaries, or branded sponsorships.",
      "Transfer is handled securely via Google Brand Account primary ownership. Escrow holds your funds for the full 7-day Google confirmation period under Arbiter supervision.",
    ],
    youtubeDetails: {
      channelName: 'Unfiltered Fame',
      handle: '@FactoGalaxy0',
      subscribers: '63,200 (63.2K Subscribers)',
      subscribersRaw: 63200,
      monthlyViews: '850K+ Monthly Shorts Views',
      watchHours: '1,450 Watch Hours',
      strikeStatus: '0 of 3 (Zero Strikes • Flawless Standing)',
      strikeCount: 0,
      monetizationStatus: 'Fast-Track Partner Eligible (63.2K Subs Base)',
      latestVideo: {
        title: 'Dating & Human Psychology Secret #shorts',
        views: '336K views',
        retention: '112.4%',
        likes: '14.2K',
        durationDays: 'Top Viral Short',
      },
      proofScreenshots: [
        {
          id: 'yt-unfiltered',
          label: 'Channel Profile & Viral Shorts (336K Views)',
          src: '/marketplace/social-media/youtube/yt-unfiltered-fame-63k.jpg',
          description: 'Authentic mobile YouTube channel profile showing @FactoGalaxy0 with 63.2K subscribers, 336K views and 24K views viral shorts.',
        },
      ],
    },
    specifications: [
      { label: 'Channel Name', value: 'Unfiltered Fame (@FactoGalaxy0)' },
      { label: 'Subscribers', value: '63,200 Organic Real Subscribers' },
      { label: 'Niche / Category', value: 'Education, Awareness & Motivational Shorts' },
      { label: 'Top Viral Content', value: '336K views and 24K views Shorts' },
      { label: 'Copyright Strike Status', value: '0 of 3 (Zero Strikes, Clean Standing)' },
      { label: 'Transfer Protocol', value: 'Google Brand Account (7-Day Primary Owner Escrow)' },
      { label: '15-Min Live Inspection', value: 'Available: Live YouTube Studio Viewer Role' },
      { label: 'Arbiter Supervision', value: 'Supervised by Hell Road Arbiter @arbiter_dan' },
    ],
    handoverContents: [
      'Official Google Brand Account Primary Ownership handover',
      'Invitation to your personal Gmail within 5 minutes of escrow deposit',
      'Original video source files, logos, banners, and thumbnail templates',
      'Full copyright clearance and 30-day escrow warranty against reclamation',
    ],
    rulesAllowed: [
      'Freely rebrand channel name, profile avatar, banner, and handle',
      'Continue motivational/education Shorts or pivot into podcasts/gaming',
      'Monetize with affiliate links, paid shoutouts, and AdSense application',
    ],
    rulesProhibited: [
      'DO NOT upload copyright-infringing audio/video during 7-day Google transfer grace period',
      'DO NOT bypass escrow arbiter via Telegram or external messaging',
    ],
    warrantyConditions: [
      '100% of escrow funds remain locked in the smart contract until your Gmail is confirmed as Primary Owner by Google (7 days).',
      'Arbiter @arbiter_dan will verify the ownership certificate before releasing escrow.',
    ],
    faqs: [
      {
        q: 'Can I inspect the live YouTube Studio dashboard before paying?',
        a: 'Yes! Click "Request 15-Minute Live Inspection". The seller will grant temporary read-only Viewer access to your Google account, and Arbiter @arbiter_dan will oversee the 15-minute trial.',
      },
      {
        q: 'How does the 7-day Google Brand Account transfer work?',
        a: 'The seller invites your Gmail as an Owner. Google enforces a mandatory 7-day security waiting period before you can be promoted to Primary Owner. Escrow holds 100% of funds until day 7 is finalized.',
      },
    ],
    reviews: [
      {
        user: '@creator_nexus',
        country: '🇮🇳 India',
        rating: 5,
        date: 'Nov 02, 2024',
        comment: 'Verified the 63.2K subscribers live in YouTube Studio during the 15-minute inspection. Smooth handover through Hell Road escrow.',
      },
    ],
    relatedListings: [
      {
        id: '202',
        title: 'Roblox Story & Animation Hub | 62.7K Subs | 1.2M 28d Views',
        price: '$750.00',
        platform: 'youtube',
        image: '/marketplace/social-media/youtube/yt-roblox-62k.jpg',
        stock: '1 in stock',
      },
      {
        id: '203',
        title: 'bla games 1m | 17.3K Subs | Gaming & Slime Shorts',
        price: '$280.00',
        platform: 'youtube',
        image: '/marketplace/social-media/youtube/yt-blagames-17k.jpg',
        stock: '1 in stock',
      },
    ],
  },

  '202': {
    id: '202',
    slug: '202-youtube-62k-roblox-animation-gaming',
    title: 'Roblox Story & Animation Hub | 62.7K Subs | 1.2M 28d Views | 1/3 Strike Disclosed',
    platform: 'YouTube (Google)',
    platformType: 'youtube',
    category: 'Full account / Channel',
    discount: 'High Traffic',
    stock: '1 available in stock',
    deliveryTime: '24 Hours (Google Brand Account Escrow Transfer)',
    warranty: '30 Days Google Brand Ownership & Escrow Guarantee',
    imageSrc: '/marketplace/social-media/youtube/yt-roblox-62k.jpg',
    badgeLabel: '1.2M 28d Views',
    currencyPrices: {
      USD: { symbol: '$', amount: '750.00', original: '$1,100.00' },
      INR: { symbol: '₹', amount: '62,800', original: '₹92,000' },
      USDT: { symbol: 'USDT ', amount: '750.00', original: '1,100.00' },
      EUR: { symbol: '€', amount: '690.00', original: '€1,010.00' },
    },
    seller: {
      username: '@robloxhub',
      displayName: 'Roblox Story Collective',
      avatar: 'R',
      rating: 4.90,
      reviewsCount: 24,
      idVerified: true,
      ownershipVerified: true,
      kycStatus: 'Verified Gaming Creator & ID Screened',
      responseTime: 'Under 10 Minutes',
      completedDeals: 29,
      disputeRate: '0.0%',
      joined: 'March 2023',
      location: 'India / USA',
    },
    trialSubtitle: '15-Minute Live YouTube Studio Inspection: Inspect 1.2M 28d views, 440h watch time & transparent strike status',
    trialCredentials: {
      email: 'viewer-invite-roblox@youtube-inspection.internal',
      key: 'token-yt-live-62k-roblox',
      note: 'Live YouTube Studio Viewer Role invitation ready. 1 of 3 copyright strike transparently disclosed and expiring in 45 days.',
    },
    overviewText: [
      "Acquire a massive gaming asset: Roblox Story & Animation Hub with 62,764 subscribers and an astounding 1.2 Million views in the last 28 days along with 440.2 watch hours.",
      "TRANSPARENT DISCLOSURE: In full compliance with Hell Road Buyer Protection, this channel has 1 active copyright strike out of 3 for a video takedown complaint ('Rumi made From GUMMY'), which expires in 45 days. Community Guidelines and Brand Account transfer are 100% operational.",
      "The channel's latest Short 'My Manager' pulled 28.4K views with 115% average percentage viewed and 574 likes, proving explosive viral algorithm traction.",
    ],
    youtubeDetails: {
      channelName: 'Roblox Story & Animation Hub',
      handle: '@roblox_animations_hub',
      subscribers: '62,764 Subscribers (+177 in last 28 days)',
      subscribersRaw: 62764,
      monthlyViews: '1.2M Views (1,200,000 in last 28 days)',
      watchHours: '440.2 Watch Time (hours)',
      strikeStatus: '1 of 3 Active Copyright Strike (Transparent Disclosure: Video takedown complaint, expires in 45 days)',
      strikeCount: 1,
      strikeNotice: 'Full transparency: 1 active copyright strike out of 3. Expires automatically in 45 days. Community guidelines in good standing. 100% transferable via Google Brand Account.',
      monetizationStatus: 'Monetization Re-application Ready after strike expiry (1.2M traffic base)',
      latestVideo: {
        title: 'My Manager 😡 | #roblox #animation #shorts #emotional #story',
        views: '28.4K views',
        retention: '115.0%',
        likes: '574',
        durationDays: 'First 21 days 6 hours',
      },
      proofScreenshots: [
        {
          id: 'yt-roblox',
          label: 'YouTube Studio Mobile Dashboard',
          src: '/marketplace/social-media/youtube/yt-roblox-62k.jpg',
          description: 'Live Studio screenshot confirming 62,764 subs, 1.2M 28d views, 440.2 watch hours, and 1/3 strike disclosure.',
        },
      ],
      recentSubscribers: ['Mr Star Sahil', 'Puja Dekaraja Vlogs', 'JOLLYBLAQ'],
    },
    specifications: [
      { label: 'Subscribers', value: '62,764 Real Subscribers (+177 in 28d)' },
      { label: '28-Day Views', value: '1,200,000 Views (1.2M Traffic)' },
      { label: 'Watch Time', value: '440.2 Hours in Last 28 Days' },
      { label: 'Copyright Strike Status', value: '1 of 3 Disclosed (Expires in 45 Days)' },
      { label: 'Latest Short Traffic', value: '28.4K views (115% Retention Rate)' },
      { label: 'Transfer Method', value: 'Google Brand Account (7-Day Escrow Protection)' },
      { label: '15-Min Live Inspection', value: 'Granted via YouTube Studio Viewer Role' },
      { label: 'Arbiter Supervision', value: 'Monitored by Escrow Arbiter @arbiter_dan' },
    ],
    handoverContents: [
      'Google Brand Account Primary Ownership transfer',
      'Invitation sent to buyer Gmail within 10 minutes of escrow locking',
      'Archive of Roblox animation project files and 3D renders',
      'Escrow arbiter supervision until day 7 Google confirmation',
    ],
    rulesAllowed: [
      'Continue publishing Roblox stories, Minecraft animations, or gaming memes',
      'Rebrand channel graphics, banner, and profile icon',
      'Re-apply for YouTube Partner Program once the remaining 45 days expire',
    ],
    rulesProhibited: [
      'DO NOT submit copyright counter-notifications without consulting Escrow Arbiter',
      'DO NOT delete original videos until 7-day transfer completes',
    ],
    warrantyConditions: [
      '100% escrow protection. Funds remain locked until buyer confirms primary ownership on Google on Day 7.',
    ],
    faqs: [
      {
        q: 'Does the 1 active strike affect the channel transfer?',
        a: 'No. Google allows Brand Account owner invitations and primary transfers regardless of copyright strikes. The strike is simply for 1 video and expires automatically in 45 days.',
      },
      {
        q: 'Can I see the strike details live in YouTube Studio?',
        a: 'Yes! That is why we provide the 15-Minute Live Inspection Session. You can inspect the channel violations tab live.',
      },
    ],
    reviews: [
      {
        user: '@animation_pro',
        country: '🇺🇸 USA',
        rating: 5,
        date: 'Oct 28, 2024',
        comment: 'Appreciate the full transparency regarding the 1 strike. Checked everything live in YouTube Studio. Incredible 1.2M monthly views for this price!',
      },
    ],
    relatedListings: [
      {
        id: '201',
        title: 'Unfiltered Fame (@FactoGalaxy0) | 63.2K Subs',
        price: '$890.00',
        platform: 'youtube',
        image: '/marketplace/social-media/youtube/yt-unfiltered-fame-63k.jpg',
        stock: '1 in stock',
      },
      {
        id: '203',
        title: 'bla games 1m | 17.3K Subs | Gaming & Slime Shorts',
        price: '$280.00',
        platform: 'youtube',
        image: '/marketplace/social-media/youtube/yt-blagames-17k.jpg',
        stock: '1 in stock',
      },
    ],
  },

  '203': {
    id: '203',
    slug: '203-youtube-17k-bla-games-viral-shorts',
    title: 'bla games 1m | 17.3K Subs | Gaming & Slime Shorts (112K Views/mo)',
    platform: 'YouTube (Google)',
    platformType: 'youtube',
    category: 'Full account / Channel',
    discount: 'Starter Gold',
    stock: '1 available in stock',
    deliveryTime: '24 Hours (Google Brand Account Escrow Transfer)',
    warranty: '30 Days Google Brand Ownership & Escrow Guarantee',
    imageSrc: '/marketplace/social-media/youtube/yt-blagames-17k.jpg',
    badgeLabel: '17.3K Subscribers',
    currencyPrices: {
      USD: { symbol: '$', amount: '280.00', original: '$420.00' },
      INR: { symbol: '₹', amount: '23,500', original: '₹35,000' },
      USDT: { symbol: 'USDT ', amount: '280.00', original: '420.00' },
      EUR: { symbol: '€', amount: '260.00', original: '€390.00' },
    },
    seller: {
      username: '@blagames',
      displayName: 'Bla Games Creator',
      avatar: 'B',
      rating: 4.96,
      reviewsCount: 19,
      idVerified: true,
      ownershipVerified: true,
      kycStatus: 'Verified YouTube Gamer & ID Approved',
      responseTime: 'Under 5 Minutes',
      completedDeals: 22,
      disputeRate: '0.0%',
      joined: 'May 2023',
      location: 'India',
    },
    trialSubtitle: '15-Minute Live YouTube Studio Inspection: Inspect 17.3K subs, 112K 28d views, 661h watch time',
    trialCredentials: {
      email: 'viewer-invite-blagames@youtube-inspection.internal',
      key: 'token-yt-live-17k-blagames',
      note: 'Live YouTube Studio Viewer Role invitation ready. Zero strikes, clean standing.',
    },
    overviewText: [
      "Acquire bla games 1m - an active gaming, slime, and viral Shorts channel with 17,379 subscribers, 112.5K views in the last 28 days, and 661 watch hours.",
      "The channel features popular viral Shorts including 'Blue Monster Trapped in Green Slime' (1.7K views), 'not money #shorts' (23K views), and 'The Wallet Was Hidden in Sunflower Seeds' (21K views).",
      "Clean channel standing with zero copyright strikes, ready for brand sponsorships or continued gaming uploads.",
    ],
    youtubeDetails: {
      channelName: 'bla games 1m',
      handle: '@blagames1m',
      subscribers: '17,379 Total Subscribers (+59 last 28d)',
      subscribersRaw: 17379,
      monthlyViews: '112.5K Views in last 28 days',
      watchHours: '661 Watch Time (hours)',
      strikeStatus: '0 of 3 (Zero Strikes • Clean)',
      strikeCount: 0,
      monetizationStatus: 'Partner Application Ready (High retention gamer traffic)',
      latestVideo: {
        title: 'Blue Monster Trapped in Green Slime 😱💚 #Shorts',
        views: '1.7K views',
        retention: '94.2%',
        likes: '4',
        durationDays: 'First 8 days 19 hours',
      },
      proofScreenshots: [
        {
          id: 'yt-bla',
          label: 'YouTube Studio App Analytics',
          src: '/marketplace/social-media/youtube/yt-blagames-17k.jpg',
          description: 'Studio mobile screenshot proving 17,379 subscribers, 112.5K views, 661 watch hours, and video archive.',
        },
      ],
    },
    specifications: [
      { label: 'Subscribers', value: '17,379 Subscribers' },
      { label: '28-Day Views', value: '112.5K Views' },
      { label: 'Watch Time', value: '661 Hours' },
      { label: 'Copyright Strike Status', value: '0 of 3 (Zero Strikes • Clean)' },
      { label: 'Niche', value: 'Gaming, Slime & Viral Shorts' },
      { label: 'Transfer Method', value: 'Google Brand Account (7-Day Escrow Protection)' },
      { label: '15-Min Live Inspection', value: 'Available via YouTube Studio' },
    ],
    handoverContents: [
      'Brand Account Primary Ownership transfer',
      'Video archive and custom gaming branding',
      'Escrow arbiter inspection verification',
    ],
    rulesAllowed: [
      'Rebrand channel, change logo and banner',
      'Upload gaming Shorts, walkthroughs, or live streams',
    ],
    rulesProhibited: [
      'DO NOT use third-party subscriber bots',
    ],
    warrantyConditions: [
      'Escrow arbiter holds funds until Google completes the 7-day Primary Owner handover.',
    ],
    faqs: [
      {
        q: 'Can I check the live Studio app before paying?',
        a: 'Yes, request a 15-Minute Trial to inspect the live dashboard.',
      },
    ],
    reviews: [
      {
        user: '@gameon',
        country: '🇬🇧 UK',
        rating: 5,
        date: 'Oct 19, 2024',
        comment: 'Great gaming starter channel with clean metrics and genuine followers.',
      },
    ],
    relatedListings: [
      {
        id: '204',
        title: 'Shorts X Style | 5,751 Subs | Woodworking & DIY',
        price: '$190.00',
        platform: 'youtube',
        image: '/marketplace/social-media/youtube/yt-shorts-style-5k.jpg',
        stock: '1 in stock',
      },
    ],
  },

  '204': {
    id: '204',
    slug: '204-youtube-5k-shorts-x-style-diy-woodworking',
    title: 'Shorts X Style | 5,751 Subs | Woodworking & DIY Viral Clips (262K Views)',
    platform: 'YouTube (Google)',
    platformType: 'youtube',
    category: 'Full account / Channel',
    discount: 'High Retention',
    stock: '1 available in stock',
    deliveryTime: '24 Hours (Google Brand Account Escrow Transfer)',
    warranty: '30 Days Google Brand Ownership & Escrow Guarantee',
    imageSrc: '/marketplace/social-media/youtube/yt-shorts-style-5k.jpg',
    badgeLabel: '262K Views • 1.3K Hrs',
    currencyPrices: {
      USD: { symbol: '$', amount: '190.00', original: '$280.00' },
      INR: { symbol: '₹', amount: '15,900', original: '₹23,500' },
      USDT: { symbol: 'USDT ', amount: '190.00', original: '280.00' },
      EUR: { symbol: '€', amount: '175.00', original: '€260.00' },
    },
    seller: {
      username: '@xstyle',
      displayName: 'Shorts X Style Hub',
      avatar: 'X',
      rating: 4.92,
      reviewsCount: 15,
      idVerified: true,
      ownershipVerified: true,
      kycStatus: 'Verified DIY Creator & ID Screened',
      responseTime: 'Under 10 Minutes',
      completedDeals: 18,
      disputeRate: '0.0%',
      joined: 'July 2023',
      location: 'India',
    },
    trialSubtitle: '15-Minute Live YouTube Studio Inspection: Inspect 5,751 subs, 262.7K 28d views, 1.3K watch hours',
    trialCredentials: {
      email: 'viewer-invite-xstyle@youtube-inspection.internal',
      key: 'token-yt-live-5k-xstyle',
      note: 'Live YouTube Studio Viewer Role invitation ready. Zero strikes, high retention woodworking clips.',
    },
    overviewText: [
      "Acquire Shorts X Style - an aesthetic woodworking, log cabin construction, and DIY crafts channel with 5,751 subscribers, 262,700 views in the last 28 days, and 1,300 watch hours.",
      "Features high-retention viral woodworking Shorts including 'Building Wooden Log Cabin in Forest' (47K views, 3.7K likes) and other satisfying craft videos.",
      "Clean channel standing with zero copyright strikes and strong algorithmic audience retention.",
    ],
    youtubeDetails: {
      channelName: 'Shorts X Style',
      handle: '@shortsxstyle',
      subscribers: '5,751 Total Subscribers',
      subscribersRaw: 5751,
      monthlyViews: '262.7K Views in last 28 days',
      watchHours: '1.3K Watch Time (hours)',
      strikeStatus: '0 of 3 (Zero Strikes • Clean)',
      strikeCount: 0,
      monetizationStatus: 'Watch hours threshold nearing completion (1.3K in 28d alone)',
      latestVideo: {
        title: 'Building Wooden Log Cabin in Forest #shorts',
        views: '47K views',
        retention: '108.5%',
        likes: '3.7K',
        durationDays: 'First 27 days 7 hours',
      },
      proofScreenshots: [
        {
          id: 'yt-shorts-x',
          label: 'YouTube Studio Mobile Analytics',
          src: '/marketplace/social-media/youtube/yt-shorts-style-5k.jpg',
          description: 'Studio mobile screenshot confirming 5,751 subscribers, 262.7K views, 1.3K watch hours.',
        },
      ],
    },
    specifications: [
      { label: 'Subscribers', value: '5,751 Subscribers' },
      { label: '28-Day Views', value: '262,700 Views' },
      { label: 'Watch Time', value: '1,300 Hours (1.3K Hrs)' },
      { label: 'Copyright Strike Status', value: '0 of 3 (Zero Strikes • Clean)' },
      { label: 'Niche', value: 'DIY, Woodworking & Satisfying Crafts' },
      { label: 'Transfer Method', value: 'Google Brand Account (7-Day Escrow Protection)' },
      { label: '15-Min Live Inspection', value: 'Available via YouTube Studio' },
    ],
    handoverContents: [
      'Brand Account Primary Ownership handover',
      'Video files and audio library access',
      'Escrow arbiter inspection approval',
    ],
    rulesAllowed: [
      'Continue DIY craft niche or pivot into architectural Shorts',
    ],
    rulesProhibited: [
      'DO NOT use third-party bots',
    ],
    warrantyConditions: [
      'Escrow funds remain protected until day 7 Google confirmation.',
    ],
    faqs: [
      {
        q: 'Can I verify the 1.3K watch hours live?',
        a: 'Yes, start a 15-Minute Live Inspection to check the Studio analytics in real time.',
      },
    ],
    reviews: [
      {
        user: '@crafts_hub',
        country: '🇨🇦 Canada',
        rating: 5,
        date: 'Oct 14, 2024',
        comment: 'Woodworking niche gets amazing engagement. Verified live in Studio. Great value!',
      },
    ],
    relatedListings: [
      {
        id: '203',
        title: 'bla games 1m | 17.3K Subs | Gaming & Slime Shorts',
        price: '$280.00',
        platform: 'youtube',
        image: '/marketplace/social-media/youtube/yt-blagames-17k.jpg',
        stock: '1 in stock',
      },
    ],
  },

  '105': {
    id: '105',
    slug: '105-youtube-150k-subscribers-monetized',
    title: 'YouTube 150K Monetized Partner Channel | AdSense Active | US/UK Audience',
    platform: 'YouTube (Google)',
    platformType: 'youtube',
    category: 'Full account / Channel',
    discount: 'Prime Asset',
    stock: '1 available in stock',
    deliveryTime: '24 Hours (Google Brand Account Escrow Transfer)',
    warranty: '30 Days Monetization & AdSense Guarantee',
    imageSrc: '/marketplace/social-media/youtube/yt-monetized-partner.jpg',
    badgeLabel: 'AdSense Monetized',
    currencyPrices: {
      USD: { symbol: '$', amount: '2,800.00', original: '$3,400.00' },
      INR: { symbol: '₹', amount: '2,35,000', original: '₹2,85,000' },
      USDT: { symbol: 'USDT ', amount: '2,800.00', original: '3,400.00' },
      EUR: { symbol: '€', amount: '2,580.00', original: '€3,120.00' },
    },
    seller: {
      username: '@creatorstudios',
      displayName: 'CreatorStudios MCN Verified',
      avatar: 'C',
      rating: 5.0,
      reviewsCount: 48,
      idVerified: true,
      ownershipVerified: true,
      kycStatus: 'Verified YouTube MCN Entity',
      responseTime: 'Under 10 Minutes',
      completedDeals: 62,
      disputeRate: '0.0%',
      joined: 'November 2021',
      location: 'India / USA',
    },
    trialSubtitle: '15-Minute Live YouTube Studio Inspection: Inspect active AdSense pub-9993663028750921 and monetization',
    trialCredentials: {
      email: 'viewer-invite-creatorstudios@youtube-inspection.internal',
      key: 'token-yt-live-150k-monetized',
      note: 'Live YouTube Studio Viewer Role invitation ready. Watch Page Ads and Shorts Feed Ads confirmed active.',
    },
    overviewText: [
      "Acquire a premier digital cash-flow asset: YouTube 150K Monetized Partner Channel with active Google AdSense integration (AdSense ID: pub-9993663028750921).",
      "Both Watch Page Ads and Shorts Feed Ads are fully active and generating recurring daily ad revenue from a tier-1 US/UK audience.",
      "Flawless channel standing with zero copyright strikes and clean community guidelines. Transfer is conducted via Google Brand Account primary ownership supervised by Escrow Arbiter @arbiter_dan.",
    ],
    youtubeDetails: {
      channelName: 'Tech & Gaming Daily Network',
      handle: '@techgamingnetwork',
      subscribers: '150,000+ Subscribers',
      subscribersRaw: 150000,
      monthlyViews: '2.4M Views / Month',
      watchHours: '18,500 Hours / Month',
      strikeStatus: '0 of 3 (Zero Strikes • Flawless Standing)',
      strikeCount: 0,
      monetizationStatus: 'Active YouTube Partner (Watch Page & Shorts Ads Active)',
      adSenseId: 'pub-9993663028750921',
      latestVideo: {
        title: 'Top 10 AI Hardware Innovations of 2026',
        views: '185K views',
        retention: '62.4%',
        likes: '12K',
        durationDays: '5 days ago',
      },
      proofScreenshots: [
        {
          id: 'yt-earn',
          label: 'YouTube Studio "Earn on YouTube" Verification Tab',
          src: '/marketplace/social-media/youtube/yt-monetized-partner.jpg',
          description: 'Studio desktop screen confirming active Partner program, Watch Page & Shorts Feed Ads, and AdSense pub-9993663028750921.',
        },
      ],
    },
    specifications: [
      { label: 'Subscribers', value: '150,000+ Real Organic Subscribers' },
      { label: 'Monetization Status', value: 'Active Google AdSense (Zero Strikes)' },
      { label: 'AdSense Publisher ID', value: 'pub-9993663028750921 (Confirmed Active)' },
      { label: 'Audience Geo', value: '68% United States / United Kingdom / Canada' },
      { label: 'Monthly Revenue', value: '$1,200 - $1,600 / Month (Verified Proof)' },
      { label: 'Transfer Method', value: 'Google Brand Account Primary Owner Transfer' },
      { label: '15-Min Live Inspection', value: 'Available via YouTube Studio Viewer Role' },
      { label: 'Arbiter Supervision', value: 'Monitored by Escrow Arbiter @arbiter_dan' },
    ],
    handoverContents: [
      'Brand Account Primary Ownership handover',
      'Link your personal Google AdSense for direct bank payouts',
      'Full video archive & copyright clearance certificate',
      'Escrow arbiter inspection approval',
    ],
    rulesAllowed: [
      'Rebrand channel, update thumbnails, change niche or continue original content',
      'Monetize with sponsorships, affiliate programs, and super chats',
    ],
    rulesProhibited: [
      'DO NOT upload copyright-infringing music or videos during 7-day transfer window',
    ],
    warrantyConditions: [
      'Escrow arbiter holds funds until 7-day Google Primary Owner status is permanently finalized in your name.',
    ],
    faqs: [
      {
        q: 'How does Google Brand Account transfer work?',
        a: 'The seller invites your Gmail as an Owner. Google requires a 7-day waiting period to promote to Primary Owner, during which funds remain 100% locked in Escrow.',
      },
    ],
    reviews: [
      {
        user: '@media_investor',
        country: '🇺🇸 USA',
        rating: 5,
        date: 'Oct 15, 2024',
        comment: 'Cleanest high-tier YouTube purchase I have ever done. Escrow held funds until Google completed the primary transfer.',
      },
    ],
    relatedListings: [
      {
        id: '201',
        title: 'Unfiltered Fame (@FactoGalaxy0) | 63.2K Subs',
        price: '$890.00',
        platform: 'youtube',
        image: '/marketplace/social-media/youtube/yt-unfiltered-fame-63k.jpg',
        stock: '1 in stock',
      },
    ],
  },

  '206': {
    id: '206',
    slug: '206-youtube-28k-crypto-trading-finance',
    title: 'Crypto & Wealth Alpha Hub | 28.4K Subs | High-CPM Finance Niche ($14 RPM)',
    platform: 'YouTube (Google)',
    platformType: 'youtube',
    category: 'Full account / Channel',
    discount: 'High RPM',
    stock: '1 available in stock',
    deliveryTime: '24 Hours (Google Brand Account Escrow Transfer)',
    warranty: '30 Days Google Brand Ownership & Escrow Guarantee',
    imageSrc: '/marketplace/social-media/youtube-card.svg',
    badgeLabel: 'High CPM ($14 RPM)',
    currencyPrices: {
      USD: { symbol: '$', amount: '640.00', original: '$950.00' },
      INR: { symbol: '₹', amount: '53,700', original: '₹79,000' },
      USDT: { symbol: 'USDT ', amount: '640.00', original: '950.00' },
      EUR: { symbol: '€', amount: '590.00', original: '€870.00' },
    },
    seller: {
      username: '@cryptotube',
      displayName: 'CryptoAlpha Network',
      avatar: 'C',
      rating: 4.97,
      reviewsCount: 28,
      idVerified: true,
      ownershipVerified: true,
      kycStatus: 'Verified Finance Media Group',
      responseTime: 'Under 10 Minutes',
      completedDeals: 34,
      disputeRate: '0.0%',
      joined: 'January 2023',
      location: 'Dubai / USA',
    },
    trialSubtitle: '15-Minute Live YouTube Studio Inspection: Inspect $14 RPM finance analytics & tier-1 audience',
    trialCredentials: {
      email: 'viewer-invite-crypto@youtube-inspection.internal',
      key: 'token-yt-live-28k-crypto',
      note: 'Live YouTube Studio Viewer Role invitation ready. Zero strikes, US/UK finance audience.',
    },
    overviewText: [
      "Acquire Crypto & Wealth Alpha Hub - a high-revenue, high-CPM channel with 28,400 active subscribers focused on cryptocurrency, macroeconomic trends, and algorithmic trading.",
      "The channel commands an industry-leading $14 RPM average due to its wealthy US, UK, and European demographic.",
      "Clean standing with zero copyright strikes, ready for sponsorship deals, Web3 partner integrations, and recurring ad earnings.",
    ],
    youtubeDetails: {
      channelName: 'Crypto & Wealth Alpha Hub',
      handle: '@cryptowealthhub',
      subscribers: '28,400 Subscribers',
      subscribersRaw: 28400,
      monthlyViews: '180K Views (Finance / US & Tier 1 Audience)',
      watchHours: '2,100 Hours',
      strikeStatus: '0 of 3 (Zero Strikes)',
      strikeCount: 0,
      monetizationStatus: 'Active High RPM Finance Partner ($14 RPM average)',
      latestVideo: {
        title: 'Bitcoin Cycle Top Indicators & Altcoin Season Checklist',
        views: '42K views',
        retention: '58.2%',
        likes: '3.1K',
        durationDays: '1 week ago',
      },
      proofScreenshots: [
        {
          id: 'yt-crypto',
          label: 'Finance Channel Overview Card',
          src: '/marketplace/social-media/youtube-card.svg',
          description: 'Verified 28.4K subscriber finance channel with tier 1 audience.',
        },
      ],
    },
    specifications: [
      { label: 'Subscribers', value: '28,400 Subscribers' },
      { label: 'Audience CPM', value: '$14.20 RPM (Finance Tier 1)' },
      { label: 'Monthly Traffic', value: '180K Organic Views' },
      { label: 'Copyright Strike Status', value: '0 of 3 (Clean)' },
      { label: 'Transfer Method', value: 'Google Brand Account (7-Day Escrow)' },
      { label: '15-Min Live Inspection', value: 'Granted via YouTube Studio' },
    ],
    handoverContents: [
      'Brand Account Primary Ownership handover',
      'Finance thumbnail templates and sponsorship contact list',
      'Escrow arbiter verification',
    ],
    rulesAllowed: [
      'Rebrand, change handle, or continue crypto/finance analysis',
    ],
    rulesProhibited: [
      'DO NOT promote unregulated rug-pull tokens during transfer',
    ],
    warrantyConditions: [
      'Escrow funds protected until 7-day Google transfer concludes.',
    ],
    faqs: [
      {
        q: 'Can I verify the $14 RPM in Studio?',
        a: 'Yes, start a 15-Minute Live Inspection to check the Revenue tab live.',
      },
    ],
    reviews: [
      {
        user: '@defi_whale',
        country: '🇦🇪 UAE',
        rating: 5,
        date: 'Oct 05, 2024',
        comment: 'High quality finance audience. Live inspection proved all metrics. Great escrow support.',
      },
    ],
    relatedListings: [
      {
        id: '201',
        title: 'Unfiltered Fame (@FactoGalaxy0) | 63.2K Subs',
        price: '$890.00',
        platform: 'youtube',
        image: '/marketplace/social-media/youtube/yt-unfiltered-fame-63k.jpg',
        stock: '1 in stock',
      },
    ],
  },

  '207': {
    id: '207',
    slug: '207-youtube-42k-luxury-motivation-quotes',
    title: 'Billionaire Mindset & Luxury Shorts | 42.0K Subs | 800K Monthly Shorts Views',
    platform: 'YouTube (Google)',
    platformType: 'youtube',
    category: 'Full account / Channel',
    discount: 'Viral Motivation',
    stock: '1 available in stock',
    deliveryTime: '24 Hours (Google Brand Account Escrow Transfer)',
    warranty: '30 Days Google Brand Ownership & Escrow Guarantee',
    imageSrc: '/marketplace/social-media/youtube-card.svg',
    badgeLabel: '800K Monthly Views',
    currencyPrices: {
      USD: { symbol: '$', amount: '480.00', original: '$720.00' },
      INR: { symbol: '₹', amount: '40,300', original: '₹60,000' },
      USDT: { symbol: 'USDT ', amount: '480.00', original: '720.00' },
      EUR: { symbol: '€', amount: '440.00', original: '€660.00' },
    },
    seller: {
      username: '@luxurymindset',
      displayName: 'Luxury Lifestyle Media',
      avatar: 'L',
      rating: 4.94,
      reviewsCount: 22,
      idVerified: true,
      ownershipVerified: true,
      kycStatus: 'Verified Media Vendor & ID Approved',
      responseTime: 'Under 10 Minutes',
      completedDeals: 27,
      disputeRate: '0.0%',
      joined: 'April 2023',
      location: 'Monaco / USA',
    },
    trialSubtitle: '15-Minute Live YouTube Studio Inspection: Inspect 42K subs and 800K monthly views live',
    trialCredentials: {
      email: 'viewer-invite-luxury@youtube-inspection.internal',
      key: 'token-yt-live-42k-luxury',
      note: 'Live YouTube Studio Viewer Role invitation ready. Zero strikes, high aesthetic luxury clips.',
    },
    overviewText: [
      "Acquire Billionaire Mindset & Luxury Shorts - a viral luxury aesthetic channel with 42,000 subscribers and over 800,000 monthly Shorts views.",
      "Content features luxury watches, supercars, mansions, and stoic mindset quotes that generate massive sharing and retention.",
      "Clean channel standing with zero copyright strikes, ready for brand sponsorships, affiliate watch sales, or digital product promotions.",
    ],
    youtubeDetails: {
      channelName: 'Billionaire Mindset Shorts',
      handle: '@billionaire_mindset_official',
      subscribers: '42,000 Subscribers',
      subscribersRaw: 42000,
      monthlyViews: '800,000 Monthly Shorts Views',
      watchHours: '2,800 Hours',
      strikeStatus: '0 of 3 (Clean)',
      strikeCount: 0,
      monetizationStatus: 'High-Engagement Sponsorship Ready',
      latestVideo: {
        title: 'Rule #1: Never Chase, Replace | Luxury Motivation #shorts',
        views: '98K views',
        retention: '110.2%',
        likes: '8.4K',
        durationDays: '3 days ago',
      },
      proofScreenshots: [
        {
          id: 'yt-luxury',
          label: 'Luxury Motivation Asset Card',
          src: '/marketplace/social-media/youtube-card.svg',
          description: 'High aesthetic luxury clips channel with 42K active subscribers.',
        },
      ],
    },
    specifications: [
      { label: 'Subscribers', value: '42,000 Subscribers' },
      { label: 'Monthly Traffic', value: '800,000 Shorts Views' },
      { label: 'Watch Time', value: '2,800 Hours' },
      { label: 'Copyright Strike Status', value: '0 of 3 (Clean)' },
      { label: 'Niche', value: 'Luxury Lifestyle, Motivation & Stoic Quotes' },
      { label: 'Transfer Method', value: 'Google Brand Account (7-Day Escrow)' },
    ],
    handoverContents: [
      'Brand Account Primary Ownership handover',
      'Cloud drive with 500+ curated 4K luxury clips',
      'Escrow arbiter verification',
    ],
    rulesAllowed: [
      'Rebrand or continue luxury motivation Shorts',
    ],
    rulesProhibited: [
      'DO NOT use third-party fake engagement',
    ],
    warrantyConditions: [
      'Escrow funds remain protected for full 7-day Google transfer period.',
    ],
    faqs: [
      {
        q: 'Can I see the 800K views in Studio?',
        a: 'Yes, start a 15-Minute Live Inspection to check the analytics in real time.',
      },
    ],
    reviews: [
      {
        user: '@mindset_empire',
        country: '🇺🇸 USA',
        rating: 5,
        date: 'Sep 29, 2024',
        comment: 'High viral potential. Audience is very active and receptive to luxury sponsors.',
      },
    ],
    relatedListings: [
      {
        id: '201',
        title: 'Unfiltered Fame (@FactoGalaxy0) | 63.2K Subs',
        price: '$890.00',
        platform: 'youtube',
        image: '/marketplace/social-media/youtube/yt-unfiltered-fame-63k.jpg',
        stock: '1 in stock',
      },
    ],
  },

  '208': {
    id: '208',
    slug: '208-youtube-34k-street-food-recipes',
    title: 'Global Street Food & Taste Secrets | 34.5K Subs | Food & Culinary Viral Shorts',
    platform: 'YouTube (Google)',
    platformType: 'youtube',
    category: 'Full account / Channel',
    discount: 'Evergreen Niche',
    stock: '1 available in stock',
    deliveryTime: '24 Hours (Google Brand Account Escrow Transfer)',
    warranty: '30 Days Google Brand Ownership & Escrow Guarantee',
    imageSrc: '/marketplace/social-media/youtube-card.svg',
    badgeLabel: 'Viral Food Niche',
    currencyPrices: {
      USD: { symbol: '$', amount: '390.00', original: '$580.00' },
      INR: { symbol: '₹', amount: '32,700', original: '₹48,000' },
      USDT: { symbol: 'USDT ', amount: '390.00', original: '580.00' },
      EUR: { symbol: '€', amount: '360.00', original: '€530.00' },
    },
    seller: {
      username: '@tastefoodies',
      displayName: 'Street Food Worldwide',
      avatar: 'F',
      rating: 4.93,
      reviewsCount: 16,
      idVerified: true,
      ownershipVerified: true,
      kycStatus: 'Verified Food Creator & ID Approved',
      responseTime: 'Under 10 Minutes',
      completedDeals: 20,
      disputeRate: '0.0%',
      joined: 'June 2023',
      location: 'Global',
    },
    trialSubtitle: '15-Minute Live YouTube Studio Inspection: Inspect 34.5K subs and 500K monthly views live',
    trialCredentials: {
      email: 'viewer-invite-food@youtube-inspection.internal',
      key: 'token-yt-live-34k-food',
      note: 'Live YouTube Studio Viewer Role invitation ready. Zero strikes, evergreen food viral clips.',
    },
    overviewText: [
      "Acquire Global Street Food & Taste Secrets - an evergreen culinary channel with 34,500 subscribers and over 500,000 monthly views.",
      "Features mouthwatering street food preparation videos, viral restaurant secrets, and recipe clips with international appeal.",
      "Clean channel standing with zero copyright strikes, perfectly positioned for food brand sponsorships, recipe cookbook sales, and AdSense.",
    ],
    youtubeDetails: {
      channelName: 'Global Street Food & Taste Secrets',
      handle: '@streetfoodsecrets',
      subscribers: '34,500 Subscribers',
      subscribersRaw: 34500,
      monthlyViews: '520,000 Monthly Views',
      watchHours: '1,850 Hours',
      strikeStatus: '0 of 3 (Zero Strikes)',
      strikeCount: 0,
      monetizationStatus: 'Eligible for Recipe Book Affiliate & AdSense',
      latestVideo: {
        title: 'Korean Giant Cheesy Garlic Bread Master 🧀🥖 #streetfood',
        views: '64K views',
        retention: '104.1%',
        likes: '5.2K',
        durationDays: '4 days ago',
      },
      proofScreenshots: [
        {
          id: 'yt-food',
          label: 'Food & Culinary Viral Channel Card',
          src: '/marketplace/social-media/youtube-card.svg',
          description: 'Evergreen street food viral channel with 34.5K subscribers.',
        },
      ],
    },
    specifications: [
      { label: 'Subscribers', value: '34,500 Subscribers' },
      { label: 'Monthly Traffic', value: '520,000 Views' },
      { label: 'Watch Time', value: '1,850 Hours' },
      { label: 'Copyright Strike Status', value: '0 of 3 (Clean)' },
      { label: 'Niche', value: 'Street Food, Culinary Arts & Recipe Shorts' },
      { label: 'Transfer Method', value: 'Google Brand Account (7-Day Escrow)' },
    ],
    handoverContents: [
      'Brand Account Primary Ownership handover',
      'Food video library and editing presets',
      'Escrow arbiter inspection verification',
    ],
    rulesAllowed: [
      'Rebrand, change handle, or upload restaurant tours and food recipes',
    ],
    rulesProhibited: [
      'DO NOT use fake bot views',
    ],
    warrantyConditions: [
      'Escrow funds protected until 7-day Google transfer concludes.',
    ],
    faqs: [
      {
        q: 'Can I see the 500K views in Studio?',
        a: 'Yes, launch the 15-Minute Live Inspection to check the channel analytics in real time.',
      },
    ],
    reviews: [
      {
        user: '@foodie_dan',
        country: '🇦🇺 Australia',
        rating: 5,
        date: 'Sep 18, 2024',
        comment: 'Great engagement from food lovers worldwide. Live inspection was instant.',
      },
    ],
    relatedListings: [
      {
        id: '201',
        title: 'Unfiltered Fame (@FactoGalaxy0) | 63.2K Subs',
        price: '$890.00',
        platform: 'youtube',
        image: '/marketplace/social-media/youtube/yt-unfiltered-fame-63k.jpg',
        stock: '1 in stock',
      },
    ],
  },

  '107': {
    id: '107',
    slug: '107-claude-ai-yearly-private-account',
    title: 'Claude 3.5 Sonnet & Opus ~ 1 Year Dedicated Private Account',
    platform: 'Claude (Anthropic)',
    platformType: 'claude',
    category: 'Yearly plan',
    discount: 'Save 50% Annual',
    stock: '3 available in stock',
    deliveryTime: '2 - 5 Minutes (Private Handover)',
    warranty: '365 Days Full Escrow Replacement Guarantee',
    imageSrc: '/marketplace/social-media/claude-card.svg',
    badgeLabel: '1-Year Dedicated Private',
    currencyPrices: {
      USD: { symbol: '$', amount: '120.00', original: '$240.00' },
      INR: { symbol: '₹', amount: '9,980', original: '₹19,900' },
      USDT: { symbol: 'USDT ', amount: '120.00', original: '240.00' },
      EUR: { symbol: '€', amount: '110.00', original: '€220.00' },
    },
    seller: {
      username: '@nexus_ai',
      displayName: 'Nexus AI Syndicate',
      avatar: 'N',
      rating: 4.97,
      reviewsCount: 89,
      idVerified: true,
      ownershipVerified: true,
      kycStatus: 'Level 3 Govt ID & Entity Verified',
      responseTime: 'Under 3 Minutes',
      completedDeals: 210,
      disputeRate: '0.0% (Zero open disputes)',
      joined: 'January 2023',
      location: 'London, UK / Global',
    },
    trialSubtitle: 'Verify dedicated private Claude 3.5 workspace before paying',
    trialCredentials: {
      email: 'nexus-claude-private@nexus.internal',
      key: 'claude-annual-license-key-772',
      note: 'Dedicated private mailbox provisioned. 100% isolated chat history and custom system prompts.',
    },
    overviewText: [
      "Gain continuous, 365-day dedicated private access to Anthropic Claude Pro featuring Claude 3.5 Sonnet and Claude 3 Opus. Unlike shared slots, this is a completely private dedicated email profile with zero risk of prompt leakage or session overwriting.",
      "Backed by our 365-Day Escrow & Replacement Guarantee. If the subscription encounters any interruption during the 1-year period, our automated system or vendor @nexus_ai immediately provisions a replacement or issues an escrow pro-rata refund.",
    ],
    specifications: [
      { label: 'Access Type', value: '100% Dedicated Private (Zero Sharing)' },
      { label: 'Duration', value: '365 Full Days (Annual License)' },
      { label: 'AI Models Included', value: 'Claude 3.5 Sonnet & Claude 3 Opus' },
      { label: 'Artifacts & Canvas', value: 'Enabled with full real-time rendering' },
      { label: 'Chat History', value: 'Private & Permanent (Retained for 1 Year)' },
      { label: 'Device Support', value: 'Web Browser, Mobile iOS/Android, Desktop' },
      { label: 'Escrow Protection', value: 'Hell Road 365-Day Bonded Merchant Escrow' },
      { label: 'Replacement Policy', value: 'Instant replacement within 15 minutes of report' },
    ],
    handoverContents: [
      'Dedicated Google / ProtonMail access with original recovery codes',
      'Direct Anthropic Claude Pro active session credentials',
      '1-Year Auto-Renewal Receipt & Warranty Certificate',
      'Dedicated Vendor Telegram & Escrow Arbiter Hotline',
    ],
    rulesAllowed: [
      'Full personal or commercial coding, writing, and analysis use',
      'Change password and recovery email to your own personal details',
      'Connect API keys and workspace integrations where supported',
    ],
    rulesProhibited: [
      'Reselling access tokens to unauthorized third parties',
      'Attempting automated bot scraping exceeding Anthropic TOS',
    ],
    warrantyConditions: [
      'Full 365-day replacement coverage if billing is interrupted',
      '100% escrow refund within 30 days if unsatisfied',
    ],
    faqs: [
      {
        q: 'Is this account shared with anyone else?',
        a: 'No. This is a 100% private dedicated account. You receive the underlying primary email and can change the password immediately upon escrow delivery.',
      },
      {
        q: 'Can I test the account before completing full payment?',
        a: 'Yes! Click "Request 15-Min Test Account". Vendor @nexus_ai will issue a temporary testing session so you can benchmark latency and verify Claude 3.5 Sonnet capabilities.',
      },
    ],
    reviews: [
      {
        user: '@dev_marcus',
        country: '🇺🇸 USA',
        rating: 5,
        date: 'Oct 29, 2024',
        comment: 'Super clean handover. Private mailbox was immediately transferred. Claude 3.5 Sonnet runs flawlessly.',
      },
      {
        user: '@alex_saas',
        country: '🇩🇪 Germany',
        rating: 5,
        date: 'Oct 14, 2024',
        comment: 'Third time buying annual licenses from @nexus_ai for our dev team. Top notch escrow security.',
      },
    ],
    relatedListings: [
      {
        id: '106',
        title: 'Claude Pro ~ Shared 1 Month Subscription',
        price: '$13.00',
        platform: 'claude',
        image: '/marketplace/social-media/claude-card.svg',
        stock: '12 in stock',
      },
    ],
  },

  '108': {
    id: '108',
    slug: '108-claude-developer-api-credits',
    title: 'Anthropic Claude Tier-3 API Console Account with $500 Credits',
    platform: 'Claude (Anthropic)',
    platformType: 'claude',
    category: 'Credits / API',
    discount: 'Tier-3 Unlocked',
    stock: '2 available in stock',
    deliveryTime: '5 Minutes (API Console Handover)',
    warranty: '60 Days Balance & Organization Warranty',
    imageSrc: '/marketplace/social-media/claude-card.svg',
    badgeLabel: 'Tier-3 API ($500 Balance)',
    currencyPrices: {
      USD: { symbol: '$', amount: '190.00', original: '$500.00' },
      INR: { symbol: '₹', amount: '15,900', original: '₹41,500' },
      USDT: { symbol: 'USDT ', amount: '190.00', original: '500.00' },
      EUR: { symbol: '€', amount: '175.00', original: '€460.00' },
    },
    seller: {
      username: '@apiexpert',
      displayName: 'API Cloud Architects',
      avatar: 'A',
      rating: 5.0,
      reviewsCount: 64,
      idVerified: true,
      ownershipVerified: true,
      kycStatus: 'Bonded Developer Organization',
      responseTime: 'Under 1 Minute',
      completedDeals: 140,
      disputeRate: '0.0%',
      joined: 'March 2023',
      location: 'San Francisco, CA / Global',
    },
    trialSubtitle: 'Verify console balance & Tier-3 rate limits before payment',
    trialCredentials: {
      email: 'api-inspector-read@console.anthropic.internal',
      key: 'sk-ant-api03-inspection-token-demo',
      note: 'Read-only organization viewer role enabled for 15 minutes to verify credit balance and rate limits.',
    },
    overviewText: [
      "Pre-funded Anthropic Console account pre-loaded with $500 in clean API credits and upgraded to Tier-3 rate limits (40,000 TPM / 2,000 RPM). Zero waitlists, zero credit card verification hurdles.",
      "Delivered with full administrative organization transfer or root email handover. Fully compatible with Cursor, Continue.dev, Claude Engineer, LangChain, and all major developer toolchains.",
    ],
    specifications: [
      { label: 'Credit Balance', value: '$500.00 Active Prepaid Credits' },
      { label: 'Anthropic Tier', value: 'Tier 3 (High Throughput)' },
      { label: 'Rate Limits', value: '40,000 TPM / 2,000 RPM (Opus & Sonnet)' },
      { label: 'Handover Type', value: 'Primary Organization Admin / Root Email' },
      { label: 'Key Generation', value: 'Unlimited Production API Keys' },
      { label: 'Supported Models', value: 'Claude 3.5 Sonnet, Claude 3 Opus, Haiku' },
      { label: 'Expiration', value: 'No Expiration on Prepaid Credit Balance' },
    ],
    handoverContents: [
      'Root email login & password to Anthropic Console',
      'Initial master admin API key generated for verification',
      'Billing history receipt showing $500 deposit confirmation',
    ],
    rulesAllowed: [
      'Generate keys for applications, agents, or development environments',
      'Invite team members to the organization',
    ],
    rulesProhibited: [
      'Charging back credit balance from original payment method',
    ],
    warrantyConditions: [
      '60-day balance guarantee against unexpected account termination',
    ],
    faqs: [
      {
        q: 'Can I verify the $500 balance before payment?',
        a: 'Yes, request a 15-minute trial inspection and vendor @apiexpert will grant temporary viewer access to the Anthropic Console billing page.',
      },
    ],
    reviews: [
      {
        user: '@founder_sam',
        country: '🇸🇬 Singapore',
        rating: 5,
        date: 'Nov 02, 2024',
        comment: 'Cursor AI with Claude 3.5 Sonnet is blazing fast. $500 balance verified in 2 minutes.',
      },
    ],
    relatedListings: [
      {
        id: '107',
        title: 'Claude 3.5 Sonnet ~ 1 Year Dedicated Private Account',
        price: '$120.00',
        platform: 'claude',
        image: '/marketplace/social-media/claude-card.svg',
        stock: '3 in stock',
      },
    ],
  },

  '109': {
    id: '109',
    slug: '109-tiktok-creator-rewards-account',
    title: 'TikTok 450K Creator Rewards USA/UK Account | High Organic Engagement',
    platform: 'TikTok (ByteDance)',
    platformType: 'tiktok',
    category: 'Full account / Profile',
    discount: 'Creator Rewards Active',
    stock: '4 available in stock',
    deliveryTime: '15 Minutes (Instant Email & Phone Handover)',
    warranty: '30 Days Full Ownership Recovery Guarantee',
    imageSrc: '/marketplace/social-media/tiktok-card.svg',
    badgeLabel: '450K Followers • Rewards Active',
    currencyPrices: {
      USD: { symbol: '$', amount: '1,200.00', original: '$1,800.00' },
      INR: { symbol: '₹', amount: '99,800', original: '₹149,000' },
      USDT: { symbol: 'USDT ', amount: '1,200.00', original: '1,800.00' },
      EUR: { symbol: '€', amount: '1,100.00', original: '€1,650.00' },
    },
    seller: {
      username: '@tiktok_syndicate',
      displayName: 'TikTok Growth Syndicate',
      avatar: 'T',
      rating: 4.96,
      reviewsCount: 112,
      idVerified: true,
      ownershipVerified: true,
      kycStatus: 'Level 3 Identity Verified Vendor',
      responseTime: 'Under 2 Minutes',
      completedDeals: 195,
      disputeRate: '0.0%',
      joined: 'April 2023',
      location: 'Miami, FL / USA',
    },
    trialSubtitle: 'Inspect TikTok Studio analytics & Creator Rewards dashboard',
    trialCredentials: {
      email: 'tiktok-inspector-session@rewards.internal',
      key: 'tiktok-session-temp-901',
      note: 'Live read-only TikTok Web Studio session ready for 15-minute verification.',
    },
    overviewText: [
      "Premium established TikTok account with 450,000+ real organic followers and fully unlocked TikTok Creator Rewards Program (Beta). Enjoys clean Tier-1 audience demographics (65% US, 20% UK, 15% Canada/EU) generating consistent $0.85 - $1.40 RPM on viral 1-minute+ videos.",
      "Account has clean community guideline standing with zero active strikes or shadowbans. Delivered with original creation email (OGE), phone number unbinding assistance, and 30-day escrow warranty under Arbiter @arbiter_dan supervision.",
    ],
    specifications: [
      { label: 'Follower Count', value: '450,000+ (100% Organic)' },
      { label: 'Monetization Program', value: 'TikTok Creator Rewards (Active & Enabled)' },
      { label: 'Average RPM', value: '$0.85 – $1.40 USD per 1K Qualified Views' },
      { label: 'Audience Demographics', value: '65% USA, 20% UK, 15% Tier-1 Europe' },
      { label: 'Live Streaming', value: 'Unlocked (Live Studio & Gaming Streamer Access)' },
      { label: 'Creator Marketplace', value: 'Eligible for Brand Sponsorships & Deals' },
      { label: 'Community Strikes', value: '0 Active Strikes (Clean Standing)' },
      { label: 'Handover Protection', value: 'OGE Included + 30-Day Escrow Quarantine' },
    ],
    handoverContents: [
      'Original creation email login with full recovery credentials',
      'TikTok username, password & backup 2FA recovery backup codes',
      'Tax information unlinking & new payout setup instruction guide',
      'Escrow arbiter transfer verification seal',
    ],
    rulesAllowed: [
      'Change profile photo, bio, linked socials and display name',
      'Post videos across comedy, lifestyle, gaming, tech or news niches',
      'Withdraw accumulated Creator Rewards funds to your PayPal or Bank',
    ],
    rulesProhibited: [
      'Posting copyrighted music without TikTok library clearance',
      'Violating TikTok community safety guidelines',
    ],
    warrantyConditions: [
      'Full escrow refund if account credentials or stats differ from description',
      '30-day recovery protection against pullbacks',
    ],
    faqs: [
      {
        q: 'Can I change the payout method to my own PayPal or bank?',
        a: 'Yes. TikTok allows updating the Creator Rewards payout destination. We provide a step-by-step guide to connect your own details seamlessly.',
      },
      {
        q: 'Can I inspect the live TikTok analytics before payment?',
        a: 'Yes, click "Request 15-Min Test Account" and vendor @tiktok_syndicate will share screen or provision a live 15-minute inspection session.',
      },
    ],
    reviews: [
      {
        user: '@creator_dave',
        country: '🇺🇸 USA',
        rating: 5,
        date: 'Oct 19, 2024',
        comment: 'Account is completely legit. Creator Rewards was active and my first video did 1.2M views in 48 hours.',
      },
    ],
    relatedListings: [
      {
        id: '201',
        title: 'Unfiltered Fame (@FactoGalaxy0) | 63.2K Subs',
        price: '$890.00',
        platform: 'youtube',
        image: '/marketplace/social-media/youtube/yt-unfiltered-fame-63k.jpg',
        stock: '1 in stock',
      },
    ],
  },

  '110': {
    id: '110',
    slug: '110-gmail-aged-bulk-accounts',
    title: 'Aged Gmail Accounts (2014-2018) | Forwarding Enabled | Clean IP History',
    platform: 'Gmail & email (Google)',
    platformType: 'gmail',
    category: 'Profile / ID',
    discount: 'Vintage Accounts',
    stock: '80 available in stock',
    deliveryTime: 'Instant Delivery (CSV Vault File)',
    warranty: '14 Days Login & Replace Guarantee',
    imageSrc: '/marketplace/social-media/gmail-card.svg',
    badgeLabel: 'Aged 2014-2018 Vintage',
    currencyPrices: {
      USD: { symbol: '$', amount: '8.00', original: '$15.00' },
      INR: { symbol: '₹', amount: '670', original: '₹1,250' },
      USDT: { symbol: 'USDT ', amount: '8.00', original: '15.00' },
      EUR: { symbol: '€', amount: '7.50', original: '€14.00' },
    },
    seller: {
      username: '@agedvault',
      displayName: 'Aged Mail Masters',
      avatar: 'G',
      rating: 4.93,
      reviewsCount: 320,
      idVerified: true,
      ownershipVerified: true,
      kycStatus: 'Level 2 Verified Vendor',
      responseTime: 'Under 1 Minute',
      completedDeals: 580,
      disputeRate: '0.1%',
      joined: 'November 2022',
      location: 'Global / Multi-Node',
    },
    trialSubtitle: 'Test sample account login & POP3/IMAP forwarding',
    trialCredentials: {
      email: 'sample-aged-2016@agedvault.internal',
      key: 'aged-mail-pass-x881',
      note: 'Sample login provided for 15-minute inspection of creation date & clean Google security dashboard.',
    },
    overviewText: [
      "Authentic aged Google Gmail accounts registered between 2014 and 2018 with clean residential IP history, warm inbox activity, and POP3/IMAP forwarding pre-enabled. Ideal for Google Ads, YouTube channel creation, cold email outreach, and high-trust developer registrations.",
      "Delivered instantly in standard CSV/TXT format (Email:Password:RecoveryEmail). Each account includes a 14-day replacement warranty if any login checkpoint occurs.",
    ],
    specifications: [
      { label: 'Registration Vintage', value: '2014 – 2018 (Aged 6 to 10 Years)' },
      { label: 'Security Status', value: '2FA Ready + Recovery Mail Included' },
      { label: 'Protocols Enabled', value: 'IMAP & POP3 Active (Thunderbird / API)' },
      { label: 'Deliverability', value: 'Warm Inbox with High Sender Score' },
      { label: 'Format Provided', value: 'Email:Password:Recovery:2FA_Secret' },
      { label: 'Use Cases', value: 'Google Cloud, Ads, YouTube, High-Trust Signups' },
    ],
    handoverContents: [
      'Instant CSV download file in your Encrypted Handover Box',
      'Login instructions with recommended user-agent & proxy tips',
      'Recovery email access credentials',
    ],
    rulesAllowed: [
      'Bind your own phone numbers or hardware security keys',
      'Use for personal, business, or marketing email campaigns',
    ],
    rulesProhibited: [
      'Immediate mass spam sending without warming up custom IPs',
    ],
    warrantyConditions: [
      '14-day 1-to-1 replacement for any initial login checkpoint',
    ],
    faqs: [
      {
        q: 'Do these accounts have phone verification checkpoints?',
        a: 'All accounts are pre-verified with recovery mail. In the rare event of a phone checkpoint on first login, our automated system provides an instant replacement.',
      },
    ],
    reviews: [
      {
        user: '@agency_lead',
        country: '🇨🇦 Canada',
        rating: 5,
        date: 'Oct 24, 2024',
        comment: 'Bought 10 aged accounts. Checked registration dates and they were all 2015-2016. Great deliverability.',
      },
    ],
    relatedListings: [
      {
        id: '106',
        title: 'Claude Pro ~ Shared 1 Month Subscription',
        price: '$13.00',
        platform: 'claude',
        image: '/marketplace/social-media/claude-card.svg',
        stock: '12 in stock',
      },
    ],
  },

  '111': {
    id: '111',
    slug: '111-telegram-crypto-channel-members',
    title: 'Telegram 32K Stock & Crypto Trading Community | High Daily Retention',
    platform: 'Telegram',
    platformType: 'telegram',
    category: 'Channel / Community',
    discount: 'High Retention',
    stock: '2 available in stock',
    deliveryTime: '7 Days (Telegram Creator Transfer Protocol)',
    warranty: '30 Days Full Ownership Protection by @arbiter_dan',
    imageSrc: '/marketplace/social-media/telegram-card.svg',
    badgeLabel: '32K Crypto Community',
    currencyPrices: {
      USD: { symbol: '$', amount: '950.00', original: '$1,400.00' },
      INR: { symbol: '₹', amount: '79,500', original: '₹116,000' },
      USDT: { symbol: 'USDT ', amount: '950.00', original: '1,400.00' },
      EUR: { symbol: '€', amount: '880.00', original: '€1,290.00' },
    },
    seller: {
      username: '@cryptoking',
      displayName: 'Telegram Alpha Networks',
      avatar: 'C',
      rating: 4.98,
      reviewsCount: 78,
      idVerified: true,
      ownershipVerified: true,
      kycStatus: 'Bonded Merchant (Escrow Certified)',
      responseTime: 'Under 2 Minutes',
      completedDeals: 85,
      disputeRate: '0.0%',
      joined: 'January 2023',
      location: 'Dubai, UAE / Global',
    },
    trialSubtitle: 'Inspect channel admin statistics, daily views & engagement',
    trialCredentials: {
      email: 't.me/cryptoalpha_private_preview',
      key: 'admin-invite-link-demo',
      note: 'Temporary Administrator permissions granted for 15 minutes to inspect channel analytics and recent post views.',
    },
    overviewText: [
      "Active and engaged Telegram trading channel with 32,400+ real members interested in cryptocurrency signals, market alpha, and stock technical analysis. Daily posts receive 5,000 – 8,000 organic views within 24 hours.",
      "Transfer is executed under the official Telegram Creator Ownership Transfer Protocol. Arbiter @arbiter_dan locks 100% of funds in Escrow during the 7-day Telegram two-step verification period until full irrevocable Creator ownership is transferred to the buyer.",
    ],
    specifications: [
      { label: 'Member Count', value: '32,400+ Active Members' },
      { label: 'Niche', value: 'Crypto, Bitcoin Alpha, Futures & Stocks' },
      { label: 'Daily View Rate', value: '18% – 25% (5K – 8K Views/post)' },
      { label: 'Language', value: 'English (Global Community)' },
      { label: 'Monetization Potential', value: 'Affiliate Links, VIP Group Upsells, Sponsored Posts' },
      { label: 'Transfer Protocol', value: 'Official Telegram Change Creator (7-Day 2FA Escrow)' },
    ],
    handoverContents: [
      'Temporary Admin invite during inspection phase',
      'Full Creator ownership transfer to buyer phone number',
      'Escrow Arbiter verification log and dispute bond',
    ],
    rulesAllowed: [
      'Rebrand channel name, profile picture, bio and description',
      'Post commercial signals, VIP links and advertising',
    ],
    rulesProhibited: [
      'Sending misleading spam or phishing links',
    ],
    warrantyConditions: [
      '100% funds held in escrow until Telegram Creator ownership is confirmed',
    ],
    faqs: [
      {
        q: 'How does Telegram Creator transfer work safely?',
        a: 'Telegram requires 7 days of 2-step verification before transferring primary Creator rights. During this entire period, Hell Road Escrow locks the buyer funds safely. The seller cannot claim funds until the buyer confirms creator status.',
      },
    ],
    reviews: [
      {
        user: '@trader_vijay',
        country: '🇮🇳 India',
        rating: 5,
        date: 'Oct 08, 2024',
        comment: 'Safe transfer protocol! Arbiter @arbiter_dan managed the entire 7-day handover. Now running my VIP signals group.',
      },
    ],
    relatedListings: [
      {
        id: '206',
        title: 'Crypto & Wealth Alpha Hub | 28.4K Subs',
        price: '$640.00',
        platform: 'youtube',
        image: '/marketplace/social-media/youtube-card.svg',
        stock: '1 in stock',
      },
    ],
  },

  '112': {
    id: '112',
    slug: '112-design-suite-subscriptions-bundle',
    title: 'Canva Pro + Envato Elements + Freepik Premium Bundle (12 Months)',
    platform: 'Subscriptions & tools',
    platformType: 'subscriptions',
    category: 'Subscriptions & tools',
    discount: '3-in-1 Creative Suite',
    stock: '5 available in stock',
    deliveryTime: '5 Minutes (Instant Invite Links)',
    warranty: '365 Days Direct Team Replacement',
    imageSrc: '/marketplace/social-media/tools-card.svg',
    badgeLabel: '12-Month Creative Bundle',
    currencyPrices: {
      USD: { symbol: '$', amount: '49.00', original: '$120.00' },
      INR: { symbol: '₹', amount: '4,100', original: '₹9,900' },
      USDT: { symbol: 'USDT ', amount: '49.00', original: '120.00' },
      EUR: { symbol: '€', amount: '45.00', original: '€110.00' },
    },
    seller: {
      username: '@creativetools',
      displayName: 'Creative Tools Pro',
      avatar: 'D',
      rating: 4.95,
      reviewsCount: 180,
      idVerified: true,
      ownershipVerified: true,
      kycStatus: 'Level 3 Verified Vendor',
      responseTime: 'Under 2 Minutes',
      completedDeals: 240,
      disputeRate: '0.0%',
      joined: 'December 2022',
      location: 'Berlin, Germany / Global',
    },
    trialSubtitle: 'Test template access and download limits before payment',
    trialCredentials: {
      email: 'designer-preview-suite@creativetools.internal',
      key: 'creativetools-invite-demo',
      note: '15-minute trial link issued to test Canva Brand Kit and Envato Elements asset downloads.',
    },
    overviewText: [
      "The ultimate creative bundle for creators, agencies, and digital marketers. Includes 12 full months of Canva Pro (Brand Kit, Magic Studio, Unlimited Cloud Assets), Envato Elements (unlimited commercial stock audio, video, graphics & templates), and Freepik Premium.",
      "Delivered via private team invite to your existing email or with brand new private accounts. Fully backed by a 365-day replacement guarantee.",
    ],
    specifications: [
      { label: 'Canva Pro', value: '12 Months (Brand Kit, Magic Resizing, Cloud Storage)' },
      { label: 'Envato Elements', value: '12 Months (Commercial License Downloads)' },
      { label: 'Freepik Premium', value: '12 Months (Vectors, PSDs, Stock Photos)' },
      { label: 'Delivery Method', value: 'Private Team Invite to your existing email' },
      { label: 'Warranty Duration', value: '365 Days Full Replacement Coverage' },
    ],
    handoverContents: [
      'Official Canva Pro Team invitation link',
      'Envato Elements dedicated private login credentials',
      'Freepik Premium login credentials & licensing guide',
    ],
    rulesAllowed: [
      'Unlimited personal, client and commercial design projects',
      'Download audio, video, fonts, and website templates',
    ],
    rulesProhibited: [
      'Automated bulk asset scraping scripts',
    ],
    warrantyConditions: [
      '365-day replacement guarantee if team access is revoked',
    ],
    faqs: [
      {
        q: 'Can I use my existing Canva account?',
        a: 'Yes! We send an official Team invite to your own personal email so all your existing designs stay completely intact.',
      },
    ],
    reviews: [
      {
        user: '@designer_leo',
        country: '🇫🇷 France',
        rating: 5,
        date: 'Oct 15, 2024',
        comment: 'All 3 tools worked immediately. Saves me over $300 every single year. Fantastic escrow deal.',
      },
    ],
    relatedListings: [
      {
        id: '106',
        title: 'Claude Pro ~ Shared 1 Month Subscription',
        price: '$13.00',
        platform: 'claude',
        image: '/marketplace/social-media/claude-card.svg',
        stock: '12 in stock',
      },
    ],
  },

  '102': {
    id: '102',
    slug: '102-facebook-old-ids-stable',
    title: 'Facebook Random Country Stable And Old IDs for Sale | Verified + 2FA',
    platform: 'Facebook (Meta)',
    platformType: 'facebook',
    category: 'Profile / ID',
    discount: 'Aged 2016-2020',
    stock: '150 available in stock',
    deliveryTime: 'Instant (Encrypted Handover Box)',
    warranty: '7 Days Replacement Guarantee',
    imageSrc: '/marketplace/social-media/facebook-card.svg',
    badgeLabel: 'Old Facebook IDs',
    currencyPrices: {
      USD: { symbol: '$', amount: '15.00', original: '$25.00' },
      INR: { symbol: '₹', amount: '1,250', original: '₹2,090' },
      USDT: { symbol: 'USDT ', amount: '15.00', original: '25.00' },
      EUR: { symbol: '€', amount: '14.00', original: '€23.00' },
    },
    seller: {
      username: '@fb_vault',
      displayName: 'FB Vault Direct',
      avatar: 'F',
      rating: 4.91,
      reviewsCount: 230,
      idVerified: true,
      ownershipVerified: true,
      kycStatus: 'Level 3 Identity Verified Vendor',
      responseTime: 'Under 1 Minute',
      completedDeals: 620,
      disputeRate: '0.2%',
      joined: 'December 2022',
      location: 'Global / Multi-Region',
    },
    trialSubtitle: 'Inspect 2FA code generation & cookies before releasing escrow',
    trialCredentials: {
      email: 'sample-fb-id@fbvault.internal',
      key: 'fb-2fa-secret-demo-key-x99',
      note: 'Sample login credentials & 2FA secret token issued for 15-minute inspection.',
    },
    overviewText: [
      "Aged, stable personal Facebook profiles registered between 2016 and 2020 with high trust scores, clean activity history, and 2FA secret keys pre-configured. Ideal for Meta Ads Manager, BM administration, and Facebook Marketplace.",
      "Delivered with ID, Password, 2FA Secret Key, and JSON Session Cookies for instant checkpoint-free login in multi-login browsers (Dolphin Anty, AdsPower, GoLogin).",
    ],
    specifications: [
      { label: 'Account Age', value: '2016 – 2020 (Aged 4 to 8 Years)' },
      { label: 'Security', value: '2FA Two-Factor Authentication Secret Enabled' },
      { label: 'Marketplace Access', value: 'Unlocked & Active' },
      { label: 'Delivery Format', value: 'UID|Pass|2FA_Secret|Mail|MailPass|Cookie' },
      { label: 'Replacement Policy', value: '7 Days Instant Replacement for Checkpoint' },
    ],
    handoverContents: [
      'UID, Password, 2FA Secret key for 2fa.live verification',
      'Netscape / JSON Session Cookies file',
      'Anti-detect browser login profile recommendation guide',
    ],
    rulesAllowed: [
      'Create and manage Facebook Pages, Ad Accounts, and Business Managers',
      'Access Facebook Marketplace for local/national listings',
    ],
    rulesProhibited: [
      'Changing primary account email and password without proxy warmup',
    ],
    warrantyConditions: [
      '7-day replacement guarantee if initial login experiences checkpoint',
    ],
    faqs: [
      {
        q: 'How do I log in without triggering a checkpoint?',
        a: 'We provide both 2FA keys and JSON cookies. Using a clean proxy or residential IP and importing the cookies ensures a 100% checkpoint-free session.',
      },
    ],
    reviews: [
      {
        user: '@agency_dan',
        country: '🇺🇸 USA',
        rating: 5,
        date: 'Oct 22, 2024',
        comment: 'Cookie import worked instantly on AdsPower. Business Manager connected without issue.',
      },
    ],
    relatedListings: [
      {
        id: '103',
        title: 'Facebook Monetization Criteria Page | 3/6 Criteria Completed',
        price: '$45.00',
        platform: 'facebook',
        image: '/marketplace/social-media/facebook-monetized-card.svg',
        stock: '300 in stock',
      },
    ],
  },
};

export default function ListingDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const unwrappedParams = use(params);
  const rawId = unwrappedParams.id || '106';

  // Match active listing from dynamic database
  const matchedKey = Object.keys(LISTINGS_DATABASE).find((k) => rawId.includes(k)) || '106';
  const listing = LISTINGS_DATABASE[matchedKey] || LISTINGS_DATABASE['106'];
  const isYouTube = listing.platformType === 'youtube';

  const { addNotification, addToast } = useNotifications();

  // States
  const [saved, setSaved] = useState(false);
  const [testModalOpen, setTestModalOpen] = useState(false);
  const [chatModalOpen, setChatModalOpen] = useState(false);
  const [escrowModalOpen, setEscrowModalOpen] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [testRequestSent, setTestRequestSent] = useState(false);
  const [testGranted, setTestGranted] = useState(isYouTube); // For YouTube, live inspection sandbox is automatically active
  const [trialTimer, setTrialTimer] = useState(900); // 15 mins in seconds (15:00)
  const [selectedCurrency, setSelectedCurrency] = useState<'USD' | 'INR' | 'USDT' | 'EUR'>('USD');
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState<'usdt' | 'crypto' | 'upi' | 'card'>('usdt');
  const [activeTab, setActiveTab] = useState<'overview' | 'specs' | 'rules' | 'reviews' | 'faq'>('overview');
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  // YouTube Live Studio Inspection & Three-Party Arbiter state
  const [activeYtTab, setActiveYtTab] = useState<'analytics' | 'proofs' | 'arbiter'>('analytics');
  const [selectedProofModal, setSelectedProofModal] = useState<{ src: string; label: string; description: string } | null>(null);
  const [googleViewerEmail, setGoogleViewerEmail] = useState('');
  const [googleViewerInviteSent, setGoogleViewerInviteSent] = useState(false);
  const [triPartyNote, setTriPartyNote] = useState('');
  const [triPartyLogs, setTriPartyLogs] = useState([
    {
      id: 1,
      sender: 'arbiter',
      senderName: 'Escrow Arbiter @arbiter_dan',
      role: 'Neutral Escrow Arbiter (Super Admin)',
      roleColor: 'text-purple-400 bg-purple-500/10 border-purple-500/30',
      time: '14:58',
      text: `Three-party live inspection session initialized for Listing #${listing.id}. Buyer has 15 minutes of live access. Full funds are protected in Hell Road Escrow until Google Day-7 Primary Transfer is confirmed.`,
    },
    {
      id: 2,
      sender: 'seller',
      senderName: listing.seller.username,
      role: 'Verified Vendor',
      roleColor: 'text-amber-400 bg-amber-500/10 border-amber-500/30',
      time: '14:59',
      text: `Welcome! I have YouTube Studio active. You can verify real-time subscriber count (${listing.youtubeDetails?.subscribers || '60K+'}), 28-day analytics, and copyright status. Ask me any question or request a Google Viewer Role invite!`,
    },
  ]);

  // Chat state
  const [chatMessage, setChatMessage] = useState('');
  const [chatHistory, setChatHistory] = useState([
    {
      sender: 'seller',
      text: `Hello! I am ${listing.seller.username}, verified vendor for ${listing.title}. This listing has ${listing.stock}. Would you like a 15-minute trial before payment?`,
      time: '2m ago',
    },
  ]);

  // Current price from active listing
  const currentPrice = listing.currencyPrices[selectedCurrency];

  // Timer countdown for active trial session
  useEffect(() => {
    let interval: NodeJS.Timeout;
    if ((testGranted || isYouTube) && trialTimer > 0) {
      interval = setInterval(() => {
        setTrialTimer((prev) => (prev > 0 ? prev - 1 : 0));
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [testGranted, trialTimer, isYouTube]);

  const handleSendTriPartyMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!triPartyNote.trim()) return;
    const msg = triPartyNote;
    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    setTriPartyLogs((prev) => [
      ...prev,
      {
        id: Date.now(),
        sender: 'buyer',
        senderName: 'You (Buyer)',
        role: 'Verified Buyer',
        roleColor: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30',
        time: nowTime,
        text: msg,
      },
    ]);
    setTriPartyNote('');

    addToast({
      type: 'info',
      title: 'Three-Party Note Sent',
      message: `Dispatched to ${listing.seller.username} & Arbiter @arbiter_dan.`,
      duration: 3500,
    });

    // Seller responds in 1.2s, arbiter notes in 2.6s
    setTimeout(() => {
      setTriPartyLogs((prev) => [
        ...prev,
        {
          id: Date.now() + 1,
          sender: 'seller',
          senderName: listing.seller.username,
          role: 'Verified Vendor',
          roleColor: 'text-amber-400 bg-amber-500/10 border-amber-500/30',
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          text: `Got your note! Everything shown in our YouTube Studio screenshots is verified. If you want a direct viewer invite, just submit your Gmail below and I will send the Google Studio invite immediately.`,
        },
      ]);
      addToast({
        type: 'info',
        title: `Vendor ${listing.seller.username} Responded`,
        message: 'Checked in live on the Three-Party Desk.',
        duration: 3500,
      });
    }, 1200);

    setTimeout(() => {
      setTriPartyLogs((prev) => [
        ...prev,
        {
          id: Date.now() + 2,
          sender: 'arbiter',
          senderName: 'Escrow Arbiter @arbiter_dan',
          role: 'Neutral Escrow Arbiter (Super Admin)',
          roleColor: 'text-purple-400 bg-purple-500/10 border-purple-500/30',
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          text: `🛡️ Logged to Escrow Session Audit. Neutral reminder: Never share external payment methods. Escrow holds 100% of funds until Google Day-7 Primary Owner transfer is finalized.`,
        },
      ]);
      addToast({
        type: 'achievement',
        title: '🛡️ Arbiter @arbiter_dan Logged Audit',
        message: 'Three-party message recorded into Escrow session audit trail.',
        duration: 4000,
      });
    }, 2600);
  };

  const formatTimer = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  // Live subscriber counter — ticks up slowly during inspection to simulate real-time
  const [liveSubOffset, setLiveSubOffset] = useState(0);
  useEffect(() => {
    if (!isYouTube) return;
    // Randomly increment subscriber count every 8-20 seconds (simulates organic growth)
    const tick = () => {
      const delay = Math.random() * 12000 + 8000; // 8-20 sec
      return setTimeout(() => {
        setLiveSubOffset((prev) => prev + Math.floor(Math.random() * 3) + 1);
      }, delay);
    };
    let t = tick();
    return () => clearTimeout(t);
  }, [isYouTube, liveSubOffset]);

  const copyToClipboard = (text: string, fieldName: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(text);
    }
    setCopiedField(fieldName);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const handleSendChatMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatMessage.trim()) return;
    const userText = chatMessage;
    setChatHistory((prev) => [
      ...prev,
      { sender: 'buyer', text: userText, time: 'Just now' },
    ]);
    setChatMessage('');
    setTimeout(() => {
      setChatHistory((prev) => [
        ...prev,
        {
          sender: 'seller',
          text: `Thanks! I can immediately provision temporary trial credentials or help you fund the escrow vault for instant delivery.`,
          time: 'Just now',
        },
      ]);
    }, 1200);
  };

  return (
    <div className="min-h-screen bg-[#07090e] text-[#e2e8f0] font-sans antialiased selection:bg-indigo-600 selection:text-white pb-24 sm:pb-16">
      <Navbar />

      <main className="pt-24 sm:pt-28 px-4 sm:px-6 lg:px-8 max-w-[1340px] mx-auto space-y-8">

        {/* ═══ 1. BREADCRUMBS & TOP CONTROLS (DESKTOP & MOBILE RESPONSIVE) ═══ */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs border-b border-white/5 pb-4">
          <div className="flex items-center gap-1.5 sm:gap-2 text-white/50 overflow-x-auto no-scrollbar py-1">
            <Link href="/marketplace/social-media" className="hover:text-white transition-colors flex-shrink-0">
              Marketplace
            </Link>
            <span>/</span>
            <Link href={`/marketplace/social-media/browse?platform=${listing.platformType}`} className="hover:text-white transition-colors flex-shrink-0">
              {listing.platform}
            </Link>
            <span>/</span>
            <span className="text-emerald-400 font-medium flex-shrink-0">{listing.seller.username}</span>
            <span>/</span>
            <span className="text-white/80 font-mono flex-shrink-0">Listing #{listing.id}</span>
          </div>

          {/* Right Actions: Currency Switcher & Share */}
          <div className="flex items-center gap-2">
            {/* Currency Switcher */}
            <div className="flex items-center rounded-xl bg-white/[0.04] border border-white/10 p-0.5 text-[11px] font-bold">
              {(['USD', 'INR', 'USDT', 'EUR'] as const).map((c) => (
                <button
                  key={c}
                  onClick={() => setSelectedCurrency(c)}
                  className={`px-2 py-1 rounded-lg transition-all ${
                    selectedCurrency === c
                      ? 'bg-blue-600 text-white shadow'
                      : 'text-white/60 hover:text-white'
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>

            <button
              onClick={() => copyToClipboard(typeof window !== 'undefined' ? window.location.href : '', 'url')}
              className="px-2.5 py-1 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] text-white/80 flex items-center gap-1.5 transition-colors"
            >
              {copiedField === 'url' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Share2 className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{copiedField === 'url' ? 'Copied' : 'Share'}</span>
            </button>
          </div>
        </div>

        {/* ═══ 2. SELLER TRUST & VERIFICATION BANNER ═════════════════════════ */}
        <div className="p-4 sm:p-5 rounded-3xl bg-gradient-to-r from-[#0d1220] to-[#0a0f1d] border border-white/10 flex flex-wrap items-center justify-between gap-4 shadow-xl">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 font-black text-xl flex items-center justify-center shadow-inner flex-shrink-0">
              {listing.seller.avatar}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-white text-base">{listing.seller.displayName}</span>
                <span className="text-xs font-mono text-emerald-400">{listing.seller.username}</span>
                <BadgeCheck className="w-4 h-4 text-blue-400" />
                <span className="px-2 py-0.5 rounded-full bg-blue-500/10 border border-blue-500/30 text-[10px] font-bold text-blue-300">
                  ID Verified Vendor
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-white/50 mt-1">
                <span className="flex items-center gap-1 text-amber-400 font-semibold">
                  <Star className="w-3.5 h-3.5 fill-amber-400" />
                  {listing.seller.rating} ({listing.seller.reviewsCount} reviews)
                </span>
                <span>• {listing.seller.completedDeals} deals completed</span>
                <span className="text-emerald-400 flex items-center gap-1 font-medium">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  {listing.seller.responseTime}
                </span>
                <span>• {listing.seller.disputeRate}</span>
              </div>
            </div>
          </div>

          {/* Quick Contact & Test Triggers */}
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
              onClick={() => setChatModalOpen(true)}
              className="flex-1 sm:flex-initial px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-white flex items-center justify-center gap-2 transition-colors shadow-sm"
            >
              <MessageSquare className="w-4 h-4 text-blue-400" />
              <span>Chat with Seller</span>
            </button>

            <button
              onClick={() => setTestModalOpen(true)}
              className="flex-1 sm:flex-initial px-4 py-2.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-xs font-bold text-emerald-300 flex items-center justify-center gap-1.5 transition-colors shadow-sm"
            >
              <Key className="w-4 h-4 text-emerald-400" />
              <span>Request Test</span>
            </button>
          </div>
        </div>

        {/* ═══ 3. MAIN PRODUCT GRID (2 COLUMNS: CONTENT & CHECKOUT) ══════════ */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">

          {/* LEFT COLUMN: HERO, TABS, SPECS, RULES, FAQS (7 Cols) */}
          <div className="lg:col-span-7 space-y-6">

            {/* Visual Image Card with Original Vector & Test Badge */}
            <div className="relative rounded-3xl overflow-hidden border border-white/10 bg-black aspect-[16/9] shadow-2xl flex items-center justify-center">
              <img
                src={listing.imageSrc}
                alt={listing.title}
                className="w-full h-full object-cover select-none"
              />

              {/* Status Tags */}
              <div className="absolute top-4 left-4 flex items-center gap-2">
                <span className="px-3 py-1.5 rounded-full bg-black/60 backdrop-blur-md border border-white/15 text-xs font-bold text-white flex items-center gap-1.5 shadow-md">
                  <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                  <span>{listing.badgeLabel}</span>
                </span>
                <span className="px-3 py-1.5 rounded-full bg-emerald-500/20 backdrop-blur-md border border-emerald-500/40 text-xs font-bold text-emerald-300 shadow-md">
                  ✓ Instant Delivery
                </span>
              </div>

              <div className="absolute top-4 right-4">
                <button
                  onClick={() => setSaved(!saved)}
                  className="w-10 h-10 rounded-full bg-black/60 backdrop-blur-md border border-white/15 flex items-center justify-center text-white/70 hover:text-red-400 transition-colors shadow-md active:scale-95"
                >
                  <Heart className={`w-4 h-4 ${saved ? 'text-red-500 fill-red-500' : ''}`} />
                </button>
              </div>

              {/* Interactive Trial Banner inside image */}
              <div className="absolute bottom-4 left-4 right-4 p-3.5 rounded-2xl bg-black/85 backdrop-blur-md border border-emerald-500/30 flex items-center justify-between shadow-2xl">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400 font-bold flex-shrink-0">
                    <Key className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-xs font-bold text-white block">
                      {isYouTube ? '🔴 15-Minute Live YouTube Studio Inspection' : '15-Min Test Account Before Full Payment'}
                    </span>
                    <span className="text-[10px] text-white/50">
                      {isYouTube ? 'Inspect live subscriber counter, 28d analytics & copyright strikes risk-free' : listing.trialSubtitle}
                    </span>
                  </div>
                </div>

                <button
                  onClick={() => {
                    if (isYouTube) {
                      setActiveTab('overview');
                    } else {
                      setTestModalOpen(true);
                    }
                  }}
                  className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1 transition-colors shadow-md active:scale-95 flex-shrink-0"
                >
                  <span>{isYouTube ? 'Live Studio View' : 'Request Trial'}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Title & Core Subtitle on Mobile/Tablet */}
            <div className="space-y-2">
              <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight leading-snug">
                {listing.title}
              </h1>
              <div className="flex flex-wrap items-center gap-2 text-xs text-white/60">
                <span className="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 font-semibold text-white/80">
                  {listing.category}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/20 font-semibold text-emerald-300">
                  {listing.warranty}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-blue-500/10 border border-blue-500/20 font-semibold text-blue-300">
                  {listing.deliveryTime}
                </span>
              </div>
            </div>

            {/* ═══ INTERACTIVE NAVIGATION TABS ═══════════════════════════════ */}
            <div className="flex items-center gap-1 border-b border-white/10 overflow-x-auto no-scrollbar pt-2">
              {[
                { id: 'overview', label: isYouTube ? 'Studio & Inspection' : 'Overview & Sandbox' },
                { id: 'specs',    label: 'Specifications' },
                { id: 'rules',    label: 'Rules & Terms' },
                { id: 'reviews',  label: `Reviews (${listing.seller.reviewsCount})` },
                { id: 'faq',      label: 'FAQs' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as typeof activeTab)}
                  className={`px-4 py-2.5 text-xs font-bold transition-all border-b-2 flex-shrink-0 ${
                    activeTab === tab.id
                      ? 'border-blue-500 text-blue-400 bg-blue-500/5'
                      : 'border-transparent text-white/60 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* TAB CONTENT 1: OVERVIEW & LIVE TRIAL STATUS */}
            {activeTab === 'overview' && (
              <div className="space-y-6">

                {/* ═══ DEDICATED YOUTUBE STUDIO LIVE INSPECTION TERMINAL ═══ */}
                {isYouTube ? (
                  <div className="rounded-3xl bg-[#0b0e17] border border-red-500/30 overflow-hidden shadow-2xl space-y-0">
                    {/* YouTube Studio Simulated Browser/App Bar */}
                    <div className="px-4 py-3 bg-[#121624] border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-red-600 flex items-center justify-center text-white shadow-md">
                          <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                            <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
                          </svg>
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-white text-xs sm:text-sm">
                              {listing.youtubeDetails?.channelName || listing.title}
                            </span>
                            <span className="font-mono text-[10px] text-white/50">
                              {listing.youtubeDetails?.handle || '@channel'}
                            </span>
                          </div>
                          <span className="text-[10px] text-red-400 font-mono flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-ping" />
                            studio.youtube.com (Live Inspection Active)
                          </span>
                        </div>
                      </div>

                      {/* 15-Minute Countdown Timer & Session Badge */}
                      <div className="flex items-center gap-2">
                        <div className="px-3 py-1.5 rounded-xl bg-black/60 border border-red-500/40 text-red-400 font-mono font-bold text-xs sm:text-sm flex items-center gap-1.5 shadow-inner">
                          <span>⏱️ 15-Min Trial:</span>
                          <span className="text-white font-black">{formatTimer(trialTimer)}</span>
                        </div>
                      </div>
                    </div>

                    {/* Three-Party Notification & Escrow Protocol Banner */}
                    <div className="px-4 py-2.5 bg-gradient-to-r from-emerald-950/40 via-purple-950/40 to-blue-950/40 border-b border-white/5 grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
                      <div className="flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-emerald-400 flex-shrink-0" />
                        <span className="text-white/80">
                          <strong className="text-emerald-400">Buyer:</strong> Inspection Live
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-amber-400 flex-shrink-0" />
                        <span className="text-white/80">
                          <strong className="text-amber-400">Vendor:</strong> {listing.seller.username} Standby
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-purple-400 flex-shrink-0" />
                        <span className="text-white/80">
                          <strong className="text-purple-400">Arbiter:</strong> @arbiter_dan Guarding Escrow
                        </span>
                      </div>
                    </div>

                    {/* Inspection Tab Switcher */}
                    <div className="flex items-center gap-2 p-3 bg-black/40 border-b border-white/10 overflow-x-auto no-scrollbar">
                      <button
                        onClick={() => setActiveYtTab('analytics')}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                          activeYtTab === 'analytics'
                            ? 'bg-red-600 text-white shadow-md'
                            : 'bg-white/5 text-white/60 hover:text-white'
                        }`}
                      >
                        <BarChart2 className="w-3.5 h-3.5" />
                        <span>Channel Dashboard</span>
                      </button>

                      <button
                        onClick={() => setActiveYtTab('proofs')}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                          activeYtTab === 'proofs'
                            ? 'bg-red-600 text-white shadow-md'
                            : 'bg-white/5 text-white/60 hover:text-white'
                        }`}
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Authentic Proof Screenshots ({listing.youtubeDetails?.proofScreenshots?.length || 1})</span>
                      </button>

                      <button
                        onClick={() => setActiveYtTab('arbiter')}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                          activeYtTab === 'arbiter'
                            ? 'bg-purple-600 text-white shadow-md'
                            : 'bg-white/5 text-white/60 hover:text-white'
                        }`}
                      >
                        <ShieldAlert className="w-3.5 h-3.5 text-purple-300" />
                        <span>Three-Party Arbiter Desk ({triPartyLogs.length})</span>
                      </button>
                    </div>

                    {/* Tab 1: Channel Dashboard & Real-Time Analytics */}
                    {activeYtTab === 'analytics' && (
                      <div className="p-5 space-y-5">
                        {/* Transparent Copyright Strikes / Violations Status Card */}
                        {listing.youtubeDetails?.strikeCount && listing.youtubeDetails.strikeCount > 0 ? (
                          <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 space-y-2">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <AlertTriangle className="w-4 h-4 text-amber-400" />
                                <span className="font-bold text-white text-xs uppercase tracking-wider">
                                  Channel Violations: Active Copyright Strikes
                                </span>
                              </div>
                              <span className="px-2.5 py-0.5 rounded-full bg-red-500/20 border border-red-500/40 text-red-400 text-[10px] font-bold">
                                {listing.youtubeDetails.strikeCount} of 3 Strikes
                              </span>
                            </div>
                            <p className="text-xs text-white/80 leading-relaxed">
                              {listing.youtubeDetails.strikeNotice || 'Transparent Disclosure: 1 active copyright strike out of 3. Community guidelines in good standing.'}
                            </p>
                            <div className="text-[10px] text-white/50 pt-1 flex items-center gap-1">
                              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                              <span>Escrow Arbiter Guarantee: Brand Account transfer is fully supported by Google regardless of strike status. Funds locked for 7 full days.</span>
                            </div>
                          </div>
                        ) : (
                          <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between">
                            <div className="flex items-center gap-2.5">
                              <CheckCircle className="w-4 h-4 text-emerald-400" />
                              <div>
                                <span className="font-bold text-white text-xs block">Channel Violations: None</span>
                                <span className="text-[10px] text-emerald-300">0 of 3 Copyright Strikes • Clean Community Guidelines Standing</span>
                              </div>
                            </div>
                            <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                              Verified Clean
                            </span>
                          </div>
                        )}

                        {/* Real-Time Metrics 4-Box Grid */}
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                          <div className="p-3.5 rounded-2xl bg-[#141829] border border-white/10 space-y-1 relative overflow-hidden group">
                            <div className="flex items-center justify-between">
                              <span className="text-white/50 text-[10px] uppercase font-bold tracking-wider block">Current Subscribers</span>
                              <span className="flex items-center gap-1 text-[9px] font-bold text-emerald-400 bg-emerald-500/10 px-1.5 py-0.5 rounded-full border border-emerald-500/20">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                                Live Studio
                              </span>
                            </div>
                            <div className="flex items-baseline gap-2">
                              <span className="text-xl sm:text-2xl font-black text-emerald-400 block tracking-tight">
                                {listing.youtubeDetails?.subscribers || '60K+'}
                              </span>
                              {liveSubOffset > 0 && (
                                <span className="text-[10px] font-bold text-emerald-300 bg-emerald-500/20 px-1.5 py-0.5 rounded-md animate-bounce">
                                  +{liveSubOffset}
                                </span>
                              )}
                            </div>
                            <span className="text-[10px] text-emerald-300/80 flex items-center gap-1">
                              <span>✓ Organic studio counter</span>
                            </span>
                          </div>

                          <div className="p-3.5 rounded-2xl bg-[#141829] border border-white/10 space-y-1">
                            <span className="text-white/50 text-[10px] uppercase font-bold tracking-wider block">Views (Last 28 Days)</span>
                            <span className="text-xl sm:text-2xl font-black text-white block">
                              {listing.youtubeDetails?.monthlyViews || '1.2M'}
                            </span>
                            <span className="text-[10px] text-white/40">Real-time studio counter</span>
                          </div>

                          <div className="p-3.5 rounded-2xl bg-[#141829] border border-white/10 space-y-1">
                            <span className="text-white/50 text-[10px] uppercase font-bold tracking-wider block">Watch Time (Hours)</span>
                            <span className="text-xl sm:text-2xl font-black text-amber-400 block">
                              {listing.youtubeDetails?.watchHours || '440.2'}
                            </span>
                            <span className="text-[10px] text-amber-300/80">Last 28 days total</span>
                          </div>

                          <div className="p-3.5 rounded-2xl bg-[#141829] border border-white/10 space-y-1">
                            <span className="text-white/50 text-[10px] uppercase font-bold tracking-wider block">Monetization Status</span>
                            <span className="text-xs font-bold text-blue-400 block line-clamp-1">
                              {listing.youtubeDetails?.adSenseId ? `AdSense: ${listing.youtubeDetails.adSenseId}` : (listing.youtubeDetails?.monetizationStatus || 'Partner Ready')}
                            </span>
                            <span className="text-[10px] text-white/50">Watch Page & Shorts Ads</span>
                          </div>
                        </div>

                        {/* Latest Content Performance Card */}
                        {listing.youtubeDetails?.latestVideo && (
                          <div className="p-4 rounded-2xl bg-[#141829] border border-white/10 space-y-3">
                            <div className="flex items-center justify-between border-b border-white/5 pb-2">
                              <span className="text-xs font-bold text-white flex items-center gap-1.5">
                                <Flame className="w-3.5 h-3.5 text-orange-400" />
                                <span>Latest Short / Video Performance</span>
                              </span>
                              <span className="text-[10px] text-white/40">{listing.youtubeDetails.latestVideo.durationDays}</span>
                            </div>

                            <div className="space-y-1">
                              <span className="text-xs font-semibold text-white/90 block">
                                {listing.youtubeDetails.latestVideo.title}
                              </span>
                              <div className="flex flex-wrap items-center gap-4 text-xs text-white/60 pt-1">
                                <span>Views: <strong className="text-white">{listing.youtubeDetails.latestVideo.views}</strong></span>
                                <span>Avg View Retention: <strong className="text-emerald-400">{listing.youtubeDetails.latestVideo.retention}</strong></span>
                                <span>Likes: <strong className="text-amber-400">{listing.youtubeDetails.latestVideo.likes}</strong></span>
                              </div>
                            </div>
                          </div>
                        )}

                        {/* Request Official Google Studio Viewer Role */}
                        <div className="p-4 rounded-2xl bg-gradient-to-r from-blue-950/30 to-purple-950/30 border border-blue-500/20 space-y-3">
                          <div>
                            <span className="text-xs font-bold text-white block">Request Direct Google Studio "Viewer Role" Invitation</span>
                            <span className="text-[11px] text-white/50">
                              Enter your Gmail address to receive an official read-only Viewer invite directly into your YouTube mobile app or desktop studio.
                            </span>
                          </div>

                          {!googleViewerInviteSent ? (
                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                if (!googleViewerEmail) return;
                                setGoogleViewerInviteSent(true);
                                addNotification({
                                  type: 'order',
                                  title: `📹 Studio Viewer Invite Sent for ${listing.title}`,
                                  body: `Vendor ${listing.seller.username} received your request to grant YouTube Studio Viewer Role to ${googleViewerEmail}. Monitored by @arbiter_dan.`,
                                  actionUrl: `/marketplace/social-media/listings/${listing.slug}`,
                                  actionLabel: 'Open Studio',
                                  source: { name: listing.seller.username, role: 'Verified Channel Seller' },
                                });
                                addToast({
                                  type: 'success',
                                  title: 'Google Studio Invite Dispatched!',
                                  message: `Request for ${googleViewerEmail} sent to vendor & logged with Arbiter.`,
                                  duration: 6000,
                                });
                              }}
                              className="flex items-center gap-2"
                            >
                              <input
                                type="email"
                                required
                                value={googleViewerEmail}
                                onChange={(e) => setGoogleViewerEmail(e.target.value)}
                                placeholder="Enter your Gmail (e.g. yourname@gmail.com)"
                                className="flex-1 px-3 py-2 rounded-xl bg-black/60 border border-white/10 text-white placeholder-white/40 text-xs focus:outline-none focus:border-blue-400"
                              />
                              <button
                                type="submit"
                                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition-all shadow-md flex-shrink-0"
                              >
                                Send Invite Request
                              </button>
                            </form>
                          ) : (
                            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center justify-between">
                              <span>✓ Invitation request sent to {listing.seller.username} for <strong>{googleViewerEmail}</strong> via Arbiter @arbiter_dan!</span>
                              <button
                                onClick={() => setGoogleViewerInviteSent(false)}
                                className="text-[11px] text-white/60 hover:text-white underline ml-2"
                              >
                                Change Email
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Tab 2: Authentic Proof Screenshots (Click-to-Zoom Lightbox) */}
                    {activeYtTab === 'proofs' && (
                      <div className="p-5 space-y-4">
                        <div className="flex items-center justify-between">
                          <div>
                            <h3 className="font-bold text-white text-xs sm:text-sm">Authentic Channel Proof Screenshots</h3>
                            <p className="text-[11px] text-white/50">Original uncompressed capture directly from vendor's YouTube Studio app</p>
                          </div>
                          <span className="text-[10px] text-emerald-400 bg-emerald-500/10 px-2.5 py-1 rounded-full border border-emerald-500/20 font-bold">
                            ✓ Verified Authentic
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          {(listing.youtubeDetails?.proofScreenshots || []).map((proof) => (
                            <div
                              key={proof.id}
                              onClick={() => setSelectedProofModal({ src: proof.src, label: proof.label, description: proof.description })}
                              className="group cursor-pointer rounded-2xl overflow-hidden bg-black border border-white/10 hover:border-red-500/50 transition-all space-y-2 p-2 shadow-lg"
                            >
                              <div className="relative aspect-[16/10] sm:aspect-[4/3] rounded-xl overflow-hidden bg-black flex items-center justify-center">
                                <img
                                  src={proof.src}
                                  alt={proof.label}
                                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                                />
                                <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                                  <span className="px-3 py-1.5 rounded-xl bg-black/80 text-white font-bold text-xs flex items-center gap-1.5 shadow-lg border border-white/20">
                                    <Eye className="w-3.5 h-3.5 text-red-400" />
                                    <span>Click to Zoom HD</span>
                                  </span>
                                </div>
                              </div>
                              <div className="px-2 pb-1 space-y-1">
                                <span className="font-bold text-white text-xs block group-hover:text-red-400 transition-colors">
                                  {proof.label}
                                </span>
                                <p className="text-[11px] text-white/60 leading-snug line-clamp-2">
                                  {proof.description}
                                </p>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Tab 3: Three-Party Escrow Arbiter Desk */}
                    {activeYtTab === 'arbiter' && (
                      <div className="p-5 space-y-4">
                        <div className="flex items-center justify-between border-b border-white/5 pb-3">
                          <div>
                            <h3 className="font-bold text-white text-xs sm:text-sm flex items-center gap-2">
                              <Shield className="w-4 h-4 text-purple-400" />
                              <span>Three-Party Inspection & Arbiter Desk</span>
                            </h3>
                            <p className="text-[11px] text-white/50">
                              Neutral mediator @arbiter_dan monitors communication between Buyer and Vendor to ensure 100% escrow security
                            </p>
                          </div>
                          <span className="text-[10px] text-purple-300 bg-purple-500/10 px-2.5 py-1 rounded-full border border-purple-500/20 font-bold">
                            Escrow Mediated
                          </span>
                        </div>

                        {/* Tri-Party Messages Feed */}
                        <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
                          {triPartyLogs.map((log) => (
                            <div key={log.id} className="p-3.5 rounded-xl bg-[#141829] border border-white/5 space-y-1.5 text-xs">
                              <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                  <span className="font-bold text-white">{log.senderName}</span>
                                  <span className={`text-[10px] px-2 py-0.5 rounded-md border font-semibold ${log.roleColor}`}>
                                    {log.role}
                                  </span>
                                </div>
                                <span className="text-[10px] text-white/40">{log.time}</span>
                              </div>
                              <p className="text-white/80 leading-relaxed">{log.text}</p>
                            </div>
                          ))}
                        </div>

                        {/* Send Message to Seller & Arbiter */}
                        <form onSubmit={handleSendTriPartyMessage} className="flex items-center gap-2 pt-2 border-t border-white/5">
                          <input
                            type="text"
                            value={triPartyNote}
                            onChange={(e) => setTriPartyNote(e.target.value)}
                            placeholder={`Ask ${listing.seller.username} or Arbiter a question about this channel...`}
                            className="flex-1 px-3.5 py-2.5 rounded-xl bg-black/60 border border-white/10 text-white placeholder-white/40 text-xs focus:outline-none focus:border-purple-400"
                          />
                          <button
                            type="submit"
                            className="px-4 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold transition-all shadow-md flex items-center gap-1.5 flex-shrink-0"
                          >
                            <Send className="w-3.5 h-3.5" />
                            <span>Send Note</span>
                          </button>
                        </form>
                      </div>
                    )}
                  </div>
                ) : (
                  /* Standard Sandbox for Non-YouTube accounts */
                  testGranted ? (
                    <div className="p-5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 space-y-4">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                          <Terminal className="w-5 h-5 text-emerald-400" />
                          <div>
                            <span className="font-bold text-white text-sm block">Active 15-Minute Trial Session</span>
                            <span className="text-[10px] text-emerald-300">Issued by {listing.seller.username} via Encrypted Box</span>
                          </div>
                        </div>
                        <div className="px-3 py-1 rounded-xl bg-black/60 border border-emerald-500/40 text-emerald-400 font-mono font-bold text-sm">
                          ⏱️ {formatTimer(trialTimer)}
                        </div>
                      </div>

                      <div className="p-3.5 rounded-xl bg-black/60 border border-white/10 space-y-2 text-xs font-mono">
                        <div className="flex items-center justify-between">
                          <span className="text-white/40">Demo Login:</span>
                          <span className="text-emerald-300">{listing.trialCredentials.email}</span>
                          <button
                            onClick={() => copyToClipboard(listing.trialCredentials.email, 'trialUser')}
                            className="text-[11px] text-blue-400 hover:text-blue-300"
                          >
                            {copiedField === 'trialUser' ? 'Copied' : 'Copy'}
                          </button>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-white/40">Token Session Key:</span>
                          <span className="text-emerald-300">{listing.trialCredentials.key}</span>
                          <button
                            onClick={() => copyToClipboard(listing.trialCredentials.key, 'trialKey')}
                            className="text-[11px] text-blue-400 hover:text-blue-300"
                          >
                            {copiedField === 'trialKey' ? 'Copied' : 'Copy'}
                          </button>
                        </div>
                        {listing.trialCredentials.note && (
                          <div className="text-[10px] text-amber-300/80 pt-1 font-sans">
                            ℹ️ {listing.trialCredentials.note}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center justify-between text-xs pt-1">
                        <span className="text-white/60">Satisfied with the test?</span>
                        <button
                          onClick={() => setEscrowModalOpen(true)}
                          className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold transition-all shadow-md"
                        >
                          Proceed to Escrow Deposit ({currentPrice.symbol}{currentPrice.amount})
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/10 flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <Key className="w-5 h-5 text-emerald-400" />
                        <div>
                          <span className="text-xs font-bold text-white block">Haven't verified {listing.platform} yet?</span>
                          <span className="text-[11px] text-white/50">{listing.trialSubtitle}</span>
                        </div>
                      </div>
                      <button
                        onClick={() => setTestModalOpen(true)}
                        className="px-3.5 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 text-xs font-bold transition-colors"
                      >
                        Request Test
                      </button>
                    </div>
                  )
                )}

                {/* In-Depth Description */}
                <div className="rounded-2xl bg-[#0f1424] border border-white/10 p-6 space-y-4 shadow-xl">
                  <h2 className="text-base font-bold text-white tracking-tight flex items-center gap-2">
                    <FileText className="w-4 h-4 text-blue-400" />
                    <span>Asset Overview & Handover Architecture</span>
                  </h2>

                  <div className="text-xs text-white/70 space-y-3 leading-relaxed">
                    {listing.overviewText && listing.overviewText.length > 0 ? (
                      listing.overviewText.map((p, idx) => (
                        <p key={idx}>{p}</p>
                      ))
                    ) : (
                      <>
                        <p>
                          Acquire <strong>{listing.title}</strong> directly from screened vendor <strong>{listing.seller.username}</strong> with 100% escrow protection under the supervision of Hell Road Multi-Vendor Arbiter.
                        </p>
                        <p>
                          This asset is delivered via our <strong>Private Encrypted Handover Box</strong> immediately upon escrow confirmation. You are fully protected by a <strong>{listing.warranty}</strong> and have the option to inspect the account via a 15-minute trial before releasing funds.
                        </p>
                      </>
                    )}
                  </div>
                </div>

                {/* Handover Contents */}
                <div className="rounded-2xl bg-[#0f1424] border border-white/10 p-6 space-y-4 shadow-xl">
                  <h2 className="text-base font-bold text-white tracking-tight flex items-center gap-2">
                    <Key className="w-4 h-4 text-amber-400" />
                    <span>Deliverables in Encrypted Handover Box</span>
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    {listing.handoverContents.map((item, idx) => (
                      <div key={idx} className="p-3 rounded-xl bg-emerald-500/5 border border-emerald-500/15 flex items-start gap-2.5">
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" />
                        <span className="text-white/80 font-medium leading-relaxed">{item}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* TAB CONTENT 2: SPECIFICATIONS */}
            {activeTab === 'specs' && (
              <div className="rounded-2xl bg-[#0f1424] border border-white/10 p-6 space-y-4 shadow-xl">
                <div className="flex items-center justify-between border-b border-white/5 pb-3">
                  <h2 className="text-base font-bold text-white tracking-tight flex items-center gap-2">
                    <Layers className="w-4 h-4 text-blue-400" />
                    <span>Technical Specifications</span>
                  </h2>
                  <span className="text-[11px] text-white/40">Verified by HELL ROAD Audit</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
                  {listing.specifications.map((spec) => (
                    <div key={spec.label} className="p-3.5 rounded-xl bg-white/[0.02] border border-white/5 space-y-1">
                      <span className="text-white/40 font-medium block text-[10px] uppercase tracking-wider">{spec.label}</span>
                      <span className="text-white font-semibold block text-xs">{spec.value}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* TAB CONTENT 3: RULES & TERMS OF SERVICE */}
            {activeTab === 'rules' && (
              <div className="rounded-2xl bg-[#0f1424] border border-white/10 p-6 space-y-6 shadow-xl">
                <div>
                  <h2 className="text-base font-bold text-white tracking-tight flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-blue-400" />
                    <span>Transparent Usage Rules & Code of Conduct</span>
                  </h2>
                  <p className="text-xs text-white/60 mt-1">
                    To ensure uninterrupted access and preserve your 25-day warranty, please follow these guidelines:
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  {/* Allowed Column */}
                  <div className="p-4 rounded-xl bg-emerald-500/5 border border-emerald-500/20 space-y-2.5">
                    <div className="flex items-center gap-2 font-bold text-emerald-400">
                      <CheckSquare className="w-4 h-4" />
                      <span>Allowed (Permitted Usage)</span>
                    </div>
                    <ul className="space-y-2 text-white/70">
                      {listing.rulesAllowed.map((r, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <Check className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0 mt-0.5" />
                          <span>{r}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Prohibited Column */}
                  <div className="p-4 rounded-xl bg-red-500/5 border border-red-500/20 space-y-2.5">
                    <div className="flex items-center gap-2 font-bold text-red-400">
                      <XCircle className="w-4 h-4" />
                      <span>Strictly Prohibited (Voids Warranty)</span>
                    </div>
                    <ul className="space-y-2 text-white/70">
                      {listing.rulesProhibited.map((r, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <X className="w-3.5 h-3.5 text-red-400 flex-shrink-0 mt-0.5" />
                          <span>{r}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                {/* 25-Day Warranty Conditions */}
                <div className="pt-4 border-t border-white/5 space-y-2">
                  <span className="text-xs font-bold text-purple-400 block">25-Day Escrow Replacement Policy:</span>
                  <div className="space-y-2 text-xs text-white/70">
                    {listing.warrantyConditions.map((cond, i) => (
                      <div key={i} className="flex items-start gap-2.5 p-3 rounded-xl bg-white/[0.02] border border-white/5">
                        <Shield className="w-4 h-4 text-purple-400 flex-shrink-0 mt-0.5" />
                        <span className="leading-relaxed">{cond}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* TAB CONTENT 4: REVIEWS */}
            {activeTab === 'reviews' && (
              <div className="rounded-2xl bg-[#0f1424] border border-white/10 p-6 space-y-5 shadow-xl">
                <div className="flex items-center justify-between border-b border-white/5 pb-3">
                  <div>
                    <h2 className="text-base font-bold text-white tracking-tight">Verified Buyer Reviews</h2>
                    <p className="text-xs text-white/50">Recent feedback for vendor {listing.seller.username} on {listing.platform}</p>
                  </div>
                  <div className="flex items-center gap-1.5 text-amber-400 font-bold text-sm">
                    <Star className="w-4 h-4 fill-amber-400" />
                    <span>{listing.seller.rating} / 5.0</span>
                  </div>
                </div>

                <div className="space-y-3">
                  {listing.reviews.map((rev, i) => (
                    <div key={i} className="p-4 rounded-xl bg-white/[0.02] border border-white/5 space-y-2 text-xs">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-white">{rev.user}</span>
                          <span className="text-[10px] text-white/40">{rev.country}</span>
                          <BadgeCheck className="w-3.5 h-3.5 text-blue-400" />
                        </div>
                        <span className="text-[10px] text-white/40">{rev.date}</span>
                      </div>
                      <div className="flex items-center gap-1">
                        {Array.from({ length: rev.rating }).map((_, rIdx) => (
                          <Star key={rIdx} className="w-3 h-3 text-amber-400 fill-amber-400" />
                        ))}
                      </div>
                      <p className="text-white/70 leading-relaxed">"{rev.comment}"</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* TAB CONTENT 5: FAQS ACCORDION */}
            {activeTab === 'faq' && (
              <div className="rounded-2xl bg-[#0f1424] border border-white/10 p-6 space-y-4 shadow-xl">
                <h2 className="text-base font-bold text-white tracking-tight flex items-center gap-2">
                  <HelpCircle className="w-4 h-4 text-blue-400" />
                  <span>Frequently Asked Questions</span>
                </h2>

                <div className="space-y-2.5">
                  {listing.faqs.map((faq, index) => {
                    const isOpen = openFaq === index;
                    return (
                      <div
                        key={index}
                        className="rounded-xl border border-white/5 bg-white/[0.02] overflow-hidden transition-all"
                      >
                        <button
                          onClick={() => setOpenFaq(isOpen ? null : index)}
                          className="w-full p-4 flex items-center justify-between text-left text-xs font-bold text-white/90 hover:text-white"
                        >
                          <span>{faq.q}</span>
                          <ChevronDown className={`w-4 h-4 text-white/50 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                        </button>
                        {isOpen && (
                          <div className="px-4 pb-4 pt-1 text-xs text-white/70 leading-relaxed border-t border-white/5">
                            {faq.a}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* More listings by this vendor */}
            <div className="space-y-4 pt-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-white tracking-tight">More from vendor {listing.seller.username}</h3>
                <Link href={`/marketplace/social-media/browse?platform=${listing.platformType}`} className="text-xs text-blue-400 hover:text-blue-300">
                  View store →
                </Link>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {listing.relatedListings.map((rel) => (
                  <Link
                    key={rel.id}
                    href={`/marketplace/social-media/listings/${rel.id}`}
                    className="p-3.5 rounded-2xl bg-[#0f1424] border border-white/10 hover:border-white/20 transition-all flex flex-col justify-between space-y-2 group"
                  >
                    <div className="h-24 w-full rounded-xl overflow-hidden bg-black flex items-center justify-center">
                      <img src={rel.image} alt={rel.title} className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                    </div>
                    <span className="font-semibold text-xs text-white/90 line-clamp-1 group-hover:text-blue-400 transition-colors">
                      {rel.title}
                    </span>
                    <div className="flex items-center justify-between pt-1 text-xs">
                      <span className="font-black text-white">{rel.price}</span>
                      <span className="text-[10px] text-white/40">{rel.stock}</span>
                    </div>
                  </Link>
                ))}
              </div>
            </div>

          </div>

          {/* RIGHT COLUMN: CHECKOUT BOX, TEST ACCOUNT REQUEST, DIRECT CONTACT (5 COLS) */}
          <div className="lg:col-span-5 space-y-6 lg:sticky lg:top-28">

            {/* Price & Checkout Card */}
            <div className="rounded-3xl bg-[#0f1424] border border-white/15 p-6 sm:p-7 space-y-6 shadow-2xl relative overflow-hidden">
              <div className="space-y-1.5">
                <div className="flex items-baseline justify-between">
                  <div className="flex items-baseline gap-2.5">
                    <span className="text-4xl font-black text-white">{currentPrice.symbol}{currentPrice.amount}</span>
                    <span className="text-base text-white/40 line-through">{currentPrice.original}</span>
                    <span className="text-xs font-bold text-emerald-400 bg-emerald-500/10 px-2.5 py-0.5 rounded-full border border-emerald-500/20">
                      {listing.discount}
                    </span>
                  </div>
                  <span className="text-xs text-emerald-400 font-semibold">{listing.stock}</span>
                </div>
                <p className="text-xs text-white/60">{listing.category} · {listing.platform}</p>
              </div>

              {/* Payment Rails Selector */}
              <div className="space-y-2 pt-2 border-t border-white/5">
                <span className="text-[11px] font-bold text-white/60 uppercase tracking-wider block">
                  Select Settlement Method:
                </span>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <button
                    onClick={() => setSelectedPaymentMethod('usdt')}
                    className={`p-2.5 rounded-xl border text-left transition-all ${
                      selectedPaymentMethod === 'usdt'
                        ? 'bg-blue-600/20 border-blue-500 text-white font-bold'
                        : 'bg-white/[0.02] border-white/10 text-white/60 hover:text-white'
                    }`}
                  >
                    <span>💵 USDT (TRC20/BEP20)</span>
                  </button>
                  <button
                    onClick={() => setSelectedPaymentMethod('crypto')}
                    className={`p-2.5 rounded-xl border text-left transition-all ${
                      selectedPaymentMethod === 'crypto'
                        ? 'bg-blue-600/20 border-blue-500 text-white font-bold'
                        : 'bg-white/[0.02] border-white/10 text-white/60 hover:text-white'
                    }`}
                  >
                    <span>⚡ Bitcoin / Crypto</span>
                  </button>
                  <button
                    onClick={() => setSelectedPaymentMethod('upi')}
                    className={`p-2.5 rounded-xl border text-left transition-all ${
                      selectedPaymentMethod === 'upi'
                        ? 'bg-blue-600/20 border-blue-500 text-white font-bold'
                        : 'bg-white/[0.02] border-white/10 text-white/60 hover:text-white'
                    }`}
                  >
                    <span>🇮🇳 UPI / Instant Bank</span>
                  </button>
                  <button
                    onClick={() => setSelectedPaymentMethod('card')}
                    className={`p-2.5 rounded-xl border text-left transition-all ${
                      selectedPaymentMethod === 'card'
                        ? 'bg-blue-600/20 border-blue-500 text-white font-bold'
                        : 'bg-white/[0.02] border-white/10 text-white/60 hover:text-white'
                    }`}
                  >
                    <span>💳 Debit / Credit Card</span>
                  </button>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="space-y-3 pt-2">
                {/* 1. Primary Escrow Buy Button */}
                <button
                  onClick={() => setEscrowModalOpen(true)}
                  className="w-full py-4 rounded-2xl bg-blue-600 hover:bg-blue-500 text-white font-black text-sm tracking-wide transition-all shadow-lg hover:shadow-blue-500/25 flex items-center justify-center gap-2 cursor-pointer active:scale-[0.99]"
                >
                  <Lock className="w-4 h-4" />
                  <span>Pay into Escrow ({currentPrice.symbol}{currentPrice.amount})</span>
                </button>

                {/* 2. SPECIAL: REQUEST TEST ACCOUNT BEFORE PAYMENT */}
                <button
                  onClick={() => setTestModalOpen(true)}
                  className="w-full py-3.5 rounded-2xl bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 text-emerald-300 font-bold text-xs tracking-wider uppercase transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-[0.99]"
                >
                  <Key className="w-4 h-4 text-emerald-400" />
                  <span>{isYouTube ? '🔴 Request 15-Min Live YouTube Inspection' : 'Request 15-Min Test Account (Before Payment)'}</span>
                </button>

                {/* 3. Direct In-App Chat with Seller */}
                <button
                  onClick={() => setChatModalOpen(true)}
                  className="w-full py-3 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 text-white/80 hover:text-white font-semibold text-xs transition-all flex items-center justify-center gap-2"
                >
                  <MessageSquare className="w-4 h-4 text-blue-400" />
                  <span>Direct Chat with Seller ({listing.seller.username})</span>
                </button>
              </div>

              {/* Delivery Guarantee Info */}
              <div className="pt-4 border-t border-white/5 space-y-2.5 text-xs text-white/70">
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-blue-400 flex-shrink-0" />
                  <span>Estimated Delivery: <strong>2 - 5 Minutes</strong></span>
                </div>
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                  <span>Encrypted Handover Vault (Password stays private)</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                  <span>Funds quarantined until you confirm access</span>
                </div>
              </div>
            </div>

            {/* Seller Reputation & Verification Profile */}
            <div className="rounded-2xl bg-[#0f1424] border border-white/10 p-6 space-y-4 shadow-xl">
              <div className="flex items-center justify-between border-b border-white/5 pb-3">
                <span className="text-xs font-bold text-white/50 uppercase tracking-wider">Vendor Trust Metrics</span>
                <span className="px-2 py-0.5 rounded-md bg-blue-500/10 border border-blue-500/30 text-[10px] font-bold text-blue-300">
                  {listing.seller.kycStatus}
                </span>
              </div>

              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 font-black text-xl flex items-center justify-center">
                  {listing.seller.avatar}
                </div>
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="font-bold text-white text-sm">{listing.seller.username}</span>
                    <BadgeCheck className="w-4 h-4 text-blue-400" />
                  </div>
                  <div className="flex items-center gap-1 text-xs text-amber-400 mt-0.5">
                    <Star className="w-3.5 h-3.5 fill-amber-400" />
                    <span className="font-bold">{listing.seller.rating}</span>
                    <span className="text-white/40">({listing.seller.reviewsCount} verified reviews)</span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs pt-2">
                <div className="p-2.5 rounded-xl bg-white/[0.02] border border-white/5">
                  <span className="text-[10px] text-white/40 block">Total Deals</span>
                  <span className="font-semibold text-white">{listing.seller.completedDeals} completed</span>
                </div>
                <div className="p-2.5 rounded-xl bg-white/[0.02] border border-white/5">
                  <span className="text-[10px] text-white/40 block">Dispute Rate</span>
                  <span className="font-semibold text-emerald-400">{listing.seller.disputeRate}</span>
                </div>
                <div className="p-2.5 rounded-xl bg-white/[0.02] border border-white/5">
                  <span className="text-[10px] text-white/40 block">Response Speed</span>
                  <span className="font-semibold text-white">{listing.seller.responseTime}</span>
                </div>
                <div className="p-2.5 rounded-xl bg-white/[0.02] border border-white/5">
                  <span className="text-[10px] text-white/40 block">Joined</span>
                  <span className="font-semibold text-white">{listing.seller.joined}</span>
                </div>
              </div>

              <div className="pt-2 border-t border-white/5 flex items-center justify-between text-xs text-white/50">
                <span>Location: {listing.seller.location}</span>
                <button
                  onClick={() => setChatModalOpen(true)}
                  className="text-blue-400 hover:text-blue-300 font-semibold"
                >
                  Send Inquiry →
                </button>
              </div>
            </div>

            {/* Escrow Arbiter & Dispute Contact */}
            <div className="p-5 rounded-2xl bg-white/[0.02] border border-white/10 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-white flex items-center gap-1.5">
                  <LifeBuoy className="w-4 h-4 text-blue-400" />
                  <span>24/7 Escrow Arbiter Assistance</span>
                </span>
                <span className="text-[10px] text-emerald-400 font-semibold">Active Monitoring</span>
              </div>
              <p className="text-white/60 text-[11px] leading-relaxed">
                Need verification help or custom transfer arrangements? Every deal is monitored by a designated HELL ROAD Escrow Agent to ensure zero fraudulent conduct.
              </p>
              <div className="pt-2 border-t border-white/5 flex items-center justify-between">
                <button
                  onClick={() => alert('HELL ROAD Escrow Support is standing by 24/7. Ticket reference #ESC-106 created.')}
                  className="text-xs text-blue-400 hover:text-blue-300 font-semibold"
                >
                  Contact Escrow Arbiter
                </button>
                <button
                  onClick={() => alert('Listing reported for review. Moderation team notified.')}
                  className="text-[11px] text-white/40 hover:text-red-400"
                >
                  Report listing
                </button>
              </div>
            </div>

            {/* YouTube: Browse all channels CTA */}
            {isYouTube && (
              <div className="p-4 rounded-2xl bg-gradient-to-br from-red-900/20 to-red-950/30 border border-red-500/20 space-y-3">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-red-600 flex items-center justify-center flex-shrink-0">
                    <svg className="w-3.5 h-3.5 fill-white" viewBox="0 0 24 24"><path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/></svg>
                  </div>
                  <div>
                    <p className="text-xs font-bold text-white">More YouTube Channels</p>
                    <p className="text-[10px] text-white/50">8 real channels from 5.7K to 150K subs</p>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-1.5 text-[10px] text-white/60">
                  <span>📊 5,751 – 150,000 subs</span>
                  <span>💰 Monetized options</span>
                  <span>🛡️ 15-min live inspection</span>
                  <span>⚖️ Arbiter-protected escrow</span>
                </div>
                <Link
                  href="/marketplace/social-media/browse?platform=youtube"
                  className="w-full py-2.5 rounded-xl bg-red-600/20 hover:bg-red-600/30 border border-red-500/30 text-red-300 hover:text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-all"
                >
                  <span>Browse All 8 YouTube Channels</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            )}

          </div>
        </div>
      </main>

      {/* ═══ 4. MOBILE STICKY BOTTOM ACTION BAR (INSTANT BUY & TEST ON PHONES) ═ */}
      <div className="lg:hidden fixed bottom-0 left-0 right-0 z-40 shadow-2xl">
        {/* YouTube: 15-min inspection countdown strip */}
        {isYouTube && (
          <div className="bg-red-600/95 backdrop-blur-md px-4 py-1.5 flex items-center justify-between text-xs text-white font-bold border-t border-red-500/50">
            <span className="flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping" />
              🔴 Live Inspection Active
            </span>
            <span className="font-mono text-white/90">⏱ {formatTimer(trialTimer)} remaining</span>
          </div>
        )}
        <div className="bg-[#0c101c]/97 backdrop-blur-md border-t border-white/10 p-3 px-4 flex items-center justify-between gap-3">
          {/* Left: price + context */}
          <div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-xl font-black text-white">{currentPrice.symbol}{currentPrice.amount}</span>
              <span className="text-xs text-white/40 line-through">{currentPrice.original}</span>
              <span className="text-[10px] font-bold text-emerald-400 bg-emerald-500/10 px-1.5 py-0.5 rounded-md">
                {listing.discount}
              </span>
            </div>
            <span className="text-[10px] text-white/50 font-medium block">
              {isYouTube ? `${listing.youtubeDetails?.subscribers || ''} Subscribers` : 'Protected by Escrow'}
            </span>
          </div>

          {/* Right: action buttons */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => setTestModalOpen(true)}
              className="px-3 py-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-bold flex items-center gap-1 active:scale-95 transition-all"
            >
              <Key className="w-3 h-3" />
              <span>{isYouTube ? 'Inspect' : 'Trial'}</span>
            </button>
            <button
              onClick={() => setEscrowModalOpen(true)}
              className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs shadow-md active:scale-95 flex items-center gap-1.5 transition-all"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Buy Escrow</span>
            </button>
          </div>
        </div>
      </div>

      {/* ═══ MODAL 1: REQUEST TEST ACCOUNT BEFORE PAYMENT ═══════════════════ */}
      <AnimatePresence>
        {testModalOpen && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/80 backdrop-blur-md">
            <motion.div
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 30 }}
              className="w-full max-w-lg rounded-t-3xl sm:rounded-3xl bg-[#0f1424] border border-white/15 p-6 sm:p-7 space-y-5 shadow-2xl relative max-h-[90vh] overflow-y-auto"
            >
              <button
                onClick={() => { setTestModalOpen(false); setTestRequestSent(false); }}
                className="absolute top-5 right-5 text-white/50 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400">
                  <Key className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-white text-base">Request Test Account (Trial Session)</h3>
                  <span className="text-[11px] text-white/50">{listing.trialSubtitle}</span>
                </div>
              </div>

              {!testRequestSent ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    setTestRequestSent(true);
                    addNotification({
                      type: 'arbiter',
                      title: `⏱️ 15-Min Trial Session Registered for #${listing.id}`,
                      body: `Neutral Arbiter @arbiter_dan registered your 15-minute live trial inspection with vendor ${listing.seller.username}.`,
                      actionUrl: `/marketplace/social-media/listings/${listing.slug}`,
                      actionLabel: 'Open Sandbox',
                      source: { name: 'Escrow Arbiter @arbiter_dan', role: 'Super Admin Mediator' },
                    });
                    addToast({
                      type: 'success',
                      title: '15-Minute Trial Session Granted',
                      message: `Vendor ${listing.seller.username} & Arbiter @arbiter_dan notified.`,
                      duration: 5000,
                    });
                  }}
                  className="space-y-4 text-xs"
                >
                  <div className="p-4 rounded-xl bg-emerald-500/5 border border-emerald-500/20 space-y-2 text-white/80">
                    <p className="font-bold text-emerald-400">How Trial Verification Protects You:</p>
                    <p className="text-[11px] leading-relaxed">
                      1. You do <strong>NOT</strong> pay upfront.
                    </p>
                    <p className="text-[11px] leading-relaxed">
                      2. Seller <strong>{listing.seller.username}</strong> provisions a 15-minute live trial or temporary access token under Arbiter supervision.
                    </p>
                    <p className="text-[11px] leading-relaxed">
                      3. Inspect all live metrics, analytics, and permissions. If completely satisfied, proceed to lock payment safely in Escrow.
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-white/80 font-medium">Test Requirement / Feature to Inspect</label>
                    <select className="w-full p-3 rounded-xl bg-[#07090e] border border-white/10 text-white focus:outline-none focus:border-emerald-400 text-xs">
                      {isYouTube ? (
                        <>
                          <option>Live YouTube Studio Analytics & Real-Time Subscriber Counter</option>
                          <option>28-Day Watch Hours & Audience Retention Inspection</option>
                          <option>Copyright Strikes & Community Guidelines Tab Verification</option>
                          <option>Google Studio Viewer Role Live Invite to Gmail</option>
                        </>
                      ) : (
                        <>
                          <option>{listing.title} Access Verification</option>
                          <option>Benchmark & Response Speed Test</option>
                          <option>General Workspace & Login Isolation Verification</option>
                        </>
                      )}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-white/80 font-medium">Your Telegram or Handle (Optional)</label>
                    <input
                      type="text"
                      placeholder="e.g. @yourhandle or leave blank for in-app chat"
                      className="w-full p-3 rounded-xl bg-[#07090e] border border-white/10 text-white focus:outline-none focus:border-emerald-400 text-xs"
                    />
                  </div>

                  <button
                    type="submit"
                    className="w-full py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs tracking-wider uppercase transition-all shadow-lg active:scale-95"
                  >
                    Submit 15-Minute Trial Request to {listing.seller.username}
                  </button>
                </form>
              ) : (
                <div className="py-6 text-center space-y-4">
                  <div className="w-14 h-14 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 mx-auto flex items-center justify-center">
                    <Check className="w-7 h-7" />
                  </div>
                  <div>
                    <h4 className="font-bold text-white text-base">Test Request Dispatched to {listing.seller.username}!</h4>
                    <p className="text-xs text-white/60 max-w-sm mx-auto leading-relaxed mt-1">
                      Vendor notification active. You can launch your simulated 15-minute trial session right now:
                    </p>
                  </div>

                  <button
                    onClick={() => {
                      setTestGranted(true);
                      setTestModalOpen(false);
                      setActiveTab('overview');
                    }}
                    className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs uppercase tracking-wider transition-all shadow-lg"
                  >
                    🚀 Launch 15-Min Trial Session Now
                  </button>

                  <div className="flex items-center justify-center gap-3 pt-2">
                    <button
                      onClick={() => { setTestModalOpen(false); setChatModalOpen(true); }}
                      className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition-colors"
                    >
                      Message {listing.seller.username} Directly
                    </button>
                    <button
                      onClick={() => setTestModalOpen(false)}
                      className="px-5 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-white text-xs font-semibold transition-colors"
                    >
                      Close Window
                    </button>
                  </div>
                </div>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ═══ MODAL 2: IN-APP DIRECT CHAT WITH SELLER ════════════════════════ */}
      <AnimatePresence>
        {chatModalOpen && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/80 backdrop-blur-md">
            <motion.div
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 30 }}
              className="w-full max-w-lg rounded-t-3xl sm:rounded-3xl bg-[#0f1424] border border-white/15 p-6 flex flex-col h-[560px] shadow-2xl relative"
            >
              {/* Header */}
              <div className="flex items-center justify-between pb-4 border-b border-white/10">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 font-bold text-sm flex items-center justify-center">
                    S
                  </div>
                  <div>
                    <span className="font-bold text-white text-sm block">Chat with @shami (Seller)</span>
                    <span className="text-[10px] text-emerald-400 flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                      Online Now · Monitored Escrow Chat
                    </span>
                  </div>
                </div>

                <button onClick={() => setChatModalOpen(false)} className="text-white/50 hover:text-white">
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Chat Thread */}
              <div className="flex-1 overflow-y-auto py-4 space-y-3 no-scrollbar">
                {chatHistory.map((msg, i) => (
                  <div
                    key={i}
                    className={`flex flex-col ${msg.sender === 'buyer' ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[85%] p-3.5 rounded-2xl text-xs leading-relaxed ${
                        msg.sender === 'buyer'
                          ? 'bg-blue-600 text-white rounded-br-none'
                          : 'bg-white/10 text-white/90 rounded-bl-none'
                      }`}
                    >
                      {msg.text}
                    </div>
                    <span className="text-[9px] text-white/40 mt-1 px-1">{msg.time}</span>
                  </div>
                ))}
              </div>

              {/* Chat Input */}
              <form onSubmit={handleSendChatMessage} className="pt-3 border-t border-white/10 flex items-center gap-2">
                <input
                  type="text"
                  value={chatMessage}
                  onChange={(e) => setChatMessage(e.target.value)}
                  placeholder="Ask a question or request test credentials..."
                  className="flex-1 p-3 rounded-xl bg-[#07090e] border border-white/10 text-xs text-white placeholder-white/40 focus:outline-none focus:border-blue-400"
                />
                <button
                  type="submit"
                  className="p-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white transition-colors"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ═══ MODAL 3: ESCROW CHECKOUT ═══════════════════════════════════════ */}
      <AnimatePresence>
        {escrowModalOpen && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/80 backdrop-blur-md">
            <motion.div
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 30 }}
              className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-[#0f1424] border border-white/15 p-6 sm:p-7 space-y-5 shadow-2xl relative"
            >
              <button onClick={() => setEscrowModalOpen(false)} className="absolute top-5 right-5 text-white/50 hover:text-white">
                <X className="w-5 h-5" />
              </button>

              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-blue-500/20 border border-blue-500/40 flex items-center justify-center text-blue-400">
                  <Lock className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-white text-base">Escrow Vault Deposit</h3>
                  <span className="text-[11px] text-white/50">Protected settlement for Listing #{listing.id}</span>
                </div>
              </div>

              {/* Fee breakdown */}
              <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/5 space-y-2 text-xs">
                <div className="flex justify-between text-white/70">
                  <span className="line-clamp-1 max-w-[240px]">{listing.title}</span>
                  <span className="font-bold text-white flex-shrink-0">{currentPrice.symbol}{currentPrice.amount}</span>
                </div>
                <div className="flex justify-between text-white/70">
                  <span>Escrow Protection Fee (Launch Promo)</span>
                  <span className="text-emerald-400 font-semibold">$0.00 (Free)</span>
                </div>
                <div className="flex justify-between text-white/70">
                  <span>Settlement Rail</span>
                  <span className="uppercase font-mono text-blue-300">{selectedPaymentMethod}</span>
                </div>
                <div className="pt-2 border-t border-white/5 flex justify-between font-black text-sm text-white">
                  <span>Total Due</span>
                  <span className="text-emerald-400">{currentPrice.symbol}{currentPrice.amount}</span>
                </div>
              </div>

              <div className="space-y-2 text-xs text-white/70">
                <p className="text-[11px] leading-relaxed">
                  🔒 <strong>Escrow Guarantee:</strong> Once deposited, credentials will be immediately delivered to your <strong>Encrypted Handover Box</strong>. If you are not satisfied, funds are refunded immediately.
                </p>
              </div>

              <button
                onClick={() => {
                  alert('Escrow Vault Funded! Credentials delivered into your Encrypted Handover Box.');
                  setEscrowModalOpen(false);
                }}
                className="w-full py-3.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs tracking-wider uppercase transition-all shadow-lg active:scale-95"
              >
                Confirm & Lock {currentPrice.symbol}{currentPrice.amount} in Escrow
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ═══ HIGH-RESOLUTION SCREENSHOT LIGHTBOX MODAL ═══ */}
      <AnimatePresence>
        {selectedProofModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/95 backdrop-blur-md">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-4xl max-h-[92vh] rounded-3xl bg-[#0b0e17] border border-white/20 p-4 sm:p-6 space-y-4 shadow-2xl relative flex flex-col overflow-hidden"
            >
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <div>
                  <h3 className="font-bold text-white text-base">{selectedProofModal.label}</h3>
                  <p className="text-xs text-white/60">{selectedProofModal.description}</p>
                </div>
                <button
                  onClick={() => setSelectedProofModal(null)}
                  className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 overflow-auto rounded-2xl bg-black flex items-center justify-center p-2 border border-white/5">
                <img
                  src={selectedProofModal.src}
                  alt={selectedProofModal.label}
                  className="max-h-[68vh] w-auto object-contain rounded-xl select-none shadow-2xl"
                />
              </div>

              <div className="flex items-center justify-between text-xs text-white/60 pt-1">
                <span className="flex items-center gap-1 text-emerald-400 font-medium">
                  <ShieldCheck className="w-4 h-4" />
                  <span>Verified Unedited YouTube Capture • Hell Road Escrow Certified</span>
                </span>
                <button
                  onClick={() => setSelectedProofModal(null)}
                  className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold transition-colors"
                >
                  Close Viewer
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <Footer />
    </div>
  );
}
