'use client';

import { useEffect, useCallback, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Command } from 'cmdk';
import {
  LayoutDashboard, Users, Building2, FileText, BarChart3, CreditCard,
  Bell, ScrollText, ToggleLeft, Settings, Image, Shield, Monitor,
  Server, Code2, Headphones, Bot, KeyRound, ShieldAlert, Globe,
  Activity, Database, Zap, Search, ArrowRight, Hash, Package,
  MessageSquare, Webhook, LifeBuoy, TrendingUp, Lock, UserCheck,
  Cpu, HardDrive, Network, GitBranch, BookOpen, Layers,
} from 'lucide-react';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { useUIStore } from '@/lib/store/uiStore';
import { useRealtimeStore } from '@/lib/store/realtimeStore';
import { useQuery } from '@tanstack/react-query';
import { usersApi } from '@/lib/api/users';
import { useAccess } from '@/lib/authz/useAccess';
import { useResearchWaiting } from '@/lib/queries/research.queries';

interface Cmd {
  id:       string;
  label:    string;
  desc?:    string;
  href?:    string;
  action?:  () => void;
  icon:     React.ComponentType<{ className?: string }>;
  group:    string;
  keywords?: string[];
  badge?:   string;
  badgeVariant?: 'default' | 'secondary' | 'destructive' | 'outline';
}

const NAV_COMMANDS: Cmd[] = [
  // Overview
  { id: 'dashboard',    label: 'Command Center',         desc: 'Platform overview & live metrics',       href: '/dashboard',         icon: LayoutDashboard, group: 'Overview', keywords: ['home','kpi','metrics'] },
  { id: 'analytics',   label: 'Analytics Platform',      desc: 'Funnels, cohorts, BI dashboards',        href: '/analytics',         icon: BarChart3,       group: 'Overview' },

  { id: 'research',    label: 'Baalvion Research',        desc: 'Applications waiting for approval',      href: '/research',          icon: UserCheck,       group: 'Overview', keywords: ['applications','waitlist','waiting list','creator','youtube','influencer','followers','approve'] },

  // Identity
  { id: 'identity',    label: 'Identity Center',          desc: 'Users, sessions, RBAC, OAuth',           href: '/identity',          icon: UserCheck,       group: 'Identity' },
  { id: 'users',       label: 'User Directory',           desc: 'Manage all platform users',              href: '/users',             icon: Users,           group: 'Identity' },
  { id: 'orgs',        label: 'Organizations',            desc: 'Manage orgs & tenants',                  href: '/organizations',     icon: Building2,       group: 'Identity' },
  { id: 'sessions',    label: 'Sessions',                 desc: 'Active sessions & risk monitoring',      href: '/sessions',          icon: Monitor,         group: 'Identity' },
  { id: 'oauth',       label: 'OAuth Clients',            desc: 'Manage OAuth apps & credentials',        href: '/oauth',             icon: KeyRound,        group: 'Identity' },
  { id: 'roles',       label: 'Roles & Permissions',      desc: 'RBAC role matrix editor',                href: '/identity?tab=roles',icon: Lock,            group: 'Identity' },

  // Security
  { id: 'security',    label: 'Security Operations',      desc: 'SOC · Fraud · Threat intelligence',      href: '/security',          icon: ShieldAlert,     group: 'Security', badge: 'SOC' },
  { id: 'audit',       label: 'Audit Logs',               desc: 'Full platform audit trail',               href: '/audit-logs',        icon: ScrollText,      group: 'Security' },

  // Infrastructure
  { id: 'infra',       label: 'Infrastructure',           desc: 'K8s, services, queues, databases',       href: '/infrastructure',    icon: Server,          group: 'Infrastructure' },

  // Content
  { id: 'cms',         label: 'CMS Platform',             desc: 'Pages, posts, blocks, templates',        href: '/cms',               icon: FileText,        group: 'Content' },
  { id: 'media',       label: 'Media Library',            desc: 'Files, images, CDN management',          href: '/media',             icon: Image,           group: 'Content' },

  // Commerce
  { id: 'commerce',    label: 'Commerce',                 desc: 'Products, orders, inventory',            href: '/commerce',          icon: Package,         group: 'Commerce' },
  { id: 'payments',    label: 'Payments',                 desc: 'Transactions, subscriptions, refunds',   href: '/payments',          icon: CreditCard,      group: 'Commerce' },

  // Operations
  { id: 'notifs',      label: 'Notifications',            desc: 'Email, SMS, push, webhooks',             href: '/notifications',     icon: Bell,            group: 'Operations' },
  { id: 'support',     label: 'Support Center',           desc: 'Tickets, live chat, customer timeline',  href: '/support',           icon: Headphones,      group: 'Operations' },

  // AI
  { id: 'ai',          label: 'AI Operations',            desc: 'Models, agents, prompts, pipelines',     href: '/ai',                icon: Bot,             group: 'AI', badge: 'Beta' },

  // Developers
  { id: 'developers',  label: 'Developer Platform',       desc: 'API docs, SDKs, webhooks, changelog',    href: '/developers',        icon: Code2,           group: 'Developers' },

  // System
  { id: 'flags',       label: 'Feature Flags',            desc: 'Staged rollouts & kill switches',        href: '/feature-flags',     icon: ToggleLeft,      group: 'System' },
  { id: 'settings',    label: 'Platform Settings',        desc: 'Auth, SMTP, DNS, billing, branding',     href: '/settings',          icon: Settings,        group: 'System' },
];

const ACTION_COMMANDS: Cmd[] = [
  { id: 'new-user',      label: 'Create User',            icon: Users,        group: 'Actions', href: '/users?action=create',         keywords: ['add user','invite'] },
  { id: 'new-org',       label: 'Create Organization',    icon: Building2,    group: 'Actions', href: '/organizations?action=create'  },
  { id: 'new-post',      label: 'Create CMS Post',        icon: FileText,     group: 'Actions', href: '/cms/posts?action=create'      },
  { id: 'new-page',      label: 'Create CMS Page',        icon: Globe,        group: 'Actions', href: '/cms/pages?action=create'      },
  { id: 'new-flag',      label: 'Create Feature Flag',    icon: ToggleLeft,   group: 'Actions', href: '/feature-flags?action=create'  },
  { id: 'new-webhook',   label: 'Create Webhook',         icon: Webhook,      group: 'Actions', href: '/developers?tab=webhooks&action=create' },
  { id: 'revoke-tokens', label: 'Revoke All Tokens',      icon: Lock,         group: 'Actions', href: '/identity?action=revoke-tokens' },
  { id: 'kill-session',  label: 'Kill Session',           icon: Monitor,      group: 'Actions', href: '/sessions?action=kill'         },
];

const ALL_COMMANDS = [...NAV_COMMANDS, ...ACTION_COMMANDS];

export default function CommandPalette() {
  const router   = useRouter();
  const { commandPaletteOpen, setCommandPaletteOpen } = useUIStore();
  const services = useRealtimeStore((s) => s.services);
  const [search, setSearch] = useState('');
  const { checkRoute } = useAccess();
  const waiting = useResearchWaiting();

  // People are looked up on the server, shortly after typing stops.
  const [term, setTerm] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setTerm(search.trim()), 250);
    return () => clearTimeout(t);
  }, [search]);
  const canFindPeople = checkRoute('/users').allowed;
  const lookingUp = commandPaletteOpen && canFindPeople && term.length >= 2;
  const people = useQuery({
    queryKey: ['command-palette', 'people', term],
    queryFn: () => usersApi.list({ page: 1, limit: 5, search: term }).then((r) => r.data.data),
    enabled: lookingUp,
    retry: false,
  });
  const found = lookingUp && term === search.trim() ? people.data ?? [] : [];

  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
      e.preventDefault();
      setCommandPaletteOpen(!commandPaletteOpen);
    }
    if (e.key === 'Escape') setCommandPaletteOpen(false);
  }, [commandPaletteOpen, setCommandPaletteOpen]);

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);

  const runCommand = (cmd: Cmd) => {
    setCommandPaletteOpen(false);
    setSearch('');
    if (cmd.action) cmd.action();
    else if (cmd.href) router.push(cmd.href);
  };

  // Only what this person may open is offered.
  const commands = ALL_COMMANDS.filter((c) => !c.href || checkRoute(c.href.split('?')[0]).allowed).map((c) =>
    c.id === 'research' && waiting ? { ...c, badge: `${waiting} waiting` } : c,
  );
  const groups = [...new Set(commands.map((c) => c.group))];

  const downServices = services.filter((s) => s.status === 'down').length;

  return (
    <Dialog open={commandPaletteOpen} onOpenChange={(o) => { setCommandPaletteOpen(o); if (!o) setSearch(''); }}>
      <DialogContent className="p-0 max-w-2xl overflow-hidden gap-0">
        <Command
          shouldFilter={true}
          // Every typed word has to appear. Matching scattered letters offered unrelated pages.
          filter={(value, typed) => (typed.toLowerCase().split(' ').every((word) => value.toLowerCase().includes(word)) ? 1 : 0)}
          className="[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:text-muted-foreground [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group]:not([hidden])_~[cmdk-group]]:pt-0 [&_[cmdk-input]]:h-13 [&_[cmdk-item]]:px-3 [&_[cmdk-item]]:py-2.5 [&_[cmdk-item]_svg]:h-4 [&_[cmdk-item]_svg]:w-4"
        >
          {/* Search bar */}
          {/* The right-hand space is for the dialog's own close button. */}
          <div className="flex items-center border-b pl-3 pr-12 gap-2">
            <Search className="h-4 w-4 shrink-0 opacity-50" />
            <Command.Input
              value={search}
              onValueChange={setSearch}
              placeholder={canFindPeople ? 'Search pages, actions and people…' : 'Search pages and actions…'}
              className="flex h-13 w-full rounded-md bg-transparent py-3 text-sm outline-none placeholder:text-muted-foreground"
            />
            <div className="flex items-center gap-2 shrink-0">
              {downServices > 0 && (
                <Badge variant="destructive" className="text-xs h-5 px-1.5">
                  {downServices} down
                </Badge>
              )}
            </div>
          </div>

          {/* Results */}
          <Command.List className="max-h-[500px] overflow-y-auto p-2">
            <Command.Empty className="py-8 text-center text-sm text-muted-foreground">
              {people.isFetching ? 'Searching people…' : people.isError && lookingUp ? 'People could not be searched. Try again.' : <>No results for &ldquo;{search}&rdquo;</>}
            </Command.Empty>

            {found.length > 0 && (
              <Command.Group heading="People">
                {found.map((u) => (
                  <Command.Item
                    key={u.id}
                    // The typed text is part of the value, so the local filter keeps what the server matched.
                    value={`${search} ${u.email} ${u.fullName} ${u.id}`}
                    onSelect={() => runCommand({ id: `user-${u.id}`, label: u.email, href: `/users/${u.id}`, icon: Users, group: 'People' })}
                    className="flex items-center gap-3 rounded-md cursor-pointer aria-selected:bg-accent"
                  >
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border bg-background">
                      <Users className="h-4 w-4 text-muted-foreground" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium leading-none mb-0.5">{u.fullName || u.email}</p>
                      <p className="text-xs text-muted-foreground truncate">{u.email}</p>
                    </div>
                  </Command.Item>
                ))}
              </Command.Group>
            )}

            {groups.map((group) => {
              const cmds = commands.filter((c) => c.group === group);
              return (
                <Command.Group key={group} heading={group}>
                  {cmds.map((cmd) => (
                    <Command.Item
                      key={cmd.id}
                      value={[cmd.label, cmd.desc, ...(cmd.keywords ?? [])].join(' ')}
                      onSelect={() => runCommand(cmd)}
                      className="flex items-center gap-3 rounded-md cursor-pointer aria-selected:bg-accent"
                    >
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border bg-background">
                        <cmd.icon className="h-4 w-4 text-muted-foreground" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium leading-none mb-0.5">{cmd.label}</p>
                        {cmd.desc && <p className="text-xs text-muted-foreground truncate">{cmd.desc}</p>}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {cmd.badge && (
                          <Badge variant={cmd.badgeVariant ?? 'secondary'} className="text-[10px] h-4 px-1">
                            {cmd.badge}
                          </Badge>
                        )}
                        <ArrowRight className="h-3 w-3 text-muted-foreground opacity-0 group-aria-selected:opacity-100" />
                      </div>
                    </Command.Item>
                  ))}
                </Command.Group>
              );
            })}
          </Command.List>

          {/* Footer */}
          <div className="border-t px-3 py-2 flex items-center gap-4 text-xs text-muted-foreground">
            <span className="flex items-center gap-1"><kbd className="font-mono bg-muted rounded px-1">↑↓</kbd> navigate</span>
            <span className="flex items-center gap-1"><kbd className="font-mono bg-muted rounded px-1">↵</kbd> open</span>
            <span className="flex items-center gap-1"><kbd className="font-mono bg-muted rounded px-1">⌘K</kbd> toggle</span>
          </div>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
