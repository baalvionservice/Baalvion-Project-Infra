import json
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "..", "engine"))

import method  # noqa: E402

PUBLISHED = os.path.join(HERE, "..", "..", "..", "..", "..", "..", "Frontend", "seo-console.baalvion.com", "src", "lib", "method.json")


class Published(unittest.TestCase):
    def test_the_website_lists_exactly_the_checks_that_run(self):
        with open(PUBLISHED, encoding="utf-8") as handle:
            self.assertEqual(json.load(handle), method.checks(), "Run engine/method.py again and commit its output.")


if __name__ == "__main__":
    unittest.main()
