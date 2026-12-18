import Link from "next/link";
import Shell from "@/components/Shell";
import OperatorForm from "@/components/OperatorForm";
export const metadata = { title: "For operators — work with Baalvion Jets", description: "Aircraft operators: list your availability with Baalvion Jets, get quote requests from travellers worldwide, and be paid under written terms.", alternates: { canonical: "/for-operators" } };
export default function Page() {
  return (<Shell title="For operators" path="/for-operators"><h1>Operators: we bring you the trips.</h1>
    <p>If you operate charter aircraft under the permits your regulator requires, we would like to hear from you. We send you real requests with the route, dates and passenger numbers, and we agree terms in writing before any trip.</p>
    <h2>What working with us looks like</h2>
    <div className="cards">
      <div className="card"><h3>Qualified requests</h3><p>Requests from travellers and companies who have asked for a specific route, not generic leads.</p></div>
      <div className="card"><h3>Clear terms</h3><p>Price, deposit, balance date and cancellation terms are agreed before the client accepts.</p></div>
      <div className="card"><h3>Direct payment</h3><p>Clients pay through our payment partners under the terms in the offer.</p></div>
      <div className="card"><h3>Your positioning legs</h3><p>Tell us about flights that would otherwise fly empty. We list those that you confirm on the <Link href="/empty-legs" className="link">empty legs</Link> page.</p></div>
    </div>
    <h2>What we check first</h2>
    <p>Before we offer your aircraft to anyone we check your operating permit, insurance, maintenance programme, crew and safety record. We may ask for documents. See <Link href="/#trust" className="link">what we check</Link>.</p>
    <h2>Tell us about your fleet</h2><OperatorForm /></Shell>);
}
