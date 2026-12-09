'use client';

import { Activity, BarChart3, Boxes, CreditCard, FileClock, Gauge, LineChart, Plug, ShieldAlert, ShieldCheck, Tag, Users, Wrench, Wallet, Workflow, Share2, KeyRound } from 'lucide-react';
import { DashboardShell } from '@/components/dashboard/shell';
import { useIdentity } from '@/lib/auth/identity';

// `who` mirrors the route guards in ai-service routes/v1.js. admin sees everything.
const NAV = [
  { href: '/admin', label: 'Overview', icon: Gauge, who: ['viewer', 'support', 'finance', 'moderator'] },
  { href: '/admin/users', label: 'Users', icon: Users, who: ['support', 'finance', 'moderator'] },
  { href: '/admin/jobs', label: 'Generations', icon: Activity, who: ['support', 'finance', 'moderator'] },
  { href: '/admin/operations', label: 'Teams & workflows', icon: Workflow, who: ['support', 'finance', 'moderator'] },
  { href: '/admin/finance', label: 'Finance', icon: Wallet, who: ['finance'] },
  { href: '/admin/providers', label: 'Providers', icon: Plug, who: [] },
  { href: '/admin/models', label: 'Models', icon: Boxes, who: [] },
  { href: '/admin/social', label: 'Social platforms', icon: Share2, who: [] },
  { href: '/admin/api-keys', label: 'Developer keys', icon: KeyRound, who: ['support', 'finance', 'moderator'] },
  { href: '/admin/usage', label: 'Usage & cost', icon: LineChart, who: ['finance'] },
  { href: '/admin/plans', label: 'Plans & pricing', icon: BarChart3, who: ['finance'] },
  { href: '/admin/payments', label: 'Payments & refunds', icon: CreditCard, who: ['finance'] },
  { href: '/admin/coupons', label: 'Coupons', icon: Tag, who: ['finance'] },
  { href: '/admin/moderation', label: 'Moderation', icon: ShieldAlert, who: ['moderator'] },
  { href: '/admin/abuse', label: 'Abuse controls', icon: ShieldCheck, who: ['support'] },
  { href: '/admin/settings', label: 'Settings', icon: Wrench, who: [] },
  { href: '/admin/audit', label: 'Audit log', icon: FileClock, who: [] },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const roles = useIdentity().me?.roles ?? [];
  const nav = NAV.filter((n) => roles.includes('admin') || n.who.some((r) => roles.includes(r)));
  return <DashboardShell nav={nav} guard="staff">{children}</DashboardShell>;
}
