import unittest

from app.services.listening import build_youglish_url, normalize_search_query


class ListeningServiceTests(unittest.TestCase):
    # Verify whitespace collapsing and curly apostrophe normalization for search queries.
    def test_normalize_search_query(self) -> None:
        self.assertEqual(normalize_search_query("  don\u2019t   worry  "), "don't worry")
        self.assertEqual(normalize_search_query("\u2018hello\u2019"), "'hello'")

    # Verify YouGlish redirect URLs include the proper accent suffix and URL-encoded phrase.
    def test_build_youglish_url_by_accent(self) -> None:
        self.assertEqual(
            build_youglish_url("comfortable", "all"),
            "https://youglish.com/pronounce/comfortable/english",
        )
        self.assertEqual(
            build_youglish_url("comfortable", "us"),
            "https://youglish.com/pronounce/comfortable/english/us",
        )
        self.assertEqual(
            build_youglish_url("comfortable", "uk"),
            "https://youglish.com/pronounce/comfortable/english/uk",
        )
        self.assertEqual(
            build_youglish_url("comfortable", "au"),
            "https://youglish.com/pronounce/comfortable/english/aus",
        )

    # Verify multi-word phrases are safely URL-encoded for YouGlish redirect URLs.
    def test_build_youglish_url_encodes_phrases(self) -> None:
        self.assertEqual(
            build_youglish_url("  break   a leg  ", "us"),
            "https://youglish.com/pronounce/break%20a%20leg/english/us",
        )


if __name__ == "__main__":
    unittest.main()
