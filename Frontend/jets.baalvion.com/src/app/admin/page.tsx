import Shell from "@/components/Shell";
import AdminDashboard from "@/components/AdminDashboard";
export const metadata = { title: "Admin — Baalvion Jets", robots: { index: false, follow: false } };
export default function Page() {
  return (<Shell title="Admin" path="/admin" wide><h1>Admin dashboard</h1>
    <p>Members, flight requests, offers, payments, empty legs and activity.</p><AdminDashboard /></Shell>);
}
