import unittest

from app.services.random_words import (
    get_random_pool_size,
    load_random_word_bank,
    pick_random_words_for_level,
)
from app.services.word_games import (
    _GameWordItem,
    _attempt_crossword_layout,
    _can_place_word,
    _is_crossword_eligible,
    _is_wordle_eligible,
    compute_mastery_level,
    mask_word_in_example,
)


class WordGamesUnitTests(unittest.TestCase):
    # Verify the mastery state machine transitions cleanly from new -> learning -> mastered.
    def test_compute_mastery_level(self) -> None:
        self.assertEqual(compute_mastery_level(0, 0), "new")
        self.assertEqual(compute_mastery_level(1, 0), "learning")
        self.assertEqual(compute_mastery_level(3, 2), "learning")
        self.assertEqual(compute_mastery_level(3, 1), "mastered")
        self.assertEqual(compute_mastery_level(5, 0), "mastered")

    # Verify that crossword and Wordle filters accept only clean single alphabetic words of valid length.
    def test_word_eligibility_filters(self) -> None:
        self.assertTrue(_is_crossword_eligible("apple"))
        self.assertFalse(_is_crossword_eligible("a b"))
        self.assertFalse(_is_crossword_eligible("go"))

        self.assertTrue(_is_wordle_eligible("travel"))
        self.assertFalse(_is_wordle_eligible("cat"))
        self.assertFalse(_is_wordle_eligible("break a leg"))

    # Verify that example-sentence masking hides both exact words and inflected forms.
    def test_mask_word_in_example(self) -> None:
        masked = mask_word_in_example("She gratefully accepted the award.", "grateful")
        self.assertEqual(masked, "She ____ accepted the award.")
        self.assertNotIn("grateful", masked.lower())

    # Verify every entry in random_words.json is valid for all three games and covers CEFR levels.
    def test_random_word_bank_integrity(self) -> None:
        bank = load_random_word_bank()
        self.assertGreaterEqual(get_random_pool_size(), 60)
        self.assertEqual(len(bank), get_random_pool_size())

        levels_seen = set()
        for entry in bank:
            self.assertTrue(_is_crossword_eligible(entry.word), f"Invalid crossword word: {entry.word}")
            self.assertTrue(_is_wordle_eligible(entry.word), f"Invalid wordle word: {entry.word}")
            self.assertTrue(entry.meaning)
            self.assertTrue(entry.example)
            levels_seen.add(entry.level)

        self.assertEqual(levels_seen, {"A1", "A2", "B1", "B2", "C1", "C2"})

    # Verify that level-based selection places neighboring CEFR levels ahead of distant levels.
    def test_pick_random_words_for_level_prioritizes_neighbors(self) -> None:
        picked = pick_random_words_for_level("A1")
        self.assertEqual(len(picked), get_random_pool_size())
        self.assertIn(picked[0].level, {"A1", "A2"})

    # Verify crossword placement rejects head/tail merges and parallel side-by-side collisions.
    def test_crossword_collision_invariants(self) -> None:
        grid = {(0, 0): "C", (0, 1): "A", (0, 2): "T"}
        used_directions = {(0, 0): {"across"}, (0, 1): {"across"}, (0, 2): {"across"}}

        # Adjacent parallel placement directly underneath without intersecting must be rejected.
        self.assertEqual(
            _can_place_word(
                grid=grid,
                used_directions=used_directions,
                answer="DOG",
                row=1,
                col=0,
                direction="across",
                require_intersection=False,
            ),
            -1,
        )

        # Valid perpendicular intersection at 'A' (0, 1) must succeed with 1 intersection.
        self.assertEqual(
            _can_place_word(
                grid=grid,
                used_directions=used_directions,
                answer="MAP",
                row=-1,
                col=1,
                direction="down",
                require_intersection=True,
            ),
            1,
        )

    # Verify the crossword layout builder intersects multiple compatible words without errors.
    def test_attempt_crossword_layout_builds_intersections(self) -> None:
        sample_words = ["PLANET", "LEARN", "TRAIN", "WATER"]
        ordered = [
            (
                _GameWordItem(
                    word_id=idx,
                    word=word.lower(),
                    meaning=f"Meaning of {word.lower()}",
                    example=f"Example using {word.lower()}.",
                    category_name="General",
                    mastery_level="new",
                ),
                word,
            )
            for idx, word in enumerate(sample_words, start=1)
        ]

        placed, intersections = _attempt_crossword_layout(ordered, target_count=4)
        self.assertGreaterEqual(len(placed), 3)
        self.assertGreaterEqual(intersections, 2)


if __name__ == "__main__":
    unittest.main()
