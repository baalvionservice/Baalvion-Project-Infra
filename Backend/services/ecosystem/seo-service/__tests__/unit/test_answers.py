import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "..", "engine"))

import answers  # noqa: E402

GOOD = """<html><head><meta name="author" content="Rose"><script type="application/ld+json">
{"@type":"Article","datePublished":"2026-12-01"}</script></head><body><h1>Bread</h1>
<h2>How long does sourdough keep?</h2><p>%s</p><ol><li>Wrap it</li></ol></body></html>""" % ("word " * 30)


def by_id(rows):
    return {row["id"]: row["passed"] for row in rows}


class Signals(unittest.TestCase):
    def test_a_page_with_a_direct_answer_passes(self):
        rows, asked = answers.signals(GOOD, 400, [{"who": "ChatGPT search", "kind": "ai-search", "allowed": True}])
        self.assertTrue(all(by_id(rows).values()), by_id(rows))
        self.assertEqual(asked, ["How long does sourdough keep?"])

    def test_an_empty_page_passes_nothing_and_unknown_access_is_not_guessed(self):
        rows, asked = answers.signals('<script type="application/ld+json">{broken</script><h2>Our story</h2>', 5, None)
        found = by_id(rows)
        self.assertIsNone(found.pop("allowed"))
        self.assertFalse(any(found.values()), found)
        self.assertEqual(asked, [])

    def test_a_question_followed_by_another_heading_is_not_answered(self):
        rows, _ = answers.signals("<h2>Why us?</h2><h2>What next?</h2><p>Soon.</p>", 400, [])
        self.assertTrue(by_id(rows)["questions"])
        self.assertFalse(by_id(rows)["answers"])


if __name__ == "__main__":
    unittest.main()
