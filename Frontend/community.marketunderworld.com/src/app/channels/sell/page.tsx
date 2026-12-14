"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ApiError, CATEGORIES, channelMarket, money, platformName, proofUrl, type BuyRequest, type KycState, type Listing, type Seller } from "@/lib/api/channel-market";
import { prepareImage } from "@/lib/api/media";

const input = "mt-1 w-full rounded-lg border border-white/10 bg-black p-2.5 text-white";
const card = "rounded-xl border border-white/10 bg-white/[0.03] p-5";
const primary = "rounded-lg bg-green-500 px-4 py-2 font-bold text-black disabled:opacity-60";

type Field = [name: string, label: string, type?: "number" | "text", placeholder?: string];
const FIELDS: Field[] = [
  ["channelUrl", "Channel or profile address (only platforms enabled for you)", "text", "https://youtube.com/@yourname"],
  ["title", "Channel or page name"],
  ["niche", "Niche", "text", "Gaming, finance, cooking…"],
  ["language", "Main language"],
  ["subscribers", "Subscribers or followers", "number"],
  ["videos", "Number of videos or posts", "number"],
  ["views90d", "Views, last 3 months", "number"],
  ["watchHours90d", "Watch hours, last 3 months (0 if not YouTube)", "number"],
  ["subscribersGained90d", "Audience gained, last 3 months", "number"],
  ["revenue90d", "Earnings, last 3 months (0 if none)", "number"],
  ["price", "Your price", "number"],
];

export default function SellPage() {
  const [kyc, setKyc] = useState<KycState | null>(null);
  const [seller, setSeller] = useState<Seller | null>(null);
  const [listings, setListings] = useState<Listing[]>([]);
  const [requests, setRequests] = useState<BuyRequest[]>([]);
  const [error, setError] = useState<Error | null>(null);
  const [busy, setBusy] = useState(false);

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
    try { await action(); await load(); return true; } catch (e) { setError(e as Error); return false; } finally { setBusy(false); }
  };

  const saveProfile = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    run(() => channelMarket.saveSeller({ handle: f.handle, displayName: f.displayName, country: f.country, about: f.about, acceptTerms: f.acceptTerms === "on" }));
  };

  const addListing = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    const body = { ...Object.fromEntries(data), monetised: data.get("monetised") === "on" };
    if (await run(() => channelMarket.createListing(body))) form.reset();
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

  return (
    <main className="min-h-screen bg-[#050508] px-4 py-24 text-gray-200">
      <div className="mx-auto max-w-3xl space-y-6">
        <h1 className="text-3xl font-black text-white">Sell your channel</h1>
        {signedOut && (
          <div className={card}>
            <h2 className="font-bold text-white">Sell your YouTube channel or social account in 4 steps</h2>
            <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm text-gray-300">
              <li>Create a free account, or sign in.</li>
              <li>Fill in your store name and country, then tap Apply to sell.</li>
              <li>After Hell Road approves you, add your channel and its price.</li>
              <li>Upload screenshots of your dashboard. We check them and publish your listing.</li>
            </ol>
            <p className="mt-3 text-sm text-gray-400">YouTube is open to every approved seller. For Instagram, Facebook or TikTok, ask from your seller panel.</p>
            <div className="mt-4 flex flex-wrap gap-3">
              <Link href="/auth/registration?redirect=/channels/sell" className={primary}>Create account</Link>
              <Link href="/auth/signin?redirect=/channels/sell" className="rounded-lg border border-white/20 px-4 py-2 text-sm font-semibold">Sign in</Link>
            </div>
          </div>
        )}
        {error && !signedOut && <p role="alert" className="rounded-lg border border-red-500/40 p-3 text-red-400">{error.message}</p>}
        {!kyc && !error && <p className="text-gray-500">Loading…</p>}

        {kyc && !kyc.approved && (kyc.required || kyc.requiredFrom) && (
          <div className={card}>
            <h2 className="font-bold text-white">
              {kyc.required ? "Verify your identity to sell" : `Please verify your identity by ${new Date(kyc.requiredFrom as string).toLocaleDateString("en-IN", { dateStyle: "long" })}`}
            </h2>
            <p className="mt-1 text-sm text-gray-400">
              {kyc.status === "submitted" ? "Your documents are being reviewed." : "Sellers need KYC (identity verification)."}{" "}
              Use your PAN card, passport or driving licence. Please do not upload your Aadhaar card.
            </p>
            <Link href="/kyc" className={`${primary} mt-3 inline-block`}>Open KYC</Link>
          </div>
        )}

        {kyc && (kyc.approved || !kyc.required) && (
          <form onSubmit={saveProfile} className={`${card} space-y-3`} key={seller?.status ?? "new"}>
            <h2 className="font-bold text-white">Your store {seller && <span className="text-xs uppercase text-gray-400">· {seller.status}</span>}</h2>
            {seller?.reviewNote && <p className="text-sm text-yellow-300">{seller.reviewNote}</p>}
            <label className="block text-sm">Store address (community.marketunderworld.com/channels/…)
              <input name="handle" required minLength={3} maxLength={30} defaultValue={seller?.handle} className={input} />
            </label>
            <label className="block text-sm">Creator name<input name="displayName" required maxLength={80} defaultValue={seller?.displayName} className={input} /></label>
            <label className="block text-sm">Country code (IN for India)
              <input name="country" required minLength={2} maxLength={2} defaultValue={seller?.country ?? "IN"} className={input} />
            </label>
            <label className="block text-sm">About you<textarea name="about" maxLength={600} rows={3} defaultValue={seller?.about ?? ""} className={input} /></label>
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" name="acceptTerms" required className="mt-1" />
              <span>I accept the <Link href="/channels/terms" target="_blank" className="underline">seller terms</Link>.</span>
            </label>
            <button disabled={busy} className={primary}>{seller ? "Save and send for review" : "Apply to sell"}</button>
            {seller && <p className="text-xs text-gray-500">Saving a change hides your store until Hell Road approves it again.</p>}
            {seller?.status === "verified" && seller.certificateNo && (
              <p className="text-sm">
                <Link href={`/channels/${seller.handle}`} className="underline">Open your store</Link> ·{" "}
                <Link href={`/channels/certificate/${seller.certificateNo}`} className="underline">Your certificate</Link>
              </p>
            )}
          </form>
        )}

        {seller?.status === "verified" && (
          <div className={card}>
            <h2 className="font-bold text-white">Platforms you can sell</h2>
            <p className="mt-1 text-sm text-gray-400">YouTube is open. Ask us to enable the others; you can list them once we do.</p>
            <ul className="mt-3 space-y-2 text-sm">
              {["instagram", "facebook", "tiktok"].filter((p) => p !== "tiktok" || seller.country !== "IN").map((p) => (
                <li key={p} className="flex items-center justify-between gap-3">
                  <span>{platformName(p)}</span>
                  {seller.enabledPlatforms?.includes(p) ? <span className="text-green-400">Enabled</span>
                    : seller.requestedPlatforms?.includes(p) ? <span className="text-yellow-300">Waiting for approval</span>
                    : <button disabled={busy} className="underline" onClick={() => run(() => channelMarket.requestPlatform(p))}>Request to enable</button>}
                </li>
              ))}
            </ul>
          </div>
        )}

        {seller?.status === "verified" && (
          <form onSubmit={addListing} className={`${card} grid gap-3 sm:grid-cols-2`}>
            <h2 className="font-bold text-white sm:col-span-2">List a channel</h2>
            {FIELDS.map(([name, label, type, placeholder]) => (
              <label key={name} className="block text-sm">{label}
                <input name={name} type={type ?? "text"} min={0} required placeholder={placeholder} className={input} />
              </label>
            ))}
            <label className="block text-sm">Category
              <select name="category" required defaultValue="" className={input}>
                <option value="" disabled>Pick one</option>
                {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
              </select>
            </label>
            <label className="block text-sm">Currency
              <select name="currency" defaultValue="INR" className={input}>
                {["INR", "USD", "GBP", "EUR", "AED", "SGD", "AUD", "CAD"].map((c) => <option key={c}>{c}</option>)}
              </select>
            </label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="monetised" /> Account is monetised</label>
            <label className="block text-sm sm:col-span-2">Description<textarea name="description" maxLength={2000} rows={4} className={input} /></label>
            <button disabled={busy} className={`${primary} sm:col-span-2`}>Send for approval</button>
          </form>
        )}

        {listings.map((l) => (
          <div key={l.id} className={card}>
            <div className="flex justify-between gap-2">
              <b className="text-white">{l.title}</b>
              <span className="text-xs uppercase text-gray-400">{l.status}</span>
            </div>
            <p className="text-sm text-gray-400">{money(l.price, l.currency)} · {l.channelUrl}</p>
            {l.status === "pending" && (
              <div className="mt-3 space-y-2 text-sm">
                <p className="text-yellow-300">
                  Upload screenshots from your account: dashboard, last 90 days of views and watch hours, revenue if any, audience,
                  monetisation and strikes. At least one is needed for approval. Never include a password or login code.
                </p>
                <div className="flex flex-wrap gap-3">
                  {(l.proofIds ?? []).map((p, i) => (
                    <div key={p} className="text-center">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={proofUrl(l.id, p)} alt={`Screenshot ${i + 1} for ${l.title}`} className="h-24 rounded border border-white/10" />
                      <button disabled={busy} className="underline" onClick={() => run(() => channelMarket.removeProof(l.id, p))}>Remove</button>
                    </div>
                  ))}
                </div>
                <label className="block">Add screenshots (JPEG, PNG or WebP, 8 in total)
                  <input type="file" accept="image/png,image/jpeg,image/webp" multiple disabled={busy} className={input}
                    onChange={(e) => upload(l.id, e.currentTarget)} />
                </label>
              </div>
            )}
            {l.reviewNote && <p className="mt-1 text-sm text-red-300">{l.reviewNote}</p>}
            {(l.status === "approved" || l.status === "pending") && (
              <div className="mt-3 flex gap-3 text-sm">
                {l.status === "approved" && <button disabled={busy} className="underline" onClick={() => run(() => channelMarket.closeListing(l.id, "sold"))}>Mark sold</button>}
                <button disabled={busy} className="underline" onClick={() => run(() => channelMarket.closeListing(l.id, "withdrawn"))}>Remove</button>
              </div>
            )}
          </div>
        ))}

        {requests.length > 0 && (
          <div className={card}>
            <h2 className="font-bold text-white">Buy requests</h2>
            {requests.map((r) => (
              <p key={r.id} className="mt-2 text-sm text-gray-300">{r.listingTitle}: {r.message || "No message"} <span className="text-gray-500">({r.status})</span></p>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
