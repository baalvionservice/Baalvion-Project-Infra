import type { Metadata } from 'next';
import Link from 'next/link';
import { AppShell } from '@/components/AppShell';
import { site } from '@/config/site';

export const metadata: Metadata = { title: 'Contact support', alternates: { canonical: '/help/contact' } };

export default function Contact() {
  const email = site.supportEmail;
  return (
    <AppShell>
      <div className="wrap narrow section help-article">
        <nav className="crumbs" aria-label="Breadcrumb"><Link href="/help">Help center</Link><span aria-hidden="true"> › </span><span>Contact support</span></nav>
        <h1 style={{ fontSize: 'clamp(30px, 4.5vw, 44px)', marginTop: 10, letterSpacing: '-0.03em' }}>Contact support</h1>
        {email ? (
          <>
            <p>Write to <a href={`mailto:${email}`}>{email}</a>. If your question is about your account, write from the address you signed up with, and say which page you were on.</p>
            <p className="note">We do not promise a reply time on this page. Please do not send passwords, connection codes or card numbers.</p>
          </>
        ) : (
          <p className="alert" role="status">A support mailbox has not been set up on this site yet, so there is nothing to write to from here. Signed-in users can use Send feedback on the dashboard; staff read it. The <Link href="/help">help guides</Link> and <Link href="/faq">questions and answers</Link> cover how the product works.</p>
        )}
        <p>Before you write, the <Link href="/help/limits">limits page</Link> lists what we do not show, which answers many requests.</p>
      </div>
    </AppShell>
  );
}
