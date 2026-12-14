import { permanentRedirect } from "next/navigation"

// The access code step was removed. Old links and bookmarks go straight to where they were heading.
export default async function AccessCodePage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next = "" } = await searchParams
  permanentRedirect(next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/access-code") ? next : "/auth/signin")
}
