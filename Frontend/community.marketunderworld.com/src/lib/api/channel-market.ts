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
  identityVerified?: boolean;
  razorpayAccountId?: string | null;
  requestedPlatforms?: string[];
  enabledPlatforms?: string[];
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
  status: "pending" | "approved" | "reserved" | "rejected" | "withdrawn" | "sold";
  statsChecked: boolean;
  listedAt: string;
  seller?: Seller;
  buyNow?: boolean;
  proofIds?: string[];
  reviewNote?: string | null;
}

export interface KycState {
  approved: boolean;
  status: string;
  required: boolean;
  requiredFrom: string | null;
}

export interface Certificate {
  certificateNo: string;
  valid: boolean;
  identityVerified: boolean;
  displayName: string;
  handle: string;
  country: string;
  issuedAt: string | null;
}

export interface MyRequest {
  id: string;
  listingId: string;
  listingTitle: string | null;
  price: number | null;
  currency: string | null;
  listingLive: boolean;
  status: "new" | "contacted" | "closed";
  message: string | null;
  createdAt: string;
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

export interface ChannelOrder {
  id: string;
  listingId: string;
  listingTitle: string | null;
  status: "created" | "paid" | "handed_over" | "disputed" | "releasing" | "completed" | "refunding" | "refunded";
  amount: number;
  commission: number;
  sellerAmount: number;
  paidAt: string | null;
  handoverDueAt: string | null;
  confirmDueAt: string | null;
  problemNote: string | null;
  buyerGoogleEmail?: string;
}

export interface Checkout {
  orderId: string;
  providerOrderId: string;
  keyId: string;
  amount: number;
  currency: string;
  title: string;
}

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
  checkout: (id: string, googleEmail: string) => call<Checkout>("POST", `${root}/listings/${id}/checkout`, { googleEmail, acceptTerms: true }),
  verifyPayment: (orderId: string, paymentId: string, signature: string) =>
    call<ChannelOrder>("POST", `${root}/orders/${orderId}/verify`, { paymentId, signature }),
  orders: () => call<{ bought: ChannelOrder[]; sold: ChannelOrder[] }>("GET", `${root}/orders`),
  handedOver: (id: string) => call<ChannelOrder>("POST", `${root}/orders/${id}/handed-over`),
  confirmReceipt: (id: string) => call<ChannelOrder>("POST", `${root}/orders/${id}/confirm`),
  reportProblem: (id: string, note: string) => call<ChannelOrder>("POST", `${root}/orders/${id}/problem`, { note }),
  me: () => call<{ kyc: KycState; seller: Seller | null }>("GET", `${root}/seller/me`),
  saveSeller: (data: { handle: string; displayName: string; country: string; about: string; acceptTerms: boolean }) =>
    call<Seller>("PUT", `${root}/seller/me`, data),
  myListings: () => call<Listing[]>("GET", `${root}/seller/listings`),
  createListing: (data: Record<string, unknown>) => call<Listing>("POST", `${root}/seller/listings`, data),
  createListings: (rows: Record<string, unknown>[]) =>
    call<{ created: number; failed: { index: number; message: string }[] }>("POST", `${root}/seller/listings/bulk`, { rows }),
  updateListing: (id: string, data: Record<string, unknown>) => call<Listing>("PUT", `${root}/seller/listings/${id}`, data),
  buyerRequests: () => call<MyRequest[]>("GET", `${root}/requests`),
  closeListing: (id: string, status: "withdrawn" | "sold") => call<Listing>("PATCH", `${root}/seller/listings/${id}`, { status }),
  requestPlatform: (platform: string) => call<Seller>("POST", `${root}/seller/platforms`, { platform }),
  myRequests: () => call<BuyRequest[]>("GET", `${root}/seller/requests`),
  admin: {
    sellers: (status: string) => call<Seller[]>("GET", `${admin}/sellers?status=${status}&limit=100`),
    reviewSeller: (id: string, data: { status: string; note?: string }) => call<Seller>("PATCH", `${admin}/sellers/${id}`, data),
    listings: (status: string, sellerId: string, offset: number, limit: number, ready = false) =>
      call<{ items: Listing[]; total: number }>("GET", `${admin}/listings?${new URLSearchParams({ status, sellerId, offset: String(offset), limit: String(limit), ...(ready && { ready: "1" }) })}`),
    approveListings: (items: { id: string; statsChecked: boolean }[]) =>
      call<{ approved: number; failed: { id: string; message: string }[] }>("POST", `${admin}/listings/approve`, { items }),
    reviewListing: (id: string, data: { status: string; note?: string; statsChecked?: boolean }) =>
      call<Listing>("PATCH", `${admin}/listings/${id}`, data),
    platformRequests: () => call<Seller[]>("GET", `${admin}/platform-requests`),
    decidePlatform: (sellerId: string, platform: string, enabled: boolean) =>
      call<Seller>("PUT", `${admin}/sellers/${sellerId}/platforms`, { platform, enabled }),
    orders: () => call<ChannelOrder[]>("GET", `${admin}/orders`),
    release: (id: string) => call<ChannelOrder>("POST", `${admin}/orders/${id}/release`),
    refund: (id: string) => call<ChannelOrder>("POST", `${admin}/orders/${id}/refund`),
    setPayoutAccount: (sellerId: string, accountId: string) => call<Seller>("PUT", `${admin}/sellers/${sellerId}/payout-account`, { accountId }),
    youtubeCheck: (id: string) => call<YoutubeCheck>("GET", `${admin}/listings/${id}/youtube`),
    requests: () => call<BuyRequest[]>("GET", `${admin}/requests`),
    setRequest: (id: string, status: string) => call<unknown>("PATCH", `${admin}/requests/${id}`, { status }),
  },
};

export const money = (value: number, currency: string) =>
  new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", { style: "currency", currency, maximumFractionDigits: 0 }).format(value);

export const count = (value: number) => new Intl.NumberFormat("en-IN").format(value);
