import Link from 'next/link'
import React from 'react'
import { CATEGORY_LIST, NICHES, SERVICES } from '@/lib/media/content'
import { COMPANY } from '@/lib/media/company'
import { LEGAL_PAGES } from '@/lib/media/legal'
import { solutionPath } from '@/lib/media/solutions'

type FooterLink = [name: string, href: string]

const columns: { title: string; links: FooterLink[] }[] = [
    {
        title: 'For creators',
        links: [
            ['Creator membership', '/membership'],
            ['Creator dashboard', '/studio'],
            ['All services', '/marketplace'],
            ['Channel management', '/solutions/channel-management'],
            ['Creator sign up', '/auth/signup/creator'],
        ],
    },
    {
        title: 'For brands',
        links: [
            ['Brands overview', '/brands'],
            ['Catalog owners', '/business'],
            ['Brand dashboard', '/brand-hub'],
            ['Influencer campaigns', '/marketplace/influencer-campaigns'],
            ['Services for brands', '/solutions/brand-partnerships'],
            ['Brand sign up', '/auth/signup/brand'],
        ],
    },
    {
        title: 'Company',
        links: [
            ['About', '/about'],
            ['How it works', '/how-it-works'],
            ['Standards', '/standards'],
            ['Guides', '/guides'],
            ['Blog', '/blog'],
            ['Support', '/help-desk'],
            ['Your data', '/my-data'],
            ['Contact', '/contact'],
        ],
    },
]

const heading = 'text-xs font-bold uppercase tracking-widest text-white'

function Links({ links }: { links: FooterLink[] }) {
    return (
        <ul className="mt-4 space-y-2 text-sm">
            {links.map(([name, href]) => (
                <li key={href}>
                    <Link href={href} className="hover:text-white">{name}</Link>
                </li>
            ))}
        </ul>
    )
}

const Footer = () => (
    <footer className="border-t border-white/10 bg-black py-16 text-zinc-400" role="contentinfo">
        <div className="container mx-auto px-4 md:px-6">
            <div className="flex flex-col justify-between gap-6 border-b border-white/10 pb-10 md:flex-row md:items-center">
                <div>
                    <p className="font-headline text-3xl font-extrabold text-white">Baalvion Media</p>
                    <p className="mt-2 text-sm">Channel management, rights support and brand partnerships for creators.</p>
                </div>
                <Link href="/contact" className="self-start rounded-xl bg-white px-6 py-3 text-sm font-bold uppercase text-slate-950 hover:bg-zinc-200">
                    Ask for help
                </Link>
            </div>

            <div className="grid grid-cols-2 gap-10 border-b border-white/10 py-10 lg:grid-cols-4">
                {columns.map((column) => (
                    <nav key={column.title} aria-label={column.title}>
                        <p className={heading}>{column.title}</p>
                        <Links links={column.links} />
                    </nav>
                ))}
            </div>

            <nav aria-label="Niches" className="border-b border-white/10 py-10">
                <Link href="/niches" className={`${heading} hover:text-violet-400`}>Niches</Link>
                <ul className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-3 lg:grid-cols-5">
                    {NICHES.map((n) => (
                        <li key={n.slug}>
                            <Link href={`/niches/${n.slug}`} className="hover:text-white">{n.name}</Link>
                        </li>
                    ))}
                </ul>
            </nav>

            <p className="pt-10 text-sm font-semibold text-white">How we help creators</p>
            <div className="mt-6 grid grid-cols-2 gap-10 md:grid-cols-3 xl:grid-cols-5">
                {CATEGORY_LIST.map((category) => (
                    <nav key={category.name} aria-label={category.name}>
                        <Link href={solutionPath(category.name)} className={`${heading} hover:text-violet-400`}>
                            {category.name}
                        </Link>
                        <Links links={SERVICES.filter((s) => s.category === category.name).map((s) => [s.name, `/marketplace/${s.slug}`])} />
                    </nav>
                ))}
            </div>

            <nav aria-label="Legal" className="mt-12 flex flex-wrap gap-x-6 gap-y-2 border-t border-white/10 pt-6 text-xs">
                {LEGAL_PAGES.map((page) => (
                    <Link key={page.slug} href={`/legal/${page.slug}`} className="hover:text-white">{page.title}</Link>
                ))}
            </nav>
            <p className="mt-4 text-xs">
                © {new Date().getFullYear()} {COMPANY.name}. CIN {COMPANY.cin}. Baalvion Media is not affiliated with YouTube, Google or TikTok. Photographs are illustrative stock images.
            </p>
        </div>
    </footer>
)

export default Footer
