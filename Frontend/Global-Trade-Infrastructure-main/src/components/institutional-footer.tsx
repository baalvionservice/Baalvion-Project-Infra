'use client';

import Link from 'next/link';
import { BaalvionLogo } from '@/components/icons';
import * as React from 'react';
import { PATHS } from '@/lib/paths';
import { copyrightLine, formatAddress, OPERATING_ADDRESS, CIN } from '@baalvion/company';
import { ONE_LINER } from '@/content/site';

/**
 * @file institutional-footer.tsx
 * @description Public site footer: a plain description of the product, a sitemap
 * of the public pages, and the operator's legal details and policies.
 */
export function InstitutionalFooter() {
    const [year, setYear] = React.useState<number | null>(null);

    React.useEffect(() => {
        setYear(new Date().getFullYear());
    }, []);

    return (
        <footer className="bg-muted text-muted-foreground">
            <div className="container mx-auto px-4 md:px-6 py-12">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-8">
                    <div className="lg:col-span-2 mb-8 md:mb-0">
                        <div className="flex items-center gap-2 mb-4">
                            <BaalvionLogo className="h-8 w-8 text-primary" />
                            <h2 className="text-xl font-semibold text-foreground">Baalvion Trade</h2>
                        </div>
                        <p className="text-sm max-w-md">{ONE_LINER}</p>
                    </div>
                    <div>
                        <h4 className="font-semibold text-foreground mb-4">Product</h4>
                        <ul className="space-y-2 text-sm">
                            <li><Link href={PATHS.PLATFORM} className="hover:text-foreground">Product overview</Link></li>
                            <li><Link href={PATHS.PRICING} className="hover:text-foreground">Pricing</Link></li>
                            <li><Link href={PATHS.GET_STARTED} className="hover:text-foreground">Get started</Link></li>
                            <li><Link href={PATHS.FAQ} className="hover:text-foreground">FAQ</Link></li>
                        </ul>
                    </div>
                    <div>
                        <h4 className="font-semibold text-foreground mb-4">Who it&apos;s for</h4>
                        <ul className="space-y-2 text-sm">
                            <li><Link href={PATHS.EXPORTERS} className="hover:text-foreground">Exporters and importers</Link></li>
                            <li><Link href={PATHS.CUSTOMS_BROKERS} className="hover:text-foreground">Customs brokers and forwarders</Link></li>
                            <li><Link href={PATHS.DEVELOPERS} className="hover:text-foreground">Developers (API)</Link></li>
                        </ul>
                    </div>
                    <div>
                        <h4 className="font-semibold text-foreground mb-4">Free trade data</h4>
                        <ul className="space-y-2 text-sm">
                            <li><Link href={PATHS.COUNTRIES} className="hover:text-foreground">Countries</Link></li>
                            <li><Link href={PATHS.PORTS} className="hover:text-foreground">Ports</Link></li>
                            <li><Link href={PATHS.TARIFFS} className="hover:text-foreground">Tariffs</Link></li>
                            <li><Link href={PATHS.FTA} className="hover:text-foreground">Trade Agreements</Link></li>
                            <li><Link href={PATHS.AUTHORITIES} className="hover:text-foreground">Authorities</Link></li>
                            <li><Link href={PATHS.COMPARE} className="hover:text-foreground">Compare Countries</Link></li>
                        </ul>
                    </div>
                     <div>
                        <h4 className="font-semibold text-foreground mb-4">Company</h4>
                        <ul className="space-y-2 text-sm">
                            <li><Link href={PATHS.ABOUT} className="hover:text-foreground">About</Link></li>
                            <li><Link href={PATHS.TRUST_CENTER} className="hover:text-foreground">Trust and security</Link></li>
                            <li><Link href={PATHS.CONTACT} className="hover:text-foreground">Contact</Link></li>
                        </ul>
                    </div>
                </div>
                <div className="mt-12 pt-8 border-t flex flex-col sm:flex-row items-center justify-between gap-4 text-sm">
                    <p className="font-semibold text-foreground/80">Part of Baalvion</p>
                    <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
                        <a href="https://baalvion.com" className="hover:text-foreground">Baalvion.com</a>
                        <a href="https://about.baalvion.com" className="hover:text-foreground">About Baalvion</a>
                        <a href="https://ir.baalvion.com" className="hover:text-foreground">Investor Relations</a>
                    </div>
                </div>
                <div className="mt-6 pt-6 border-t flex flex-col sm:flex-row items-center justify-between text-sm">
                    <div className='mb-4 sm:mb-0'>
                        <p>{year ? copyrightLine(year) : ''}</p>
                        <p className='mt-1 text-xs'>{formatAddress(OPERATING_ADDRESS)} · +91 89512 84770 · support@baalvion.com · CIN {CIN} · GSTIN 21AANCB3490M1ZF</p>
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
                        <Link href={PATHS.PRIVACY_POLICY} className="hover:text-foreground">Privacy Policy</Link>
                        <Link href={PATHS.TERMS_OF_USE} className="hover:text-foreground">Terms of Use</Link>
                        <Link href={PATHS.REFUND_POLICY} className="hover:text-foreground">Refunds</Link>
                        <Link href={PATHS.SHIPPING_POLICY} className="hover:text-foreground">Delivery</Link>
                        <Link href={PATHS.PAYMENT_TERMS} className="hover:text-foreground">Payment terms</Link>
                        <Link href={PATHS.GRIEVANCE} className="hover:text-foreground">Grievance</Link>
                        <Link href={PATHS.CONTACT} className="hover:text-foreground">Contact</Link>
                    </div>
                </div>
            </div>
        </footer>
    );
}
