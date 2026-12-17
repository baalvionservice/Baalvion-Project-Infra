"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Mail, UserRound, MessageCircle } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { apiClient } from "@/lib/api/client";
import { useAuthContext } from "@/context/AuthContext";

/**
 * First thing a signed-in reader sees: finish the profile, choose the weekly newsletter
 * (off until they switch it on), and a reminder that they can comment on articles.
 */
export default function MemberPanel() {
  const { user } = useAuthContext();
  const [subscribed, setSubscribed] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    apiClient
      .get("/member/newsletter")
      .then((r) => { if (alive) setSubscribed(!!(r.data?.data ?? r.data)?.subscribed); })
      .catch(() => { if (alive) setSubscribed(null); });
    return () => { alive = false; };
  }, []);

  async function toggle(next: boolean) {
    setBusy(true);
    setError("");
    try {
      await apiClient.put("/member/newsletter", { subscribed: next, firstName: user?.name?.split(" ")[0] });
      setSubscribed(next);
    } catch {
      setError("Could not save your choice. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="container mx-auto px-8 pt-8" aria-label="Your membership">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <UserRound className="w-5 h-5 text-blue-600 mb-3" aria-hidden="true" />
          <h2 className="text-sm font-bold text-slate-900">Your profile</h2>
          <p className="text-[13px] text-slate-500 mt-1 mb-3">Add your name, photo and details so your comments and account are yours.</p>
          <Link href="/profile" className="text-[13px] font-bold text-blue-600 hover:underline">Complete your profile</Link>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <Mail className="w-5 h-5 text-blue-600 mb-3" aria-hidden="true" />
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-bold text-slate-900">Weekly newsletter</h2>
            <Switch
              checked={!!subscribed}
              disabled={busy || subscribed === null}
              onCheckedChange={toggle}
              aria-label="Send me the weekly newsletter"
            />
          </div>
          <p className="text-[13px] text-slate-500 mt-1">
            {subscribed ? "On. You get the week's new articles by email, with an unsubscribe link." : "Off. Switch it on to get the week's new articles by email."}
          </p>
          {error && <p className="text-[12px] text-red-600 mt-2">{error}</p>}
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <MessageCircle className="w-5 h-5 text-blue-600 mb-3" aria-hidden="true" />
          <h2 className="text-sm font-bold text-slate-900">Join the discussion</h2>
          <p className="text-[13px] text-slate-500 mt-1 mb-3">Comment on any article. An editor reviews each comment before it appears.</p>
          <Link href="/news" className="text-[13px] font-bold text-blue-600 hover:underline">Read the latest</Link>
        </div>
      </div>
    </section>
  );
}
