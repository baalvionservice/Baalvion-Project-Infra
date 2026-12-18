import Shell from "@/components/Shell";
import PayClient from "@/components/PayClient";
export const metadata = { title: "Pay — Baalvion Jets", robots: { index: false, follow: false } };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (<Shell title="Payment" path={`/pay/${id.replace(/[^A-Za-z0-9-]/g, "")}`}><h1>Review and pay</h1><PayClient id={id.replace(/[^A-Za-z0-9-]/g, "")} /></Shell>);
}
