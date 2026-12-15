"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { ChevronRight, LogOut, Monitor, Moon, PanelLeft, Search, Store, Sun } from "lucide-react"
import { useAuth } from "@/context/auth-context"
import { useAdminAccess } from "@/components/admin/admin-access"
import { AdminNotificationBell } from "@/components/admin/admin-notifications"
import { adminTrail } from "@/components/admin/admin-nav"

const TIER_LABEL = { super: "Super admin", admin: "Admin", moderator: "Moderator" } as const
export type AdminTheme = "light" | "dark" | "system"
const THEMES = [["light", "Light", Sun], ["dark", "Dark", Moon], ["system", "System", Monitor]] as const

/** A button with a small panel under it; closes on outside click or Escape. */
function Menu({ label, button, children }: { label: string; button: React.ReactNode; children: (close: () => void) => React.ReactNode }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const out = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false) }
    document.addEventListener("mousedown", out)
    document.addEventListener("keydown", esc)
    return () => { document.removeEventListener("mousedown", out); document.removeEventListener("keydown", esc) }
  }, [open])
  return (
    <div ref={ref} className="relative">
      <button type="button" aria-label={label} aria-expanded={open} onClick={() => setOpen((o) => !o)} className="hr-icon">{button}</button>
      {open && <div className="hr-pop absolute right-0 top-full z-[1200] mt-1 min-w-[11rem] rounded-md border p-1 shadow-lg">{children(() => setOpen(false))}</div>}
    </div>
  )
}

export const AdminTopBar = ({ onToggleMenu, onSearch, theme, onTheme }: {
  onToggleMenu: () => void; onSearch: () => void; theme: AdminTheme; onTheme: (t: AdminTheme) => void
}) => {
  const { user, logout } = useAuth()
  const { tier } = useAdminAccess()
  const trail = adminTrail(usePathname())
  const email = user?.email ?? ""

  return (
    <header className="hr-topbar flex h-14 shrink-0 items-center gap-2 border-b px-3 sm:px-4">
      <button type="button" onClick={onToggleMenu} aria-label="Toggle the menu" className="hr-icon"><PanelLeft className="h-4 w-4" /></button>
      <nav aria-label="Where you are" className="flex min-w-0 items-center gap-1.5 text-sm">
        <Link href="/admin" className="hidden opacity-60 hover:opacity-100 sm:inline-block py-3 -my-3">Admin</Link>
        {trail.group && (
          <>
            <ChevronRight className="hidden h-3.5 w-3.5 opacity-40 sm:inline" />
            <span className="hidden opacity-60 md:inline">{trail.group}</span>
          </>
        )}
        {trail.steps.map((step, i) => (
          <span key={i} className={`flex min-w-0 items-center gap-1.5 ${i < trail.steps.length - 1 ? "hidden md:flex" : ""}`}>
            <ChevronRight className="hidden h-3.5 w-3.5 opacity-40 sm:inline" />
            {step.href ? <Link href={step.href} className="truncate opacity-60 hover:opacity-100">{step.name}</Link> : <span className="truncate font-medium" aria-current="page">{step.name}</span>}
          </span>
        ))}
      </nav>

      <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-2">
        <button type="button" onClick={onSearch} className="hr-search hidden h-9 w-48 items-center gap-2 rounded-md border px-3 text-xs md:flex">
          <Search className="h-3.5 w-3.5" /> Search…
          <kbd className="ml-auto rounded px-1.5 py-0.5 font-mono text-xs">⌘K</kbd>
        </button>
        <span className="md:hidden"><button type="button" onClick={onSearch} aria-label="Search" className="hr-icon"><Search className="h-4 w-4" /></button></span>
        <Menu label="Choose light or dark" button={<><Sun className="h-4 w-4 hr-light-only" /><Moon className="h-4 w-4 hr-dark-only" /></>}>
          {(close) => THEMES.map(([id, name, Icon]) => (
            <button key={id} type="button" onClick={() => { onTheme(id); close() }} aria-pressed={theme === id}
              className={`hr-item ${theme === id ? "hr-on" : ""}`}><Icon className="h-4 w-4" /> {name}</button>
          ))}
        </Menu>
        <AdminNotificationBell />
        <span className="hidden sm:block"><Link href="/" aria-label="View site" title="View site" className="hr-icon"><Store className="h-4 w-4" /></Link></span>
        <Menu label="Your account" button={<span className="hr-avatar flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold">{(email[0] ?? "?").toUpperCase()}</span>}>
          {() => (
            <>
              <div className="border-b px-2 py-2 text-sm">
                <div className="max-w-[14rem] truncate font-medium">{email || "Signed in"}</div>
                <div className="text-xs opacity-60">{tier ? TIER_LABEL[tier] : "Staff"}</div>
              </div>
              <div className="sm:hidden"><Link href="/" className="hr-item"><Store className="h-4 w-4" /> View site</Link></div>
              <button type="button" onClick={async () => { await logout(); window.location.href = "/" }} className="hr-item"><LogOut className="h-4 w-4" /> Sign out</button>
            </>
          )}
        </Menu>
      </div>
    </header>
  )
}
