import Link from "next/link";
import Shell from "@/components/Shell";
import EmptyLegs from "@/components/EmptyLegs";
export const metadata = { title: "Empty leg flights | Baalvion Jets", description: "Positioning flights that would otherwise fly empty, confirmed by operators, at a lower cost than a standard charter.", alternates: { canonical: "/empty-legs" } };
export default function Page() {
  return (<Shell title="Empty legs" path="/empty-legs"><h1>Empty legs: flights that are already going your way.</h1>
    <p>When a charter aircraft has to fly back or reposition without passengers, the operator can sell that flight for less. The route and the time are fixed by the operator, so it works best if you are flexible.</p>
    <EmptyLegs />
    <h2>Good to know</h2><ul><li>Every flight listed here has been confirmed to us by the operator. We do not list flights we cannot confirm.</li><li>Dates can change if the first flight changes. We tell you straight away.</li><li>The same payment and cancellation terms rules apply. See <Link href="/payments" className="link">payments</Link>.</li></ul></Shell>);
}
