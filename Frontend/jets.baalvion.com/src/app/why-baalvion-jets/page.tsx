import Link from "next/link";
import Shell from "@/components/Shell";
export const metadata = { title: "Why Baalvion Jets — an independent private jet broker", description: "How Baalvion Jets works: one broker, many licensed operators, any airport in the world, and a written quote before you pay.", alternates: { canonical: "/why-baalvion-jets" } };
export default function Page() {
  return (<Shell title="Why Baalvion Jets" path="/why-baalvion-jets"><h1>One broker. Every operator that fits your trip.</h1>
    <p>Baalvion Jets does not own aircraft, so we have no reason to steer you toward one. We ask licensed operators what they have for your route, compare the options, and bring you the ones that fit, with the price and terms written down.</p>
    <h2>What that means for you</h2>
    <div className="cards">
      <div className="card"><h3>Choice, not a fleet</h3><p>Light jets to long-range jets and VIP airliners. We match the aircraft to your route, passengers and runway, not to what we happen to own.</p></div>
      <div className="card"><h3>Any airport, both ways</h3><p>Depart from any country and land in any country. Tell us the two airports and we do the rest.</p></div>
      <div className="card"><h3>Written terms first</h3><p>Every offer names the operator and the aircraft, what is included, how payment is split and what happens if you cancel. You read it before you decide.</p></div>
      <div className="card"><h3>A person who answers</h3><p>One named broker handles your trip from request to landing. Call or WhatsApp at any hour.</p></div>
    </div>
    <h2>How we choose operators</h2>
    <p>Before we offer an aircraft we look at the operator’s permit for the flight, insurance, the aircraft’s maintenance programme, crew currency and safety record, including independent audit ratings where an operator holds one. See the full list under <Link href="/#trust" className="link">safety and trust</Link>.</p>
    <h2>How a trip works</h2>
    <ol><li>You tell us the trip on the <Link href="/#book" className="link">request form</Link>.</li><li>We source aircraft and send you offers in your <Link href="/dashboard" className="link">member area</Link>.</li><li>You accept an offer and read the payment and cancellation terms.</li><li>Your broker sends a payment request. You pay directly through our payment partner. <Link href="/payments" className="link">How payments work</Link></li><li>We handle permits, catering and ground transport, and you fly.</li></ol>
    <p style={{ marginTop: 24 }}><Link href="/#book" className="btn">Request a flight</Link></p></Shell>);
}
