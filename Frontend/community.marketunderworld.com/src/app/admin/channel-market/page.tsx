"use client";

import { useCallback, useEffect, useState } from "react";
import { channelMarket, count, money, platformName, proofUrl, type BuyRequest, type ChannelOrder, type Listing, type Seller, type YoutubeCheck } from "@/lib/api/channel-market";

const box = "bg-white text-gray-900 rounded-xl border border-gray-100 p-5";
const btn = "rounded-lg border border-gray-200 px-3 py-1.5 text-sm hover:bg-gray-50 disabled:opacity-50";

export default function AdminChannelMarketPage() {
  const [sellers, setSellers] = useState<Seller[]>([]);
  const [listings, setListings] = useState<Listing[]>([]);
  const [requests, setRequests] = useState<BuyRequest[]>([]);
  const [orders, setOrders] = useState<ChannelOrder[]>([]);
  const [platformAsks, setPlatformAsks] = useState<Seller[]>([]);
  const [view, setView] = useState<"pending" | "live">("pending");
  const [checks, setChecks] = useState<Record<string, boolean>>({});
  const [error, setError] = useState("");
  const [youtube, setYoutube] = useState<Record<string, YoutubeCheck>>({});

  const load = useCallback(async () => {
    try {
      setError("");
      const [s, l, r, o, a] = await Promise.all([
        channelMarket.admin.sellers(view === "pending" ? "pending" : "verified"),
        channelMarket.admin.listings(view === "pending" ? "pending" : "approved"),
        channelMarket.admin.requests(),
        channelMarket.admin.orders(),
        channelMarket.admin.platformRequests(),
      ]);
      setSellers(s);
      setListings(l);
      setRequests(r);
      setOrders(o);
      setPlatformAsks(a);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [view]);
  useEffect(() => { load(); }, [load]);

  const run = async (action: () => Promise<unknown>) => {
    try { await action(); await load(); } catch (e) { setError((e as Error).message); }
  };
  // Rejecting or suspending always records a reason the seller can read.
  const withReason = (action: (note: string) => Promise<unknown>) => {
    const note = window.prompt("Reason (shown to the seller):")?.trim();
    if (note) run(() => action(note));
  };
  // Fills nothing in by itself: it shows what YouTube reports so the reviewer can compare.
  const checkYoutube = async (id: string) => {
    try {
      const result = await channelMarket.admin.youtubeCheck(id);
      setYoutube((y) => ({ ...y, [id]: result }));
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-white">Channel marketplace</h1>
        <p className="mt-1 text-gray-400">Approve sellers and channels, and follow up buy requests.</p>
      </div>
      <div className="flex gap-2">
        {(["pending", "live"] as const).map((s) => (
          <button key={s} onClick={() => setView(s)} className={`rounded-lg border px-4 py-2 text-sm ${view === s ? "border-fuchsia-600 bg-fuchsia-600 text-white" : "border-white/10 text-gray-400"}`}>{s === "pending" ? "Waiting" : "Approved"}</button>
        ))}
      </div>
      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}

      {platformAsks.length > 0 && (
        <div role="status" className="rounded-xl border-2 border-amber-400 bg-amber-50 p-5 text-gray-900">
          <h2 className="text-lg font-bold">Platform requests waiting ({platformAsks.length})</h2>
          {platformAsks.map((s) => (s.requestedPlatforms ?? []).map((p) => (
            <div key={s.id + p} className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <span><b>{s.displayName}</b> /{s.handle} wants to sell on <b>{platformName(p)}</b></span>
              <span className="flex gap-2">
                <button className={btn} onClick={() => run(() => channelMarket.admin.decidePlatform(s.id, p, true))}>Enable</button>
                <button className={btn} onClick={() => run(() => channelMarket.admin.decidePlatform(s.id, p, false))}>Refuse</button>
              </span>
            </div>
          )))}
        </div>
      )}

      <h2 className="text-xl font-bold text-white">Sellers ({sellers.length})</h2>
      {sellers.map((s) => (
        <div key={s.id} className={box}>
          <b>{s.displayName}</b> <span className="text-sm text-gray-500">/{s.handle} · {s.country} · KYC {s.kycApproved ? "approved" : "not approved"}</span>
          {s.about && <p className="text-sm text-gray-600">{s.about}</p>}
          {(s.enabledPlatforms ?? []).map((p) => (
            <p key={p} className="text-sm text-gray-500">
              {platformName(p)} enabled{" "}
              <button className="underline" onClick={() => { if (window.confirm(`Turn off ${platformName(p)} for ${s.displayName}? Those listings are taken down.`)) run(() => channelMarket.admin.decidePlatform(s.id, p, false)); }}>Turn off</button>
            </p>
          ))}
          <p className="text-sm text-gray-500">
            Razorpay payout account: {s.razorpayAccountId ?? "not set (Buy now is off for this seller)"}{" "}
            <button className="underline" onClick={() => {
              const id = window.prompt("Razorpay linked account id (starts acc_):", s.razorpayAccountId ?? "")?.trim();
              if (id) run(() => channelMarket.admin.setPayoutAccount(s.id, id));
            }}>Set</button>
          </p>
          <div className="mt-3 flex gap-2">
            {view === "pending" ? (
              <>
                <button className={btn} onClick={() => run(() => channelMarket.admin.reviewSeller(s.id, { status: "verified" }))}>Approve</button>
                <button className={btn} onClick={() => withReason((note) => channelMarket.admin.reviewSeller(s.id, { status: "rejected", note }))}>Reject</button>
              </>
            ) : (
              <button className={btn} onClick={() => withReason((note) => channelMarket.admin.reviewSeller(s.id, { status: "suspended", note }))}>Suspend</button>
            )}
          </div>
        </div>
      ))}

      <h2 className="text-xl font-bold text-white">Channels ({listings.length})</h2>
      {listings.map((l) => (
        <div key={l.id} className={box}>
          <b>{l.title}</b> <span className="text-sm text-gray-500">{platformName(l.platform)} · {l.seller?.displayName} · {l.niche} · {money(l.price, l.currency)}</span>
          <p><a href={l.channelUrl} target="_blank" rel="noopener noreferrer" className="break-all text-sm text-blue-600 underline">{l.channelUrl}</a></p>
          <p className="text-sm text-gray-600">
            {count(l.subscribers)} subscribers · {count(l.views90d)} views, {count(l.watchHours90d)} watch hours, {money(l.revenue90d, l.currency)} earned in 3 months
          </p>
          {view === "pending" ? (
            <div className="mt-3 space-y-2 text-sm">
              {(l.proofIds ?? []).length === 0 && <p className="text-amber-700">No screenshots uploaded yet.</p>}
              <div className="flex flex-wrap gap-3">
                {(l.proofIds ?? []).map((p, i) => (
                  <a key={p} href={proofUrl(l.id, p, true)} target="_blank" rel="noopener noreferrer">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={proofUrl(l.id, p, true)} alt={`Screenshot ${i + 1} for ${l.title}`} className="h-32 rounded border border-gray-200" />
                  </a>
                ))}
              </div>
              <label className="flex gap-2">
                <input type="checkbox" checked={!!checks[l.id]} onChange={(e) => setChecks((c) => ({ ...c, [l.id]: e.target.checked }))} />
                I compared the figures with these screenshots (buyers will see this)
              </label>
              {l.platform === "youtube" && <button className={btn} onClick={() => checkYoutube(l.id)}>Check on YouTube</button>}
              {youtube[l.id] && (
                <p className="rounded-lg bg-gray-50 p-3">
                  {youtube[l.id].title}: {youtube[l.id].subscribers === null ? "subscribers hidden" : `${count(youtube[l.id].subscribers as number)} subscribers`} ·{" "}
                  {count(youtube[l.id].videos)} videos · {count(youtube[l.id].totalViews)} views in total
                </p>
              )}
              <div className="flex gap-2">
                <button className={btn} disabled={!(l.proofIds ?? []).length} onClick={() => run(() => channelMarket.admin.reviewListing(l.id, { status: "approved", statsChecked: !!checks[l.id] }))}>Approve</button>
                <button className={btn} onClick={() => withReason((note) => channelMarket.admin.reviewListing(l.id, { status: "rejected", note }))}>Reject</button>
              </div>
            </div>
          ) : (
            <button className={`${btn} mt-3`} onClick={() => withReason((note) => channelMarket.admin.reviewListing(l.id, { status: "rejected", note }))}>Take down</button>
          )}
        </div>
      ))}

      <h2 className="text-xl font-bold text-white">Paid orders ({orders.length})</h2>
      {orders.map((o) => (
        <div key={o.id} className={box}>
          <b>{o.listingTitle}</b> <span className="text-sm text-gray-500">{money(o.amount, "INR")} · commission {money(o.commission, "INR")} · {o.status.replace("_", " ")}</span>
          {o.problemNote && <p className="text-sm text-red-700">Problem: {o.problemNote}</p>}
          <p className="text-sm text-gray-600">Buyer&apos;s Google account: {o.buyerGoogleEmail}</p>
          <div className="mt-2 flex gap-2">
            {(o.status === "handed_over" || o.status === "disputed") && (
              <button className={btn} onClick={() => { if (window.confirm(`Pay the seller ${money(o.sellerAmount, "INR")}? This cannot be undone.`)) run(() => channelMarket.admin.release(o.id)); }}>Pay seller</button>
            )}
            {(o.status === "paid" || o.status === "handed_over" || o.status === "disputed") && (
              <button className={btn} onClick={() => { if (window.confirm(`Refund ${money(o.amount, "INR")} to the buyer? This cannot be undone.`)) run(() => channelMarket.admin.refund(o.id)); }}>Refund buyer</button>
            )}
          </div>
        </div>
      ))}

      <h2 className="text-xl font-bold text-white">Buy requests ({requests.length})</h2>
      {requests.map((r) => (
        <div key={r.id} className={`${box} flex flex-wrap items-center justify-between gap-3`}>
          <div>
            <b>{r.listingTitle}</b> <span className="text-sm text-gray-500">seller {r.sellerName}</span>
            <p className="text-sm text-gray-600">Buyer: {r.buyerEmail ?? r.buyerId} · {r.message || "No message"}</p>
          </div>
          <select aria-label="Request status" value={r.status} onChange={(e) => run(() => channelMarket.admin.setRequest(r.id, e.target.value))} className="rounded-lg border border-gray-200 p-2 text-sm">
            <option value="new">New</option><option value="contacted">Contacted</option><option value="closed">Closed</option>
          </select>
        </div>
      ))}
    </div>
  );
}
