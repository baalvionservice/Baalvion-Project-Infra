import Link from "next/link";
import Shell from "@/components/Shell";
export const metadata = { title: "Become a member — Baalvion Jets", description: "Join Baalvion Jets to see offers, payment terms and your flight history in one place. Every member is reviewed before offers are shown.", alternates: { canonical: "/join" } };
export default function Page() {
  return (<Shell title="Join" path="/join"><h1>Become a member.</h1>
    <p>You do not need an account to ask for a quote. Members get one place for their requests, our offers, the payment and cancellation terms, and their payments.</p>
    <h2>What members get</h2>
    <div className="cards">
      <div className="card"><h3>Your offers in one place</h3><p>See each offer with the operator, aircraft, what is included and the terms, and accept or decline it.</p></div>
      <div className="card"><h3>Pay directly</h3><p>Pay the deposit or the balance through our payment partners, with a clear record of every payment.</p></div>
      <div className="card"><h3>Your trip history</h3><p>Every request and its status, from first enquiry to completed trip.</p></div>
    </div>
    <h2>How joining works</h2>
    <ol><li>Sign in with your Baalvion account, or create one. You will need to verify your email address.</li><li>We review each new member before offers and payments are shown. A broker may call you.</li><li>Once approved, your offers and payment requests appear in your member area.</li></ol>
    <p>Your details are handled as described in our <Link href="/privacy" className="link">privacy policy</Link>.</p>
    <p style={{ marginTop: 24 }}><Link href="/dashboard" className="btn">Sign in or create an account</Link></p></Shell>);
}
