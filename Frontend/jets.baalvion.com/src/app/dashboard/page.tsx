import Shell from "@/components/Shell";
import MemberDashboard from "@/components/MemberDashboard";
export const metadata = { title: "Member area — Baalvion Jets", robots: { index: false, follow: false } };
export default function Page() {
  return (<Shell title="Member area" path="/dashboard"><h1>Your member area</h1>
    <p>See your flight requests, the offers we have for them, the payment and cancellation terms, and pay directly and securely.</p><MemberDashboard /></Shell>);
}
