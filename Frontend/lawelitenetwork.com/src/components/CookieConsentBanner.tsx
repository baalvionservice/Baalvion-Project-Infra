"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

const CONSENT_KEY = "law_elite_cookie_consent";

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
    baalvionConsent?: { set: (accepted: boolean) => void };
  }
}

function updateGoogleConsent(granted: boolean) {
  if (typeof window === "undefined" || !window.gtag) return;
  const state = granted ? "granted" : "denied";
  window.gtag("consent", "update", {
    ad_storage: state,
    ad_user_data: state,
    ad_personalization: state,
    analytics_storage: state,
  });
}

// Gates GA/AdSense cookies behind an explicit choice (Google Consent Mode v2 --
// see the 'consent-default' script in layout.tsx, which denies everything until
// this banner updates it). Required by Google's EU User Consent Policy for any
// AdSense publisher with EEA/UK traffic; applied to every visitor rather than
// geo-detecting, since under/over-detecting EEA visitors is worse than asking once.
// The privacy policy (src/app/privacy-policy/page.tsx) explicitly promises this banner.
export function CookieConsentBanner() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const stored = localStorage.getItem(CONSENT_KEY);
    if (stored === "accepted") {
      updateGoogleConsent(true);
      window.baalvionConsent?.set(true);
    } else if (stored !== "declined") {
      setVisible(true);
    }
  }, []);

  const decide = (accepted: boolean) => {
    localStorage.setItem(CONSENT_KEY, accepted ? "accepted" : "declined");
    updateGoogleConsent(accepted);
    window.baalvionConsent?.set(accepted);
    setVisible(false);
  };

  if (!visible) return null;

  return (
    <div
      role="region"
      aria-label="Cookie consent"
      className="fixed inset-x-0 bottom-0 z-[100] border-t border-slate-200 bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/80 shadow-[0_-4px_24px_rgba(0,0,0,0.08)]"
    >
      <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-3 sm:gap-3 sm:px-6 sm:py-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs sm:text-sm leading-snug text-slate-600">
          We use cookies for analytics and to show relevant ads. Read our{" "}
          <Link href="/cookie-policy" className="underline underline-offset-2 hover:text-blue-700">
            Cookie Policy
          </Link>{" "}
          and{" "}
          <Link href="/privacy-policy" className="underline underline-offset-2 hover:text-blue-700">
            Privacy Policy
          </Link>
          .
        </p>
        <div className="grid grid-cols-2 sm:flex shrink-0 gap-2">
          <Button variant="outline" size="sm" onClick={() => decide(false)}>
            Decline
          </Button>
          <Button size="sm" onClick={() => decide(true)}>
            Accept
          </Button>
        </div>
      </div>
    </div>
  );
}
