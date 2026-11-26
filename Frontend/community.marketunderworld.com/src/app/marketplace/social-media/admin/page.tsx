"use client";

import React, { useState, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams, useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ShieldCheck,
  Lock,
  Key,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  Search,
  Plus,
  Users,
  Package,
  Clock,
  DollarSign,
  TrendingUp,
  SlidersHorizontal,
  ChevronDown,
  ChevronRight,
  Filter,
  RefreshCw,
  Eye,
  Check,
  X,
  Send,
  ExternalLink,
  Edit3,
  Trash2,
  Play,
  Pause,
  Award,
  Zap,
  Tag,
  Star,
  FileText,
  BadgeCheck,
  Terminal,
  Shield,
  Layers,
  Wrench,
  MoreHorizontal,
  MessageSquare,
  Sparkles,
  UserCheck,
  UserPlus,
  Globe,
  Settings,
  HelpCircle,
  BarChart2,
  Calendar,
  CreditCard,
  Wallet,
} from 'lucide-react';
import { Navbar } from '@/components/layout/navbar';
import { Footer } from '@/components/layout/footer';

// ─── SVG BRAND ICONS MATCHING VERIFIEDFLIP ────────────────────────────────────
function BrandIcon({ type, className = "w-4 h-4 fill-current" }: { type: string; className?: string }) {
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
    default:
      return <Layers className={className} />;
  }
}

// ─── 16 PLATFORMS SPECIFICATION ───────────────────────────────────────────────
const PLATFORM_LIST = [
  { id: 'facebook',        name: 'Facebook',               badgeBg: 'bg-[#1877F2]' },
  { id: 'youtube',         name: 'YouTube',                badgeBg: 'bg-[#ef4444]' },
  { id: 'tiktok',          name: 'TikTok',                 badgeBg: 'bg-black' },
  { id: 'instagram',       name: 'Instagram',              badgeBg: 'bg-gradient-to-tr from-[#f09433] via-[#dc2743] to-[#bc1888]' },
  { id: 'gmail',           name: 'Gmail & email',          badgeBg: 'bg-[#ea4335]' },
  { id: 'chatgpt',         name: 'ChatGPT',                badgeBg: 'bg-[#10a37f]' },
  { id: 'claude',          name: 'Claude',                 badgeBg: 'bg-[#d97706]' },
  { id: 'grok',            name: 'Grok',                   badgeBg: 'bg-black' },
  { id: 'muse',            name: 'Muse',                   badgeBg: 'bg-[#2563eb]' },
  { id: 'hark',            name: 'Hark',                   badgeBg: 'bg-[#0284c7]' },
  { id: 'twitter',         name: 'X (Twitter)',            badgeBg: 'bg-black' },
  { id: 'telegram',        name: 'Telegram',               badgeBg: 'bg-[#229ED9]' },
  { id: 'subscriptions',   name: 'Subscriptions & tools',  badgeBg: 'bg-[#9333ea]' },
  { id: 'social-services', name: 'Social media services',  badgeBg: 'bg-[#f59e0b]' },
  { id: 'freelance',       name: 'Freelance services',     badgeBg: 'bg-[#06b6d4]' },
  { id: 'other',           name: 'Other',                  badgeBg: 'bg-[#4b5563]' },
];

// ─── MULTI-VENDOR PROFILES (100+ VENDORS SCALABLE) ───────────────────────────
const SAMPLE_VENDORS = [
  { id: 'super-admin',     username: 'System Super Admin', role: 'Super Admin',       deals: 1240, rating: 5.0,  kyc: 'Master Authority', balance: '$682,450' },
  { id: 'arbiter_dan',     username: '@arbiter_dan',       role: 'Super Admin Arbiter',deals: 890, rating: 5.0,  kyc: 'Escrow Arbiter',   balance: '$1,240,000 in Escrow' },
  { id: 'shami',           username: '@shami',             role: 'AI Special Vendor', deals: 184,  rating: 4.98, kyc: 'Level 3 Verified',  balance: '$14,250' },
  { id: 'cloudmaster',     username: '@cloudmaster',       role: 'OpenAI Enterprise', deals: 310,  rating: 4.95, kyc: 'Level 3 Verified',  balance: '$22,800' },
  { id: 'creatorstudios',  username: '@creatorstudios',    role: 'YouTube MCN Agent', deals: 62,   rating: 5.0,  kyc: 'Bonded Merchant',   balance: '$89,400' },
  { id: 'factogalaxy',     username: '@factogalaxy',       role: 'YouTube Niche Seller',deals: 48, rating: 4.97, kyc: 'Bonded Merchant',   balance: '$38,200' },
  { id: 'robloxhub',       username: '@robloxhub',         role: 'Gaming Creator',    deals: 29,   rating: 4.91, kyc: 'Level 2 Verified',  balance: '$19,500' },
  { id: 'blagames',        username: '@blagames',          role: 'Shorts Publisher',  deals: 35,   rating: 4.94, kyc: 'Level 2 Verified',  balance: '$12,400' },
  { id: 'mediahub',        username: '@mediahub',          role: 'Meta Business Hub', deals: 140,  rating: 4.92, kyc: 'Level 2 Verified',  balance: '$8,950' },
  { id: 'idvault',         username: '@idvault',           role: 'Aged ID Specialist',deals: 520,  rating: 4.89, kyc: 'Level 3 Verified',  balance: '$18,340' },
];

function AdminPortalContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const initialTab = searchParams.get('tab') || 'overview';

  // Active state
  const [activeTab, setActiveTab] = useState<'overview' | 'create' | 'listings' | 'trials' | 'orders' | 'vendors' | 'sop'>(initialTab as any);
  const [vendors, setVendors] = useState(SAMPLE_VENDORS);
  const [editingVendor, setEditingVendor] = useState<typeof SAMPLE_VENDORS[0] | null>(null);
  const [editingListing, setEditingListing] = useState<any | null>(null);
  const [activeRole, setActiveRole] = useState<'super-admin' | 'shami' | 'cloudmaster' | 'creatorstudios'>('super-admin');
  const [searchQuery, setSearchQuery] = useState('');
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [showSuccessToast, setShowSuccessToast] = useState<string | null>(null);

  const triggerToast = (msg: string) => {
    setShowSuccessToast(msg);
    setTimeout(() => setShowSuccessToast(null), 4000);
  };

  // Listing creation form state
  const [createStep, setCreateStep] = useState(1);
  const [newPlatform, setNewPlatform] = useState('claude');
  const [newPlanType, setNewPlanType] = useState('monthly');
  const [newTitle, setNewTitle] = useState('');
  const [newPriceUsd, setNewPriceUsd] = useState('13');
  const [newStock, setNewStock] = useState('10');
  const [newWarranty, setNewWarranty] = useState('25');
  const [enableTestTrial, setEnableTestTrial] = useState(true);
  const [trialInstructions, setTrialInstructions] = useState('Verify model generation speeds and interactive artifacts for 15 minutes before funds release.');
  const [handoverEmail, setHandoverEmail] = useState('');
  const [handoverPassword, setHandoverPassword] = useState('');
  const [handover2fa, setHandover2fa] = useState('');
  const [handoverNotes, setHandoverNotes] = useState('Clean session token & login guide included.');

  // Simulated active listings state
  const [listings, setListings] = useState([
    {
      id: '201',
      slug: '201-youtube-63k-unfiltered-fame-factsgalaxy',
      platform: 'youtube',
      platformLabel: 'YouTube',
      title: 'Unfiltered Fame (@FactoGalaxy0) | 63.2K Subs | Education & Motivation',
      price: '$890.00',
      stock: 1,
      plan: 'Full account',
      vendor: '@factogalaxy',
      trialEnabled: true,
      status: 'Active',
      escrowOrders: 2,
    },
    {
      id: '202',
      slug: '202-youtube-62k-roblox-animation-gaming',
      platform: 'youtube',
      platformLabel: 'YouTube',
      title: 'Roblox Story & Animation Hub | 62.7K Subs | 1.2M 28d Views | 1/3 Strike Disclosed',
      price: '$750.00',
      stock: 1,
      plan: 'Full account',
      vendor: '@robloxhub',
      trialEnabled: true,
      status: 'Active',
      escrowOrders: 1,
    },
    {
      id: '203',
      slug: '203-youtube-17k-bla-games-viral-shorts',
      platform: 'youtube',
      platformLabel: 'YouTube',
      title: 'bla games 1m | 17.3K Subs | Gaming & Slime Shorts (112K Views/mo)',
      price: '$280.00',
      stock: 1,
      plan: 'Full account',
      vendor: '@blagames',
      trialEnabled: true,
      status: 'Active',
      escrowOrders: 0,
    },
    {
      id: '204',
      slug: '204-youtube-5k-shorts-x-style-diy-woodworking',
      platform: 'youtube',
      platformLabel: 'YouTube',
      title: 'Shorts X Style | 5,751 Subs | Woodworking & DIY Viral Clips',
      price: '$190.00',
      stock: 1,
      plan: 'Full account',
      vendor: '@xstyle',
      trialEnabled: true,
      status: 'Active',
      escrowOrders: 1,
    },
    {
      id: '105',
      slug: '105-youtube-150k-subscribers-monetized',
      platform: 'youtube',
      platformLabel: 'YouTube',
      title: 'YouTube 150K Subscribers Monetized Channel | US Audience',
      price: '$2,800.00',
      stock: 1,
      plan: 'Full account',
      vendor: '@creatorstudios',
      trialEnabled: true,
      status: 'Active',
      escrowOrders: 1,
    },
    {
      id: '106',
      slug: '106-claude-ai-monthly-subscription-for-sale',
      platform: 'claude',
      platformLabel: 'Claude',
      title: 'Claude Pro ~ Shared 1 Month Subscription (Anthropic)',
      price: '$13.00',
      stock: 12,
      plan: 'Monthly plan',
      vendor: '@shami',
      trialEnabled: true,
      status: 'Active',
      escrowOrders: 4,
    },
    {
      id: '101',
      slug: '101-chatgpt-plus-private-1-month',
      platform: 'chatgpt',
      platformLabel: 'ChatGPT',
      title: 'ChatGPT Plus Private Account 1 Month | Full Access',
      price: '$18.00',
      stock: 15,
      plan: 'Monthly plan',
      vendor: '@cloudmaster',
      trialEnabled: true,
      status: 'Active',
      escrowOrders: 7,
    },
    {
      id: '103',
      slug: '103-facebook-monetization-criteria-page',
      platform: 'facebook',
      platformLabel: 'Facebook',
      title: 'Facebook Monetization Criteria Page | 3/6 Criteria Completed',
      price: '$45.00',
      stock: 300,
      plan: 'Full account',
      vendor: '@mediahub',
      trialEnabled: true,
      status: 'Active',
      escrowOrders: 12,
    },
    {
      id: '104',
      slug: '104-facebook-location-confirmed-ids',
      platform: 'facebook',
      platformLabel: 'Facebook',
      title: 'Facebook Location Confirmed IDs for Sale | USA & Philippines',
      price: '$35.00',
      stock: 95,
      plan: 'Full account',
      vendor: '@idvault',
      trialEnabled: true,
      status: 'Active',
      escrowOrders: 18,
    },
  ]);

  // Simulated active trial account sessions
  const [trialRequests, setTrialRequests] = useState([
    {
      id: 'YT-LIVE-201',
      buyer: '@creator_rahul',
      country: '🇮🇳 India',
      targetListing: 'Unfiltered Fame 63.2K Subs (#201)',
      vendor: '@factogalaxy',
      timeRemaining: '13:20 left',
      status: 'Live Studio Inspection',
      tempLogin: 'viewer-invite-factogalaxy@youtube-inspection.internal',
    },
    {
      id: 'YT-LIVE-202',
      buyer: '@gamer_austin',
      country: '🇺🇸 USA',
      targetListing: 'Roblox Story Hub 62.7K Subs (#202)',
      vendor: '@robloxhub',
      timeRemaining: '08:45 left',
      status: 'Live Studio Inspection',
      tempLogin: 'viewer-invite-roblox@youtube-inspection.internal',
    },
    {
      id: 'TR-904',
      buyer: '@marcus_usa',
      country: '🇺🇸 USA',
      targetListing: 'Claude Pro ~ Shared 1 Month Subscription (#106)',
      vendor: '@shami',
      timeRemaining: '11:42 left',
      status: 'Active Live Session',
      tempLogin: 'trial-user-106@claude-hub.internal',
    },
    {
      id: 'TR-905',
      buyer: '@vikram_dev',
      country: '🇮🇳 India',
      targetListing: 'ChatGPT Plus Private Account 1 Month (#101)',
      vendor: '@cloudmaster',
      timeRemaining: '06:15 left',
      status: 'Active Live Session',
      tempLogin: 'trial-user-101@gpt-sandbox.internal',
    },
    {
      id: 'TR-906',
      buyer: '@agency_mcn',
      country: '🇬🇧 UK',
      targetListing: 'YouTube 150K Subscribers Monetized (#105)',
      vendor: '@creatorstudios',
      timeRemaining: 'Pending Approval',
      status: 'Awaiting Invite Dispatch',
      tempLogin: 'studio-viewer-invite@creatorstudios.internal',
    },
  ]);

  // Simulated escrow orders
  const [escrowOrders, setEscrowOrders] = useState([
    {
      orderId: 'ESC-YT-901',
      listingId: '#201',
      listingTitle: 'Unfiltered Fame 63.2K Subs (@FactoGalaxy0)',
      buyer: '@growth_media_nyc',
      vendor: '@factogalaxy',
      amount: '$890.00',
      escrowStatus: 'Funds Locked in Escrow',
      handoverStatus: 'Google Brand Account Owner Invite Dispatched',
      quarantineTime: '6d 22h left (Day-7 Primary Transfer)',
    },
    {
      orderId: 'ESC-8841',
      listingId: '#106',
      listingTitle: 'Claude Pro ~ Dedicated Slot 1-Month',
      buyer: '@jordan_tech',
      vendor: '@shami',
      amount: '$13.00',
      escrowStatus: 'Funds Locked in Escrow',
      handoverStatus: 'Credentials Injected into Encrypted Box',
      quarantineTime: '44h 12m left',
    },
    {
      orderId: 'ESC-8840',
      listingId: '#105',
      listingTitle: 'YouTube 150K Subs Monetized Channel',
      buyer: '@investor_dan',
      vendor: '@creatorstudios',
      amount: '$2,800.00',
      escrowStatus: 'Funds Locked in Escrow',
      handoverStatus: 'Brand Account Primary Owner Invite Sent',
      quarantineTime: '6d 18h left (Google 7-day rule)',
    },
    {
      orderId: 'ESC-8839',
      listingId: '#103',
      listingTitle: 'Facebook Monetization Criteria Page',
      buyer: '@creator_rohit',
      vendor: '@mediahub',
      amount: '$45.00',
      escrowStatus: 'Delivered & Confirmed',
      handoverStatus: 'Admin Rights Transferred Successfully',
      quarantineTime: 'Payout Released to Vendor',
    },
  ]);

  const handlePublishNewListing = (e: React.FormEvent) => {
    e.preventDefault();
    const generatedId = (100 + listings.length + 1).toString();
    const platformObj = PLATFORM_LIST.find((p) => p.id === newPlatform) || PLATFORM_LIST[0];

    const newListingItem = {
      id: generatedId,
      slug: `${generatedId}-${newPlatform}-listing`,
      platform: newPlatform,
      platformLabel: platformObj.name,
      title: newTitle || `${platformObj.name} Verified Asset ~ Immediate Escrow Handover`,
      price: `$${newPriceUsd}.00`,
      stock: parseInt(newStock) || 1,
      plan: newPlanType.replace('-', ' '),
      vendor: activeRole === 'super-admin' ? '@shami' : `@${activeRole}`,
      trialEnabled: enableTestTrial,
      status: 'Active',
      escrowOrders: 0,
    };

    setListings([newListingItem, ...listings]);
    setShowSuccessToast(`Listing #${generatedId} created successfully! Published across marketplace.`);
    setActiveTab('listings');
    setTimeout(() => setShowSuccessToast(null), 4000);
  };

  return (
    <div className="min-h-screen bg-[#07090e] text-[#e2e8f0] font-sans antialiased selection:bg-indigo-600 selection:text-white">
      <Navbar />

      <main className="pt-24 sm:pt-28 pb-20 px-4 sm:px-6 lg:px-8 max-w-[1440px] mx-auto space-y-6 sm:space-y-8">

        {/* ═══ 1. TOP COMMAND BAR WITH MULTI-VENDOR ROLE SWITCHER ══════════════ */}
        <div className="p-4 sm:p-6 rounded-3xl bg-gradient-to-r from-[#0f1424] via-[#0d1220] to-[#07090e] border border-white/10 flex flex-wrap items-center justify-between gap-4 shadow-2xl">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-blue-600/20 border border-blue-500/40 text-blue-400 flex items-center justify-center font-black text-xl shadow-inner flex-shrink-0">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight">Marketplace Admin &amp; Seller Command</h1>
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-[10px] font-black text-emerald-400 uppercase tracking-wider">
                  Escrow Multi-Sig Node Active
                </span>
              </div>
              <p className="text-xs text-white/50 mt-0.5">
                Centralized management for 118 verified vendors across all 16 digital asset categories
              </p>
            </div>
          </div>

          {/* Role / Vendor Switcher Dropdown */}
          <div className="flex items-center gap-3 w-full sm:w-auto">
            <div className="flex items-center gap-2 bg-white/5 border border-white/10 rounded-2xl p-1.5 px-3 text-xs">
              <span className="text-white/50 hidden sm:inline">Active Admin Node:</span>
              <select
                value={activeRole}
                onChange={(e) => setActiveRole(e.target.value as any)}
                aria-label="Active Admin Node"
                className="bg-transparent text-white font-bold focus:outline-none cursor-pointer"
              >
                <option value="super-admin" className="bg-[#0f1424] text-white">👑 Super Admin (Full Platform Master)</option>
                <option value="shami" className="bg-[#0f1424] text-white">🏪 Vendor: @shami (AI Accounts)</option>
                <option value="cloudmaster" className="bg-[#0f1424] text-white">🏪 Vendor: @cloudmaster (ChatGPT)</option>
                <option value="creatorstudios" className="bg-[#0f1424] text-white">🏪 Vendor: @creatorstudios (YouTube)</option>
              </select>
            </div>

            <button
              onClick={() => setShowInviteModal(true)}
              className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs flex items-center gap-1.5 transition-all shadow-md active:scale-95"
            >
              <UserPlus className="w-4 h-4" />
              <span className="hidden sm:inline">Invite Admin/Vendor</span>
            </button>
          </div>
        </div>

        {/* ═══ 2. EXECUTIVE KPI CARDS (REAL-TIME ESCROW & VOLUME) ══════════════ */}
        <div className="grid grid-cols-2 lg:grid-cols-6 gap-3 sm:gap-4">
          <div className="p-4 rounded-2xl bg-[#0f1424] border border-white/10 shadow-lg space-y-1">
            <span className="text-[11px] text-white/50 block font-medium">Total Escrow Volume</span>
            <div className="text-xl sm:text-2xl font-black text-white">$4.28M</div>
            <span className="text-[10px] text-emerald-400 font-bold flex items-center gap-0.5">
              <TrendingUp className="w-3 h-3" /> +14.2% (30d)
            </span>
          </div>

          <div className="p-4 rounded-2xl bg-[#0f1424] border border-white/10 shadow-lg space-y-1">
            <span className="text-[11px] text-white/50 block font-medium">Locked in Trust Vault</span>
            <div className="text-xl sm:text-2xl font-black text-blue-400">$682,450</div>
            <span className="text-[10px] text-white/40">Across 84 active trades</span>
          </div>

          <div className="p-4 rounded-2xl bg-[#0f1424] border border-white/10 shadow-lg space-y-1">
            <span className="text-[11px] text-white/50 block font-medium">Active 16-Category Listings</span>
            <div className="text-xl sm:text-2xl font-black text-white">1,248</div>
            <span className="text-[10px] text-white/40">All 16 platforms active</span>
          </div>

          <div className="p-4 rounded-2xl bg-[#0f1424] border border-white/10 shadow-lg space-y-1">
            <span className="text-[11px] text-white/50 block font-medium">15-Min Trials Active</span>
            <div className="text-xl sm:text-2xl font-black text-amber-400">42 Live</div>
            <span className="text-[10px] text-emerald-400 font-bold">85% conversion to buy</span>
          </div>

          <div className="p-4 rounded-2xl bg-[#0f1424] border border-white/10 shadow-lg space-y-1">
            <span className="text-[11px] text-white/50 block font-medium">Platform Vendors</span>
            <div className="text-xl sm:text-2xl font-black text-white">118 Admins</div>
            <span className="text-[10px] text-blue-400 font-bold">KYC Verified</span>
          </div>

          <div className="p-4 rounded-2xl bg-[#0f1424] border border-white/10 shadow-lg space-y-1">
            <span className="text-[11px] text-white/50 block font-medium">Platform Escrow Fee</span>
            <div className="text-xl sm:text-2xl font-black text-emerald-400">$342,800</div>
            <span className="text-[10px] text-white/40">5% - 8% protocol take</span>
          </div>
        </div>

        {/* ═══ 3. MAIN NAVIGATION TABS ═════════════════════════════════════════ */}
        <div className="flex items-center gap-2 border-b border-white/10 overflow-x-auto no-scrollbar pb-1 text-xs sm:text-sm font-semibold">
          {[
            { id: 'overview', label: '📊 Command Center', desc: 'Live Stream' },
            { id: 'create',   label: '➕ Create Listing (16 Platforms)', desc: 'Publish Asset' },
            { id: 'listings', label: '📦 Inventory & Stock', count: listings.length },
            { id: 'trials',   label: '⚡ 15-Min Trial Sessions', count: trialRequests.length, highlight: true },
            { id: 'orders',   label: '🔒 Escrow Orders & Vault', count: escrowOrders.length },
            { id: 'vendors',  label: '👥 100+ Vendors Directory', count: vendors.length },
            { id: 'sop',      label: '📋 Foolproof Operator SOP & Rules', count: 6, highlight: true },
          ].map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => {
                  setActiveTab(tab.id as any);
                  router.push(`/marketplace/social-media/admin?tab=${tab.id}`);
                }}
                className={`flex-shrink-0 flex items-center gap-2 px-4 py-3 rounded-t-2xl border-b-2 transition-all ${
                  isActive
                    ? 'border-blue-500 bg-white/5 text-white font-bold shadow-sm'
                    : 'border-transparent text-white/60 hover:text-white hover:bg-white/[0.02]'
                }`}
              >
                <span>{tab.label}</span>
                {tab.count !== undefined && (
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                      tab.highlight
                        ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                        : 'bg-white/10 text-white/70'
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* ═══ TAB 1: OVERVIEW & REAL-TIME ACTIVITY ════════════════════════════ */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

              {/* Left 2 Cols: Real-time Escrow & Trial Audit Stream */}
              <div className="lg:col-span-2 space-y-4">
                <div className="p-6 rounded-3xl bg-[#0f1424] border border-white/10 space-y-4 shadow-xl">
                  <div className="flex items-center justify-between border-b border-white/5 pb-3">
                    <div className="flex items-center gap-2">
                      <Terminal className="w-5 h-5 text-emerald-400" />
                      <h2 className="text-base font-bold text-white">Live Marketplace Escrow &amp; Trial Activity</h2>
                    </div>
                    <span className="text-[11px] text-emerald-400 flex items-center gap-1 font-mono font-bold">
                      <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                      Streaming 16 Platform Nodes
                    </span>
                  </div>

                  <div className="space-y-3 text-xs">
                    {[
                      {
                        time: 'Just now',
                        type: 'trial',
                        title: '⚡ 15-Minute Trial Session Issued',
                        detail: 'Buyer @marcus_usa received temporary login for Claude Pro (#106). Countdown ticking.',
                        vendor: '@shami',
                        badge: 'Trial Live',
                        color: 'border-amber-500/30 bg-amber-500/5 text-amber-300',
                      },
                      {
                        time: '4 mins ago',
                        type: 'escrow',
                        title: '🔒 $2,800.00 Deposited in Escrow Vault',
                        detail: 'Buyer @investor_dan funded escrow for YouTube 150K Subs Monetized Channel (#105).',
                        vendor: '@creatorstudios',
                        badge: 'Funds Locked',
                        color: 'border-blue-500/30 bg-blue-500/5 text-blue-300',
                      },
                      {
                        time: '18 mins ago',
                        type: 'handover',
                        title: '🔑 Encrypted Handover Box Decrypted',
                        detail: 'Buyer @creator_rohit confirmed Meta Admin transfer for Facebook Monetization Page (#103).',
                        vendor: '@mediahub',
                        badge: 'Handover Confirmed',
                        color: 'border-emerald-500/30 bg-emerald-500/5 text-emerald-300',
                      },
                      {
                        time: '35 mins ago',
                        type: 'listing',
                        title: '✨ New Listing Published across Marketplace',
                        detail: 'Vendor @cloudmaster added 15 units of ChatGPT Plus Private 1-Month (#101).',
                        vendor: '@cloudmaster',
                        badge: 'Stock Live',
                        color: 'border-white/20 bg-white/5 text-white/90',
                      },
                    ].map((act, i) => (
                      <div key={i} className={`p-3.5 rounded-2xl border ${act.color} flex items-start justify-between gap-3`}>
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-white text-xs">{act.title}</span>
                            <span className="text-[10px] text-white/40 font-mono">• {act.time}</span>
                          </div>
                          <p className="text-white/70 text-[11px] leading-relaxed">{act.detail}</p>
                          <span className="text-[10px] text-white/50 block font-mono">Responsible Vendor: {act.vendor}</span>
                        </div>
                        <span className="px-2 py-0.5 rounded-full bg-black/40 border border-white/10 text-[9px] font-bold flex-shrink-0">
                          {act.badge}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Right Col: Category Distribution & Quick Actions */}
              <div className="space-y-6">
                <div className="p-6 rounded-3xl bg-[#0f1424] border border-white/10 space-y-4 shadow-xl">
                  <h3 className="font-bold text-sm text-white flex items-center gap-2">
                    <Layers className="w-4 h-4 text-blue-400" />
                    <span>16 Asset Categories Breakdown</span>
                  </h3>

                  <div className="space-y-2.5 text-xs">
                    {[
                      { name: 'Facebook Pages & IDs', count: '415 listings', pct: '33%' },
                      { name: 'YouTube Monetized Channels', count: '210 listings', pct: '17%' },
                      { name: 'TikTok Creator Accounts', count: '180 listings', pct: '14%' },
                      { name: 'ChatGPT & Claude AI Slots', count: '195 listings', pct: '16%' },
                      { name: 'Gmail & Aged Email Vaults', count: '140 listings', pct: '11%' },
                      { name: 'Telegram, Subscriptions & Others', count: '108 listings', pct: '9%' },
                    ].map((cat, i) => (
                      <div key={i} className="space-y-1">
                        <div className="flex justify-between text-white/80">
                          <span>{cat.name}</span>
                          <span className="font-bold text-white">{cat.count}</span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-white/5 overflow-hidden">
                          <div className="h-full bg-blue-500 rounded-full" style={{ width: cat.pct }} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="p-6 rounded-3xl bg-gradient-to-br from-[#121829] to-[#0d1220] border border-blue-500/20 p-6 space-y-4 shadow-xl">
                  <h3 className="font-bold text-sm text-white flex items-center gap-2">
                    <Zap className="w-4 h-4 text-amber-400" />
                    <span>Quick Admin Operations</span>
                  </h3>
                  <div className="grid grid-cols-2 gap-2 text-xs font-semibold">
                    <button
                      onClick={() => setActiveTab('create')}
                      className="p-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white flex flex-col items-center justify-center gap-1.5 transition-all text-center"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Post New Listing</span>
                    </button>
                    <button
                      onClick={() => setActiveTab('trials')}
                      className="p-3 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-300 flex flex-col items-center justify-center gap-1.5 transition-all text-center"
                    >
                      <Key className="w-4 h-4" />
                      <span>Issue 15m Trial</span>
                    </button>
                    <button
                      onClick={() => setActiveTab('orders')}
                      className="p-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white flex flex-col items-center justify-center gap-1.5 transition-all text-center"
                    >
                      <Lock className="w-4 h-4" />
                      <span>Escrow Vault</span>
                    </button>
                    <button
                      onClick={() => setShowInviteModal(true)}
                      className="p-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white flex flex-col items-center justify-center gap-1.5 transition-all text-center"
                    >
                      <UserPlus className="w-4 h-4" />
                      <span>Add Admin Node</span>
                    </button>
                  </div>
                </div>
              </div>

            </div>
          </div>
        )}

        {/* ═══ TAB 2: CREATE LISTING WIZARD (SUPPORTING ALL 16 PLATFORMS) ═════ */}
        {activeTab === 'create' && (
          <div className="max-w-4xl mx-auto p-6 sm:p-8 rounded-3xl bg-[#0f1424] border border-white/10 space-y-8 shadow-2xl">
            <div className="border-b border-white/10 pb-4">
              <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight flex items-center gap-2">
                <Plus className="w-6 h-6 text-blue-400" />
                <span>Create &amp; Publish New Digital Asset Listing</span>
              </h2>
              <p className="text-xs text-white/50 mt-1">
                Configure platform, stock inventory, pricing in 4 currencies, and the 15-minute test account trial sandbox
              </p>
            </div>

            <form onSubmit={handlePublishNewListing} className="space-y-6 text-xs">
              {/* 1. SELECT PLATFORM (16 PLATFORMS) */}
              <div className="space-y-2">
                <label className="text-white font-bold block text-sm">
                  1. Choose Digital Asset Platform (16 Categories Supported)
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-8 gap-2">
                  {PLATFORM_LIST.map((p) => {
                    const isSelected = newPlatform === p.id;
                    return (
                      <button
                        type="button"
                        key={p.id}
                        onClick={() => setNewPlatform(p.id)}
                        className={`p-3 rounded-2xl border flex flex-col items-center justify-center gap-1.5 transition-all ${
                          isSelected
                            ? 'bg-blue-600/30 border-blue-400 text-white shadow-lg'
                            : 'bg-white/[0.02] border-white/10 text-white/60 hover:text-white hover:border-white/20'
                        }`}
                      >
                        <BrandIcon type={p.id} className="w-5 h-5" />
                        <span className="text-[10px] font-bold truncate max-w-full">{p.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 2. PLAN TYPE & TITLE */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <label className="text-white/80 font-bold">Plan / Sub-Category</label>
                  <select
                    value={newPlanType}
                    onChange={(e) => setNewPlanType(e.target.value)}
                    className="w-full p-3 rounded-xl bg-[#07090e] border border-white/10 text-white focus:outline-none focus:border-blue-500"
                  >
                    <option value="monthly">Monthly plan</option>
                    <option value="yearly">Yearly plan</option>
                    <option value="full-account">Full account / Ownership</option>
                    <option value="credits-api">Credits / API Console</option>
                    <option value="team-access">Team access</option>
                  </select>
                </div>

                <div className="sm:col-span-2 space-y-1.5">
                  <label className="text-white/80 font-bold">Listing Title (Catchy &amp; Professional)</label>
                  <input
                    type="text"
                    required
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="e.g. Claude Pro ~ Shared 1 Month Subscription (Anthropic)"
                    className="w-full p-3 rounded-xl bg-[#07090e] border border-white/10 text-white placeholder-white/30 focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              {/* 3. MULTI-CURRENCY PRICING & INVENTORY */}
              <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/10 space-y-3">
                <span className="text-white font-bold block">2. Pricing &amp; Stock Inventory</span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="text-white/50 text-[11px] block">Price in USD ($)</label>
                    <input
                      type="number"
                      value={newPriceUsd}
                      onChange={(e) => setNewPriceUsd(e.target.value)}
                      className="w-full p-2.5 rounded-xl bg-[#07090e] border border-white/10 text-white font-bold text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-white/50 text-[11px] block">Est. INR (₹)</label>
                    <input
                      type="text"
                      disabled
                      value={`₹${(parseFloat(newPriceUsd || '0') * 84).toFixed(0)}`}
                      className="w-full p-2.5 rounded-xl bg-white/5 border border-white/5 text-white/50 font-bold text-sm cursor-not-allowed"
                    />
                  </div>
                  <div>
                    <label className="text-white/50 text-[11px] block">Initial Stock Units</label>
                    <input
                      type="number"
                      value={newStock}
                      onChange={(e) => setNewStock(e.target.value)}
                      className="w-full p-2.5 rounded-xl bg-[#07090e] border border-white/10 text-white font-bold text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-white/50 text-[11px] block">Warranty Days</label>
                    <input
                      type="number"
                      value={newWarranty}
                      onChange={(e) => setNewWarranty(e.target.value)}
                      className="w-full p-2.5 rounded-xl bg-[#07090e] border border-white/10 text-white font-bold text-sm"
                    />
                  </div>
                </div>
              </div>

              {/* 4. KILLER FEATURE: 15-MINUTE TEST TRIAL CONFIG */}
              <div className="p-5 rounded-2xl bg-emerald-500/5 border border-emerald-500/30 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Key className="w-4 h-4 text-emerald-400" />
                    <span className="text-white font-bold text-sm">
                      Enable 15-Minute Test Account (Before Full Payment)
                    </span>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={enableTestTrial}
                      onChange={(e) => setEnableTestTrial(e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-11 h-6 bg-white/10 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-500"></div>
                  </label>
                </div>
                <p className="text-[11px] text-white/60 leading-relaxed">
                  Allows prospective buyers to receive temporary access in an interactive sandbox. If they are satisfied, they proceed with escrow payment. Increases conversion rate by up to 3x.
                </p>
                {enableTestTrial && (
                  <div>
                    <label className="text-white/80 font-bold block mb-1">Trial Instructions / Scope for Buyer</label>
                    <input
                      type="text"
                      value={trialInstructions}
                      onChange={(e) => setTrialInstructions(e.target.value)}
                      className="w-full p-2.5 rounded-xl bg-[#07090e] border border-emerald-500/20 text-white text-xs"
                    />
                  </div>
                )}
              </div>

              {/* 5. ENCRYPTED HANDOVER BOX PAYLOAD */}
              <div className="p-5 rounded-2xl bg-[#07090e] border border-white/10 space-y-3">
                <div className="flex items-center gap-2">
                  <Lock className="w-4 h-4 text-blue-400" />
                  <span className="text-white font-bold text-sm">Encrypted Handover Box (Delivered After Escrow Fund)</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="text-white/50 text-[11px] block">Login Email / Username</label>
                    <input
                      type="text"
                      placeholder="e.g. account-user@domain.com"
                      value={handoverEmail}
                      onChange={(e) => setHandoverEmail(e.target.value)}
                      className="w-full p-2.5 rounded-xl bg-[#0f1424] border border-white/10 text-white"
                    />
                  </div>
                  <div>
                    <label className="text-white/50 text-[11px] block">Password / Token</label>
                    <input
                      type="password"
                      placeholder="••••••••••••"
                      value={handoverPassword}
                      onChange={(e) => setHandoverPassword(e.target.value)}
                      className="w-full p-2.5 rounded-xl bg-[#0f1424] border border-white/10 text-white"
                    />
                  </div>
                  <div>
                    <label className="text-white/50 text-[11px] block">2FA Secret Key / Backup Code</label>
                    <input
                      type="text"
                      placeholder="e.g. JBSWY3DPEHPK3PXP"
                      value={handover2fa}
                      onChange={(e) => setHandover2fa(e.target.value)}
                      className="w-full p-2.5 rounded-xl bg-[#0f1424] border border-white/10 text-white"
                    />
                  </div>
                </div>
              </div>

              {/* Action Submit */}
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setActiveTab('listings')}
                  className="px-5 py-3 rounded-xl bg-white/5 hover:bg-white/10 text-white font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-8 py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-sm shadow-lg shadow-blue-600/30 active:scale-95 transition-all flex items-center gap-2"
                >
                  <Plus className="w-4 h-4" />
                  <span>Publish to Marketplace (Live)</span>
                </button>
              </div>
            </form>
          </div>
        )}

        {/* ═══ TAB 3: INVENTORY & STOCK MANAGER ════════════════════════════════ */}
        {activeTab === 'listings' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-white tracking-tight">Active Marketplace Listings</h2>
                <p className="text-xs text-white/50">Manage inventory units, price updates, and trial availability</p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => setActiveTab('create')}
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center gap-1.5 shadow"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New Listing</span>
                </button>
              </div>
            </div>

            <div className="rounded-3xl bg-[#0f1424] border border-white/10 overflow-hidden shadow-xl">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-white/5 border-b border-white/10 text-white/50 font-semibold uppercase text-[10px] tracking-wider">
                    <tr>
                      <th className="py-3.5 px-4">Asset &amp; Category</th>
                      <th className="py-3.5 px-4">Responsible Vendor</th>
                      <th className="py-3.5 px-4">Price</th>
                      <th className="py-3.5 px-4">Stock In Vault</th>
                      <th className="py-3.5 px-4">15m Trial</th>
                      <th className="py-3.5 px-4">Status</th>
                      <th className="py-3.5 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {listings.map((item) => (
                      <tr key={item.id} className="hover:bg-white/[0.02] transition-colors">
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2.5">
                            <div className="w-7 h-7 rounded-lg bg-black flex items-center justify-center flex-shrink-0">
                              <BrandIcon type={item.platform} className="w-4 h-4" />
                            </div>
                            <div>
                              <span className="font-bold text-white block hover:text-blue-400 cursor-pointer">
                                {item.title}
                              </span>
                              <span className="text-[10px] text-white/40">{item.plan} • Listing #{item.id}</span>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 font-mono text-emerald-400 font-bold">{item.vendor}</td>
                        <td className="py-3.5 px-4 font-black text-white text-sm">{item.price}</td>
                        <td className="py-3.5 px-4">
                          <span className="px-2 py-0.5 rounded-full bg-white/5 border border-white/10 font-bold text-white/80">
                            {item.stock} in stock
                          </span>
                        </td>
                        <td className="py-3.5 px-4">
                          {item.trialEnabled ? (
                            <span className="text-[10px] text-emerald-400 font-bold flex items-center gap-1">
                              <CheckCircle2 className="w-3.5 h-3.5" /> Active
                            </span>
                          ) : (
                            <span className="text-[10px] text-white/40">Disabled</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4">
                          <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-[10px] font-bold text-emerald-300">
                            {item.status}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <Link
                              href={`/marketplace/social-media/listings/${item.slug}`}
                              target="_blank"
                              className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-white/80 hover:text-white"
                              title="View Public Listing"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </Link>
                            <button
                              onClick={() => setEditingListing(item)}
                              className="px-2.5 py-1 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 font-bold text-[10px] flex items-center gap-1"
                              title="Edit Listing & Reassign Vendor"
                            >
                              <Edit3 className="w-3 h-3" />
                              <span>Edit</span>
                            </button>
                            <button
                              onClick={() => {
                                const newUnits = prompt('Add more stock units:', '10');
                                if (newUnits) {
                                  setListings(
                                    listings.map((l) =>
                                      l.id === item.id ? { ...l, stock: l.stock + parseInt(newUnits) } : l
                                    )
                                  );
                                  triggerToast(`Added ${newUnits} units to listing #${item.id}`);
                                }
                              }}
                              className="px-2 py-1 rounded-lg bg-blue-600/20 hover:bg-blue-600/30 text-blue-300 font-bold text-[10px]"
                            >
                              + Restock
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ═══ TAB 4: 15-MINUTE TRIAL SESSIONS MANAGER ════════════════════════ */}
        {activeTab === 'trials' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-white tracking-tight flex items-center gap-2">
                  <Key className="w-5 h-5 text-amber-400" />
                  <span>Prospective Buyers — Active 15-Minute Trial Sessions</span>
                </h2>
                <p className="text-xs text-white/50">
                  Prospective buyers who requested a 15-minute test before paying full amount
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {trialRequests.map((tr) => (
                <div key={tr.id} className="p-5 rounded-3xl bg-[#0f1424] border border-amber-500/30 space-y-4 shadow-xl">
                  <div className="flex items-center justify-between border-b border-white/5 pb-3">
                    <span className="text-xs font-mono font-bold text-amber-400">{tr.id}</span>
                    <span className="px-2 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/30 text-[10px] font-mono font-bold text-amber-300">
                      ⏱️ {tr.timeRemaining}
                    </span>
                  </div>

                  <div className="space-y-1.5 text-xs">
                    <div className="flex justify-between">
                      <span className="text-white/50">Buyer Handle:</span>
                      <span className="font-bold text-white">{tr.buyer} ({tr.country})</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-white/50">Assigned Vendor:</span>
                      <span className="font-mono text-emerald-400">{tr.vendor}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-white/50">Target Asset:</span>
                      <span className="text-white font-medium truncate max-w-[180px]">{tr.targetListing}</span>
                    </div>
                  </div>

                  <div className="p-2.5 rounded-xl bg-black/60 border border-white/10 text-[11px] font-mono space-y-1">
                    <span className="text-white/40 block text-[10px]">Issued Sandbox Credential:</span>
                    <span className="text-emerald-300 truncate block">{tr.tempLogin}</span>
                  </div>

                  <div className="flex items-center gap-2 pt-2">
                    <button
                      onClick={() => alert(`Direct escrow checkout prompt sent to ${tr.buyer}`)}
                      className="flex-1 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow"
                    >
                      Prompt Escrow
                    </button>
                    <button
                      onClick={() => alert(`Live chat opened with ${tr.buyer}`)}
                      className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-white text-xs font-semibold"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ═══ TAB 5: ESCROW ORDERS & ENCRYPTED VAULT ══════════════════════════ */}
        {activeTab === 'orders' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-white tracking-tight flex items-center gap-2">
                  <Lock className="w-5 h-5 text-blue-400" />
                  <span>Escrow Trust Vault Orders</span>
                </h2>
                <p className="text-xs text-white/50">Buyer funds held in multi-sig escrow until encrypted handover is confirmed</p>
              </div>
            </div>

            <div className="rounded-3xl bg-[#0f1424] border border-white/10 overflow-hidden shadow-xl">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-white/5 border-b border-white/10 text-white/50 font-semibold uppercase text-[10px] tracking-wider">
                    <tr>
                      <th className="py-3.5 px-4">Order ID</th>
                      <th className="py-3.5 px-4">Asset</th>
                      <th className="py-3.5 px-4">Buyer &amp; Vendor</th>
                      <th className="py-3.5 px-4">Amount</th>
                      <th className="py-3.5 px-4">Handover State</th>
                      <th className="py-3.5 px-4">Inspection Timer</th>
                      <th className="py-3.5 px-4 text-right">Escrow Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {escrowOrders.map((ord) => (
                      <tr key={ord.orderId} className="hover:bg-white/[0.02]">
                        <td className="py-3.5 px-4 font-mono font-bold text-blue-400">{ord.orderId}</td>
                        <td className="py-3.5 px-4 font-semibold text-white">{ord.listingTitle}</td>
                        <td className="py-3.5 px-4">
                          <span className="text-white block font-medium">{ord.buyer}</span>
                          <span className="text-[10px] text-emerald-400 font-mono">Vendor: {ord.vendor}</span>
                        </td>
                        <td className="py-3.5 px-4 font-black text-white text-sm">{ord.amount}</td>
                        <td className="py-3.5 px-4">
                          <span className="px-2 py-0.5 rounded-full bg-blue-500/10 border border-blue-500/30 text-[10px] font-bold text-blue-300">
                            {ord.handoverStatus}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-white/60 font-mono">{ord.quarantineTime}</td>
                        <td className="py-3.5 px-4 text-right">
                          <button
                            onClick={() => alert(`Escrow funds for ${ord.orderId} successfully released to ${ord.vendor}`)}
                            className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] shadow active:scale-95"
                          >
                            Release Payout
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ═══ TAB 6: 100+ VENDORS & ADMIN DIRECTORY ════════════════════════════ */}
        {activeTab === 'vendors' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-white tracking-tight flex items-center gap-2">
                  <Users className="w-5 h-5 text-blue-400" />
                  <span>Platform Multi-Admin &amp; Vendor Network (118 Registered)</span>
                </h2>
                <p className="text-xs text-white/50">Manage KYC verification levels, bonded merchant limits, and escrow fee splits</p>
              </div>

              <button
                onClick={() => setShowInviteModal(true)}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs flex items-center gap-1.5 shadow"
              >
                <UserPlus className="w-4 h-4" />
                <span>Invite New Vendor Node</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {vendors.map((v) => (
                <div key={v.id} className="p-5 rounded-3xl bg-[#0f1424] border border-white/10 space-y-4 shadow-xl hover:border-white/20 transition-all">
                  <div className="flex items-center justify-between border-b border-white/5 pb-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-10 h-10 rounded-2xl bg-blue-600/20 border border-blue-500/40 text-blue-400 font-bold flex items-center justify-center text-base">
                        {v.username.replace('@', '').charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-white text-sm">{v.username}</span>
                          {v.id === 'arbiter_dan' && (
                            <span className="px-1.5 py-0.2 rounded text-[9px] font-black bg-purple-500/20 text-purple-300 border border-purple-500/30">
                              Arbiter
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] text-white/50 block">{v.role}</span>
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-[10px] font-bold text-emerald-300">
                      {v.kyc}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-center text-xs">
                    <div className="p-2 rounded-xl bg-white/[0.02] border border-white/5">
                      <span className="text-[9px] text-white/40 block">Deals Done</span>
                      <span className="font-bold text-white">{v.deals}</span>
                    </div>
                    <div className="p-2 rounded-xl bg-white/[0.02] border border-white/5">
                      <span className="text-[9px] text-white/40 block">Rating</span>
                      <span className="font-bold text-amber-400">★ {v.rating}</span>
                    </div>
                    <div className="p-2 rounded-xl bg-white/[0.02] border border-white/5">
                      <span className="text-[9px] text-white/40 block">Vault Balance</span>
                      <span className="font-bold text-emerald-400">{v.balance}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <button
                      onClick={() => setEditingVendor(v)}
                      className="flex-1 py-2 rounded-xl bg-blue-600/15 hover:bg-blue-600/25 border border-blue-500/30 text-blue-300 hover:text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-all"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit Username &amp; Role</span>
                    </button>
                    <button
                      onClick={() => {
                        const newFee = prompt(`Enter commission protocol fee for ${v.username} (%):`, '7.5');
                        if (newFee) triggerToast(`Commission fee for ${v.username} updated to ${newFee}%`);
                      }}
                      className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-white/80 hover:text-white font-semibold text-xs transition-colors"
                      title="Adjust Commission Split"
                    >
                      Fee Split
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ═══ TAB 7: FOOLPROOF OPERATOR SOP & WORKFLOW RULEBOOK ═══════════════ */}
        {activeTab === 'sop' && (
          <div className="space-y-6">
            <div className="p-6 rounded-3xl bg-gradient-to-r from-blue-950/40 via-purple-950/30 to-[#0f1424] border border-blue-500/30 shadow-2xl space-y-2">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-blue-400">
                <ShieldCheck className="w-4 h-4" />
                <span>Standard Operating Procedure (SOP) &amp; Execution Rulebook</span>
              </div>
              <h2 className="text-xl sm:text-2xl font-black text-white">
                Foolproof Lifecycle: From Listing to 15-Min Trial, Inspection &amp; Escrow Release
              </h2>
              <p className="text-xs text-white/70 max-w-3xl leading-relaxed">
                This rulebook governs all 118 vendors and admins. Follow these non-negotiable guidelines to prevent 100% of chargebacks, account pullbacks, and impersonation.
              </p>
            </div>

            {/* 6-Step Visual Userflow */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {[
                {
                  step: '01',
                  title: 'Listing Onboarding & Due Diligence',
                  role: 'Vendor / Admin',
                  rules: [
                    'Upload unedited full-screen studio capture showing channel handle & total subscribers.',
                    'Disclose active copyright strikes (e.g. 1/3 strikes on Roblox Channel #202).',
                    'Disclose AdSense Pub ID (e.g. pub-9993663028750921 on 150K Monetized Channel #105).',
                    'Assign verified vendor handle (e.g. @factogalaxy, @shami).',
                  ],
                  color: 'border-blue-500/30 bg-blue-500/5 text-blue-400',
                },
                {
                  step: '02',
                  title: '15-Minute Live Inspection Session',
                  role: 'Buyer + Vendor + Arbiter',
                  rules: [
                    'Buyer clicks "Request 15-Min Test Account" without paying upfront.',
                    'Timer automatically counts down from 15:00 with real-time subscriber counter.',
                    'Vendor sends Google Studio Viewer Role invite to buyer Gmail for live inspection.',
                    'Three-Party Desk records immutable logs between Buyer, Vendor, and Arbiter @arbiter_dan.',
                  ],
                  color: 'border-amber-500/30 bg-amber-500/5 text-amber-400',
                },
                {
                  step: '03',
                  title: 'Escrow Multi-Sig Deposit',
                  role: 'Buyer',
                  rules: [
                    'Buyer funds escrow via USDT, BTC, UPI, or Credit Card.',
                    'Funds are quarantined in Hell Road Vault with zero seller access.',
                    'Buyer receives credentials into the Encrypted Handover Box.',
                    'Seller receives confirmation that full payout is safely locked.',
                  ],
                  color: 'border-emerald-500/30 bg-emerald-500/5 text-emerald-400',
                },
                {
                  step: '04',
                  title: 'Google Day-7 Brand Account Rule',
                  role: 'Non-Negotiable Escrow Rule',
                  rules: [
                    'Google Brand Accounts require 7 full days as Manager before promotion to Primary Owner.',
                    'Escrow funds CANNOT be released during the 7-day quarantine window.',
                    'If seller attempts to revoke Manager role within 7 days, funds are 100% refunded to buyer.',
                    'Arbiter @arbiter_dan monitors Google verification status daily.',
                  ],
                  color: 'border-red-500/30 bg-red-500/5 text-red-400',
                },
                {
                  step: '05',
                  title: 'Account Sanitization & Password Hygiene',
                  role: 'Vendor + Buyer',
                  rules: [
                    'Remove all previous vendor recovery phone numbers and backup emails.',
                    'Buyer binds their own 2FA security key (Google Authenticator or YubiKey).',
                    'Original creation email (OGE) transferred or forwarded cleanly.',
                    'Multi-device session logout executed on all previous sessions.',
                  ],
                  color: 'border-purple-500/30 bg-purple-500/5 text-purple-400',
                },
                {
                  step: '06',
                  title: 'Final Confirmation & Payout Release',
                  role: 'Super Admin Arbiter',
                  rules: [
                    'Buyer tests and confirms full primary ownership in the order dashboard.',
                    'Arbiter @arbiter_dan validates transfer logs and signs multi-sig release.',
                    'Vendor receives payout to their registered wallet/bank minus 5-8% protocol fee.',
                    'Deals counter and seller trust metrics update automatically.',
                  ],
                  color: 'border-cyan-500/30 bg-cyan-500/5 text-cyan-400',
                },
              ].map((s) => (
                <div key={s.step} className={`p-5 rounded-3xl bg-[#0f1424] border ${s.color} space-y-3 shadow-xl`}>
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-black px-2.5 py-1 rounded-xl bg-white/10 text-white">
                      PHASE {s.step}
                    </span>
                    <span className="text-[10px] font-bold text-white/50">{s.role}</span>
                  </div>
                  <h3 className="font-bold text-white text-sm">{s.title}</h3>
                  <ul className="space-y-1.5 text-xs text-white/70">
                    {s.rules.map((r, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span className="text-emerald-400 font-bold shrink-0">✓</span>
                        <span className="leading-snug">{r}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>

            {/* Who Can Change What: Authority & Permissions Matrix */}
            <div className="rounded-3xl bg-[#0f1424] border border-white/10 overflow-hidden shadow-xl space-y-4 p-6">
              <div>
                <h3 className="font-bold text-white text-base flex items-center gap-2">
                  <Shield className="w-5 h-5 text-purple-400" />
                  <span>Authority &amp; Permissions Matrix: Who Can Change What?</span>
                </h3>
                <p className="text-xs text-white/50">Clear permission boundaries across Super Admin, Vendors, and Buyers</p>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-white/5 border-b border-white/10 text-white/50 font-semibold uppercase text-[10px] tracking-wider">
                    <tr>
                      <th className="py-3 px-4">Action / Parameter</th>
                      <th className="py-3 px-4">Super Admin (@arbiter_dan)</th>
                      <th className="py-3 px-4">Verified Vendor</th>
                      <th className="py-3 px-4">Prospective Buyer</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5 text-white/80">
                    <tr>
                      <td className="py-3 px-4 font-bold text-white">Change Vendor Username / Handle</td>
                      <td className="py-3 px-4 text-emerald-400 font-bold">✓ Full Authority (Any Vendor)</td>
                      <td className="py-3 px-4 text-amber-400">Can request change via KYC</td>
                      <td className="py-3 px-4 text-red-400">✗ No Access</td>
                    </tr>
                    <tr>
                      <td className="py-3 px-4 font-bold text-white">Edit Listing Price &amp; Stock</td>
                      <td className="py-3 px-4 text-emerald-400 font-bold">✓ Master Override</td>
                      <td className="py-3 px-4 text-emerald-400 font-bold">✓ Own Listings Only</td>
                      <td className="py-3 px-4 text-red-400">✗ No Access</td>
                    </tr>
                    <tr>
                      <td className="py-3 px-4 font-bold text-white">Reassign Listing to Different Vendor</td>
                      <td className="py-3 px-4 text-emerald-400 font-bold">✓ Full Authority</td>
                      <td className="py-3 px-4 text-red-400">✗ No Access</td>
                      <td className="py-3 px-4 text-red-400">✗ No Access</td>
                    </tr>
                    <tr>
                      <td className="py-3 px-4 font-bold text-white">Release Escrow Funds to Vendor</td>
                      <td className="py-3 px-4 text-emerald-400 font-bold">✓ Master Arbiter Sign-off</td>
                      <td className="py-3 px-4 text-red-400">✗ Cannot release own funds</td>
                      <td className="py-3 px-4 text-emerald-400 font-bold">✓ Confirms Delivery</td>
                    </tr>
                    <tr>
                      <td className="py-3 px-4 font-bold text-white">Dispatch 15-Min Live Inspection Role</td>
                      <td className="py-3 px-4 text-purple-400 font-bold">Monitors &amp; Logs Session</td>
                      <td className="py-3 px-4 text-emerald-400 font-bold">✓ Grants Studio Viewer Invite</td>
                      <td className="py-3 px-4 text-emerald-400 font-bold">✓ Submits Gmail for Invite</td>
                    </tr>
                    <tr>
                      <td className="py-3 px-4 font-bold text-white">Set Protocol Commission Rate (5-8%)</td>
                      <td className="py-3 px-4 text-emerald-400 font-bold">✓ Master Fee Configuration</td>
                      <td className="py-3 px-4 text-white/40">View-Only Agreement</td>
                      <td className="py-3 px-4 text-emerald-400 font-bold">0% Buyer Fee (Free)</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* ═══ MODAL: EDIT VENDOR PROFILE & USERNAME ═════════════════════════ */}
      <AnimatePresence>
        {editingVendor && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-md rounded-3xl bg-[#0f1424] border border-blue-500/30 p-6 sm:p-7 space-y-4 shadow-2xl relative"
            >
              <button
                onClick={() => setEditingVendor(null)}
                className="absolute top-5 right-5 text-white/50 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="flex items-center gap-3 border-b border-white/10 pb-3">
                <div className="w-10 h-10 rounded-2xl bg-blue-600/20 border border-blue-500/40 text-blue-400 flex items-center justify-center">
                  <Edit3 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-white text-base">Edit Vendor &amp; Admin Profile</h3>
                  <span className="text-[11px] text-white/50">Update handle, verified KYC tier, and commission rate</span>
                </div>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const form = e.target as any;
                  const newUsername = form.username.value.startsWith('@') ? form.username.value : `@${form.username.value}`;
                  const newRole = form.role.value;
                  const newKyc = form.kyc.value;
                  const newBalance = form.balance.value;

                  // Update vendor list
                  setVendors((prev) =>
                    prev.map((v) =>
                      v.id === editingVendor.id
                        ? { ...v, username: newUsername, role: newRole, kyc: newKyc, balance: newBalance }
                        : v
                    )
                  );

                  // Cascade username update to all listings assigned to this vendor
                  if (editingVendor.username !== newUsername) {
                    setListings((prev) =>
                      prev.map((l) =>
                        l.vendor === editingVendor.username ? { ...l, vendor: newUsername } : l
                      )
                    );
                  }

                  triggerToast(`Profile for ${newUsername} successfully updated!`);
                  setEditingVendor(null);
                }}
                className="space-y-3 text-xs"
              >
                <div>
                  <label className="text-white/80 font-bold block mb-1">Username / Public Handle</label>
                  <input
                    name="username"
                    type="text"
                    required
                    defaultValue={editingVendor.username}
                    className="w-full p-3 rounded-xl bg-[#07090e] border border-white/10 text-white font-mono focus:border-blue-400 focus:outline-none"
                  />
                  <span className="text-[10px] text-white/40 mt-1 block">Changing this automatically updates all assigned marketplace listings.</span>
                </div>

                <div>
                  <label className="text-white/80 font-bold block mb-1">Role &amp; Specialization</label>
                  <input
                    name="role"
                    type="text"
                    required
                    defaultValue={editingVendor.role}
                    className="w-full p-3 rounded-xl bg-[#07090e] border border-white/10 text-white focus:border-blue-400 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="text-white/80 font-bold block mb-1">KYC Verification Tier</label>
                  <select
                    name="kyc"
                    defaultValue={editingVendor.kyc}
                    className="w-full p-3 rounded-xl bg-[#07090e] border border-white/10 text-white focus:border-blue-400 focus:outline-none"
                  >
                    <option value="Master Authority">Master Authority (Super Admin)</option>
                    <option value="Escrow Arbiter">Escrow Arbiter (@arbiter_dan)</option>
                    <option value="Bonded Merchant">Bonded Merchant ($10,000+ Escrow Bond)</option>
                    <option value="Level 3 Verified">Level 3 Govt ID &amp; Facial Biometric Approved</option>
                    <option value="Level 2 Verified">Level 2 Phone &amp; Corporate Address</option>
                    <option value="Level 1 Verified">Level 1 Basic Email Verified</option>
                  </select>
                </div>

                <div>
                  <label className="text-white/80 font-bold block mb-1">Vault Balance / Bond</label>
                  <input
                    name="balance"
                    type="text"
                    required
                    defaultValue={editingVendor.balance}
                    className="w-full p-3 rounded-xl bg-[#07090e] border border-white/10 text-white font-mono focus:border-blue-400 focus:outline-none"
                  />
                </div>

                <div className="pt-2 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingVendor(null)}
                    className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-white font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold shadow-lg active:scale-95 transition-all"
                  >
                    Save Changes
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ═══ MODAL: EDIT LISTING & REASSIGN VENDOR ═══════════════════════════ */}
      <AnimatePresence>
        {editingListing && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-lg rounded-3xl bg-[#0f1424] border border-emerald-500/30 p-6 sm:p-7 space-y-4 shadow-2xl relative"
            >
              <button
                onClick={() => setEditingListing(null)}
                className="absolute top-5 right-5 text-white/50 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="flex items-center gap-3 border-b border-white/10 pb-3">
                <div className="w-10 h-10 rounded-2xl bg-emerald-600/20 border border-emerald-500/40 text-emerald-400 flex items-center justify-center">
                  <Package className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-white text-base">Edit Listing #{editingListing.id}</h3>
                  <span className="text-[11px] text-white/50">Update price, inventory units, and assign vendor admin</span>
                </div>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const form = e.target as any;
                  const newTitle = form.title.value;
                  const newPrice = form.price.value.startsWith('$') ? form.price.value : `$${form.price.value}`;
                  const newStock = parseInt(form.stock.value) || 1;
                  const newVendor = form.vendor.value;
                  const newStatus = form.status.value;
                  const newTrial = form.trial.value === 'true';

                  setListings((prev) =>
                    prev.map((l) =>
                      l.id === editingListing.id
                        ? {
                            ...l,
                            title: newTitle,
                            price: newPrice,
                            stock: newStock,
                            vendor: newVendor,
                            status: newStatus,
                            trialEnabled: newTrial,
                          }
                        : l
                    )
                  );

                  triggerToast(`Listing #${editingListing.id} updated and assigned to ${newVendor}!`);
                  setEditingListing(null);
                }}
                className="space-y-3 text-xs"
              >
                <div>
                  <label className="text-white/80 font-bold block mb-1">Listing Title</label>
                  <input
                    name="title"
                    type="text"
                    required
                    defaultValue={editingListing.title}
                    className="w-full p-3 rounded-xl bg-[#07090e] border border-white/10 text-white focus:border-emerald-400 focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-white/80 font-bold block mb-1">Price (USD)</label>
                    <input
                      name="price"
                      type="text"
                      required
                      defaultValue={editingListing.price}
                      className="w-full p-3 rounded-xl bg-[#07090e] border border-white/10 text-white font-mono focus:border-emerald-400 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-white/80 font-bold block mb-1">Stock Units</label>
                    <input
                      name="stock"
                      type="number"
                      required
                      defaultValue={editingListing.stock}
                      className="w-full p-3 rounded-xl bg-[#07090e] border border-white/10 text-white font-mono focus:border-emerald-400 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-white/80 font-bold block mb-1">Assign Responsible Vendor</label>
                  <select
                    name="vendor"
                    defaultValue={editingListing.vendor}
                    className="w-full p-3 rounded-xl bg-[#07090e] border border-white/10 text-white font-mono focus:border-emerald-400 focus:outline-none"
                  >
                    {vendors.map((v) => (
                      <option key={v.id} value={v.username}>
                        {v.username} ({v.role} • {v.kyc})
                      </option>
                    ))}
                  </select>
                  <span className="text-[10px] text-white/40 mt-1 block">
                    Select which vendor node receives customer messages, trial sessions, and escrow payouts for this listing.
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-white/80 font-bold block mb-1">Listing Status</label>
                    <select
                      name="status"
                      defaultValue={editingListing.status}
                      className="w-full p-3 rounded-xl bg-[#07090e] border border-white/10 text-white focus:border-emerald-400 focus:outline-none"
                    >
                      <option value="Active">Active (Visible in Marketplace)</option>
                      <option value="Paused">Paused (Hidden from Search)</option>
                      <option value="Pending Review">Pending Review (Audit Required)</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-white/80 font-bold block mb-1">15-Min Trial Inspection</label>
                    <select
                      name="trial"
                      defaultValue={editingListing.trialEnabled ? 'true' : 'false'}
                      className="w-full p-3 rounded-xl bg-[#07090e] border border-white/10 text-white focus:border-emerald-400 focus:outline-none"
                    >
                      <option value="true">Enabled (15m Trial Sandbox)</option>
                      <option value="false">Disabled (Escrow Direct Only)</option>
                    </select>
                  </div>
                </div>

                <div className="pt-2 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingListing(null)}
                    className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-white font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold shadow-lg active:scale-95 transition-all"
                  >
                    Save Listing Updates
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ═══ MODAL: INVITE NEW VENDOR / ADMIN NODE ═══════════════════════════ */}
      <AnimatePresence>
        {showInviteModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-md rounded-3xl bg-[#0f1424] border border-white/15 p-6 sm:p-7 space-y-5 shadow-2xl relative"
            >
              <button
                onClick={() => setShowInviteModal(false)}
                className="absolute top-5 right-5 text-white/50 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-blue-500/20 border border-blue-500/40 flex items-center justify-center text-blue-400">
                  <UserPlus className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-white text-base">Invite Platform Vendor Admin</h3>
                  <span className="text-[11px] text-white/50">Authorize a new high-volume seller or category agent</span>
                </div>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  alert('Unique onboarding cryptographic invite generated and copied to clipboard.');
                  setShowInviteModal(false);
                }}
                className="space-y-4 text-xs"
              >
                <div>
                  <label className="text-white/80 font-bold block mb-1">Vendor Handle / Corporate Name</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. @alpha_mcn or Agency Name"
                    className="w-full p-3 rounded-xl bg-[#07090e] border border-white/10 text-white"
                  />
                </div>

                <div>
                  <label className="text-white/80 font-bold block mb-1">Permitted Asset Specialties</label>
                  <select className="w-full p-3 rounded-xl bg-[#07090e] border border-white/10 text-white">
                    <option>All 16 Categories (Full Merchant)</option>
                    <option>AI Tools & Subscriptions (ChatGPT, Claude, Grok)</option>
                    <option>Meta Properties (Facebook & Instagram)</option>
                    <option>YouTube Channels & MCNs</option>
                  </select>
                </div>

                <div>
                  <label className="text-white/80 font-bold block mb-1">Escrow Protocol Commission</label>
                  <select className="w-full p-3 rounded-xl bg-[#07090e] border border-white/10 text-white">
                    <option>5.0% (Premier Merchant Tier)</option>
                    <option>7.5% (Standard Tier)</option>
                    <option>10.0% (New Unbonded Tier)</option>
                  </select>
                </div>

                <button
                  type="submit"
                  className="w-full py-3.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs uppercase tracking-wider transition-all shadow-lg active:scale-95"
                >
                  Generate One-Time Cryptographic Invite
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <Footer />
    </div>
  );
}

export default function AdminPortalPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#07090e] flex items-center justify-center text-white">
          <div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <AdminPortalContent />
    </Suspense>
  );
}

