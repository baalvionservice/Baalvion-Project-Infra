"use client"

import { useState } from "react";
import Link from "next/link";
import { Loader2, ShieldCheck } from "lucide-react";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const SDK = "https://checkout.razorpay.com/v1/checkout.js";

type Checkout = { key: string; orderId: string; amount: number; currency: string };
type RazorpayCtor = new (options: Record<string, unknown>) => { open: () => void };

function loadCheckout(): Promise<RazorpayCtor> {
  const get = () => (window as unknown as { Razorpay?: RazorpayCtor }).Razorpay;
  return new Promise((resolve, reject) => {
    const ready = get();
    if (ready) return resolve(ready);
    const script = document.createElement("script");
    script.src = SDK;
    script.onload = () => { const r = get(); if (r) resolve(r); else reject(new Error("checkout unavailable")); };
    script.onerror = () => { script.remove(); reject(new Error("checkout unavailable")); };
    document.body.appendChild(script);
  });
}

const FIELDS = [
  { name: "quoteRef", label: "Quotation number", type: "text", autoComplete: "off" },
  { name: "amount", label: "Amount (₹)", type: "number", autoComplete: "off" },
  { name: "name", label: "Your name", type: "text", autoComplete: "name" },
  { name: "email", label: "Email", type: "email", autoComplete: "email" },
  { name: "phone", label: "Phone", type: "tel", autoComplete: "tel" },
] as const;

export default function PayPage() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [reference, setReference] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError(""); setFieldErrors({});
    const form = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
    try {
      const res = await fetch("/api/pay", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...form, amount: form.amount ? Number(form.amount) : undefined }),
      });
      const json = await res.json();
      if (!json.success) {
        setFieldErrors(json.fieldErrors ?? {});
        setError(json.error ?? "Could not start the payment.");
        setBusy(false);
        return;
      }
      const order = json.data as Checkout;
      const Razorpay = await loadCheckout();
      new Razorpay({
        key: order.key,
        order_id: order.orderId,
        amount: order.amount,
        currency: order.currency,
        name: "Baalvion Mining",
        description: `Quotation ${form.quoteRef}`,
        prefill: { name: form.name, email: form.email, contact: form.phone },
        handler: (r: { razorpay_payment_id: string }) => { setReference(r.razorpay_payment_id); setBusy(false); },
        modal: { ondismiss: () => setBusy(false) },
      }).open();
    } catch {
      setError("Could not start the payment. Please check your connection and try again.");
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <Navbar />
      <main className="mx-auto w-full max-w-xl flex-1 px-5 py-16">
        <h1 className="font-headline text-4xl font-bold tracking-tight text-slate-950">Pay a quotation</h1>
        <p className="mt-4 text-slate-600">
          Use this page only for an amount we have quoted to you. Enter the quotation number exactly as written on it.
          No quotation yet? <Link href="/contact" className="font-bold text-amber-700 underline">Ask for one</Link>.
        </p>
        {reference ? (
          <div role="status" className="mt-10 border border-emerald-300 bg-emerald-50 p-6 text-emerald-900">
            <p className="font-bold">Payment submitted.</p>
            <p className="mt-2 text-sm">Keep this payment reference: <span className="font-mono">{reference}</span>. Our team will confirm it against your quotation.</p>
          </div>
        ) : (
          <form onSubmit={submit} noValidate className="mt-10 space-y-5 bg-white p-6 shadow-sm md:p-8">
            {FIELDS.map((f) => (
              <label key={f.name} className="block text-sm font-bold text-slate-700">
                {f.label}
                <Input name={f.name} type={f.type} autoComplete={f.autoComplete} required className="mt-2"
                  {...(f.type === "number" ? { min: 100, max: 500000, step: "0.01", inputMode: "decimal" as const } : {})}
                  aria-invalid={Boolean(fieldErrors[f.name])} />
                {fieldErrors[f.name] && <span className="mt-1 block text-xs font-medium text-red-700">{fieldErrors[f.name][0]}</span>}
              </label>
            ))}
            {error && <p role="alert" className="text-sm font-medium text-red-700">{error}</p>}
            <Button type="submit" disabled={busy} className="h-12 w-full font-bold">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Continue to secure payment"}
            </Button>
            <p className="flex items-start gap-2 text-xs text-slate-500">
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>Card, UPI and bank details are entered on Razorpay, not on this site. See our <Link href="/terms" className="underline">terms</Link> and <Link href="/refund-policy" className="underline">refund policy</Link>.</span>
            </p>
          </form>
        )}
      </main>
      <Footer />
    </div>
  );
}
