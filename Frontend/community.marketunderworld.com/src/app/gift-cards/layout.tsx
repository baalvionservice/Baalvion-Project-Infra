import { PageContent } from "@/components/cms/page-content"
import type { Metadata } from "next"
import { pageMetadata } from "@/lib/cms"
export const generateMetadata = (): Promise<Metadata> => pageMetadata("gift-cards", { title: "Gift cards", description: "Store gift cards on Hell Road." })
import { WithNavbar } from "@/components/layout/with-navbar"

function InnerLayout({ children }: { children: React.ReactNode }) {
  return <WithNavbar>{children}</WithNavbar>
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return <InnerLayout>{children}<PageContent slug="gift-cards" tone="light" /></InnerLayout>
}
