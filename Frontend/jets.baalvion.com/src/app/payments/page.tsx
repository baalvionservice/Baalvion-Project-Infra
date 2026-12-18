import Link from "next/link";
import Shell from "@/components/Shell";
export const metadata = { title: "Payments and payment terms — Baalvion Jets", description: "How you pay for a charter with Baalvion Jets: written terms first, a payment request from your broker, and direct payment through our payment partners.", alternates: { canonical: "/payments" } };
const faqs: [string, string][] = [
  ["When do I pay?", "Only after you have accepted a written offer. Your broker then sends a payment request for the deposit or the full amount, as stated in the offer."],
  ["Who receives my money?", "You pay through a payment partner, directly and with a receipt. We confirm in the offer what the payment covers. Baalvion Jets never sees or stores your card details."],
  ["Which methods can I use?", "Depending on your country and the amount, cards, UPI and net banking, international card and wallet options, or a bank transfer. Your broker tells you which are available for your trip."],
  ["Which currencies?", "The currency is fixed in your offer. International trips can be quoted and paid in a currency other than rupees."],
  ["What if I cancel?", "The cancellation terms come from the operator’s contract and are written in your offer before you accept it. See also our refund and cancellation policy."],
  ["How do refunds work?", "If a refund is due under the terms in your offer, it goes back to the method you paid with, through the same payment partner."],
  ["Is it safe to pay online?", "Card details are entered on our payment partner’s secure window, not on this site. You can always ask your broker to arrange a bank transfer instead."],
];
export default function Page() {
  return (<Shell title="Payments" path="/payments"><h1>Payments, in plain terms.</h1>
    <p>You see the price, the payment split and the cancellation terms in writing before you pay anything. Requesting a quote is free.</p>
    <h2>How it works</h2>
    <div className="cards">
      <div className="card"><h3>1. Offer</h3><p>Your offer names the operator and aircraft and gives the all-in price, what is included and what is not.</p></div>
      <div className="card"><h3>2. Terms</h3><p>It also states the deposit, when the balance is due, and the cancellation terms. Nothing is hidden in small print.</p></div>
      <div className="card"><h3>3. Accept</h3><p>You accept in your <Link href="/dashboard" className="link">member area</Link>. Nothing is charged until you do.</p></div>
      <div className="card"><h3>4. Pay directly</h3><p>Your broker sends a payment request. You pay through our payment partners (Razorpay, PayU and Cashfree, with international options) and receive a receipt.</p></div>
    </div>
    <h2>Payment terms</h2>
    <ul><li>The offer states the total, the currency, the deposit percentage and the date the balance is due.</li><li>A trip is confirmed once the deposit, or the full amount if no deposit is stated, is received.</li><li>If the balance is not paid by its due date, the operator may cancel under the terms in the offer.</li><li>Every payment, refund and change is recorded against your request so you and we see the same history.</li></ul>
    <h2>Questions</h2>
    {faqs.map(([q, a]) => <details key={q} className="faqx"><summary>{q}</summary><p>{a}</p></details>)}
    <p style={{ marginTop: 24 }}>See also: <Link href="/refunds" className="link">Refunds and cancellations</Link> · <Link href="/terms" className="link">Terms</Link> · <Link href="/privacy" className="link">Privacy</Link>.</p>
    <p className="muted">Draft wording for owner approval.</p></Shell>);
}
