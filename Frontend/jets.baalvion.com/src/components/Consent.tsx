"use client";
import { useEffect, useState } from "react";
import Script from "next/script";
import { GA_ID } from "@/lib/site";

const KEY = "bj-consent";
// Analytics loads only after the visitor accepts, and only when a GA4 ID is configured.
export default function Consent() {
  const [choice, setChoice] = useState<"yes" | "no" | null | undefined>(undefined);
  useEffect(() => { const v = localStorage.getItem(KEY); setChoice(v === "yes" || v === "no" ? v : null); }, []);
  const set = (v: "yes" | "no") => { localStorage.setItem(KEY, v); setChoice(v); };
  return (<>
    {choice === "yes" && GA_ID && (<>
      <Script src={`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`} strategy="afterInteractive" />
      <Script id="ga-init" strategy="afterInteractive">{`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','${GA_ID}',{anonymize_ip:true});`}</Script>
    </>)}
    {choice === null && GA_ID && (
      <div className="consent" role="dialog" aria-label="Cookie consent">
        <p>We use analytics cookies to see which pages help visitors. They load only if you accept. <a href="/privacy">Privacy policy</a></p>
        <div><button className="btn sm ghost" onClick={() => set("no")}>Decline</button><button className="btn sm" onClick={() => set("yes")}>Accept</button></div>
      </div>)}
  </>);
}
