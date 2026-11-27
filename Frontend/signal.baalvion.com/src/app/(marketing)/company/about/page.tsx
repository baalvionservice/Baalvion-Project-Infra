import type { Metadata } from "next";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { legalEntity } from "@/lib/legal-entity";

export const metadata: Metadata = {
  title: "Why We're Building a News API for AI Agents",
  description:
    "The team, the mission, and the bet behind Baalvion Intelligence — a news API for AI agents and businesses.",
  alternates: { canonical: "/company/about" },
};

const values = [
  {
    title: "Linked to the source",
    description: "Each article carries its publisher, its link, and the publisher's own summary.",
  },
  {
    title: "Honest about freshness",
    description: "Sources are checked every 15 minutes, so expect minutes rather than seconds.",
  },
  {
    title: "Built for machines and people",
    description: "The same API serves your own code and your AI agent.",
  },
];

export default function AboutPage() {
  return (
    <div className="section-container section-y">
      <div className="mx-auto max-w-2xl text-center">
        <span className="eyebrow mx-auto w-fit justify-center">About</span>
        <h1>A news API for developers and AI agents</h1>
        <p>
          Baalvion Intelligence collects headlines and publisher summaries from 12 US and UK news
          sources and makes them searchable — for developers, analysts, and the AI agents they ship.
        </p>
        <p className="mt-3 text-sm text-muted-foreground">
          The free tier includes 100 requests a day. Paid plans are not open yet.
        </p>
      </div>

      <div className="mt-14 grid gap-5 md:grid-cols-3">
        {values.map((value) => (
          <Card key={value.title} className="glow-card">
            <CardHeader>
              <h3 className="text-base font-semibold text-foreground">{value.title}</h3>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground">{value.description}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="mx-auto mt-14 max-w-2xl text-center text-sm text-muted-foreground">
        <p>
          Baalvion Intelligence is a product of {legalEntity.name}, incorporated in India on{" "}
          {legalEntity.incorporatedOn} (CIN: {legalEntity.cin}).
        </p>
      </div>
    </div>
  );
}
