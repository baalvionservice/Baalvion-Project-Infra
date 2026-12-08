"use client";

import Link from "next/link";
import { useAuth } from "@/context/auth-context";

/** Read by the sign-up page to fill in the name and email someone just gave on a booking form. */
export const SIGNUP_PREFILL_KEY = "hr_signup_prefill";

/**
 * Shown once a guest list or VIP request is sent. Members get a link to their requests; everyone
 * else is offered a free account, with the details they just typed carried over.
 */
export function BookingFollowUp({ name, email, dark = false }: { name: string; email: string; dark?: boolean }) {
  const { isAuthenticated, isLoading } = useAuth();
  if (isLoading) return null;

  if (isAuthenticated) {
    return (
      <p className="mt-4 text-sm">
        <Link href="/clubs/my-bookings" className="underline font-semibold">See all your requests</Link>
      </p>
    );
  }

  const goToSignUp = (event: React.MouseEvent<HTMLAnchorElement>) => {
    // Getting on the list earns the way in: skip the access code step (src/app/access-code sets the
    // same cookie when the code is typed) and arrive at sign-up with the details already filled in.
    document.cookie = `underground_unlocked=1; path=/; max-age=${30 * 86400}; samesite=lax`;
    try {
      sessionStorage.setItem(SIGNUP_PREFILL_KEY, JSON.stringify({ name, email }));
    } catch {
      /* private mode: the form just starts empty */
    }
    // A full page load: the header's sign-up link may already have prefetched the access code
    // redirect, and an in-app move would reuse that stale copy.
    event.preventDefault();
    window.location.assign(event.currentTarget.href);
  };

  return (
    <div className={`mt-5 border-t pt-5 text-left ${dark ? "border-white/20 text-gray-200" : "border-green-200 text-green-900"}`}>
      <p className="font-semibold">You&apos;re on the list, and that gets you into Hell Road</p>
      <p className="text-sm mt-1">
        Create your free member account with {email}, with no access code needed, and follow the venue&apos;s answer
        in one place. Once you confirm your email, this request appears in your account.
      </p>
      <Link
        href="/auth/registration"
        prefetch={false}
        onClick={goToSignUp}
        className="inline-block mt-3 px-5 py-2.5 text-sm font-bold bg-[#ed6c2a] text-white hover:bg-[#d85f22] transition-colors"
      >
        Create free account
      </Link>
    </div>
  );
}

/**
 * A field people never see. Bots fill every input, so a filled one marks the request as spam; the
 * server then answers as if it worked and saves nothing.
 */
export function BotTrap() {
  return (
    <div aria-hidden="true" style={{ position: "absolute", left: "-10000px", width: 1, height: 1, overflow: "hidden" }}>
      {/* A plain name that browsers do not recognise, so autofill never fills it for a real person. */}
      <label>
        Leave this empty
        <input type="text" name="hr_extra" tabIndex={-1} autoComplete="off" defaultValue="" />
      </label>
    </div>
  );
}

export const botTrapValue = (form: HTMLFormElement) => String(new FormData(form).get("hr_extra") ?? "");
