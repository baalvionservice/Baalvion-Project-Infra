"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Check } from "lucide-react";
import { useSellerType, SellerTypeClosed } from "@/components/seller/seller-type-closed";
import { ApiError, CATEGORIES, channelMarket, money, platformName, proofUrl, type BuyRequest, type KycState, type Listing, type Seller } from "@/lib/api/channel-market";
import { prepareImage } from "@/lib/api/media";
import { BulkUpload } from "@/components/channels/bulk-upload";

const input = "mt-1.5 w-full h-11 rounded-lg border border-white/15 bg-black/60 px-3 text-white placeholder:text-gray-600 outline-none focus:border-red-500 focus:ring-1 focus:ring-red-500";
const area = `${input} h-auto py-2.5`;
const label = "block text-sm font-medium text-gray-200";
const hint = "mt-1 block text-xs font-normal text-gray-500 [overflow-wrap:anywhere]";
const card = "rounded-2xl border border-white/10 bg-white/[0.03] p-5 sm:p-7";
const heading = "text-lg font-bold text-white";
const primary = "inline-flex items-center justify-center rounded-lg bg-red-600 hover:bg-red-700 px-5 py-2.5 font-semibold text-white disabled:opacity-60";
const secondary = "inline-flex items-center justify-center rounded-lg border border-white/20 hover:border-white/40 px-5 py-2.5 font-semibold text-white disabled:opacity-60";

const STEPS = ["Your store", "Add your channel", "Upload screenshots", "Our approval"];
const COUNTRIES: [string, string][] = [["IN", "India"], ["AE", "United Arab Emirates"], ["US", "United States"], ["GB", "United Kingdom"], ["SG", "Singapore"], ["AU", "Australia"], ["CA", "Canada"], ["DE", "Germany"], ["PK", "Pakistan"], ["BD", "Bangladesh"], ["NP", "Nepal"], ["LK", "Sri Lanka"], ["ID", "Indonesia"], ["PH", "Philippines"], ["NG", "Nigeria"], ["ZA", "South Africa"], ["BR", "Brazil"]];
const SELLER_STATE: Record<string, [string, string]> = {
  pending: ["Waiting for approval", "border-amber-500/40 text-amber-300"],
  verified: ["Approved", "border-emerald-500/40 text-emerald-300"],
  rejected: ["Not approved", "border-red-500/40 text-red-300"],
  suspended: ["Suspended", "border-red-500/40 text-red-300"],
};
const LISTING_STATE: Record<string, string> = { pending: "Waiting for review", approved: "Live", reserved: "Reserved by a buyer", rejected: "Not approved", withdrawn: "Removed", sold: "Sold" };

const PAGE = 20;
const FILTERS: [string, string, (l: Listing) => boolean][] = [
  ["all", "All", (l) => l.status !== "withdrawn"],
  ["screens", "Need screenshots", (l) => l.status === "pending" && !(l.proofIds ?? []).length],
  ["pending", "Waiting for review", (l) => l.status === "pending" && !!(l.proofIds ?? []).length],
  ["approved", "Live", (l) => l.status === "approved"],
  ["rejected", "Not approved", (l) => l.status === "rejected"],
  ["sold", "Sold", (l) => l.status === "sold"],
];
const stateOf = (l: Listing) => (l.status === "pending" && !(l.proofIds ?? []).length ? "Needs screenshots" : LISTING_STATE[l.status] ?? l.status);

type Field = [name: string, label: string, type: "number" | "text", placeholder: string, help?: string];
const CHANNEL_FIELDS: Field[] = [
  ["channelUrl", "Channel link", "text", "https://youtube.com/@yourname"],
  ["title", "Channel name", "text", "Name shown to buyers"],
  ["niche", "Niche", "text", "Gaming, finance, cooking…"],
  ["language", "Main language", "text", "Hindi, English…"],
];
const NUMBER_FIELDS: Field[] = [
  ["subscribers", "Subscribers or followers", "number", "0"],
  ["videos", "Videos or posts", "number", "0"],
  ["views90d", "Views, last 3 months", "number", "0"],
  ["watchHours90d", "Watch hours, last 3 months", "number", "0", "Enter 0 if it is not YouTube"],
  ["subscribersGained90d", "New followers, last 3 months", "number", "0"],
  ["revenue90d", "Earnings, last 3 months", "number", "0", "Enter 0 if none"],
];

const Inputs = ({ fields, values }: { fields: Field[]; values?: Listing }) => (
  <>
    {fields.map(([name, text, type, placeholder, help]) => (
      <label key={name} className={label}>{text}
        <input name={name} type={type} min={0} required placeholder={placeholder} defaultValue={values ? String(values[name as keyof Listing] ?? "") : undefined} className={input} />
        {help && <span className={hint}>{help}</span>}
      </label>
    ))}
  </>
);

// Correcting a waiting or refused listing, or changing the price of a live one.
function EditForm({ listing, busy, onSave, onCancel }: { listing: Listing; busy: boolean; onSave: (data: Record<string, unknown>) => void; onCancel: () => void }) {
  const live = listing.status === "approved";
  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    onSave(live ? { price: data.get("price") } : { ...Object.fromEntries(data), monetised: data.get("monetised") === "on" });
  };
  return (
    <form onSubmit={submit} className="mt-4 space-y-4 border-t border-white/10 pt-4">
      {!live && (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Inputs fields={CHANNEL_FIELDS.slice(1)} values={listing} />
            <label className={label}>Category
              <select name="category" required defaultValue={listing.category} className={input}>
                {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
              </select>
            </label>
            <Inputs fields={NUMBER_FIELDS} values={listing} />
          </div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="monetised" defaultChecked={listing.monetised} className="h-4 w-4 accent-red-600" /> This account is monetised</label>
          <input type="hidden" name="currency" value={listing.currency} />
          <label className={label}>Description<textarea name="description" maxLength={2000} rows={3} defaultValue={listing.description ?? ""} className={area} /></label>
        </>
      )}
      <label className={label}>Your price ({listing.currency})<input name="price" type="number" min={1} required defaultValue={listing.price} className={input} /></label>
      <div className="flex gap-3">
        <button disabled={busy} className={primary}>{listing.status === "rejected" ? "Save and send again" : "Save"}</button>
        <button type="button" className={secondary} onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}

function Steps({ current }: { current: number }) {
  return (
    <ol aria-label="Your progress" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {STEPS.map((s, i) => (
        <li key={s} aria-current={i === current ? "step" : undefined}
          className={`flex items-center gap-2 rounded-xl border p-3 text-sm ${i < current ? "border-emerald-600/40 text-emerald-300" : i === current ? "border-red-500 bg-red-500/10 font-semibold text-white" : "border-white/10 text-gray-500"}`}>
          <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs ${i < current ? "bg-emerald-600 text-white" : i === current ? "bg-red-600 text-white" : "bg-white/10"}`}>
            {i < current ? <Check className="h-3.5 w-3.5" /> : i + 1}
          </span>
          {s}
        </li>
      ))}
    </ol>
  );
}

export default function SellPage() {
  const [kyc, setKyc] = useState<KycState | null>(null);
  const [seller, setSeller] = useState<Seller | null>(null);
  const channelsType = useSellerType("channels");
  const [listings, setListings] = useState<Listing[]>([]);
  const [requests, setRequests] = useState<BuyRequest[]>([]);
  const [error, setError] = useState<Error | null>(null);
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState("all");
  const [page, setPage] = useState(0);
  const [editing, setEditing] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    try {
      const me = await channelMarket.me();
      setKyc(me.kyc);
      setSeller(me.seller);
      if (me.seller) {
        const [l, r] = await Promise.all([channelMarket.myListings(), channelMarket.myRequests()]);
        setListings(l);
        setRequests(r);
      }
    } catch (e) {
      setError(e as Error);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    setNotice("");
    try { await action(); await load(); return true; } catch (e) { setError(e as Error); return false; } finally { setBusy(false); }
  };

  const saveProfile = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    run(() => channelMarket.saveSeller({ handle: f.handle, displayName: f.displayName, country: f.country, about: f.about, acceptTerms: f.acceptTerms === "on" }))
      .then((saved) => { if (saved) { setNotice("Store saved. Now add your channel."); window.scrollTo({ top: 0, behavior: "smooth" }); } });
  };

  const addListing = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    const body = { ...Object.fromEntries(data), monetised: data.get("monetised") === "on" };
    if (await run(() => channelMarket.createListing(body))) {
      form.reset();
      // The new listing is at the top of the page, far above this form.
      setFilter("screens");
      setPage(0);
      setNotice("Saved. Now add screenshots to it.");
      document.getElementById("listings")?.scrollIntoView({ behavior: "smooth" });
    }
  };

  const upload = async (listingId: string, input: HTMLInputElement) => {
    const files = Array.from(input.files ?? []);
    input.value = "";
    await run(async () => {
      for (const file of files) {
        // Shrinks big phone screenshots before sending them.
        await channelMarket.addProof(listingId, await prepareImage(file));
      }
    });
  };

  const signedOut = error instanceof ApiError && error.status === 401;
  const approved = seller?.status === "verified";
  // A waiting seller adds channels straight away; the store and channel are approved together.
  const canList = approved || seller?.status === "pending";
  const needsScreens = listings.some((l) => l.status === "pending" && !(l.proofIds ?? []).length);
  const step = !seller ? 0 : listings.length === 0 ? 1 : approved && listings.some((l) => l.status === "approved" || l.status === "sold") ? STEPS.length : needsScreens ? 2 : 3;
  const state = seller ? SELLER_STATE[seller.status] : null;
  const mayApply = kyc && (kyc.approved || !kyc.required);
  const closedToNew = !channelsType.open && !seller;
  const matching = listings.filter(FILTERS.find(([key]) => key === filter)![2]);
  const pages = Math.max(1, Math.ceil(matching.length / PAGE));
  const current = Math.min(page, pages - 1);
  const visible = matching.slice(current * PAGE, (current + 1) * PAGE);

  return (
    <main className="min-h-screen bg-[#0B0C0F] px-4 pb-24 pt-28 text-gray-200">
      <div className="mx-auto max-w-3xl space-y-6">
        <header>
          <p className="text-sm font-semibold uppercase tracking-widest text-red-400">Seller panel</p>
          <h1 className="mt-1 text-3xl font-bold text-white">Sell your channel or social account</h1>
          <p className="mt-2 text-gray-400">YouTube is open to every approved seller. Instagram, Facebook and TikTok can be enabled on request.</p>
        </header>

        {signedOut && (
          <>
            <Steps current={0} />
            <div className={card}>
              <h2 className={heading}>How it works</h2>
              <ol className="mt-3 list-decimal space-y-2 pl-5 text-gray-300">
                <li>Create a free account, or sign in.</li>
                <li>Set up your store: name and country.</li>
                <li>Add your channel and its price.</li>
                <li>Upload screenshots of your dashboard. We check everything once and publish your listing.</li>
              </ol>
              <div className="mt-5 flex flex-wrap gap-3">
                <Link href="/auth/registration?redirect=/channels/sell" className={primary}>Create account</Link>
                <Link href="/auth/signin?redirect=/channels/sell" className={secondary}>Sign in</Link>
              </div>
            </div>
          </>
        )}

        {/* Fixed, so a problem with a card far down the page is still seen. */}
        <div className="fixed inset-x-0 top-24 z-50 mx-auto max-w-xl px-4">
          {error && !signedOut && (
            <p role="alert" className="flex items-start gap-3 rounded-xl border border-red-500/60 bg-red-950 p-4 text-red-200 shadow-xl">
              <span className="flex-1">{error.message}</span>
              <button className="underline" onClick={() => setError(null)}>Close</button>
            </p>
          )}
          {notice && !error && (
            <p role="status" className="flex items-start gap-3 rounded-xl border border-emerald-500/60 bg-emerald-950 p-4 text-emerald-200 shadow-xl">
              <span className="flex-1">{notice}</span>
              <button className="underline" onClick={() => setNotice("")}>Close</button>
            </p>
          )}
        </div>
        {!kyc && !error && <p className="text-gray-500">Loading…</p>}

        {kyc && <Steps current={step} />}

        {seller && state && (
          <div role="status" className={`rounded-xl border p-4 ${state[1]}`}>
            <p className="font-semibold">{seller.status === "pending" ? "Sent for approval. You do not need to wait." : state[0]}</p>
            <p className="mt-1 text-sm text-gray-300">
              {seller.status === "pending" && (!listings.length ? "Carry on and add all your channels now. We check your store and channels together."
                : needsScreens ? "Add screenshots to your channel so we can check it." : "Everything is with us. Come back to this page to see the decision.")}
              {approved && (listings.length ? "Your store is open. Manage your listings below." : "Your store is open. Add your first channel below.")}
              {(seller.status === "rejected" || seller.status === "suspended") && "See the note below, or contact support."}
            </p>
            {canList && !listings.length && (
              <button type="button" className={`${primary} mt-3`} onClick={() => document.getElementById("listings")?.scrollIntoView({ behavior: "smooth" })}>Add your channels now</button>
            )}
            {seller.reviewNote && <p className="mt-2 text-sm text-gray-200">{seller.reviewNote}</p>}
            {approved && seller.certificateNo && (
              <p className="mt-2 text-sm text-gray-300">
                <Link href={`/channels/${seller.handle}`} className="underline">Open your store</Link> ·{" "}
                <Link href={`/channels/certificate/${seller.certificateNo}`} className="underline">Your certificate</Link>
              </p>
            )}
          </div>
        )}

        {kyc && !kyc.approved && (kyc.required || kyc.requiredFrom) && (
          <div className={card}>
            <h2 className={heading}>
              {kyc.required ? "Verify your identity to sell" : `Please verify your identity by ${new Date(kyc.requiredFrom as string).toLocaleDateString("en-IN", { dateStyle: "long" })}`}
            </h2>
            <p className="mt-1 text-sm text-gray-400">
              {kyc.status === "submitted" ? "Your documents are being reviewed." : "Sellers need KYC (identity verification)."}{" "}
              Use your PAN card, passport or driving licence. Please do not upload your Aadhaar card.
            </p>
            <Link href="/kyc" className={`${primary} mt-3`}>Open KYC</Link>
          </div>
        )}

        {requests.length > 0 && (
          <div className="rounded-2xl border border-emerald-500/40 bg-emerald-500/5 p-5 sm:p-7">
            <h2 className={heading}>Buyers interested ({requests.length})</h2>
            <p className="mt-1 text-sm text-gray-400">Hell Road contacts the buyer. You do not need to do anything yet.</p>
            <div className="mt-2 max-h-56 overflow-auto">
              {requests.map((r) => (
                <p key={r.id} className="mt-2 text-sm text-gray-200"><b>{r.listingTitle}</b>: {r.message || "No message"} <span className="text-gray-500">· {new Date(r.createdAt).toLocaleDateString("en-IN")}</span></p>
              ))}
            </div>
          </div>
        )}

        <span id="listings" className="block scroll-mt-28" />
        {canList && <BulkUpload onDone={load} />}

        {listings.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {FILTERS.map(([key, text, test]) => (
              <button key={key} aria-pressed={filter === key} onClick={() => { setFilter(key); setPage(0); }}
                className={`rounded-lg border px-3 py-1.5 text-sm ${filter === key ? "border-red-500 bg-red-500/10 text-white" : "border-white/15 text-gray-400"}`}>
                {text} ({listings.filter(test).length})
              </button>
            ))}
          </div>
        )}

        {listings.length > 0 && visible.length === 0 && <p className="text-sm text-gray-500">Nothing in this list.</p>}
        {visible.map((l) => (
          <div key={l.id} className={card}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <h2 className={heading}>{l.title}</h2>
              <span className="rounded-full border border-white/15 px-3 py-1 text-xs text-gray-300">{stateOf(l)}</span>
            </div>
            <p className="mt-1 break-all text-sm text-gray-400">{money(l.price, l.currency)} · {l.channelUrl}</p>
            {l.status === "pending" && (
              <div className="mt-4 space-y-3 text-sm">
                <p className="text-gray-300">
                  Upload screenshots of your dashboard: views and watch hours for the last 90 days, earnings if any, audience,
                  monetisation and strikes. We need at least one. <strong className="text-white">Never include a password or login code.</strong>
                </p>
                {(l.proofIds ?? []).length > 0 && (
                  <div className="flex flex-wrap gap-3">
                    {(l.proofIds ?? []).map((p, i) => (
                      <div key={p} className="text-center">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={proofUrl(l.id, p)} loading="lazy" alt={`Screenshot ${i + 1} for ${l.title}`} className="h-24 rounded-lg border border-white/10" />
                        <button disabled={busy} className="mt-1 underline" onClick={() => run(() => channelMarket.removeProof(l.id, p))}>Remove</button>
                      </div>
                    ))}
                  </div>
                )}
                <label className="block cursor-pointer rounded-xl border border-dashed border-white/25 p-5 text-center hover:border-red-500 focus-within:border-red-500">
                  <span className="font-semibold text-white">{busy ? "Working…" : "Choose screenshots"}</span>
                  <span className={hint}>JPEG, PNG or WebP, up to 8</span>
                  <input type="file" accept="image/png,image/jpeg,image/webp" multiple disabled={busy} className="sr-only" onChange={(e) => upload(l.id, e.currentTarget)} />
                </label>
              </div>
            )}
            {l.reviewNote && <p className="mt-2 text-sm text-red-300">{l.reviewNote}</p>}
            {canList && ["approved", "pending", "rejected"].includes(l.status) && (
              <div className="mt-4 flex flex-wrap gap-4 text-sm">
                <button disabled={busy} className="underline" onClick={() => setEditing(editing === l.id ? "" : l.id)}>
                  {l.status === "approved" ? "Change price" : l.status === "rejected" ? "Fix and send again" : "Edit details"}
                </button>
                {l.status === "approved" && <Link href={`/channels/listing/${l.id}`} className="underline">View as buyer</Link>}
                {l.status === "approved" && <button disabled={busy} className="underline" onClick={() => { if (window.confirm(`Mark "${l.title}" as sold? This cannot be undone.`)) run(() => channelMarket.closeListing(l.id, "sold")); }}>Mark as sold</button>}
                <button disabled={busy} className="text-gray-400 underline" onClick={() => { if (window.confirm(`Remove "${l.title}"? This cannot be undone.`)) run(() => channelMarket.closeListing(l.id, "withdrawn")); }}>Remove listing</button>
              </div>
            )}
            {editing === l.id && (
              <EditForm listing={l} busy={busy} onCancel={() => setEditing("")}
                onSave={async (data) => { if (await run(() => channelMarket.updateListing(l.id, data))) { setEditing(""); setNotice("Changes saved."); } }} />
            )}
          </div>
        ))}

        {pages > 1 && (
          <nav aria-label="Listing pages" className="flex items-center justify-center gap-3 text-sm">
            <button className={secondary} disabled={current === 0} onClick={() => setPage(current - 1)}>Previous</button>
            <span>Page {current + 1} of {pages}</span>
            <button className={secondary} disabled={current >= pages - 1} onClick={() => setPage(current + 1)}>Next</button>
          </nav>
        )}

        {canList && (
          <details className={card}>
          <summary className={`${heading} cursor-pointer`}>Or add one channel by hand</summary>
          <form onSubmit={addListing} className="mt-4 space-y-6">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Inputs fields={CHANNEL_FIELDS} />
              <label className={label}>Category
                <select name="category" required defaultValue="" className={input}>
                  <option value="" disabled>Pick one</option>
                  {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
                </select>
              </label>
            </div>
            <div>
              <h3 className="font-semibold text-white">Numbers from your dashboard</h3>
              <div className="mt-3 grid gap-4 sm:grid-cols-2">
                <Inputs fields={NUMBER_FIELDS} />
              </div>
              <label className="mt-4 flex items-center gap-2 text-sm"><input type="checkbox" name="monetised" className="h-4 w-4 accent-red-600" /> This account is monetised</label>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className={label}>Your price<input name="price" type="number" min={0} required placeholder="0" className={input} /></label>
              <label className={label}>Currency
                <select name="currency" defaultValue="INR" className={input}>
                  {["INR", "USD", "GBP", "EUR", "AED", "SGD", "AUD", "CAD"].map((c) => <option key={c}>{c}</option>)}
                </select>
              </label>
              <label className={`${label} sm:col-span-2`}>Description<textarea name="description" maxLength={2000} rows={4} placeholder="What makes this channel worth buying?" className={area} /></label>
            </div>
            <div>
              <button disabled={busy} className={primary}>Save and add screenshots</button>
              <span className={hint}>Next you upload screenshots. We review the listing after that.</span>
            </div>
          </form>
          </details>
        )}

        {canList && seller && (
          <div className={card}>
            <h2 className={heading}>Other platforms</h2>
            <p className="mt-1 text-sm text-gray-400">Ask us to enable these; you can list on them once we do.</p>
            <ul className="mt-3 divide-y divide-white/10 text-sm">
              {["instagram", "facebook", "tiktok"].filter((p) => p !== "tiktok" || seller.country !== "IN").map((p) => (
                <li key={p} className="flex items-center justify-between gap-3 py-2.5">
                  <span>{platformName(p)}</span>
                  {seller.enabledPlatforms?.includes(p) ? <span className="text-emerald-300">Enabled</span>
                    : seller.requestedPlatforms?.includes(p) ? <span className="text-amber-300">Waiting for approval</span>
                    : <button disabled={busy} className="underline" onClick={() => run(() => channelMarket.requestPlatform(p))}>Request to enable</button>}
                </li>
              ))}
            </ul>
          </div>
        )}

        {closedToNew && <SellerTypeClosed what="channels" note={channelsType.note} />}

        {mayApply && !closedToNew && (
          <details className={card} open={!seller} key={seller?.status ?? "new"}>
          <summary className={`${heading} cursor-pointer`}>{seller ? "Edit store details" : "Set up your store"}</summary>
          <form onSubmit={saveProfile} className="mt-4 space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className={label}>Creator name<input name="displayName" required maxLength={80} defaultValue={seller?.displayName} placeholder="Name buyers will see" className={input} /></label>
              <label className={label}>Store link name
                <input name="handle" required minLength={3} maxLength={30} defaultValue={seller?.handle} placeholder="yourname" className={input} />
                <span className={hint}>Your page: community.marketunderworld.com/channels/yourname</span>
              </label>
              <label className={label}>Country
                <select name="country" required defaultValue={seller?.country ?? "IN"} className={input}>
                  {seller?.country && !COUNTRIES.some(([code]) => code === seller.country) && <option value={seller.country}>{seller.country}</option>}
                  {COUNTRIES.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
                </select>
              </label>
              <label className={`${label} sm:col-span-2`}>About you<textarea name="about" maxLength={600} rows={3} defaultValue={seller?.about ?? ""} placeholder="Optional" className={area} /></label>
            </div>
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" name="acceptTerms" required className="mt-0.5 h-4 w-4 accent-red-600" />
              <span>I accept the <Link href="/channels/terms" target="_blank" className="underline">seller terms</Link>.</span>
            </label>
            <div>
              <button disabled={busy} className={primary}>{seller ? "Save and send for review" : "Apply to sell"}</button>
              {seller && <span className={hint}>Saving a change hides your store until Hell Road approves it again.</span>}
            </div>
          </form>
          </details>
        )}
      </div>
    </main>
  );
}
