"""How easy a page makes it to lift a correct answer from it.

This is our own checklist of plain, visible properties. No AI company publishes such a score, and
passing every line does not mean any assistant will quote the page.
"""

import json
import re

from bs4 import BeautifulSoup

ENOUGH_WORDS = 300
ANSWER_WORDS = (15, 90)
QUESTION = re.compile(r"(\?|？)\s*$|^(who|what|when|where|why|how|which|can|does|do|is|are|should|will)\b", re.IGNORECASE)


def _json_ld(soup):
    """Every object in the page's JSON-LD, nested ones included. Broken blocks are skipped."""
    found, queue = [], []
    for script in soup.find_all("script", attrs={"type": re.compile(r"ld\+json", re.IGNORECASE)}):
        try:
            queue.append(json.loads(script.string or script.get_text() or ""))
        except (ValueError, RecursionError):
            continue
    while queue and len(found) < 500:
        item = queue.pop(0)
        if isinstance(item, list):
            queue.extend(item[:500])
        elif isinstance(item, dict):
            found.append(item)
            queue.extend(v for v in item.values() if isinstance(v, (dict, list)))
    return found


def _question_headings(soup):
    """Headings that ask something, and how many are answered in a short paragraph right after."""
    asked, answered = [], 0
    for heading in soup.find_all(["h2", "h3", "h4"])[:200]:
        text = " ".join(heading.get_text(" ").split())
        if not QUESTION.search(text):
            continue
        asked.append(text[:160])
        follow = heading.find_next(["p", "h1", "h2", "h3", "h4"])
        if follow is not None and follow.name == "p":
            length = len(follow.get_text(" ").split())
            answered += ANSWER_WORDS[0] <= length <= ANSWER_WORDS[1]
    return asked, answered


def signals(html, words, access):
    soup = BeautifulSoup(html, "html.parser")
    data = _json_ld(soup)
    asked, answered = _question_headings(soup)

    def meta(**attrs):
        tag = soup.find("meta", attrs=attrs)
        return bool(tag and str(tag.get("content", "")).strip())

    author = any(item.get("author") for item in data) or meta(name="author") or bool(soup.find(rel="author"))
    dated = any(item.get("datePublished") or item.get("dateModified") for item in data) \
        or meta(property="article:published_time") or meta(property="article:modified_time") or bool(soup.find("time", attrs={"datetime": True}))
    blocked = [c["who"] for c in access or [] if c["kind"] == "ai-search" and not c["allowed"]]
    headings = len(soup.find_all("h1"))

    def row(key, title, passed, found, advice):
        return {"id": key, "title": title, "passed": passed, "found": found, "advice": advice}

    return [
        row("allowed", "AI search crawlers may read the page", None if access is None else not blocked,
            "robots.txt could not be read" if access is None else (f"Blocked: {', '.join(blocked)}" if blocked else "All three allowed"),
            "Allow them in robots.txt if you want to appear in those answers."),
        row("text", "The text is in the page without scripts", words >= ENOUGH_WORDS, f"{words} words",
            f"Make sure the main text is sent in the page itself. Under {ENOUGH_WORDS} words gives little to quote."),
        row("topic", "One clear main heading", headings == 1, f"{headings} main headings", "Use exactly one main heading that names the topic."),
        row("questions", "Headings that ask what readers ask", bool(asked), f"{len(asked)} question headings",
            "Add subheadings worded as the questions your customers really ask."),
        row("answers", "A short answer straight after the question", bool(asked) and answered * 2 >= len(asked),
            f"{answered} of {len(asked)} answered directly" if asked else "No question headings",
            f"Answer each question in the first paragraph under it, in about {ANSWER_WORDS[0]} to {ANSWER_WORDS[1]} words."),
        row("structure", "Lists or tables for facts", bool(soup.find(["table", "ol", "dl"]) or soup.select_one("main ul, article ul")),
            "Found" if soup.find(["table", "ol", "dl"]) or soup.select_one("main ul, article ul") else "None found",
            "Put steps, comparisons and figures in lists or tables."),
        row("data", "Structured data describes the page", any(item.get("@type") for item in data),
            "Found" if any(item.get("@type") for item in data) else "None found", "Add structured data that matches what the page shows."),
        row("author", "Says who wrote or stands behind it", bool(author), "Named" if author else "Not found", "Name the author or organisation, truthfully."),
        row("date", "Says when it was written or updated", bool(dated), "Dated" if dated else "Not found", "Show the real publication or update date."),
    ], asked[:20]
