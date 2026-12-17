// Which kinds of seller are taking new applications. Staff switch them in /admin/seller-types.
import { memo } from "../server-cache"

export type SellerType = "channels" | "products" | "tickets" | "classes"
export const SELLER_TYPES: SellerType[] = ["channels", "products", "tickets", "classes"]
export interface SellerTypeStatus { open: boolean; note: string }
export type SellerTypeStatuses = Record<SellerType, SellerTypeStatus>
export interface SellerTypeRow { type: SellerType; label: string; enabled: boolean; note: string; updatedAt: string | null; updatedBy: string | null }

const ALL_OPEN: SellerTypeStatuses = { channels: { open: true, note: "" }, products: { open: true, note: "" }, tickets: { open: true, note: "" }, classes: { open: true, note: "" } }
const DIRECT_BASE = process.env.COMMUNITY_UPSTREAM_URL || "https://api.baalvion.com/api/v1/community"

// If the answer cannot be read, everything shows as open: the server still refuses a closed type when someone applies.
const clean = (data: unknown): SellerTypeStatuses => {
  const out = { ...ALL_OPEN }
  for (const t of SELLER_TYPES) {
    const s = (data as Record<string, Partial<SellerTypeStatus>> | null)?.[t]
    if (s && typeof s.open === "boolean") out[t] = { open: s.open, note: typeof s.note === "string" ? s.note : "" }
  }
  return out
}

/** From the browser, through the site's own bridge. */
export async function getSellerTypes(): Promise<SellerTypeStatuses> {
  try {
    const res = await fetch("/api/community-proxy/sell/types", { credentials: "include", cache: "no-store" })
    if (!res.ok) return ALL_OPEN
    return clean((await res.json())?.data)
  } catch { return ALL_OPEN }
}

/** From a server page. Kept for a few seconds so the sell page stays fast. */
export async function getSellerTypesOnServer(): Promise<SellerTypeStatuses> {
  try {
    return await memo("seller-types", 10_000, async () => {
      const res = await fetch(`${DIRECT_BASE}/sell/types`, { cache: "no-store" })
      if (!res.ok) return ALL_OPEN
      return clean((await res.json().catch(() => null))?.data)
    })
  } catch { return ALL_OPEN }
}

const BASE = "/api/community-proxy"
async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${BASE}${path}`, { ...init, headers: { "content-type": "application/json", ...(init.headers || {}) }, credentials: "include", cache: "no-store" })
  const body = await res.json().catch(() => ({}))
  if (!res.ok || body.success === false) throw Object.assign(new Error(body.error?.message || `Request failed (${res.status})`), { status: res.status })
  return body.data as T
}
export const sellerTypesAdmin = {
  list: () => call<{ items: SellerTypeRow[] }>("/admin/seller-types").then((r) => r.items),
  set: (type: SellerType, d: { enabled: boolean; note?: string }) => call<SellerTypeRow>(`/admin/seller-types/${type}`, { method: "PUT", body: JSON.stringify(d) }),
}
