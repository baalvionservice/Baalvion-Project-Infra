import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

import { Card, CardContent, CardHeader } from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Careers",
  description: "Careers at Baalvion Intelligence.",
  alternates: { canonical: "/company/careers" },
};

// A role is shown only while `open` is true: set it when the position can really be applied for.
const roles = [
  { title: "Founding Backend Engineer", location: "Remote", team: "Platform", open: false },
  { title: "ML Engineer, Entity Resolution", location: "Remote", team: "Intelligence", open: false },
  { title: "Developer Relations Engineer", location: "Remote", team: "Growth", open: false },
];

const openRoles = roles.filter((role) => role.open);

export default function CareersPage() {
  return (
    <div className="section-container section-y">
      <div className="mx-auto max-w-2xl text-center">
        <span className="eyebrow mx-auto w-fit justify-center">Careers</span>
        <h1>Help us build a news API for developers and AI agents</h1>
      </div>

      <div className="mx-auto mt-14 max-w-2xl space-y-4">
        {openRoles.length === 0 && (
          <p className="text-center text-muted-foreground">
            We are not listing any open roles right now.{" "}
            <Link href="/company/contact" className="text-primary hover:underline">
              Get in touch
            </Link>{" "}
            if you would like to work with us.
          </p>
        )}
        {openRoles.map((role) => (
          <Card key={role.title} className="glow-card">
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <div>
                <h3 className="text-base font-semibold text-foreground">{role.title}</h3>
                <p className="text-sm text-muted-foreground">
                  {role.team} &middot; {role.location}
                </p>
              </div>
            </CardHeader>
            <CardContent>
              <Link
                href="/company/contact"
                className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
              >
                Apply
                <ArrowRight className="h-3.5 w-3.5" aria-hidden />
              </Link>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
