"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { ApiError, channelMarket, type Checkout } from "@/lib/api/channel-market";

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

function loadRazorpay(): Promise<boolean> {
  return new Promise((resolve) => {
    if (window.Razorpay) {
      resolve(true);
      return;
    }
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export function BuyNow({ listingId, price }: { listingId: string; price: string }) {
  const path = usePathname();
  const [email, setEmail] = useState("");
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [paid, setPaid] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const signedOut = error instanceof ApiError && error.status === 401;

  const open = (checkout: Checkout) => {
    if (!window.Razorpay) return;
    new window.Razorpay({
      key: checkout.keyId,
      order_id: checkout.providerOrderId,
      amount: checkout.amount,
      currency: checkout.currency,
      name: "Hell Road",
      description: checkout.title,
      prefill: { email },
      handler: async (r: { razorpay_payment_id: string; razorpay_signature: string }) => {
        // The webhook records the payment even if this call fails, so the buyer is never told to pay again.
        try {
          await channelMarket.verifyPayment(checkout.orderId, r.razorpay_payment_id, r.razorpay_signature);
        } catch {
          /* shown under My orders once the webhook arrives */
        }
        setPaid(true);
      },
      modal: { ondismiss: () => setBusy(false) },
    }).open();
  };

  const buy = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (!(await loadRazorpay())) throw new Error("The payment window could not be loaded. Check your connection.");
      open(await channelMarket.checkout(listingId, email));
    } catch (err) {
      setError(err as Error);
      setBusy(false);
    }
  };

  if (paid) {
    return (
      <p role="status" className="rounded-lg border border-green-500/40 p-4 text-green-400">
        Payment sent. Follow the handover under <Link href="/channels/orders" className="underline">My orders</Link>. Do not pay again.
      </p>
    );
  }
  return (
    <form onSubmit={buy} className="space-y-3 rounded-xl border border-green-500/30 p-4">
      <label className="block text-sm text-gray-400">
        Google account email that should receive the channel
        <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1 w-full rounded-lg border border-white/10 bg-black p-3 text-white" />
      </label>
      <label className="flex items-start gap-2 text-sm text-gray-400">
        <input type="checkbox" required checked={accepted} onChange={(e) => setAccepted(e.target.checked)} className="mt-1" />
        <span>I accept the <Link href="/channels/terms" target="_blank" className="underline">payment, handover and refund terms</Link>.</span>
      </label>
      <button disabled={busy} className="w-full rounded-lg bg-green-500 py-3 font-bold text-black disabled:opacity-60">
        {busy ? "Opening payment…" : `Buy now for ${price}`}
      </button>
      {signedOut && <p className="text-sm text-gray-400"><Link href={`/auth/signin?redirect=${encodeURIComponent(path)}`} className="underline">Sign in</Link> to buy.</p>}
      {error && !signedOut && <p role="alert" className="text-sm text-red-400">{error.message}</p>}
      <p className="text-xs text-gray-500">Your money is held until you confirm you have the channel.</p>
    </form>
  );
}
