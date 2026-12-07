"""Writes the public list of checks used by the website's "How we score" page.

    python method.py > ../../../../../Frontend/seo-console.baalvion.com/src/lib/method.json

Generated from the checks themselves, so the page cannot drift from what is really measured.
"""

import json
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "vendor"))

import page_checks  # noqa: E402

# Checks of ours that the page checks do not cover: (id, severity, what it means).
OWN = (
    ("page-error", "high", "The page does not load. Server errors count as critical."),
    ("broken-internal-link", "high", "A page links to a page on the same site that does not load."),
    ("duplicate-title", "medium", "Several pages share the same title."),
    ("duplicate-description", "medium", "Several pages share the same meta description."),
    ("orphan-page", "medium", "A page is in the sitemap but no crawled page links to it."),
    ("content-needs-scripts", "medium", "Most of the page appears only after scripts run (single-page check, where rendering is switched on)."),
    ("robots-blocks-search", "critical", "robots.txt stops Google or Bing from reading the page."),
    ("robots-blocks-ai-search", "medium", "robots.txt stops ChatGPT search, Claude search or Perplexity from reading the page."),
)
SITE_ONLY = {"page-error", "broken-internal-link", "duplicate-title", "duplicate-description", "orphan-page"}


def checks():
    rows = [{"id": key, "severity": page_checks.severity_for(key).lower(), "meaning": value[1], "audit": "page"}
            for key, value in page_checks.CHECKS.items()]
    rows += [{"id": key, "severity": severity, "meaning": meaning, "audit": "site" if key in SITE_ONLY else "page"}
             for key, severity, meaning in OWN]
    order = ("critical", "high", "medium", "low")
    return sorted(rows, key=lambda r: (order.index(r["severity"]), r["id"]))


if __name__ == "__main__":
    json.dump(checks(), sys.stdout, indent=1)
    sys.stdout.write("\n")
