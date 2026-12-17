import Link from "next/link";
import type { TalentRole } from "@/data/talent-roles";
import { roleUrl } from "@/lib/talent-guides";

export function JsonLdScript({ data }: { data: unknown }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }} />;
}

export function RoleLinkList({ roles }: { roles: TalentRole[] }) {
  return (
    <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-1">
      {roles.map((r) => (
        <li key={r.id}>
          <Link href={roleUrl(r)} className="inline-flex items-center min-h-11 text-[15px] text-gray-800 hover:text-red-700 hover:underline underline-offset-2">
            {r.title}
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function BulletList({ items }: { items: string[] }) {
  return (
    <ul className="space-y-2.5">
      {items.map((t) => (
        <li key={t} className="flex gap-3 text-[15px] leading-relaxed text-gray-700">
          <span aria-hidden className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-red-600" />
          <span>{t}</span>
        </li>
      ))}
    </ul>
  );
}

export function ApplyCta({ heading = "Ready to apply?" }: { heading?: string }) {
  return (
    <aside className="rounded-2xl border border-gray-200 bg-white p-6 sm:p-8" aria-label={heading}>
      <h2 className="text-xl font-bold">{heading}</h2>
      <p className="mt-2 text-gray-600 leading-relaxed max-w-2xl">
        Applying is free with a free account. See the casting calls that are open today, or create a talent profile so your details are ready when you apply.
      </p>
      <div className="mt-5 flex flex-wrap gap-3">
        <Link href="/locals" className="inline-flex min-h-11 items-center rounded-lg bg-red-600 hover:bg-red-700 px-5 text-sm font-semibold text-white">See live casting calls</Link>
        <Link href="/nightlife/candidate" className="inline-flex min-h-11 items-center rounded-lg border border-gray-300 hover:border-black bg-white px-5 text-sm font-semibold">Create a talent profile</Link>
      </div>
    </aside>
  );
}
