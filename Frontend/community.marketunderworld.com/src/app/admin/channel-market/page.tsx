"use client";

import { useCallback, useEffect, useState } from "react";
import { channelMarket, count, money, platformName, proofUrl, type BuyRequest, type ChannelOrder, type Listing, type Seller, type YoutubeCheck } from "@/lib/api/channel-market";

const box = "bg-white text-gray-900 rounded-xl border border-gray-100 p-5";
const btn = "rounded-lg border border-gray-200 px-3 py-1.5 text-sm hover:bg-gray-50 disabled:opacity-50";
const PAGE = 20;
const toggle = (set: Set<string>, id: string) => {
  const next = new Set(set);
  if (!next.delete(id)) next.add(id);
  return next;
};

export default function AdminChannelMarketPage() {
  const [sellers, setSellers] = useState<Seller[]>([]);
  const [listings, setListings] = useState<Listing[]>([]);
  const [requests, setRequests] = useState<BuyRequest[]>([]);
  const [orders, setOrders] = useState<ChannelOrder[]>([]);
  const [platformAsks, setPlatformAsks] = useState<Seller[]>([]);
  const [view, setView] = useState<"pending" | "live" | "refused">("pending");
  const [readyOnly, setReadyOnly] = useState(true);
  const [checks, setChecks] = useState<Record<string, boolean>>({});
  const [error, setError] = useState("");
  const [youtube, setYoutube] = useState<Record<string, YoutubeCheck>>({});
  const [approvedSellers, setApprovedSellers] = useState<Seller[]>([]);
  const [sellerId, setSellerId] = useState("");
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [shown, setShown] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setError("");
      const [s, l, r, o, a, v] = await Promise.all([
        channelMarket.admin.sellers(view === "pending" ? "pending" : view === "live" ? "verified" : "rejected,suspended"),
        channelMarket.admin.listings(view === "pending" ? "pending" : view === "live" ? "approved" : "rejected", sellerId, page * PAGE, PAGE, view === "pending" && readyOnly),
        channelMarket.admin.requests(),
        channelMarket.admin.orders(),
        channelMarket.admin.platformRequests(),
        channelMarket.admin.sellers("verified"),
      ]);
      setSellers(s);
      setListings(l.items);
      setTotal(l.total);
      setApprovedSellers(v);
      // Approving the last channels of a page leaves it empty: step back.
      if (!l.items.length && page > 0) setPage(Math.max(0, Math.ceil(l.total / PAGE) - 1));
      setRequests(r);
      setOrders(o);
      setPlatformAsks(a);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [view, sellerId, page, readyOnly]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { setSelected(new Set()); }, [view, sellerId, page, readyOnly]);

  const approvable = listings.filter((l) => (l.proofIds ?? []).length > 0);
  const approveSelected = async () => {
    if (!window.confirm(`Approve ${selected.size} channels? Buyers will see them.`)) return;
    setBusy(true);
    try {
      const result = await channelMarket.admin.approveListings([...selected].map((id) => ({ id, statsChecked: !!checks[id] })));
      setSelected(new Set());
      await load();
      if (result.failed.length) setError(`${result.approved} approved, ${result.failed.length} not: ${result.failed.map((f) => f.message).join("; ")}`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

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
        {(["pending", "live", "refused"] as const).map((s) => (
          <button key={s} onClick={() => { setView(s); setPage(0); }} className={`rounded-lg border px-4 py-2 text-sm ${view === s ? "border-fuchsia-600 bg-fuchsia-600 text-white" : "border-white/10 text-gray-400"}`}>{s === "pending" ? "Waiting" : s === "live" ? "Approved" : "Refused"}</button>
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
            ) : view === "live" ? (
              <button className={btn} onClick={() => withReason((note) => channelMarket.admin.reviewSeller(s.id, { status: "suspended", note }))}>Suspend</button>
            ) : (
              <>
                <span className="self-center text-sm text-gray-500">{s.status === "suspended" ? "Suspended" : "Rejected"}{s.reviewNote ? `: ${s.reviewNote}` : ""}</span>
                <button className={btn} onClick={() => run(() => channelMarket.admin.reviewSeller(s.id, { status: "verified" }))}>Approve again</button>
              </>
            )}
          </div>
        </div>
      ))}

      <h2 className="text-xl font-bold text-white">Channels ({total})</h2>
      <div className="flex flex-wrap items-center gap-3 text-sm text-gray-300">
        <label>Seller
          <select value={sellerId} onChange={(e) => { setSellerId(e.target.value); setPage(0); }} className="ml-2 rounded-lg border border-white/10 bg-black p-2 text-white">
            <option value="">All sellers</option>
            {approvedSellers.map((s) => <option key={s.id} value={s.id}>{s.displayName} (/{s.handle})</option>)}
          </select>
        </label>
        {view === "pending" && (
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={readyOnly} onChange={(e) => { setReadyOnly(e.target.checked); setPage(0); }} />
            Only channels with screenshots
          </label>
        )}
        {view === "pending" && approvable.length > 0 && (
          <>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={selected.size === approvable.length} onChange={(e) => setSelected(new Set(e.target.checked ? approvable.map((l) => l.id) : []))} />
              Select all on this page
            </label>
            <button disabled={busy || !selected.size} onClick={approveSelected} className="rounded-lg bg-fuchsia-600 px-4 py-2 font-semibold text-white disabled:opacity-40">
              {busy ? "Approving…" : `Approve selected (${selected.size})`}
            </button>
          </>
        )}
      </div>
      {listings.map((l) => (
        <div key={l.id} className={box}>
          {view === "pending" && (
            <input type="checkbox" aria-label={`Select ${l.title}`} className="mr-2 h-4 w-4 align-middle" disabled={!(l.proofIds ?? []).length}
              checked={selected.has(l.id)} onChange={() => setSelected((s) => toggle(s, l.id))} />
          )}
          <b>{l.title}</b> <span className="text-sm text-gray-500">{platformName(l.platform)} · {l.seller?.displayName} · {l.niche} · {money(l.price, l.currency)}</span>
          <p><a href={l.channelUrl} target="_blank" rel="noopener noreferrer" className="break-all text-sm text-blue-600 underline">{l.channelUrl}</a></p>
          <p className="text-sm text-gray-600">
            {count(l.subscribers)} subscribers · {count(l.views90d)} views, {count(l.watchHours90d)} watch hours, {money(l.revenue90d, l.currency)} earned in 3 months
          </p>
          {view === "pending" ? (
            <div className="mt-3 space-y-2 text-sm">
              {(l.proofIds ?? []).length === 0 && <p className="text-amber-700">No screenshots uploaded yet.</p>}
              {(l.proofIds ?? []).length > 0 && (
                <button className={btn} aria-expanded={shown.has(l.id)} onClick={() => setShown((s) => toggle(s, l.id))}>
                  {shown.has(l.id) ? "Hide" : "Show"} screenshots ({(l.proofIds ?? []).length})
                </button>
              )}
              <div className="flex flex-wrap gap-3">
                {shown.has(l.id) && (l.proofIds ?? []).map((p, i) => (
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
                <button className={btn} disabled={!(l.proofIds ?? []).length} onClick={() => run(() => channelMarket.admin.reviewListing(l.id, { status: "approved", statsChecked: !!checks[l.id] }))}>{l.seller?.status === "pending" ? "Approve channel and seller" : "Approve"}</button>
                <button className={btn} onClick={() => withReason((note) => channelMarket.admin.reviewListing(l.id, { status: "rejected", note }))}>Reject</button>
              </div>
            </div>
          ) : view === "live" ? (
            <button className={`${btn} mt-3`} onClick={() => withReason((note) => channelMarket.admin.reviewListing(l.id, { status: "rejected", note }))}>Take down</button>
          ) : (
            <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
              <span className="text-red-700">{l.reviewNote}</span>
              <button className={btn} disabled={!(l.proofIds ?? []).length} onClick={() => run(() => channelMarket.admin.reviewListing(l.id, { status: "approved" }))}>Approve</button>
            </div>
          )}
        </div>
      ))}

      {total > PAGE && (
        <nav aria-label="Channel pages" className="flex items-center gap-3 text-sm text-gray-300">
          <button className="rounded-lg border border-white/20 px-4 py-2 disabled:opacity-40" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>Previous</button>
          <span>Page {page + 1} of {Math.ceil(total / PAGE)}</span>
          <button className="rounded-lg border border-white/20 px-4 py-2 disabled:opacity-40" disabled={(page + 1) * PAGE >= total} onClick={() => setPage((p) => p + 1)}>Next</button>
        </nav>
      )}

      <h2 className="text-xl font-bold text-white">Paid orders ({orders.length})</h2>
      {orders.map((o) => (
        <div key={o.id} className={box}>
          <b>{o.listingTitle}</b> <span className="text-sm text-gray-500">{money(o.amount, "USD")} · commission {money(o.commission, "USD")} · {o.status.replace("_", " ")}</span>
          {o.problemNote && <p className="text-sm text-red-700">Problem: {o.problemNote}</p>}
          <p className="text-sm text-gray-600">Buyer&apos;s Google account: {o.buyerGoogleEmail}</p>
          <div className="mt-2 flex gap-2">
            {(o.status === "handed_over" || o.status === "disputed") && (
              <button className={btn} onClick={() => { if (window.confirm(`Pay the seller ${money(o.sellerAmount, "USD")}? This cannot be undone.`)) run(() => channelMarket.admin.release(o.id)); }}>Pay seller</button>
            )}
            {(o.status === "paid" || o.status === "handed_over" || o.status === "disputed") && (
              <button className={btn} onClick={() => { if (window.confirm(`Refund ${money(o.amount, "USD")} to the buyer? This cannot be undone.`)) run(() => channelMarket.admin.refund(o.id)); }}>Refund buyer</button>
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
