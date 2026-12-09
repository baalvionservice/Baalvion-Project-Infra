"""Checks one page of any public website and prints one JSON document.

    python quickcheck.py https://example.com/page

Used by the free check. It reads the page and the site's robots.txt, nothing else.
"""

import json
import os
import re
import sys
import urllib.robotparser
from collections import Counter
from urllib.parse import urlparse

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "vendor"))
sys.path.insert(0, HERE)

import answers  # noqa: E402
import page_checks  # noqa: E402
from fetch_page import fetch_page  # noqa: E402  SSRF-safe: validates and pins DNS on every hop
from parse_html import parse_html  # noqa: E402

TIMEOUT = 15
MAX_ROBOTS_BYTES = 500_000
# (robots.txt token, who it belongs to, what it is for). "search" decides whether a site can show
# up in that product's answers; "training" is the owner's choice and is never counted as a fault.
CRAWLERS = (
    ("Googlebot", "Google Search", "search"),
    ("Bingbot", "Bing", "search"),
    ("OAI-SearchBot", "ChatGPT search", "ai-search"),
    ("Claude-SearchBot", "Claude search", "ai-search"),
    ("PerplexityBot", "Perplexity", "ai-search"),
    ("GPTBot", "OpenAI model training", "training"),
    ("ClaudeBot", "Anthropic model training", "training"),
    ("Google-Extended", "Google AI training", "training"),
)
BLOCKED = {
    "search": ("critical", "robots-blocks-search", "robots.txt stops {who} from reading this page."),
    "ai-search": ("medium", "robots-blocks-ai-search", "robots.txt stops {who} from reading this page."),
}


def crawler_access(page_url, status, text):
    """Which crawlers robots.txt lets in. None when the file could not be read."""
    rules = urllib.robotparser.RobotFileParser()
    if status == 200:
        rules.parse((text or "").lstrip("﻿").splitlines())
    elif status is not None and 400 <= status < 500:
        rules.parse([])
    else:
        return None
    return [{"agent": agent, "who": who, "kind": kind, "allowed": rules.can_fetch(agent, page_url)}
            for agent, who, kind in CRAWLERS]


def access_findings(page_url, access):
    out = []
    for crawler in access or []:
        if crawler["allowed"] or crawler["kind"] not in BLOCKED:
            continue
        severity, check_id, message = BLOCKED[crawler["kind"]]
        out.append({"checkId": check_id, "severity": severity, "url": page_url, "subject": crawler["agent"],
                    "message": message.format(who=crawler["who"]), "evidence": f"User-agent: {crawler['agent']}"})
    return out


# Common English filler words, left out of the word counts. Other languages are counted as written.
FILLER = frozenset("""a about after all also an and any are as at be because been but by can could did do does
for from had has have he her here him his how i if in into is it its just like may me more most my no not now of
on one only or other our out over said she so some such than that the their them then there these they this those
to too up us very was we were what when where which who why will with would you your""".split())
WORD = re.compile(r"[^\W\d_]+(?:['’][^\W\d_]+)?")
LIMITS = {"headings": 80, "links": 150, "images": 100, "phrases": 20}


def top_phrases(text, title, heading, description):
    """The words and word groups the page uses most, and whether its main places use them too."""
    words = [w.lower() for w in WORD.findall(text or "")]
    places = [" ".join(WORD.findall((value or "").lower())) for value in (title, heading, description)]
    out = {}
    for size in (1, 2, 3):
        groups = (words[i:i + size] for i in range(len(words) - size + 1))
        counts = Counter(" ".join(g) for g in groups
                         if g[0] not in FILLER and g[-1] not in FILLER and all(len(w) > 1 for w in g))
        rows = []
        for phrase, count in counts.most_common(LIMITS["phrases"]):
            if size > 1 and count < 2:
                break
            inside = [f" {phrase} " in f" {place} " for place in places]
            rows.append({"phrase": phrase, "count": count, "share": round(100 * count * size / max(len(words), 1), 2),
                         "inTitle": inside[0], "inHeading": inside[1], "inDescription": inside[2]})
        out[str(size)] = rows
    return out


def short(value, limit=300):
    return None if value is None else str(value)[:limit]


def page_details(page, result, parsed, text):
    facts = result["facts"]
    headers = {str(k).lower(): str(v) for k, v in (page.get("headers") or {}).items()}
    links = parsed.get("links") or {}
    images = parsed.get("images") or []
    failed = {f["id"] for f in result["findings"]}
    skipped = {item["id"] for item in result["not_checked"]}
    heading = (facts.get("h1") or [""])[0]
    return {
        "response": {"status": page.get("status_code"), "firstByteMs": page.get("ttfb_ms"),
                     "downloadMs": page.get("response_time_ms"), "htmlBytes": facts.get("html_bytes"),
                     "compression": short(headers.get("content-encoding"), 40), "server": short(headers.get("server"), 80),
                     "cacheControl": short(headers.get("cache-control"), 200), "redirects": len(page.get("redirect_chain") or []),
                     "https": str(page.get("url") or "").startswith("https://")},
        "basics": {"title": short(facts.get("title")), "titleLength": facts.get("title_length"),
                   "description": short(facts.get("meta_description"), 600), "descriptionLength": facts.get("meta_description_length"),
                   "canonical": short(facts.get("canonical"), 500), "robots": short(facts.get("meta_robots") or facts.get("x_robots_tag")),
                   "language": short(facts.get("lang"), 20), "charset": short(facts.get("meta_charset") or facts.get("header_charset"), 40),
                   "mobileViewport": bool(facts.get("has_viewport")), "alternateLanguages": facts.get("hreflang_count") or 0,
                   "elements": (facts.get("dom") or {}).get("nodes"), "depth": (facts.get("dom") or {}).get("max_depth")},
        "headings": [{"level": h["level"], "text": short(h["text"], 200)} for h in (parsed.get("heading_outline") or [])[:LIMITS["headings"]]],
        "links": {kind: {"total": len(links.get(kind) or []),
                         "items": [{"href": short(a.get("href"), 400), "text": short(a.get("text"), 120),
                                    "nofollow": "nofollow" in (a.get("rel") or [])} for a in (links.get(kind) or [])[:LIMITS["links"]]]}
                  for kind in ("internal", "external")},
        "images": {"total": len(images), "missingAlt": (facts.get("images") or {}).get("missing_alt"),
                   "missingSize": (facts.get("images") or {}).get("missing_dimensions"),
                   "items": [{"src": short(i.get("src"), 300), "alt": short(i.get("alt"), 160), "width": short(i.get("width"), 10),
                              "height": short(i.get("height"), 10)} for i in images[:LIMITS["images"]]]},
        "phrases": top_phrases(text, facts.get("title"), heading, facts.get("meta_description")),
        "social": [{"tag": short(k, 60), "value": short(v)} for key in ("open_graph", "twitter_card")
                   for k, v in list((parsed.get(key) or {}).items())[:20]],
        "security": [{"header": name, "value": short(headers.get(name.lower()), 200)} for name in (
            "Strict-Transport-Security", "Content-Security-Policy", "X-Content-Type-Options", "X-Frame-Options", "Referrer-Policy")],
        "passed": sorted(i for i in page_checks.CHECKS if i not in failed and i not in skipped),
    }


SCRIPT_ONLY = 100  # fewer words than this without scripts, and many more with them


def with_scripts(final, static_words, renderer=None):
    """What the page says once its scripts have run. None when rendering is off or not needed."""
    if os.environ.get("SEO_RENDER") != "true" or static_words >= answers.ENOUGH_WORDS:
        return None, []
    try:
        if renderer is None:
            from render import render as renderer
        done = renderer(final)
        parsed = parse_html(done["html"], final)
    except Exception as exc:  # the check without scripts still stands
        print(repr(exc), file=sys.stderr)
        return {"failed": True}, []
    words = int(parsed.get("word_count") or 0)
    seen = {"failed": False, "words": words, "title": short(parsed.get("title")), "mainHeadings": len(parsed.get("h1") or []),
            "links": len((parsed.get("links") or {}).get("internal") or []), "refused": done["refused"]}
    finding = []
    if static_words < SCRIPT_ONLY and words >= max(SCRIPT_ONLY, static_words * 3):
        finding = [{"checkId": "content-needs-scripts", "severity": "medium", "url": final, "subject": "",
                    "message": "Most of this page appears only after scripts run. Crawlers that do not run scripts see very little.",
                    "evidence": f"{static_words} words without scripts, {words} with them"}]
    return seen, finding


def check(url):
    page = fetch_page(url, timeout=TIMEOUT, max_time=30, public_only=True)
    status = page.get("status_code")
    if page.get("error") or page.get("content") is None:
        return {"error": "The page could not be read. Check the address and that the site is up."}
    if isinstance(status, int) and status >= 400:
        return {"error": f"The page answers HTTP {status}, so there is nothing to check."}
    final = page.get("url") or url
    served = page.get("content_bytes")
    result = page_checks.run_checks(page["content"], final, page.get("headers") or {},
                                    html_bytes=served if isinstance(served, int) else None)
    findings = [{"checkId": f["id"], "severity": f["severity"].lower(), "url": final, "subject": "",
                 "message": f["message"], "evidence": str(f.get("evidence", ""))[:600]}
                for f in result["findings"]]
    parts = urlparse(final)
    robots = fetch_page(f"{parts.scheme}://{parts.netloc}/robots.txt", timeout=TIMEOUT, max_time=20,
                        max_bytes=MAX_ROBOTS_BYTES, public_only=True)
    access = crawler_access(final, robots.get("status_code"), robots.get("content"))
    findings.extend(access_findings(final, access))
    parsed = parse_html(page["content"], final)
    types = sorted({str(item.get("@type")) for item in parsed.get("schema", []) if isinstance(item, dict) and item.get("@type")})
    words = int(parsed.get("word_count") or 0)
    readiness, questions = answers.signals(page["content"], words, access)
    rendered, extra = with_scripts(final, words)
    findings.extend(extra)
    return {"rendered": rendered, "url": final, "title": (parsed.get("title") or "")[:300], "findings": findings, "access": access,
            "words": words, "schemaTypes": types[:30], "answers": {"signals": readiness, "questions": questions},
            "details": page_details(page, result, parsed, page_checks._visible_text(page["content"]))}


def main():
    out, sys.stdout = sys.stdout, sys.stderr
    try:
        result = check(sys.argv[1])
    except Exception as exc:
        print(repr(exc), file=sys.stderr)
        result = {"error": "The page could not be checked."}
    json.dump(result, out)
    return 1 if "error" in result else 0


if __name__ == "__main__":
    raise SystemExit(main())
