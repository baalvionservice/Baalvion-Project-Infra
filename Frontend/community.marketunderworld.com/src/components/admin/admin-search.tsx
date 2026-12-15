"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { Search } from "lucide-react"
import { useAdminAccess, requirementFor } from "@/components/admin/admin-access"
import { ADMIN_NAV } from "@/components/admin/admin-nav"
import { cn } from "@/lib/utils"

/** Jump to any admin page by name. Opened from the top bar or with Ctrl/⌘ + K. */
export function AdminSearch({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter()
  const { can } = useAdminAccess()
  const [query, setQuery] = useState("")
  const [at, setAt] = useState(0)
  const input = useRef<HTMLInputElement>(null)

  const found = useMemo(() => {
    const q = query.trim().toLowerCase()
    return ADMIN_NAV.flatMap((g) => g.items.map((i) => ({ ...i, group: g.group })))
      .filter((i) => can(requirementFor(i.path)) && (!q || `${i.name} ${i.group}`.toLowerCase().includes(q)))
  }, [can, query])

  useEffect(() => {
    if (!open) return
    setQuery(""); setAt(0)
    input.current?.focus()
  }, [open])

  if (!open) return null

  const go = (path: string) => { onClose(); router.push(path) }
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") onClose()
    if (e.key === "ArrowDown") { e.preventDefault(); setAt((n) => Math.min(n + 1, found.length - 1)) }
    if (e.key === "ArrowUp") { e.preventDefault(); setAt((n) => Math.max(n - 1, 0)) }
    if (e.key === "Enter" && found[at]) go(found[at].path)
  }

  return (
    <div className="fixed inset-0 z-[1300] flex items-start justify-center bg-black/50 p-4 pt-[12vh]" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Search admin pages" onClick={(e) => e.stopPropagation()} onKeyDown={onKey}
        className="hr-pop w-full max-w-lg overflow-hidden rounded-lg border shadow-2xl">
        <div className="flex items-center gap-2 border-b px-3">
          <Search className="h-4 w-4 opacity-50" />
          <input ref={input} value={query} onChange={(e) => { setQuery(e.target.value); setAt(0) }} placeholder="Search pages…" aria-label="Search pages"
            className="hr-bare h-11 w-full bg-transparent text-sm outline-none" />
        </div>
        <ul className="max-h-[50vh] overflow-y-auto p-1">
          {found.length === 0 && <li className="p-4 text-center text-sm opacity-60">No page matches.</li>}
          {found.map((i, n) => (
            <li key={i.path}>
              <button type="button" onClick={() => go(i.path)} onMouseEnter={() => setAt(n)}
                className={cn("flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm", n === at && "hr-on")}>
                <i.icon className="h-4 w-4 shrink-0 opacity-60" />
                <span className="flex-1">{i.name}</span>
                <span className="text-xs opacity-50">{i.group}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
