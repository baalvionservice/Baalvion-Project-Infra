#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

const API_BASE_URL = process.env.BAALVION_API_BASE_URL ?? "https://news.baalvion.com";
const API_KEY = process.env.BAALVION_API_KEY;

if (!API_KEY) {
  console.error(
    "[baalvion-news-mcp] Missing BAALVION_API_KEY. Get a free key at https://signal.baalvion.com/signup " +
      "and set it in your MCP client config (see README.md)."
  );
  process.exit(1);
}

interface ApiEnvelope<T> {
  success: boolean;
  data?: T;
  error?: { message: string };
}

async function callApi(path: string, params: Record<string, string | number | undefined>): Promise<unknown> {
  const url = new URL(path, API_BASE_URL);
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) url.searchParams.set(key, String(value));
  }

  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${API_KEY}` },
    signal: AbortSignal.timeout(20_000),
  });
  // A proxy error page is not JSON; report the status instead of a parse error.
  const body = (await response.json().catch(() => null)) as ApiEnvelope<unknown> | null;
  if (!response.ok || !body?.success) {
    throw new Error(body?.error?.message ?? `Request to ${path} failed (HTTP ${response.status})`);
  }
  return body.data;
}

interface Article {
  id: string;
  title: string;
  url: string;
  summary_raw: string | null;
  source?: { name: string };
  category: string | null;
  country: string | null;
  published_at: string;
}

// The API also returns ingestion bookkeeping, which only costs an agent context.
function compactArticle(a: Article) {
  return {
    id: a.id,
    title: a.title,
    url: a.url,
    summary: a.summary_raw,
    source: a.source?.name,
    category: a.category,
    country: a.country,
    published_at: a.published_at,
  };
}

function textResult(data: unknown) {
  return { content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] };
}

const server = new McpServer({ name: "baalvion-news-mcp", version: "1.0.0" });

const CATEGORIES = ["AI", "Technology", "Business", "Finance", "Startups", "Cybersecurity", "World", "Science"] as const;

server.tool(
  "search_news",
  "Search recent news from US and UK publishers by headline keyword, country, category, source, or date range. " +
    "Returns headlines, links and the publisher's own summary, newest first.",
  {
    keyword: z.string().min(1).max(200).optional().describe("Text to find in headlines, e.g. a company or person name"),
    country: z.string().length(2).optional().describe("Publisher country: US or UK"),
    category: z.enum(CATEGORIES).optional(),
    source: z.string().max(200).optional().describe("Filter by publisher name"),
    from: z.string().optional().describe("ISO 8601 date — only articles published on or after this date"),
    to: z.string().optional().describe("ISO 8601 date — only articles published on or before this date"),
    limit: z.number().int().min(1).max(100).default(20),
  },
  async (input) => {
    const page = (await callApi("/v1/news", { ...input })) as { items: Article[]; total: number };
    return textResult({ total: page.total, items: page.items.map(compactArticle) });
  }
);

server.tool(
  "get_trending",
  "Get the fastest-moving news categories, countries, or sources over a recent time window, ranked by " +
    "percentage change in article volume versus the prior window of equal length.",
  {
    dimension: z.enum(["category", "country", "source"]).default("category"),
    windowHours: z.number().int().min(1).max(168).default(24).describe("Lookback window in hours (max 168 = 7 days)"),
  },
  async (input) => textResult(await callApi("/v1/news/trending", { ...input }))
);

server.tool(
  "get_article",
  "Fetch a single article's full detail by its Baalvion Intelligence article ID (as returned by search_news).",
  { id: z.string().min(1).describe("Article ID") },
  async ({ id }) =>
    textResult(compactArticle((await callApi(`/v1/news/${encodeURIComponent(id)}`, {})) as Article))
);

async function main(): Promise<void> {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error(`[baalvion-news-mcp] connected — API base ${API_BASE_URL}`);
}

main().catch((err: unknown) => {
  console.error("[baalvion-news-mcp] fatal error:", err);
  process.exit(1);
});
