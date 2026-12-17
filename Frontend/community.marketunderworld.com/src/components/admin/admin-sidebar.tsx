"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useEffect, useMemo, useState } from "react"
import { ChevronDown, Shield } from "lucide-react"
import { useAdminAccess, requirementFor } from "@/components/admin/admin-access"
import { ADMIN_NAV, navEntry } from "@/components/admin/admin-nav"
import { cn } from "@/lib/utils"

/** The same dark side menu as admin.baalvion.com. `collapsed` leaves only the icons. */
export const AdminSidebar = ({ collapsed = false }: { collapsed?: boolean }) => {
  const pathname = usePathname()
  const { can } = useAdminAccess()
  const entry = navEntry(pathname)
  const active = entry?.path
  // Groups the person has opened or closed by hand. The group of the page being viewed always shows, so the menu never hides where you are.
  const [chosen, setChosen] = useState<Record<string, boolean>>({})
  useEffect(() => {
    try { setChosen(JSON.parse(localStorage.getItem("hr_admin_menu_groups") || "{}")) } catch { /* private mode: all groups start closed */ }
  }, [])
  const toggle = (group: string, open: boolean) => setChosen((c) => {
    const next = { ...c, [group]: !open }
    try { localStorage.setItem("hr_admin_menu_groups", JSON.stringify(next)) } catch { /* private mode */ }
    return next
  })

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
        {visible.map((g) => {
          const here = entry?.group === g.group
          const open = collapsed || here || (chosen[g.group] ?? g.group === "Overview")
          return (
          <div key={g.group}>
            {!collapsed && (
              <button type="button" onClick={() => toggle(g.group, open)} aria-expanded={open} disabled={here}
                className="hr-group mb-1 flex w-full items-center justify-between rounded-md px-3 py-3 lg:py-1.5 text-left text-xs font-semibold uppercase tracking-wider">
                <span>{g.group}</span>
                <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", !open && "-rotate-90")} aria-hidden />
              </button>
            )}
            <div className={cn("space-y-0.5", !open && "hidden")}>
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
          )
        })}
      </nav>
    </div>
  )
}
