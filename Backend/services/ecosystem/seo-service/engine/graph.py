"""A website as a connected model: its pages, how they link and which topics they form.

Built from what an audit already read, so it costs no extra requests. Each page is a node, each
internal link an edge, and pages that link to each other a lot form a topic group.
"""

from collections import Counter

from linkideas import same, subjects

MAX_EDGES = 4000
HUB_SHARE = 0.4      # a page linked from this share of the site is navigation, not a topic
DEEP = 4
ROUNDS = 12


def build(pages, rows):
    """pages: [{url, title, text, links}] that were read; rows: crawl rows {url, depth, word_count}."""
    index, nodes = {}, []
    for page in pages:
        key = same(page["url"])
        if key in index:
            continue
        row = rows.get(page["url"], {})
        index[key] = len(nodes)
        nodes.append({"url": page["url"], "title": (page.get("title") or "")[:140], "depth": row.get("depth"),
                      "words": row.get("word_count"), "in": 0, "out": 0, "group": -1})
    edges, seen = [], set()
    for page in pages:
        source = index.get(same(page["url"]))
        if source is None:
            continue
        for href in page.get("links") or []:
            target = index.get(same(href))
            if target is None or target == source or (source, target) in seen or len(edges) >= MAX_EDGES:
                continue
            seen.add((source, target))
            edges.append((source, target))
            nodes[source]["out"] += 1
            nodes[target]["in"] += 1
    groups = label_groups(nodes, edges)
    return {"nodes": nodes, "edges": edges, "groups": groups, "insights": insights(nodes, edges, groups)}


def pairs(title):
    """Two-word phrases in a title, which name a topic better than whole sentences do."""
    return [s for s in subjects(title) if len(s.split()) == 2]


def label_groups(nodes, edges):
    """Pages that link to each other go together. Site-wide navigation links are left out so they
    do not glue everything into one group."""
    total = len(nodes)
    hubs = {i for i, n in enumerate(nodes) if total > 5 and n["in"] >= HUB_SHARE * total}
    near = [set() for _ in nodes]
    for a, b in edges:
        if a in hubs or b in hubs:
            continue
        near[a].add(b)
        near[b].add(a)
    label = list(range(total))
    for _ in range(ROUNDS):
        changed = False
        for i in range(total):
            if not near[i]:
                continue
            votes = Counter(label[j] for j in near[i])
            best = min(votes, key=lambda l: (-votes[l], l))
            if best != label[i] and votes[best] > votes.get(label[i], 0):
                label[i], changed = best, True
        if not changed:
            break
    members = {}
    for i, l in enumerate(label):
        members.setdefault(l, []).append(i)
    groups = []
    for ids in sorted(members.values(), key=lambda m: (-len(m), m[0])):
        if len(ids) < 2:
            continue
        topic = Counter(s for i in ids for s in set(pairs(nodes[i]["title"]))).most_common(1)
        number = len(groups)
        for i in ids:
            nodes[i]["group"] = number
        inside = sum(1 for a, b in edges if nodes[a]["group"] == number and nodes[b]["group"] == number)
        groups.append({"id": number, "topic": topic[0][0] if topic else None, "pages": len(ids),
                       "links": inside, "hubs": [nodes[i]["url"] for i in sorted(ids, key=lambda i: -nodes[i]["in"])[:3]]})
    return groups


def insights(nodes, edges, groups):
    ranked = sorted(range(len(nodes)), key=lambda i: (-nodes[i]["in"], nodes[i]["url"]))
    deep = [i for i, n in enumerate(nodes) if (n["depth"] or 0) >= DEEP]
    weak = [i for i, n in enumerate(nodes) if n["in"] <= 1 and same(n["url"]).count("/") > 2]
    thin = [g["id"] for g in groups if g["pages"] >= 4 and g["links"] < g["pages"]]
    return {
        "pages": len(nodes), "links": len(edges), "groups": len(groups),
        "mostLinked": [{"url": nodes[i]["url"], "in": nodes[i]["in"]} for i in ranked[:5]],
        "weaklyLinked": [{"url": nodes[i]["url"], "in": nodes[i]["in"]} for i in sorted(weak, key=lambda i: nodes[i]["in"])[:10]],
        "deep": [{"url": nodes[i]["url"], "depth": nodes[i]["depth"]} for i in sorted(deep, key=lambda i: -(nodes[i]["depth"] or 0))[:10]],
        "loosely": thin,
    }
