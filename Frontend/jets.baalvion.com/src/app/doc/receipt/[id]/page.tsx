import Shell from "@/components/Shell";
import DocView from "@/components/DocView";
export const metadata = { title: "Receipt — Baalvion Jets", robots: { index: false, follow: false } };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const safe = id.replace(/[^A-Za-z0-9-]/g, "");
  return (<Shell title="Receipt" path={`/doc/receipt/${safe}`}><h1 className="noprint">Payment receipt</h1><DocView kind="receipt" id={safe} /></Shell>);
}
