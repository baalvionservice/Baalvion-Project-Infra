import { NextRequest } from "next/server";

import { proxyDeveloperService } from "@/lib/developer-api.server";

export async function POST(request: NextRequest, { params }: { params: Promise<{ plan: string }> }) {
  const { plan } = await params;
  // Only a known provider is forwarded; anything else falls back to the service default (Razorpay).
  const provider = request.nextUrl.searchParams.get("provider");
  const query = provider === "paypal" ? "?provider=paypal" : "";
  return proxyDeveloperService(request, `/v1/billing/checkout/${encodeURIComponent(plan)}${query}`, { method: "POST" }, 201);
}
