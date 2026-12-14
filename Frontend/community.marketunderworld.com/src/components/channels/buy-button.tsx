"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { ApiError, channelMarket } from "@/lib/api/channel-market";

export function BuyButton({ listingId }: { listingId: string }) {
  const path = usePathname();
  const [message, setMessage] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState<Error | null>(null);
  const signedOut = error instanceof ApiError && error.status === 401;
  useEffect(() => {
    // Signed-out visitors get an error here, which only means there is nothing to show.
    channelMarket.buyerRequests().then((all) => { if (all.some((r) => r.listingId === listingId)) setState("sent"); }).catch(() => {});
  }, [listingId]);

  const send = async () => {
    setState("sending");
    setError(null);
    try {
      await channelMarket.requestToBuy(listingId, message);
      setState("sent");
    } catch (e) {
      setError(e as Error);
      setState("idle");
    }
  };

  if (state === "sent") {
    return (
      <p role="status" className="rounded-lg border border-green-500/40 p-4 text-green-400">
        Request sent. Hell Road will contact you by email. <Link href="/channels/orders" className="underline">See your requests</Link>
      </p>
    );
  }
  return (
    <div className="space-y-3">
      <label className="block text-sm text-gray-400">
        Message (optional)
        <textarea value={message} onChange={(e) => setMessage(e.target.value)} maxLength={600} rows={3}
          className="mt-1 w-full rounded-lg border border-white/10 bg-black p-3 text-white" />
      </label>
      <button onClick={send} disabled={state === "sending"} className="w-full rounded-lg bg-green-500 py-3 font-bold text-black disabled:opacity-60">
        {state === "sending" ? "Sending…" : "Request to buy"}
      </button>
      {signedOut && <p className="text-sm text-gray-400"><Link href={`/auth/signin?redirect=${encodeURIComponent(path)}`} className="underline">Sign in</Link> to send a request.</p>}
      {error && !signedOut && <p role="alert" className="text-sm text-red-400">{error.message}</p>}
      <p className="text-xs text-gray-500">A request takes no payment. Never pay a seller directly.</p>
    </div>
  );
}
