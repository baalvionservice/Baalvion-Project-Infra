import LegalPage from "@/components/LegalPage";
export const metadata = { title: "Refunds and cancellations — Baalvion Jets", description: "How cancellations and refunds work for charters booked through Baalvion Jets.", alternates: { canonical: "/refunds" } };
export default function Page() {
  return (<LegalPage title="Refunds and cancellations" path="/refunds">
    <p>Each charter is operated by a licensed operator, and the cancellation and refund terms for your trip are written in your quote before you pay. They differ by operator and aircraft, so we show them to you in advance and you confirm them when you book.</p>
    <p>Requesting a quote is free and creates no obligation. Nothing is charged until you accept a quote in writing.</p>
    <p className="muted">Draft wording for owner approval. The owner must set the actual cancellation and refund periods before any payment is taken.</p>
  </LegalPage>);
}
