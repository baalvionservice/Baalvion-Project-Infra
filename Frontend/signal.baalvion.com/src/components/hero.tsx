import Link from "next/link";
import { ArrowRight, PlayCircle } from "lucide-react";

import { Button } from "@/components/ui/button";
import { StatBar } from "@/components/stat-bar";

// Keep these in step with what production actually runs.
const trustMetrics = [
  { value: "12", label: "US and UK news sources" },
  { value: "8", label: "Topic categories" },
  { value: "15 min", label: "How often sources are checked" },
  { value: "100", label: "Free requests per day" },
];

export function Hero() {
  return (
    <section className="relative overflow-hidden border-b border-border">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-primary/60 to-transparent"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(circle_at_50%_-10%,hsl(var(--primary)/0.16),transparent_55%)]"
      />
      <div className="section-container section-y">
        <div className="mx-auto max-w-3xl text-center">
          <span className="eyebrow mx-auto w-fit justify-center">News API for developers and AI agents</span>
          <h1 className="mt-6">
            Search US and UK news through one API
          </h1>
          <p className="mx-auto max-w-2xl text-lg">
            Headlines and publisher summaries across technology, business, cybersecurity, science
            and world news. Query them through one simple API — or plug it into Claude and other AI
            agents with our MCP server.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Button size="lg" asChild>
              <Link href="/signup">
                Start Free
                <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
            </Button>
            <Button size="lg" variant="outline" asChild>
              <Link href="/docs">
                <PlayCircle className="h-4 w-4" aria-hidden />
                Read the docs
              </Link>
            </Button>
          </div>
        </div>

        <div className="mt-16">
          <StatBar stats={trustMetrics} />
        </div>
      </div>
    </section>
  );
}
