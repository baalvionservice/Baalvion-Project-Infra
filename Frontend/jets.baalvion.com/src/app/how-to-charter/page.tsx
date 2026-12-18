import Link from "next/link";
import Shell from "@/components/Shell";
export const metadata = { title: "How to charter a private jet — a plain guide | Baalvion Jets", description: "A step-by-step guide to chartering a private jet: choosing the aircraft class, understanding what is in the price, and what to check before you pay.", alternates: { canonical: "/how-to-charter" } };
export default function Page() {
  return (<Shell title="How to charter a private jet" path="/how-to-charter"><h1>How to charter a private jet.</h1>
    <h2>1. Decide the trip</h2><p>Airports, dates, number of passengers and luggage. If dates are flexible, say so; it can lower the price.</p>
    <h2>2. Choose an aircraft class</h2><p>Light jets suit short hops; midsize and super-midsize suit regional trips with more room; heavy and long-range jets cover intercontinental routes. Use the <Link href="/#routes" className="link">route globe</Link> to see the distance and a suggested class for any two airports.</p>
    <h2>3. Check the airport</h2><p>Runway length, elevation, opening hours and night rules limit which aircraft can use an airport. We check this before we quote.</p>
    <h2>4. Compare offers like for like</h2><p>Look at what is included, the payment split, the date the balance is due and the cancellation terms. The lowest price is not the best offer if it leaves things out.</p>
    <h2>5. Check the operator</h2><p>Ask for the operator’s name and permit, and the aircraft type. See <Link href="/#trust" className="link">what we check</Link>.</p>
    <h2>6. Pay under written terms</h2><p>Pay only after you have accepted a written offer. <Link href="/payments" className="link">How payments work</Link>.</p>
    <p style={{ marginTop: 24 }}><Link href="/#book" className="btn">Request a flight</Link></p></Shell>);
}
