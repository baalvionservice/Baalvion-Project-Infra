import type { Metadata } from "next"
import { AdminGate } from "@/components/admin/admin-access"
export const metadata: Metadata = { robots: { index: false, follow: false } }

// A staff screen outside /admin: the same gate keeps everyone else out.
export default function Layout({ children }: { children: React.ReactNode }) {
  return <AdminGate>{children}</AdminGate>
}
