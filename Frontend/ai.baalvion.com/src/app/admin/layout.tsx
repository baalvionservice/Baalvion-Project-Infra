'use client';

import { Activity, BarChart3, Boxes, CreditCard, FileClock, Gauge, ShieldAlert, Tag, Users, Wrench } from 'lucide-react';
import { DashboardShell } from '@/components/dashboard/shell';

const NAV = [
  { href: '/admin', label: 'Overview', icon: Gauge },
  { href: '/admin/users', label: 'Users', icon: Users },
  { href: '/admin/jobs', label: 'Generations', icon: Activity },
  { href: '/admin/models', label: 'Models & providers', icon: Boxes },
  { href: '/admin/plans', label: 'Plans & pricing', icon: BarChart3 },
  { href: '/admin/payments', label: 'Payments & refunds', icon: CreditCard },
  { href: '/admin/coupons', label: 'Coupons', icon: Tag },
  { href: '/admin/moderation', label: 'Moderation', icon: ShieldAlert },
  { href: '/admin/settings', label: 'Settings', icon: Wrench },
  { href: '/admin/audit', label: 'Audit log', icon: FileClock },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <DashboardShell nav={NAV} guard="staff">{children}</DashboardShell>;
}
