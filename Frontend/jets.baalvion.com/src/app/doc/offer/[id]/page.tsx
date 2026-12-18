import Shell from "@/components/Shell";
import DocView from "@/components/DocView";
export const metadata = { title: "Quotation — Baalvion Jets", robots: { index: false, follow: false } };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const safe = id.replace(/[^A-Za-z0-9-]/g, "");
  return (<Shell title="Quotation" path={`/doc/offer/${safe}`}><h1 className="noprint">Charter quotation</h1><DocView kind="offer" id={safe} /></Shell>);
}
