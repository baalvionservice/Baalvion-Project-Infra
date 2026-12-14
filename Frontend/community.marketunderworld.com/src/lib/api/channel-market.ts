// Creator channel marketplace client. Every figure shown is a real record from community-service.
import { ApiError } from "./nightlife";

export { ApiError };

const PROXY_BASE = "/api/community-proxy";
const DIRECT_BASE =
  process.env.CHANNEL_MARKET_UPSTREAM_URL ?? process.env.NEXT_PUBLIC_COMMUNITY_API_BASE ?? "https://api.baalvion.com/api/v1/community";

async function call<T>(method: string, path: string, payload?: unknown): Promise<T> {
  const isServer = typeof window === "undefined";
  const res = await fetch(`${isServer ? DIRECT_BASE : PROXY_BASE}${path}`, {
    method,
    headers: { "content-type": "application/json" },
    body: payload === undefined ? undefined : JSON.stringify(payload),
    ...(isServer ? { cache: "no-store" as const } : { credentials: "include" as const, cache: "no-store" as const }),
  });
  const body = (await res.json().catch(() => ({}))) as { success?: boolean; data: T; error?: { code: string; message: string } };
  if (!res.ok || body.success === false) {
    throw new ApiError(body.error?.message || `Request failed (${res.status})`, res.status, body.error?.code);
  }
  return body.data;
}

export interface Seller {
  id: string;
  handle: string;
  displayName: string;
  country: string;
  about: string | null;
  status: "pending" | "verified" | "rejected" | "suspended";
  certificateNo: string | null;
  verifiedAt: string | null;
  reviewNote?: string | null;
  userId?: string;
  kycApproved?: boolean;
}

export interface Listing {
  id: string;
  platform: string;
  category: string;
  channelUrl: string;
  title: string;
  niche: string;
  language: string;
  description: string | null;
  subscribers: number;
  videos: number;
  views90d: number;
  watchHours90d: number;
  subscribersGained90d: number;
  revenue90d: number;
  monetised: boolean;
  price: number;
  currency: string;
  status: "pending" | "approved" | "rejected" | "withdrawn" | "sold";
  statsChecked: boolean;
  listedAt: string;
  seller?: Seller;
  proofIds?: string[];
  reviewNote?: string | null;
}

export interface Certificate {
  certificateNo: string;
  valid: boolean;
  displayName: string;
  handle: string;
  country: string;
  issuedAt: string | null;
}

export interface YoutubeCheck {
  title: string;
  subscribers: number | null;
  videos: number;
  totalViews: number;
}

export const CATEGORIES = [
  "Gaming", "Finance", "Education", "Entertainment", "Tech", "Music", "Comedy", "News", "Lifestyle", "Food", "Travel",
  "Health & Fitness", "Beauty & Fashion", "Sports", "Kids", "Business", "Automobile", "Devotional", "Vlogs", "Other",
];

export const proofUrl = (listingId: string, proofId: string, asStaff = false) =>
  `${PROXY_BASE}${asStaff ? "/admin" : ""}/channel-market/${asStaff ? "" : "seller/"}listings/${listingId}/proofs/${proofId}`;

export const PLATFORM_NAMES: Record<string, string> = { youtube: "YouTube", instagram: "Instagram", facebook: "Facebook", tiktok: "TikTok" };
export const platformName = (p: string) => PLATFORM_NAMES[p] ?? p;
export const audienceWord = (p: string) => (p === "youtube" ? "subscribers" : "followers");

export interface BuyRequest {
  id: string;
  listingId: string;
  listingTitle: string | null;
  message: string | null;
  status: "new" | "contacted" | "closed";
  createdAt: string;
  buyerEmail?: string | null;
  buyerId?: string;
  sellerName?: string | null;
}

const root = "/channel-market";
const admin = "/admin/channel-market";

export const channelMarket = {
  listings: (query = "") => call<{ items: Listing[]; total: number }>("GET", `${root}/listings${query}`),
  addProof: (id: string, image: string) => call<{ id: string }>("POST", `${root}/seller/listings/${id}/proofs`, { image }),
  removeProof: (id: string, proofId: string) => call<unknown>("DELETE", `${root}/seller/listings/${id}/proofs/${proofId}`),
  listing: (id: string) => call<Listing>("GET", `${root}/listings/${encodeURIComponent(id)}`),
  store: (handle: string) => call<{ seller: Seller; listings: Listing[] }>("GET", `${root}/stores/${encodeURIComponent(handle)}`),
  certificate: (no: string) => call<Certificate>("GET", `${root}/certificates/${encodeURIComponent(no)}`),
  requestToBuy: (id: string, message: string) => call<unknown>("POST", `${root}/listings/${id}/requests`, { message }),
  me: () => call<{ kyc: { approved: boolean; status: string }; seller: Seller | null }>("GET", `${root}/seller/me`),
  saveSeller: (data: { handle: string; displayName: string; country: string; about: string; acceptTerms: boolean }) =>
    call<Seller>("PUT", `${root}/seller/me`, data),
  myListings: () => call<Listing[]>("GET", `${root}/seller/listings`),
  createListing: (data: Record<string, unknown>) => call<Listing>("POST", `${root}/seller/listings`, data),
  closeListing: (id: string, status: "withdrawn" | "sold") => call<Listing>("PATCH", `${root}/seller/listings/${id}`, { status }),
  myRequests: () => call<BuyRequest[]>("GET", `${root}/seller/requests`),
  admin: {
    sellers: (status: string) => call<Seller[]>("GET", `${admin}/sellers?status=${status}`),
    reviewSeller: (id: string, data: { status: string; note?: string }) => call<Seller>("PATCH", `${admin}/sellers/${id}`, data),
    listings: (status: string) => call<Listing[]>("GET", `${admin}/listings?status=${status}`),
    reviewListing: (id: string, data: { status: string; note?: string; statsChecked?: boolean }) =>
      call<Listing>("PATCH", `${admin}/listings/${id}`, data),
    youtubeCheck: (id: string) => call<YoutubeCheck>("GET", `${admin}/listings/${id}/youtube`),
    requests: () => call<BuyRequest[]>("GET", `${admin}/requests`),
    setRequest: (id: string, status: string) => call<unknown>("PATCH", `${admin}/requests/${id}`, { status }),
  },
};

export const money = (value: number, currency: string) =>
  new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", { style: "currency", currency, maximumFractionDigits: 0 }).format(value);

export const count = (value: number) => new Intl.NumberFormat("en-IN").format(value);
