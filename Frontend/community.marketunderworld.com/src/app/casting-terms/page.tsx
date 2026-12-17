import type { Metadata } from "next";
import Link from "next/link";
import { Footer } from "@/components/layout/footer";

// DRAFT WORDING: written by an assistant for the owner to read and approve before it goes live.
export const metadata: Metadata = {
  title: "Casting and Talent Terms",
  description: "How casting calls, applications and talent bookings work on Hell Road: who can apply, no fees, written terms, consent and image rights, your data and how to report a concern.",
  alternates: { canonical: "/casting-terms" },
  openGraph: { images: ["/og-image.png"], title: "Casting and Talent Terms", description: "How casting calls, applications and talent bookings work on Hell Road.", type: "website", url: "https://community.marketunderworld.com/casting-terms" },
};

const H2 = "text-sm font-bold uppercase tracking-[0.2em] text-white border-b border-[#1F232B] pb-2";
const P = "text-sm text-[#9CA3AF] leading-relaxed";
const UL = "list-disc pl-5 space-y-1.5 text-sm text-[#9CA3AF] leading-relaxed";
const LINK = "text-white underline underline-offset-2";

export default function CastingTermsPage() {
  return (
    <>
      <main className="min-h-screen bg-[#0B0C0F] text-white">
        <div className="mx-auto max-w-3xl px-6 py-24">
          <p className="text-xs font-bold uppercase tracking-[0.3em] text-[#39FF14]">Legal</p>
          <h1 className="mt-3 text-4xl font-bold uppercase tracking-tight font-display">Casting and Talent Terms</h1>
          <p className="mt-3 text-sm text-[#9CA3AF]">How casting calls, applications and talent bookings work on Hell Road, and what you can expect from us and from clients.</p>
          <p className="mt-1 text-xs font-bold uppercase tracking-[0.3em] text-[#9CA3AF]">Last updated: December 17, 2026</p>
          <div className="mt-12 space-y-10">
            <section className="space-y-3">
              <h2 className={H2}>1. What Hell Road does</h2>
              <p className={P}>Hell Road publishes casting calls, modelling and event work, and similar opportunities posted by clients. When you apply, our team receives your application and handles contact with you. Unless a written agreement with us says otherwise, Hell Road is not the employer or agent for the engagement, and any booking is an agreement between you and the client. These terms sit alongside our <Link href="/terms" className={LINK}>Terms of Service</Link> and <Link href="/privacy" className={LINK}>Privacy Policy</Link>.</p>
            </section>
            <section className="space-y-3">
              <h2 className={H2}>2. Who can apply</h2>
              <ul className={UL}>
                <li>You must be at least 18 years old. The application form does not accept anyone younger.</li>
                <li>You must give accurate details and keep them current. Applying with false details, or for someone else without their knowledge, is not allowed.</li>
                <li>You need a Hell Road account to apply. Applying to a casting post is free and does not need a paid membership.</li>
              </ul>
            </section>
            <section className="space-y-3">
              <h2 className={H2}>3. No fees, no guarantees</h2>
              <ul className={UL}>
                <li>Hell Road does not charge you to apply for a casting call, and no client should ask you to pay to be considered, for a portfolio, for a &quot;registration&quot; or for a guaranteed role. If someone asks, do not pay and report it to us.</li>
                <li>Applying does not guarantee an audition, a booking or any payment. Clients decide who they select.</li>
                <li>Roles and guides on our <Link href="/jobs" className={LINK}>Jobs pages</Link> describe kinds of work. They are not offers of a particular job. The open casting calls are the ones listed on the <Link href="/locals" className={LINK}>Locals page</Link>.</li>
              </ul>
            </section>
            <section className="space-y-3">
              <h2 className={H2}>4. Agree it in writing first</h2>
              <p className={P}>Before you commit to any booking, make sure the following are written down, for example in a message or contract that you keep:</p>
              <ul className={UL}>
                <li>The dates, call time, location and the work you are being asked to do</li>
                <li>The fee, when it will be paid and how, and any deductions</li>
                <li>Travel, accommodation and food arrangements, and who pays for them</li>
                <li>How your image, voice or performance may be used: which media, where and for how long</li>
                <li>What happens if the booking is cancelled or changed</li>
              </ul>
            </section>
            <section className="space-y-3">
              <h2 className={H2}>5. Photography, filming and image rights</h2>
              <p className={P}>Do not agree to be photographed or filmed without understanding where the material will be used. Ask for the release or consent form in advance, read it, and keep a copy. You may refuse to do anything that was not in the agreed brief. Material that you provide to us with an application, such as photographs or an introduction video, is used to assess your application and is not published by us.</p>
            </section>
            <section className="space-y-3">
              <h2 className={H2}>6. Your safety</h2>
              <ul className={UL}>
                <li>Meet clients in professional or public places, and tell someone you trust where you are going and when you expect to be back.</li>
                <li>Check the client and the brief before you travel. Do not travel on promises you cannot see in writing.</li>
                <li>You may leave at any time if conditions are unsafe or differ from what was agreed. Tell us afterwards so we can act on it.</li>
              </ul>
            </section>
            <section className="space-y-3">
              <h2 className={H2}>7. What is not allowed</h2>
              <p className={P}>As set out in our Terms of Service, we do not allow adult sexual content or services, anything involving minors, fraud, or harassment. Casting calls and role guides on Hell Road must describe lawful work with a clear brief. We may remove a casting call, or close the account of a client or applicant, who breaks these terms or the law, who asks applicants for money, or who misleads people about the work.</p>
            </section>
            <section className="space-y-3">
              <h2 className={H2}>8. Your application data</h2>
              <p className={P}>An application can include your name, phone number, email, age, gender, city, state and country, height, social profile and an introduction video link, and any message you add. We use it to review your application and to contact you about it. Casting calls and application forms on Hell Road do not publish a client&apos;s direct contact details, and we do not publish your application. If your application is taken forward, we may share with the client the details needed to arrange the booking. We do not sell your data. You may ask us to access, correct or delete your application data by writing to legal@baalvion.com. More detail is in our <Link href="/privacy" className={LINK}>Privacy Policy</Link>.</p>
            </section>
            <section className="space-y-3">
              <h2 className={H2}>9. Reporting a concern</h2>
              <p className={P}>If a casting call, a client or a message makes you uncomfortable, or if you are asked for money, <Link href="/contact" className={LINK}>contact us</Link> or use the <Link href="/grievance" className={LINK}>grievance page</Link>. You can also write to legal@baalvion.com or support@baalvion.com. If you are in danger, contact the police first.</p>
            </section>
            <section className="space-y-3">
              <h2 className={H2}>10. Limits of our responsibility</h2>
              <p className={P}>We take reasonable care in reviewing the casting calls we publish, but we cannot guarantee the conduct of every client or the outcome of any booking. Our responsibility is limited as set out in section 9 of the Terms of Service, to the extent the law allows. Nothing in these terms limits any right you have under the law that cannot be limited.</p>
            </section>
            <section className="space-y-3">
              <h2 className={H2}>11. Changes</h2>
              <p className={P}>We may update these terms. If a change is material, we will say so on the site before it applies.</p>
            </section>
            <section className="space-y-3">
              <h2 className={H2}>Operator</h2>
              <p className={P}>Baalvion Industries Private Limited, CIN U43121OD2025PTC048479, GSTIN 21AANCB3490M1ZF. Registered office: C/o Dilip Kumar Kuldeep, Upper Mania, PO Pakjhola, Semiliguda, Koraput, Odisha 764036, India. Operating office: Yeshwant Avenue Building, NX Road, Y K Nagar, Virar West, Virar, Maharashtra 401303, India. Phone +91 89512 84770. Email support@baalvion.com.</p>
            </section>
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
