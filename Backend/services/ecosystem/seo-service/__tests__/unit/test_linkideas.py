import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "..", "engine"))
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "..", "engine", "vendor"))

import linkideas  # noqa: E402

SITE = "https://example.com"


def page(path, title, text, inlinks=5, links=()):
    return {"url": f"{SITE}/{path}", "title": title, "text": text, "inlinks": inlinks, "links": [f"{SITE}/{l}" for l in links]}


class Ideas(unittest.TestCase):
    def test_a_mention_without_a_link_is_suggested(self):
        pages = [page("guides/sourdough-starter", "Sourdough Starter Guide | Rose", "How to begin.", inlinks=1),
                 page("blog/weekend", "Weekend baking", "Feed your sourdough starter the night before."),
                 page("blog/linked", "Already linked", "Our sourdough starter page.", links=["guides/sourdough-starter/"]),
                 page("about", "About us", "We bake.")]
        found = linkideas.suggest(pages)
        self.assertEqual([(i["source"], i["phrase"]) for i in found], [(f"{SITE}/blog/weekend", "sourdough starter")])

    def test_site_wide_phrases_and_well_linked_pages_are_left_alone(self):
        pages = [page("a/fresh-bread", "Fresh bread daily", "x", inlinks=0)]
        pages += [page(f"p{n}", f"Page {n}", "Fresh bread daily from our oven.") for n in range(9)]
        self.assertEqual(linkideas.suggest(pages), [])
        self.assertEqual(linkideas.suggest([page("a/rye-loaf", "Rye loaf recipe", "x", inlinks=9), page("b", "B", "A rye loaf recipe.")]), [])


if __name__ == "__main__":
    unittest.main()
