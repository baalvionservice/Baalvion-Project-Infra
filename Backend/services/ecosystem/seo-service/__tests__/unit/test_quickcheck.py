import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "..", "engine"))

import quickcheck  # noqa: E402

PAGE = "https://example.com/"
ROBOTS = "User-agent: OAI-SearchBot\nDisallow: /\n\nUser-agent: GPTBot\nDisallow: /\n"


class CrawlerAccess(unittest.TestCase):
    def test_blocking_ai_search_is_a_finding_and_blocking_training_is_not(self):
        access = quickcheck.crawler_access(PAGE, 200, ROBOTS)
        allowed = {c["agent"]: c["allowed"] for c in access}
        self.assertFalse(allowed["OAI-SearchBot"])
        self.assertFalse(allowed["GPTBot"])
        self.assertTrue(allowed["Googlebot"])
        self.assertEqual([f["subject"] for f in quickcheck.access_findings(PAGE, access)], ["OAI-SearchBot"])

    def test_no_file_allows_everyone_and_an_unreadable_one_claims_nothing(self):
        self.assertTrue(all(c["allowed"] for c in quickcheck.crawler_access(PAGE, 404, "")))
        self.assertIsNone(quickcheck.crawler_access(PAGE, 503, ""))


class Phrases(unittest.TestCase):
    def test_counts_groups_and_says_where_they_are_used(self):
        rows = quickcheck.top_phrases("Fresh bread daily. We bake fresh bread for the town.", "Fresh bread", "Bakery", "")
        self.assertEqual(rows["1"][0]["count"], 2)
        pair = rows["2"][0]
        self.assertEqual((pair["phrase"], pair["count"], pair["inTitle"], pair["inHeading"]), ("fresh bread", 2, True, False))
        self.assertNotIn("the", [r["phrase"] for r in rows["1"]])


class Scripts(unittest.TestCase):
    def test_a_page_that_is_empty_without_scripts_is_reported_only_when_rendering_is_on(self):
        full = "<html><title>App</title><h1>Shop</h1><p>%s</p></html>" % ("word " * 200)
        render = lambda url: {"html": full, "refused": 0}
        self.assertEqual(quickcheck.with_scripts(PAGE, 5, render), (None, []))
        os.environ["SEO_RENDER"] = "true"
        try:
            seen, found = quickcheck.with_scripts(PAGE, 5, render)
            self.assertEqual((seen["words"] >= 200, found[0]["checkId"]), (True, "content-needs-scripts"))
            self.assertEqual(quickcheck.with_scripts(PAGE, 900, render), (None, []))
            def broken(url):
                raise RuntimeError("no browser")
            self.assertEqual(quickcheck.with_scripts(PAGE, 5, broken), ({"failed": True}, []))
        finally:
            del os.environ["SEO_RENDER"]


if __name__ == "__main__":
    unittest.main()
