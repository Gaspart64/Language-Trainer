import importlib.util
import unittest
from pathlib import Path

MODULE_PATH = Path(__file__).resolve().parents[1] / "tools" / "build_reader_lexicon.py"
SPEC = importlib.util.spec_from_file_location("reader_lexicon_builder", MODULE_PATH)
builder = importlib.util.module_from_spec(SPEC)
assert SPEC and SPEC.loader
SPEC.loader.exec_module(builder)


class ReaderLexiconBuilderTests(unittest.TestCase):
    def test_skips_form_only_obsolete_and_dated_senses(self):
        brief, senses, spain_only = builder.sense_records([
            {"glosses": ["plural of casa"], "tags": ["form-of"]},
            {"glosses": ["old house"], "tags": ["obsolete"]},
            {"glosses": ["outdated dwelling"], "tags": ["dated"]},
            {"glosses": ["house"], "tags": []},
        ])
        self.assertEqual(brief, "house")
        self.assertEqual(senses[0]["gloss"], "house")
        self.assertFalse(spain_only)

    def test_ignores_section_headings_and_extracts_the_first_definition(self):
        brief, senses, _ = builder.sense_records([
            {"glosses": ["Senses relating to literal movement.", "to come (move closer to a location)"], "tags": []},
        ])
        self.assertEqual(brief, "to come")
        self.assertEqual(senses[0]["gloss"], "to come (move closer to a location)")

    def test_short_gloss_keeps_the_first_meaning_not_explanatory_synonyms(self):
        self.assertEqual(builder.short_gloss("to see, to tell, to observe"), "to see")
        self.assertEqual(builder.short_gloss("wine (an alcoholic beverage)"), "wine")
        self.assertEqual(builder.english_base("to be (essentially or identified as)"), "be")

    def test_keeps_spain_label_only_when_all_eligible_senses_are_spain_only(self):
        brief, senses, spain_only = builder.sense_records([
            {"glosses": ["a regional fruit"], "tags": ["Spain"]},
        ])
        self.assertEqual(brief, "a regional fruit (Spain)")
        self.assertTrue(spain_only)
        self.assertEqual(senses[0]["gloss"], "a regional fruit")

    def test_features_parse_person_tense_number_and_subjunctive(self):
        self.assertEqual(
            builder.features_from_tags(["first-person", "singular", "preterite", "indicative"]),
            {"person": "1", "number": "sing", "tense": "past", "mood": "indicative"},
        )
        self.assertEqual(
            builder.features_from_tags(["third-person", "plural", "present", "subjunctive"]),
            {"person": "3", "number": "plur", "tense": "present", "mood": "subjunctive"},
        )

    def test_irregular_form_glosses_and_plurals_match_reader_examples(self):
        self.assertEqual(builder.form_gloss("to be", "verb", {"tense": "present", "person": "3", "number": "sing"}), ("is", False))
        self.assertEqual(builder.form_gloss("to speak", "verb", {"tense": "past", "person": "1", "number": "sing"}), ("I spoke", False))
        self.assertEqual(builder.form_gloss("house", "noun", {"number": "plur"}), ("houses", False))
        self.assertEqual(builder.form_gloss("fruit", "noun", {"number": "plur"}), ("fruits", False))

    def test_imperfect_subjunctive_and_uncertain_rules_are_explicit(self):
        self.assertEqual(builder.form_gloss("to live", "verb", {"tense": "imperfect", "person": "1", "number": "plur"}), ("we used to live", False))
        self.assertEqual(builder.form_gloss("to live", "verb", {"tense": "imperfect", "person": "1", "number": "sing"}), ("used to live", False))
        self.assertEqual(builder.form_gloss("to be", "verb", {"tense": "imperfect", "person": "3", "number": "plur"}), ("were", False))
        self.assertEqual(builder.form_gloss("to eat", "verb", {"tense": "present", "mood": "subjunctive", "person": "3", "number": "plur"}), ("that they eat", False))
        self.assertEqual(builder.form_gloss("to stop", "verb", {"tense": "past", "person": "3", "number": "sing"}), ("to stop", True))

    def test_haber_uses_auxiliary_glosses_for_person_and_existential_hay(self):
        self.assertEqual(builder.haber_form_gloss("ha", {"tense": "present", "person": "3", "number": "sing"}), ("has", False))
        self.assertEqual(builder.haber_form_gloss("habíamos", {"tense": "imperfect", "person": "1", "number": "plur"}), ("we had", False))
        self.assertEqual(builder.haber_form_gloss("hay", {"tense": "present", "person": "3", "number": "sing"}), ("there is", False))

    def test_form_of_extraction_handles_wiktextract_objects(self):
        self.assertEqual(builder.extract_form_of({"form_of": [{"word": "hablar"}, {"word": "decir"}]}), ["hablar", "decir"])


if __name__ == "__main__":
    unittest.main()
