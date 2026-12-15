import {
  LayoutDashboard,
  Globe,
  PlusCircle,
  ClipboardCheck,
  FileCheck,
  ShieldCheck,
  ShoppingBag,
  FolderTree,
  MessageSquare,
  Wallet,
  Megaphone,
  ClipboardList,
  RotateCcw,
  ShoppingCart,
  Tag,
  CreditCard,
  Bitcoin,
  Percent,
  Users,
  Fingerprint,
  Scale,
  AlertOctagon,
  Award,
  MapPin,
  Star,
  Crown,
  LifeBuoy,
  GraduationCap,
  Video,
  Radio,
  ScrollText,
  Lock,
  Database,
  Ticket,
  ToggleRight,
} from "lucide-react"

/** Every admin page, grouped as in the menu. The menu, the search and the breadcrumb all read this. */
export const ADMIN_NAV = [
  {
    group: "Overview",
    items: [
      { name: "Dashboard", path: "/admin", icon: LayoutDashboard },
      { name: "Regional Analytics", path: "/admin/analytics", icon: Globe },
    ]
  },
  {
    group: "Sellers & listings",
    items: [
      { name: "Add a Listing", path: "/seller/listings/new", icon: PlusCircle },
      { name: "Seller Types", path: "/admin/seller-types", icon: ToggleRight },
      { name: "Seller Applications", path: "/admin/seller-applications", icon: ClipboardCheck },
      { name: "Listing Moderation", path: "/admin/moderation", icon: FileCheck },
      { name: "Seller Marketplace", path: "/admin/sellers", icon: ShieldCheck },
      { name: "Listing Oversight", path: "/admin/marketplace", icon: ShoppingBag },
      { name: "Categories", path: "/admin/categories", icon: FolderTree },
      { name: "Seller Chat", path: "/admin/seller-chat", icon: MessageSquare },
      { name: "Seller Payments", path: "/admin/seller-payments", icon: Wallet },
      { name: "Seller Notice", path: "/admin/seller-notice", icon: Megaphone },
    ]
  },
  {
    group: "Orders & money",
    items: [
      { name: "Order Management", path: "/admin/orders", icon: ClipboardList },
      { name: "Returns", path: "/admin/returns", icon: RotateCcw },
      { name: "Live Carts", path: "/admin/carts", icon: ShoppingCart },
      { name: "Discount Codes", path: "/admin/discounts", icon: Tag },
      { name: "Payment Settings", path: "/admin/payment-settings", icon: CreditCard },
      { name: "Payment Addresses", path: "/admin/payment-addresses", icon: Bitcoin },
      { name: "Wallet Receipts", path: "/admin/points", icon: Wallet },
      { name: "Intermediary Oversight", path: "/escrow/admin-dashboard", icon: ShieldCheck },
      { name: "Commission Tiers", path: "/admin/marketplace/commissions", icon: Percent },
    ]
  },
  {
    group: "People & verification",
    items: [
      { name: "People (buyers, sellers, staff)", path: "/admin/users", icon: Users },
      { name: "Identity KYC", path: "/admin/kyc", icon: Fingerprint },
      { name: "Channel Marketplace", path: "/admin/channel-market", icon: ShieldCheck },
      { name: "Department Requests", path: "/admin/access-requests", icon: MessageSquare },
      { name: "Dating Profiles", path: "/admin/dating", icon: MessageSquare },
      { name: "Investment Listings", path: "/admin/investments", icon: Tag },
      { name: "Staff & Access", path: "/admin/staff", icon: ShieldCheck },
    ]
  },
  {
    group: "Community",
    items: [
      { name: "Thread Queue", path: "/admin/forum/queue", icon: Scale },
      { name: "Warn & Strike System", path: "/admin/forum/strikes", icon: AlertOctagon },
      { name: "Rank & Badges", path: "/admin/forum/badges", icon: Award },
      { name: "Manage Listings", path: "/admin/locals", icon: MapPin },
      { name: "Applications Inbox", path: "/admin/locals/applications", icon: MessageSquare },
      { name: "Post Casting Call", path: "/admin/locals/new", icon: Megaphone },
      { name: "Page Content and SEO", path: "/admin/content", icon: Tag },
    ]
  },
  {
    group: "Nightlife",
    items: [
      { name: "Clubs Directory", path: "/admin/clubs", icon: MapPin },
      { name: "Events Calendar", path: "/admin/clubs/events", icon: MapPin },
      { name: "Sell Tickets", path: "/admin/tickets", icon: Ticket },
      { name: "Ticket Draws", path: "/admin/clubs/lottery", icon: Star },
      { name: "DJ Demands", path: "/admin/clubs/dj-demands", icon: Star },
      { name: "Guest List & VIP Requests", path: "/admin/clubs/bookings", icon: MessageSquare },
      { name: "Elite Hosted Parties", path: "/admin/clubs/elite-host", icon: Crown },
    ]
  },
  {
    group: "Support & learning",
    items: [
      { name: "Support Tickets", path: "/admin/support/tickets", icon: LifeBuoy },
      { name: "Teacher Approvals", path: "/admin/education/approvals", icon: GraduationCap },
      { name: "Sessions", path: "/admin/education/live", icon: Video },
      { name: "Tasks, Reports & Inbox", path: "/admin/bounty", icon: ShieldCheck },
    ]
  },
  {
    group: "System",
    items: [
      { name: "Global Announcements", path: "/admin/system/announcements", icon: Radio },
      { name: "Staff Audit Logs", path: "/admin/system/audit", icon: ScrollText },
      { name: "Security Node", path: "/admin/security", icon: Lock },
      { name: "System Logs", path: "/admin/forum/logs", icon: Database },
    ]
  }
];

/** The menu entry for a path: the exact page, else the closest page above it. */
export function navEntry(pathname: string) {
  let best: { group: string; name: string; path: string } | null = null
  for (const g of ADMIN_NAV) {
    for (const item of g.items) {
      const match = pathname === item.path || (item.path !== "/admin" && pathname.startsWith(item.path + "/"))
      if (match && (!best || item.path.length > best.path.length)) best = { group: g.group, name: item.name, path: item.path }
    }
  }
  return best
}
