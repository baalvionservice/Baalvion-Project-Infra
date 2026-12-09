import Link from "next/link";
import { ArrowRight, Bot, LineChart, Megaphone, Plug, Sparkles } from "lucide-react";

import { Hero } from "@/components/hero";
import { PricingCards } from "@/components/pricing-cards";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { fetchNewsService } from "@/lib/news-api.server";
import type { TrendingResponse } from "@/lib/types";

const personas = [
  {
    icon: Plug,
    title: "For AI Agent Builders",
    description: "Use our MCP server from Claude or another MCP-compatible agent.",
  },
  {
    icon: Bot,
    title: "For AI Startups",
    description: "Give your agents recent headlines to work from.",
  },
  {
    icon: LineChart,
    title: "For Businesses",
    description: "Search headlines for competitors, customers, and markets.",
  },
  {
    icon: Sparkles,
    title: "For Investors",
    description: "See which news categories are growing fastest.",
  },
  {
    icon: Megaphone,
    title: "For Agencies",
    description: "Search headlines for brand mentions.",
  },
];

// The shape of one item from /v1/news. Placeholder values, not a real article.
const apiExample = `{
  "title": "<headline>",
  "url": "<link to the publisher>",
  "summary_raw": "<publisher's summary>",
  "source": { "name": "TechCrunch", "type": "rss" },
  "category": "AI",
  "country": "US",
  "published_at": "<timestamp>"
}`;

const mcpConfigExample = `{
  "mcpServers": {
    "baalvion-intelligence": {
      "command": "npx",
      "args": ["-y", "https://signal.baalvion.com/downloads/baalvion-news-mcp-1.0.0.tgz"],
      "env": { "BAALVION_API_KEY": "bk_live_..." }
    }
  }
}`;

// Reads live trending data with a server-only key. Without this, a build that lacks the key freezes
// the page as static and the first runtime fetch then fails with "static to dynamic" (HTTP 500).
export const dynamic = "force-dynamic";

export default async function HomePage() {
  let trendingCategories: TrendingResponse["items"] = [];
  try {
    const trending = (await fetchNewsService(
      "/v1/news/trending",
      new URLSearchParams({ dimension: "category" })
    )) as TrendingResponse;
    trendingCategories = trending.items.slice(0, 5);
  } catch {
    // NEWS_API_KEY not configured in this environment, or the request failed — render
    // the empty state below rather than fabricated numbers.
  }

  return (
    <>
      <Hero />

      <section className="border-t border-border bg-card/40">
        <div className="section-container section-y">
          <div className="mx-auto mb-10 max-w-2xl text-center">
            <span className="eyebrow mx-auto w-fit justify-center">Who it&apos;s for</span>
            <h2>Built for people and agents that follow the news</h2>
          </div>
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-5">
            {personas.map((persona) => (
              <Card key={persona.title} className="glow-card">
                <CardHeader>
                  <persona.icon className="h-8 w-8 text-primary" aria-hidden />
                  <h3 className="mt-3 text-base font-semibold text-foreground">{persona.title}</h3>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-muted-foreground">{persona.description}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      <section className="border-t border-border bg-card/40">
        <div className="section-container section-y">
          <div className="mx-auto mb-10 max-w-2xl text-center">
            <span className="eyebrow mx-auto w-fit justify-center">The product</span>
            <h2>One API for headlines and trends</h2>
          </div>
          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="glow-card lg:col-span-1">
              <CardHeader>
                <h3 className="text-base font-semibold text-foreground">News API response</h3>
              </CardHeader>
              <CardContent>
                <pre className="overflow-x-auto rounded-md border border-border bg-background p-4 font-mono text-xs leading-relaxed text-foreground/90">
                  <code>{apiExample}</code>
                </pre>
              </CardContent>
            </Card>
            <div className="lg:col-span-1 glow-card rounded-xl p-6">
              <p className="eyebrow mb-4">Fastest-growing categories, last 24h</p>
              {trendingCategories.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No ranked volume yet — this fills in live once articles are ingested.
                </p>
              ) : (
                <ol className="space-y-1">
                  {trendingCategories.map((item, index) => (
                    <li
                      key={item.value ?? index}
                      className="flex items-center justify-between rounded-md px-2 py-2.5 hover:bg-secondary/40"
                    >
                      <span className="flex items-center gap-3">
                        <span className="metric w-5 text-sm text-muted-foreground">{index + 1}</span>
                        <span className="font-medium text-foreground">{item.value}</span>
                      </span>
                      <span className="metric text-sm font-semibold text-foreground">{item.count} articles</span>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </div>
        </div>
      </section>

      <section className="border-t border-border bg-card/40">
        <div className="section-container section-y">
          <div className="grid items-center gap-10 lg:grid-cols-2">
            <div>
              <span className="eyebrow w-fit">For AI agents</span>
              <h2 className="mt-3">Ship it as an MCP server, not a fetch() call</h2>
              <p className="mt-3 text-muted-foreground">
                Add Baalvion Intelligence to Claude Desktop, Claude Code, or any MCP-compatible agent in one config
                block. Your agent gets <code className="rounded bg-background/60 px-1.5 py-0.5 font-mono text-xs">search_news</code>,{" "}
                <code className="rounded bg-background/60 px-1.5 py-0.5 font-mono text-xs">get_trending</code>, and{" "}
                <code className="rounded bg-background/60 px-1.5 py-0.5 font-mono text-xs">get_article</code> tools
                out of the box — no custom API wrapper to write or maintain.
              </p>
              <Button className="mt-6" variant="outline" asChild>
                <Link href="/docs">
                  View MCP setup docs
                  <ArrowRight className="h-4 w-4" aria-hidden />
                </Link>
              </Button>
            </div>
            <Card className="glow-card">
              <CardHeader>
                <h3 className="text-base font-semibold text-foreground">claude_desktop_config.json</h3>
              </CardHeader>
              <CardContent>
                <pre className="overflow-x-auto rounded-md border border-border bg-background p-4 font-mono text-xs leading-relaxed text-foreground/90">
                  <code>{mcpConfigExample}</code>
                </pre>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      <section className="section-container section-y">
        <div className="mx-auto mb-10 max-w-2xl text-center">
          <span className="eyebrow mx-auto w-fit justify-center">Pricing</span>
          <h2>Simple pricing that scales with you</h2>
        </div>
        <PricingCards compact />
        <p className="mt-8 text-center text-sm text-muted-foreground">
          Need a higher request limit?{" "}
          <Link href="/pricing" className="text-primary hover:underline">
            See the full plan comparison
          </Link>
          .
        </p>
      </section>

      <section className="border-t border-border bg-card/40">
        <div className="section-container section-y text-center">
          <h2>Start with the free tier</h2>
          <p className="mx-auto max-w-xl">
            100 requests a day, no credit card.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Button size="lg" asChild>
              <Link href="/signup">
                Start Free
                <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
            </Button>
            <Button size="lg" variant="outline" asChild>
              <Link href="/company/contact">Book Demo</Link>
            </Button>
          </div>
        </div>
      </section>
    </>
  );
}
