import Link from "next/link";
import Shell from "@/components/Shell";
export const metadata = { title: "Pricing — how a private jet charter is priced | Baalvion Jets", description: "What goes into the price of a private jet charter and how Baalvion Jets quotes it: one all-in figure with inclusions and exclusions listed.", alternates: { canonical: "/pricing" } };
export default function Page() {
  return (<Shell title="Pricing" path="/pricing"><h1>Priced for your trip, not a price list.</h1>
    <p>A charter has no fixed fare. The price depends on the route, the aircraft, the dates and what the operator has available. Each offer gives one all-in figure and lists what it includes, so you can compare options like for like.</p>
    <h2>What affects the price</h2>
    <div className="cards">
      <div className="card"><h3>Route and time</h3><p>Distance and flight time, and whether the aircraft must fly empty to reach you or home again.</p></div>
      <div className="card"><h3>Aircraft class</h3><p>Light, midsize, super-midsize, heavy and long-range jets differ in size, range and cost.</p></div>
      <div className="card"><h3>Airports and handling</h3><p>Landing, parking and handling charges differ by airport, and some need slots or permits.</p></div>
      <div className="card"><h3>Dates and notice</h3><p>Peak dates and short notice usually cost more. Empty legs can cost less.</p></div>
      <div className="card"><h3>International extras</h3><p>Overflight and landing permissions, customs and fuel at both ends.</p></div>
    </div>
    <h2>What every offer states</h2>
    <ul><li>The operator and the aircraft type.</li><li>The all-in price and currency.</li><li>What is included and what is not (for example catering, ground transport, de-icing).</li><li>The deposit, the balance due date and the cancellation terms.</li><li>How long the offer is valid.</li></ul>
    <p>We do not publish example fares, because a figure that is not for your trip would mislead. <Link href="/#book" className="link">Ask for your price</Link>, it is free.</p>
    <p>For flights that are already positioned, see <Link href="/empty-legs" className="link">empty legs</Link>. For how you pay, see <Link href="/payments" className="link">payments</Link>.</p></Shell>);
}
