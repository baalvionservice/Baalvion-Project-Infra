'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { ChevronDown, Menu as MenuIcon, X } from 'lucide-react'
import React, { useEffect, useState } from 'react'
import { MENUS, type MenuColumn } from '@/lib/media/menu'
import { useAuth } from '@/contexts/AuthContext'

function Columns({ columns, onNavigate }: { columns: MenuColumn[]; onNavigate: () => void }) {
    return (
        <div className="grid gap-8 sm:grid-cols-2 lg:flex lg:justify-center lg:gap-14">
            {columns.map((column) => (
                <div key={column.title} className="lg:max-w-[16rem]">
                    <p className="text-xs font-bold uppercase tracking-widest text-violet-400">{column.title}</p>
                    <ul className="mt-3 space-y-2.5 text-sm text-zinc-300">
                        {column.links.map(([name, href]) => (
                            <li key={href}>
                                <Link href={href} onClick={onNavigate} className="hover:text-white">{name}</Link>
                            </li>
                        ))}
                    </ul>
                </div>
            ))}
        </div>
    )
}

const Header = () => {
    const [open, setOpen] = useState<string | null>(null)
    const [mobile, setMobile] = useState(false)
    const pathname = usePathname()
    const { currentUser, signOut } = useAuth()

    const close = () => {
        setOpen(null)
        setMobile(false)
    }

    useEffect(close, [pathname])
    useEffect(() => {
        const onKey = (event: KeyboardEvent) => event.key === 'Escape' && close()
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
    }, [])

    const active = MENUS.find((menu) => menu.name === open)
    const link = 'hover:text-white'

    return (
        <header className="sticky top-0 z-50 border-b border-white/10 bg-[#121214] text-white" onMouseLeave={() => setOpen(null)}>
            <div className="container mx-auto flex h-16 items-center gap-8 px-4 md:px-6">
                <Link href="/" onClick={close} className="font-headline text-xl font-extrabold tracking-tight">
                    Baalvion <span className="text-violet-400">Media</span>
                </Link>
                <nav aria-label="Main" className="mx-auto hidden items-center gap-7 text-sm font-medium text-zinc-300 lg:flex">
                    <Link href="/marketplace" className={link} onMouseEnter={() => setOpen(null)}>Services</Link>
                    {MENUS.map((menu) => (
                        <button
                            key={menu.name}
                            type="button"
                            aria-expanded={open === menu.name}
                            aria-controls="mega-menu"
                            onMouseEnter={() => setOpen(menu.name)}
                            onClick={() => setOpen(open === menu.name ? null : menu.name)}
                            className={`flex items-center gap-1 ${link}`}
                        >
                            {menu.name}
                            <ChevronDown className={`h-4 w-4 ${open === menu.name ? 'rotate-180' : ''}`} aria-hidden="true" />
                        </button>
                    ))}
                    <Link href="/guides" className={link} onMouseEnter={() => setOpen(null)}>Guides</Link>
                    <Link href="/blog" className={link} onMouseEnter={() => setOpen(null)}>Blog</Link>
                </nav>
                <div className="ml-auto flex items-center gap-4 text-sm font-semibold lg:ml-0">
                    {currentUser ? (
                        <>
                            <button type="button" onClick={() => signOut()} className="whitespace-nowrap text-zinc-300 hover:text-white">
                                Sign out
                            </button>
                            <Link href="/account" onClick={close} className="whitespace-nowrap rounded-xl border border-white/60 px-4 py-2.5 hover:bg-white hover:text-slate-950">
                                My account
                            </Link>
                        </>
                    ) : (
                        <>
                            <Link href="/auth/login" onClick={close} className="text-zinc-300 hover:text-white">
                                Sign in
                            </Link>
                            <Link href="/membership" onClick={close} className="rounded-xl border border-white/60 px-5 py-2.5 uppercase hover:bg-white hover:text-slate-950">
                                Join
                            </Link>
                        </>
                    )}
                    <button type="button" className="lg:hidden" aria-label="Menu" aria-expanded={mobile} onClick={() => setMobile(!mobile)}>
                        {mobile ? <X className="h-6 w-6" /> : <MenuIcon className="h-6 w-6" />}
                    </button>
                </div>
            </div>

            {active && (
                <div id="mega-menu" className="absolute inset-x-0 top-full hidden border-b border-white/10 bg-[#18181b] py-8 shadow-2xl lg:block">
                    <div className="container mx-auto px-6">
                        <Columns columns={active.columns} onNavigate={close} />
                    </div>
                </div>
            )}

            {mobile && (
                <nav aria-label="Mobile" className="max-h-[calc(100vh-4rem)] overflow-y-auto border-t border-white/10 px-4 py-4 lg:hidden">
                    <Link href="/marketplace" onClick={close} className="block py-3 font-semibold">Services</Link>
                    {MENUS.map((menu) => (
                        <details key={menu.name} className="border-t border-white/10">
                            <summary className="cursor-pointer py-3 font-semibold">{menu.name}</summary>
                            <div className="pb-4">
                                <Columns columns={menu.columns} onNavigate={close} />
                            </div>
                        </details>
                    ))}
                    <Link href="/guides" onClick={close} className="block border-t border-white/10 py-3 font-semibold">Guides</Link>
                    <Link href="/blog" onClick={close} className="block border-t border-white/10 py-3 font-semibold">Blog</Link>
                </nav>
            )}
        </header>
    )
}

export default Header
