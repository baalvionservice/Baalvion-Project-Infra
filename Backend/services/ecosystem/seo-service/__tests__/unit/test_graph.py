import os
import sys
import unittest

HERE = os.path.dirname(__file__)
sys.path.insert(0, os.path.join(HERE, "..", "..", "engine"))
sys.path.insert(0, os.path.join(HERE, "..", "..", "engine", "vendor"))

import graph  # noqa: E402

S = "https://example.com"


def page(path, title, *links):
    return {"url": f"{S}/{path}", "title": title, "text": "", "links": [f"{S}/{l}" for l in links]}


class Graph(unittest.TestCase):
    def test_two_topics_form_two_groups_and_navigation_does_not_join_them(self):
        nav = ["", "about"]
        pages = [page("", "Home", "bread/a", "cheese/a", *nav), page("about", "About", *nav)]
        pages += [page(f"bread/{c}", f"Sourdough bread {c}", *nav, *[f"bread/{o}" for o in "abc" if o != c]) for c in "abc"]
        pages += [page(f"cheese/{c}", f"Aged cheese {c}", *nav, *[f"cheese/{o}" for o in "abc" if o != c]) for c in "abc"]
        built = graph.build(pages, {p["url"]: {"depth": 1, "word_count": 300} for p in pages})
        by = {n["url"].replace(S, ""): n for n in built["nodes"]}
        self.assertEqual(len({by[f"/bread/{c}"]["group"] for c in "abc"}), 1)
        self.assertEqual(len({by[f"/cheese/{c}"]["group"] for c in "abc"}), 1)
        self.assertNotEqual(by["/bread/a"]["group"], by["/cheese/a"]["group"])
        self.assertEqual(len(built["groups"]), 2)
        self.assertIn("sourdough bread", [g["topic"] for g in built["groups"]])
        self.assertEqual(built["insights"]["mostLinked"][0]["url"].replace(S, "") in ("/", "/about"), True)

    def test_a_page_nothing_links_to_is_called_weak_and_edges_are_counted_once(self):
        pages = [page("", "Home", "a", "a", "a/"), page("a", "Alpha"), page("lonely/page", "Lonely page")]
        built = graph.build(pages, {})
        self.assertEqual(len(built["edges"]), 1)
        self.assertEqual([w["url"].replace(S, "") for w in built["insights"]["weaklyLinked"]], ["/lonely/page", "/a"])

    def test_it_copes_with_nothing(self):
        self.assertEqual(graph.build([], {})["insights"]["pages"], 0)


if __name__ == "__main__":
    unittest.main()
