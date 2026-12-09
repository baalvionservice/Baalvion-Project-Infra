import { NextRequest, NextResponse } from "next/server";
import { fetchNewsService, NewsApiError } from "@/lib/news-api.server";
import { requireSession } from "@/lib/require-session.server";

export async function GET(request: NextRequest) {
  const denied = await requireSession(request);
  if (denied) return denied;

  try {
    const params = new URLSearchParams(request.nextUrl.searchParams);
    // the dashboard shows one page at a time; bulk reading belongs to the caller's own key
    if (Number(params.get("limit")) > 50) params.set("limit", "50");
    const data = await fetchNewsService("/v1/news", params);
    return NextResponse.json({ success: true, data });
  } catch (error) {
    const status = error instanceof NewsApiError ? error.status : 502;
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ success: false, error: { message } }, { status });
  }
}
