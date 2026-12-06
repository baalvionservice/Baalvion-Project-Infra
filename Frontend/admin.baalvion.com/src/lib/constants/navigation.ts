import type { UserRole } from '@/lib/types/auth.types';

export interface NavGroup {
  label: string;
  items: NavItem[];
}

export interface NavItem {
  title: string;
  href: string;
  iconName: string;
  badge?: string;
  roles?: UserRole[];
  children?: NavItem[];
  /**
   * When true (or when href is an absolute URL), the item opens its own
   * standalone app in a new tab instead of an in-console route. Used for
   * verticals that run as their own deployments (jobs, ctm, …) and aren't
   * reachable as panels from the consolidated console.
   */
  external?: boolean;
}

export const NAVIGATION: NavGroup[] = [
  {
    label: 'Overview',
    items: [
      { title: 'Dashboard',  href: '/dashboard',  iconName: 'LayoutDashboard' },
      { title: 'Analytics',  href: '/analytics',  iconName: 'BarChart3' },
    ],
  },
  {
    label: 'Platform Management',
    items: [
      {
        title: 'Platform Management',
        href: '/platform-management',
        iconName: 'Network',
        roles: ['super_admin', 'owner', 'admin'],
      },
      {
        title: 'Baalvion Research',
        href: '/research',
        iconName: 'GraduationCap',
        roles: ['super_admin'],
      },
      {
        title: 'Revenue & Payments',
        href: '/revenue',
        iconName: 'DollarSign',
        roles: ['super_admin', 'owner', 'admin'],
      },
    ],
  },
  {
    label: 'Identity',
    items: [
      {
        title: 'Identity Center',
        href: '/identity',
        iconName: 'UserCheck',
        roles: ['super_admin', 'admin'],
        children: [
          { title: 'Overview',       href: '/identity',              iconName: 'LayoutDashboard' },
          { title: 'Risk Events',    href: '/identity?tab=risk',     iconName: 'AlertTriangle'   },
          { title: 'RBAC Roles',     href: '/identity?tab=roles',    iconName: 'Shield'          },
          { title: 'Signing Keys',   href: '/identity?tab=keys',     iconName: 'Key'             },
          { title: 'API Keys',       href: '/identity?tab=apikeys',  iconName: 'Fingerprint'     },
        ],
      },
      {
        title: 'Users',
        href: '/users',
        iconName: 'Users',
        roles: ['super_admin', 'owner', 'admin', 'manager'],
      },
      {
        title: 'Organizations',
        href: '/organizations',
        iconName: 'Building2',
        roles: ['super_admin', 'owner', 'admin'],
      },
      {
        title: 'Sessions',
        href: '/sessions',
        iconName: 'Monitor',
        roles: ['super_admin', 'admin'],
      },
      {
        title: 'OAuth Clients',
        href: '/oauth',
        iconName: 'KeyRound',
        roles: ['super_admin', 'admin', 'owner'],
      },
    ],
  },
  {
    label: 'Security',
    items: [
      {
        title: 'Security SOC',
        href: '/security',
        iconName: 'ShieldAlert',
        badge: 'SOC',
        roles: ['super_admin', 'admin'],
        children: [
          { title: 'High-Risk Sessions', href: '/security',                   iconName: 'ShieldAlert' },
          { title: 'Security Events',    href: '/security?tab=events',        iconName: 'AlertTriangle' },
          { title: 'Risk Engine',        href: '/security?tab=risk',          iconName: 'Activity'    },
          { title: 'Blocked IPs',        href: '/security?tab=blocked',       iconName: 'XCircle'     },
          { title: 'Compliance',         href: '/security?tab=compliance',    iconName: 'FileText'    },
        ],
      },
      {
        title: 'Audit Logs',
        href: '/audit-logs',
        iconName: 'ScrollText',
        roles: ['super_admin', 'owner', 'admin'],
      },
      {
        title: 'Site Visitors',
        href: '/visitors',
        iconName: 'Eye',
        roles: ['super_admin', 'owner', 'admin'],
      },
      {
        title: 'Sign-in Activity',
        href: '/login-activity',
        iconName: 'LogIn',
        roles: ['super_admin', 'owner', 'admin'],
      },
      {
        title: 'Audit Center',
        href: '/audit-center',
        iconName: 'ShieldCheck',
        roles: ['super_admin', 'owner', 'admin'],
        children: [
          { title: 'All Events',      href: '/audit-center',               iconName: 'ScrollText'    },
          { title: 'RBAC Activity',   href: '/audit-center?tab=rbac',      iconName: 'UsersRound'    },
          { title: 'Payment Events',  href: '/audit-center?tab=payments',  iconName: 'CreditCard'    },
          { title: 'Security Events', href: '/audit-center?tab=security',  iconName: 'AlertTriangle' },
        ],
      },
    ],
  },
  {
    label: 'Content',
    items: [
      {
        title: 'CMS',
        href: '/cms',
        iconName: 'Globe',
        children: [
          { title: 'Overview',    href: '/cms',            iconName: 'LayoutDashboard' },
          { title: 'Websites',    href: '/cms/websites',   iconName: 'Globe'           },
          { title: 'Access requests', href: '/cms/access-requests', iconName: 'KeyRound'   },
          { title: 'Keys & APIs',  href: '/cms/keys',       iconName: 'ShieldCheck'     },
          { title: 'Workflows',   href: '/cms/workflows',  iconName: 'GitBranch'       },
          { title: 'Pages',       href: '/cms/pages',      iconName: 'File'            },
          { title: 'Posts',       href: '/cms/posts',      iconName: 'BookOpen'        },
          { title: 'Categories',  href: '/cms/categories', iconName: 'FolderOpen'      },
          { title: 'Tags',        href: '/cms/tags',       iconName: 'Tag'             },
        ],
      },
      { title: 'Media', href: '/media', iconName: 'Image' },
    ],
  },
  {
    label: 'Commerce',
    items: [
      {
        title: 'Team Management',
        href: '/rbac',
        iconName: 'UsersRound',
        roles: ['super_admin'],
        children: [
          { title: 'Countries & Stores', href: '/rbac', iconName: 'Globe2' },
        ],
      },
      {
        title: 'Commerce',
        href: '/commerce',
        iconName: 'ShoppingBag',
        children: [
          { title: 'Overview',    href: '/commerce',             iconName: 'LayoutDashboard' },
          { title: 'Products',    href: '/commerce/products',    iconName: 'Package'         },
          { title: 'Categories',  href: '/commerce/categories',  iconName: 'FolderOpen'      },
          { title: 'Orders',      href: '/commerce/orders',      iconName: 'ShoppingCart'    },
          { title: 'Customers',   href: '/commerce/customers',   iconName: 'Users'           },
          { title: 'Inventory',   href: '/commerce/inventory',   iconName: 'Warehouse'       },
          { title: 'Warehouses',  href: '/commerce/warehouses',  iconName: 'Building'        },
          { title: 'Discounts',   href: '/commerce/discounts',   iconName: 'Tag'             },
          { title: 'Shipping',    href: '/commerce/shipping',    iconName: 'Truck'           },
          { title: 'Returns',     href: '/commerce/returns',     iconName: 'RotateCcw'       },
          { title: 'Analytics',   href: '/commerce/analytics',   iconName: 'BarChart3'       },
          { title: 'Revenue',     href: '/commerce/revenue',     iconName: 'DollarSign', roles: ['super_admin', 'owner', 'admin'] },
          { title: 'Markets',     href: '/commerce/markets',     iconName: 'Globe2'          },
          { title: 'Reviews',     href: '/commerce/reviews',     iconName: 'Star'            },
          { title: 'Settings',    href: '/commerce/settings',    iconName: 'Settings'        },
          { title: 'Hand over work', href: '/commerce/team',    iconName: 'UserCog'         },
        ],
      },
    ],
  },
  {
    label: 'CRM & Marketing',
    items: [
      {
        title: 'CRM & Marketing',
        href: '/crm',
        iconName: 'Heart',
        roles: ['super_admin', 'owner', 'admin', 'manager'],
        children: [
          { title: 'Overview',     href: '/crm',              iconName: 'LayoutDashboard' },
          { title: 'VIP Clients',  href: '/crm/vip-clients',  iconName: 'Crown'           },
          { title: 'Segments',     href: '/crm/segments',     iconName: 'Layers'          },
          { title: 'Campaigns',    href: '/crm/campaigns',    iconName: 'Megaphone'       },
          { title: 'Vendors',      href: '/crm/vendors',      iconName: 'Store'           },
          { title: 'Affiliates',   href: '/crm/affiliates',   iconName: 'Share2'          },
          { title: 'Appointments', href: '/crm/appointments', iconName: 'CalendarClock'   },
          { title: 'Support Tickets', href: '/crm/support-tickets', iconName: 'LifeBuoy'   },
          { title: 'Inquiries',    href: '/crm/inquiries',    iconName: 'MessageCircle'   },
        ],
      },
    ],
  },
  {
    label: 'Talent',
    items: [
      // Jobs runs as its own deployment (jobs.baalvion.com) with its own admin —
      // not a panel on the consolidated console. Open it directly.
      { title: 'Jobs', href: 'https://jobs.baalvion.com', iconName: 'Briefcase', external: true },
    ],
  },
  {
    label: 'Investor Relations',
    items: [
      {
        title: 'Investor Relations',
        href: '/ir',
        iconName: 'TrendingUp',
        roles: ['super_admin', 'owner', 'admin'],
        children: [
          { title: 'Overview',          href: '/ir',                            iconName: 'LayoutDashboard' },
          { title: 'Investor Applications', href: '/ir/applications',           iconName: 'UserCheck'       },
          { title: 'Financial Reports', href: '/ir/financials',                 iconName: 'FileBarChart'    },
          { title: 'Earnings',          href: '/ir/earnings',                   iconName: 'Mic'             },
          { title: 'Events & Calendar', href: '/ir/events',                     iconName: 'CalendarDays'    },
          { title: 'Regulatory Filings',href: '/ir/filings',                    iconName: 'FileCheck'       },
          { title: 'Documents',         href: '/ir/documents',                  iconName: 'FolderArchive'   },
          { title: 'Shareholders',      href: '/ir/shareholders',               iconName: 'Users2'          },
          { title: 'Performance',       href: '/ir/performance',                iconName: 'LineChart'       },
          { title: 'Stock & Market',    href: '/ir/market',                     iconName: 'CandlestickChart'},
          { title: 'Analytics',         href: '/ir/analytics',                  iconName: 'BarChart3'       },
          { title: 'Newsroom',          href: '/cms/websites/ir.baalvion.com',  iconName: 'Newspaper'       },
          { title: 'SEO',               href: '/cms/websites/ir.baalvion.com/seo',     iconName: 'Search'   },
          { title: 'Team & Access',     href: '/cms/websites/ir.baalvion.com/members', iconName: 'UsersRound' },
        ],
      },
    ],
  },
  {
    label: 'Marketplace',
    items: [
      {
        title: 'Baalvion Invest',
        href: '/marketplace/companies',
        iconName: 'Handshake',
        roles: ['super_admin', 'owner', 'admin', 'compliance'],
        children: [
          { title: 'Companies',     href: '/marketplace/companies',     iconName: 'Building2'    },
          { title: 'Investors',     href: '/marketplace/investors',     iconName: 'Users2'       },
          { title: 'Opportunities', href: '/marketplace/opportunities', iconName: 'Megaphone'    },
          { title: 'Deals',         href: '/marketplace/deals',         iconName: 'Handshake'    },
        ],
      },
    ],
  },
  {
    label: 'Ecosystem',
    items: [
      {
        title: 'Law Elite', href: '/law', iconName: 'Scale',
        children: [
          { title: 'Overview', href: '/law',        iconName: 'Scale' },
          { title: 'People',   href: '/law/people', iconName: 'Users' },
          { title: 'Cases',    href: '/law/cases',  iconName: 'Gavel' },
          { title: 'Courts',   href: '/law/courts', iconName: 'Landmark' },
          { title: 'Entertainment', href: '/law/entertainment', iconName: 'Clapperboard' },
          { title: 'Sports teams', href: '/law/sports-teams', iconName: 'Shield' },
          { title: 'Competitions', href: '/law/sports-competitions', iconName: 'Trophy' },
          { title: 'Topics', href: '/law/topics', iconName: 'Tag' },
          { title: 'Videos', href: '/law/videos', iconName: 'Clapperboard' },
          { title: 'Podcasts', href: '/law/podcasts', iconName: 'Mic' },
          { title: 'Show people', href: '/law/show-people', iconName: 'Users' },
          { title: 'Homepage', href: '/law/home-widgets', iconName: 'Image' },
          { title: 'Images',   href: '/law/images', iconName: 'Image' },
        ],
      },
      // ControlTheMarket runs as its own deployment (controlthemarket.com) with its
      // own admin — open it directly rather than a (non-routable) console panel.
      { title: 'ControlTheMarket',  href: 'https://controlthemarket.com', iconName: 'Trophy', external: true },
      // GTI (Global Trade Infrastructure) has its own full oversight/governance admin
      // panels inside its own Next.js app (Firebase App Hosting, not this box) — open
      // directly, same pattern as ControlTheMarket/Jobs. `trade.baalvion.com` is the
      // product's intended production domain but is NOT yet wired at the edge (see
      // docs/architecture/PLATFORM-ARCHITECTURE-REFERENCE.md risk R-C3) — override with
      // NEXT_PUBLIC_GTI_ADMIN_URL once ops points a real reachable URL (Firebase default
      // domain or the custom domain once bound) at it.
      { title: 'GTI (Global Trade)', href: process.env.NEXT_PUBLIC_GTI_ADMIN_URL || 'https://trade.baalvion.com', iconName: 'Globe2', external: true },
      {
        title: 'Imperialpedia',
        href: '/imperialpedia',
        iconName: 'BookOpen',
        children: [
          { title: 'Overview',  href: '/imperialpedia',          iconName: 'LayoutDashboard' },
          { title: 'Glossary',  href: '/imperialpedia/glossary', iconName: 'FileText'        },
          { title: 'Entities',  href: '/imperialpedia/entities', iconName: 'Building2'        },
          { title: 'Site Content', href: '/imperialpedia/site-content', iconName: 'FileEdit'  },
          { title: 'Analytics', href: '/cms/websites/imperialpedia/analytics', iconName: 'BarChart3' },
        ],
      },
      {
        title: 'News Intelligence',
        href: '/news-intelligence',
        iconName: 'Radar',
        children: [
          { title: 'Overview', href: '/news-intelligence',          iconName: 'LayoutDashboard' },
          { title: 'Sources',  href: '/news-intelligence/sources',  iconName: 'Rss'              },
          { title: 'Articles', href: '/news-intelligence/articles', iconName: 'Newspaper'        },
          { title: 'Trending', href: '/news-intelligence/trending', iconName: 'TrendingUp'       },
          { title: 'AI',       href: '/news-intelligence/ai',       iconName: 'Sparkles'         },
          { title: 'Images',   href: '/news-intelligence/images',   iconName: 'Image'            },
          { title: 'SEO',      href: '/news-intelligence/seo',      iconName: 'Search'           },
        ],
      },
    ],
  },
  {
    label: 'Operations',
    items: [
      {
        title: 'Payments',
        href: '/payments',
        iconName: 'CreditCard',
        roles: ['super_admin', 'owner', 'admin'],
        children: [
          { title: 'Transactions',  href: '/payments',               iconName: 'ArrowLeftRight' },
          { title: 'All properties', href: '/payments/records',      iconName: 'Globe'          },
          { title: 'Identity reviews', href: '/payments/parties',   iconName: 'Users'          },
          { title: 'Subscriptions', href: '/payments/subscriptions', iconName: 'RefreshCw'      },
          { title: 'Invoices',      href: '/payments/invoices',      iconName: 'Receipt'        },
          { title: 'Webhooks',      href: '/payments/webhooks',      iconName: 'Webhook'        },
        ],
      },
      {
        title: 'Billing',
        href: '/billing',
        iconName: 'Wallet',
        roles: ['super_admin', 'owner', 'admin'],
      },
      {
        title: 'Notifications',
        href: '/notifications',
        iconName: 'Bell',
        children: [
          { title: 'Overview',   href: '/notifications',           iconName: 'Bell'     },
          { title: 'Logs',       href: '/notifications/logs',      iconName: 'ScrollText' },
          { title: 'Templates',  href: '/notifications/templates', iconName: 'FileText'  },
        ],
      },
      {
        title: 'Support',
        href: '/support',
        iconName: 'Headphones',
        // No role filter: dedicated support staff hold no console role. The desk itself decides.
        children: [
          { title: 'Tickets',  href: '/support',              iconName: 'MessageSquare' },
          { title: 'Reports',  href: '/support?tab=reports',  iconName: 'BarChart3'    },
          { title: 'Team',     href: '/support?tab=team',     iconName: 'Users'        },
          { title: 'Macros',   href: '/support?tab=macros',   iconName: 'Tag'           },
        ],
      },
    ],
  },
  {
    label: 'AI & Data',
    items: [
      // Baalvion AI (ai.baalvion.com) — a product, not the console's own AI tooling below. The
      // summary lives here; operations run in its own admin (docs/adr/0007).
      { title: 'Baalvion AI', href: '/baalvion-ai', iconName: 'Sparkles' },
      {
        title: 'AI Operations',
        href: '/ai',
        iconName: 'Bot',
        badge: 'Beta',
        roles: ['super_admin', 'admin'],
        children: [
          { title: 'Models',   href: '/ai',                  iconName: 'Cpu'      },
          { title: 'Agents',   href: '/ai?tab=agents',       iconName: 'Bot'      },
          { title: 'Prompts',  href: '/ai?tab=prompts',      iconName: 'Code2'    },
          { title: 'Queue',    href: '/ai?tab=queue',        iconName: 'Zap'      },
          { title: 'Vectors',  href: '/ai?tab=vectors',      iconName: 'Database' },
          { title: 'Cost',     href: '/ai?tab=cost',         iconName: 'DollarSign' },
        ],
      },
    ],
  },
  {
    label: 'People',
    items: [
      {
        title: 'Staff',
        href: '/staff',
        iconName: 'Users2',
        roles: ['super_admin', 'owner', 'admin'],
        children: [
          { title: 'Employees',    href: '/staff',                    iconName: 'Users'    },
          { title: 'Departments',  href: '/staff?tab=departments',    iconName: 'Building2' },
          { title: 'Invitations',  href: '/staff?tab=invitations',   iconName: 'Mail'     },
        ],
      },
    ],
  },
  {
    label: 'Developers',
    items: [
      {
        title: 'Developer Platform',
        href: '/developers',
        iconName: 'Code2',
        roles: ['super_admin', 'admin', 'developer'],
        children: [
          { title: 'API Analytics', href: '/developers',                   iconName: 'BarChart3'  },
          { title: 'Webhooks',      href: '/developers?tab=webhooks',      iconName: 'Webhook'    },
          { title: 'Changelog',     href: '/developers?tab=changelog',     iconName: 'BookOpen'   },
          { title: 'SDKs',          href: '/developers?tab=sdks',          iconName: 'Package'    },
          { title: 'Sandbox',       href: '/developers?tab=sandbox',       iconName: 'Terminal'   },
        ],
      },
    ],
  },
  {
    label: 'System',
    items: [
      // Site-first view: what is broken, on which property. The Infrastructure page below is
      // the service-first view of the same estate — useful once you know where to look.
      {
        title: 'Mission Control',
        href: '/status',
        iconName: 'Activity',
        roles: ['super_admin', 'admin'],
      },
      {
        title: 'Infrastructure',
        href: '/infrastructure',
        iconName: 'Server',
        roles: ['super_admin'],
        children: [
          { title: 'Services',       href: '/infrastructure',                      iconName: 'Server'    },
          { title: 'Kubernetes',     href: '/infrastructure?tab=k8s',              iconName: 'Container' },
          { title: 'System Metrics', href: '/infrastructure?tab=metrics',          iconName: 'Cpu'       },
          { title: 'Queues',         href: '/infrastructure?tab=queues',           iconName: 'Zap'       },
          { title: 'Observability',  href: '/infrastructure?tab=observability',    iconName: 'Activity'  },
        ],
      },
      {
        title: 'Operations',
        href: '/operations',
        iconName: 'Gauge',
        roles: ['super_admin', 'owner', 'admin'],
        children: [
          { title: 'Service Health',  href: '/operations',                    iconName: 'Activity' },
          { title: 'Queues',          href: '/operations?tab=queues',         iconName: 'Zap'      },
          { title: 'Reconciliation',  href: '/operations?tab=reconciliation', iconName: 'Scale'    },
        ],
      },
      {
        title: 'Feature Flags',
        href: '/feature-flags',
        iconName: 'ToggleLeft',
        roles: ['super_admin', 'owner'],
      },
      {
        title: 'Pending Features',
        href: '/pending-features',
        iconName: 'ListTodo',
        roles: ['super_admin', 'owner', 'admin'],
      },
      {
        title: 'Settings',
        href: '/settings',
        iconName: 'Settings',
        roles: ['super_admin', 'owner', 'admin'],
      },
    ],
  },
];
