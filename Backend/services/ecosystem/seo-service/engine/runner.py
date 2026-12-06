"""Audits one site with the vendored claude-seo checks and prints one JSON document.

    python runner.py https://example.com --max-pages 50
"""

import argparse
import json
import os
import sys
import time
from urllib.parse import urlparse

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "vendor"))
sys.path.insert(0, HERE)

import crawl_site  # noqa: E402
import fetch_page as fetching  # noqa: E402
import graph  # noqa: E402
import linkideas  # noqa: E402
import page_checks  # noqa: E402
from parse_html import parse_html  # noqa: E402

PAUSE_SECONDS = 0.3
PAGE_FIELDS = ("url", "status", "depth", "title", "word_count", "inlinks", "outlinks", "images_total",
               "images_missing_alt")
# Findings that only the whole-site crawl can see: (summary key, check id, severity, message).
DUPLICATES = (
    ("duplicate_titles", "title", "duplicate-title", "medium", "Several pages share the same title."),
    ("duplicate_descriptions", "meta_description", "duplicate-description", "medium",
     "Several pages share the same meta description."),
)


def finding(check_id, severity, url, message, evidence="", subject="", needs_full_crawl=False):
    return {"checkId": check_id, "severity": severity, "url": url, "subject": subject,
            "message": message, "evidence": str(evidence)[:600], "needsFullCrawl": needs_full_crawl}


def is_edge_address(url):
    """Cloudflare's own /cdn-cgi/ addresses, such as the hidden form of an email link. A
    visitor's browser rewrites them, so a 404 to a crawler is not a broken page."""
    return urlparse(url or "").path.startswith("/cdn-cgi/")


def site_findings(summary):
    out = []
    for link in summary["broken_internal_links"]:
        if is_edge_address(link["target_url"]):
            continue
        out.append(finding("broken-internal-link", "high", link["source_url"],
                           "This page links to a page on the site that does not load.",
                           f"{link['target_url']} answers HTTP {link['status']}", link["target_url"]))
    for key, field, check_id, severity, message in DUPLICATES:
        for group in summary[key]:
            for url in group["urls"]:
                out.append(finding(check_id, severity, url, message,
                                   f"{len(group['urls'])} pages: {group[field]}", needs_full_crawl=True))
    for url in summary["orphan_urls"]:
        out.append(finding("orphan-page", "medium", url,
                           "The page is in the sitemap but no crawled page links to it.", needs_full_crawl=True))
    return out


def read_page(url):
    """Runs the page checks and keeps what they fetched, so link ideas need no second request."""
    original, seen = fetching.fetch_page, []

    def keeping(address, *args, **kwargs):
        page = original(address, *args, **kwargs)
        if not seen:  # the page itself; a later call only probes its canonical address
            seen.append(page)
        return page

    fetching.fetch_page = keeping
    try:
        result = page_checks._from_url(url, 20)
    finally:
        fetching.fetch_page = original
    return result, seen[0] if seen else None


def link_material(url, page):
    if not page or not page.get("content"):
        return None
    html, final = page["content"], page.get("url") or url
    links = (parse_html(html, final).get("links") or {}).get("internal") or []
    return {"url": url, "text": page_checks._visible_text(html)[:60_000], "links": [a.get("href") for a in links]}


def audit(start_url, max_pages):
    crawl = crawl_site.crawl_site(start_url, max_pages=max_pages)
    meta, findings, checked, unchecked = crawl["meta"], [], [], []
    known = {page["url"]: page for page in crawl["pages"]}
    material = []
    for page in crawl["pages"]:
        url, status = page["url"], page["status"]
        if is_edge_address(url):
            continue
        if status is None or status >= 400:
            findings.append(finding("page-error", "critical" if (status or 500) >= 500 else "high", url,
                                    "The page does not load.", f"HTTP {status}" if status else "no response"))
            checked.append(url)
            continue
        try:
            result, page_read = read_page(url)
            found = link_material(url, page_read)
            if found:
                row = known.get(url, {})
                material.append({**found, "title": row.get("title"), "inlinks": row.get("inlinks")})
        except Exception as exc:  # one unreadable page must not lose the whole audit
            unchecked.append({"url": url, "reason": str(exc)[:200]})
            continue
        checked.append(url)
        for item in result["findings"]:
            findings.append(finding(item["id"], item["severity"].lower(), url, item["message"], item.get("evidence", "")))
        time.sleep(PAUSE_SECONDS)
    findings.extend(site_findings(crawl["summary"]))
    return {"startUrl": meta["start_url"], "blockedReason": meta["crawl_blocked_reason"],
            "complete": meta["crawl_complete"], "checkedUrls": checked, "unchecked": unchecked,
            "findings": findings, "statusCounts": crawl["summary"]["status_counts"], "linkIdeas": linkideas.suggest(material), "graph": graph.build(material, known),
            "pages": [{key: page.get(key) for key in PAGE_FIELDS} for page in crawl["pages"] if not is_edge_address(page["url"])]}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("url")
    parser.add_argument("--max-pages", type=int, default=50)
    args = parser.parse_args()
    # The libraries may print; only the result belongs on stdout.
    out, sys.stdout = sys.stdout, sys.stderr
    try:
        result = audit(args.url, args.max_pages)
    except Exception as exc:
        result = {"error": str(exc)[:500]}
    json.dump(result, out)
    return 1 if "error" in result else 0


if __name__ == "__main__":
    raise SystemExit(main())
