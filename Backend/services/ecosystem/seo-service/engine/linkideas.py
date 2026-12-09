"""Suggests internal links: a page that few others link to, and a page that already talks about its
subject without linking there. A suggestion for a person to judge, never applied automatically."""

import re

from quickcheck import FILLER, WORD

FEW = 2
PER_TARGET = 3
LIMIT = 100
SPLIT = re.compile(r"\s+[|–—-]\s+")


def plain(text):
    return " ".join(WORD.findall((text or "").lower()))


def subjects(title):
    """Word groups from a title, longest first. The site's name after a separator is left out."""
    words = plain(SPLIT.split(title or "")[0]).split()
    out = []
    for size in range(min(5, len(words)), 1, -1):
        for start in range(len(words) - size + 1):
            group = words[start:start + size]
            # A group of two must carry meaning in both words.
            if group[0] not in FILLER and group[-1] not in FILLER:
                out.append(" ".join(group))
    return out


def same(url):
    return (url or "").split("#")[0].rstrip("/").lower()


def suggest(pages):
    """pages: [{url, title, inlinks, text, links}] for the pages that were read."""
    texts = {p["url"]: f" {plain(p['text'])} " for p in pages}
    linked = {p["url"]: {same(link) for link in p["links"]} for p in pages}
    # A phrase on most pages is the site's own boilerplate, not a subject.
    common = max(3, len(pages) // 3)
    out = []
    for target in sorted(pages, key=lambda p: p.get("inlinks") or 0):
        if (target.get("inlinks") or 0) > FEW or same(target["url"]).count("/") <= 2:
            continue
        for phrase in subjects(target.get("title")):
            needle = f" {phrase} "
            holders = [url for url, text in texts.items() if needle in text]
            if len(holders) > common:
                continue
            sources = [url for url in holders if same(url) != same(target["url"]) and same(target["url"]) not in linked[url]]
            if sources:
                out.extend({"target": target["url"], "source": url, "phrase": phrase, "inlinks": target.get("inlinks") or 0}
                           for url in sources[:PER_TARGET])
                break
        if len(out) >= LIMIT:
            break
    return out[:LIMIT]
