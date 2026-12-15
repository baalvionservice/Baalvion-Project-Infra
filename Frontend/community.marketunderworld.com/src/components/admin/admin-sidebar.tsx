"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useMemo } from "react"
import { Shield } from "lucide-react"
import { useAdminAccess, requirementFor } from "@/components/admin/admin-access"
import { ADMIN_NAV, navEntry } from "@/components/admin/admin-nav"
import { cn } from "@/lib/utils"

/** The same dark side menu as admin.baalvion.com. `collapsed` leaves only the icons. */
export const AdminSidebar = ({ collapsed = false }: { collapsed?: boolean }) => {
  const pathname = usePathname()
  const { can } = useAdminAccess()
  const active = navEntry(pathname)?.path

  const visible = useMemo(
    () => ADMIN_NAV.map((g) => ({ ...g, items: g.items.filter((i) => can(requirementFor(i.path))) })).filter((g) => g.items.length > 0),
    [can],
  )

  return (
    <div className="hr-sidebar flex h-full w-full flex-col">
      <Link href="/admin" className={cn("hr-brand flex h-14 shrink-0 items-center px-4", collapsed ? "justify-center" : "gap-2")}>
        <span className="hr-mark flex h-7 w-7 shrink-0 items-center justify-center rounded-md"><Shield className="h-4 w-4" /></span>
        {!collapsed && <span className="font-bold">Hell Road</span>}
      </Link>
      <nav aria-label="Admin menu" className="no-scrollbar flex-1 space-y-6 overflow-y-auto px-2 py-4">
        {visible.map((g) => (
          <div key={g.group}>
            {!collapsed && <p className="hr-group mb-2 px-3 text-xs font-semibold uppercase tracking-wider">{g.group}</p>}
            <div className="space-y-0.5">
              {g.items.map((item) => (
                <Link key={item.path} href={item.path} title={collapsed ? item.name : undefined} aria-label={collapsed ? item.name : undefined}
                  aria-current={active === item.path ? "page" : undefined}
                  className={cn("hr-link flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors", collapsed && "justify-center px-2")}>
                  <item.icon className="h-4 w-4 shrink-0" />
                  {!collapsed && <span className="flex-1">{item.name}</span>}
                </Link>
              ))}
            </div>
          </div>
        ))}
      </nav>
    </div>
  )
}
