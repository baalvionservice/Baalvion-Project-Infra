"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ApiError, channelMarket, money, type ChannelOrder } from "@/lib/api/channel-market";

const card = "rounded-xl border border-white/10 bg-white/[0.03] p-5";
const primary = "rounded-lg bg-green-500 px-4 py-2 font-bold text-black disabled:opacity-60";
const LABELS: Record<ChannelOrder["status"], string> = {
  created: "Not paid", paid: "Paid, waiting for handover", handed_over: "Handed over, buyer checking", disputed: "Problem under review",
  releasing: "Paying the seller", completed: "Completed", refunding: "Refunding", refunded: "Refunded",
};
const date = (value: string | null) => (value ? new Date(value).toLocaleDateString("en-IN", { dateStyle: "long" }) : "");

export default function OrdersPage() {
  const [orders, setOrders] = useState<{ bought: ChannelOrder[]; sold: ChannelOrder[] } | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try { setOrders(await channelMarket.orders()); } catch (e) { setError(e as Error); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try { await action(); await load(); } catch (e) { setError(e as Error); } finally { setBusy(false); }
  };
  const report = (id: string) => {
    const note = window.prompt("What went wrong?")?.trim();
    if (note) run(() => channelMarket.reportProblem(id, note));
  };
  const signedOut = error instanceof ApiError && error.status === 401;

  return (
    <main className="min-h-screen bg-[#050508] px-4 py-24 text-gray-200">
      <div className="mx-auto max-w-3xl space-y-4">
        <h1 className="text-3xl font-black text-white">My channel orders</h1>
        {signedOut && <p className={card}><Link href="/auth/signin?redirect=/channels/orders" className="underline">Sign in</Link> to see your orders.</p>}
        {error && !signedOut && <p role="alert" className="rounded-lg border border-red-500/40 p-3 text-red-400">{error.message}</p>}
        {!orders && !error && <p className="text-gray-500">Loading…</p>}
        {orders && !orders.bought.length && !orders.sold.length && <p className="text-gray-500">No orders yet.</p>}

        {!!orders?.bought.length && <h2 className="font-bold text-white">Purchases</h2>}
        {orders?.bought.map((o) => (
          <div key={o.id} className={card}>
            <b className="text-white">{o.listingTitle}</b>
            <p className="text-sm text-gray-400">{money(o.amount, "INR")} · {LABELS[o.status]}</p>
            {o.status === "paid" && <p className="text-sm">The seller has until {date(o.handoverDueAt)}, or you are refunded.</p>}
            {o.status === "handed_over" && (
              <p className="text-sm">
                Confirm only after you are the <b>primary owner</b>. YouTube requires a 7-day wait first. If you do nothing, the seller is paid on {date(o.confirmDueAt)}.
              </p>
            )}
            <div className="mt-3 flex gap-3">
              {o.status === "handed_over" && (
                <button disabled={busy} className={primary} onClick={() => { if (window.confirm("Pay the seller now? This cannot be undone.")) run(() => channelMarket.confirmReceipt(o.id)); }}>I have the channel</button>
              )}
              {(o.status === "paid" || o.status === "handed_over") && <button disabled={busy} className="text-sm underline" onClick={() => report(o.id)}>Report a problem</button>}
            </div>
          </div>
        ))}

        {!!orders?.sold.length && <h2 className="font-bold text-white">Sales</h2>}
        {orders?.sold.map((o) => (
          <div key={o.id} className={card}>
            <b className="text-white">{o.listingTitle}</b>
            <p className="text-sm text-gray-400">{money(o.amount, "INR")} · you receive {money(o.sellerAmount, "INR")} · {LABELS[o.status]}</p>
            {o.status === "paid" && (
              <>
                <p className="text-sm">
                  Add <b>{o.buyerGoogleEmail}</b> as an owner of the channel by {date(o.handoverDueAt)}. After 7 days make them primary owner and remove yourself.
                </p>
                <button disabled={busy} className={`${primary} mt-3`} onClick={() => run(() => channelMarket.handedOver(o.id))}>I have added the buyer</button>
              </>
            )}
            {o.status === "handed_over" && <p className="text-sm">Remember to make {o.buyerGoogleEmail} primary owner after 7 days.</p>}
          </div>
        ))}
      </div>
    </main>
  );
}
