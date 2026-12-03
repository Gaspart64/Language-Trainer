import importlib.util
import tempfile
import unittest
from pathlib import Path

MODULE_PATH = Path(__file__).resolve().parents[1] / "tools" / "import_reader_reviews.py"
SPEC = importlib.util.spec_from_file_location("reader_review_import", MODULE_PATH)
importer = importlib.util.module_from_spec(SPEC)
assert SPEC and SPEC.loader
SPEC.loader.exec_module(importer)


class ReaderReviewImportTests(unittest.TestCase):
    def write_csv(self, text):
        temp = tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", newline="", suffix=".csv", delete=False)
        temp.write(text)
        temp.close()
        self.addCleanup(Path(temp.name).unlink, missing_ok=True)
        return Path(temp.name)

    def test_only_explicit_approve_creates_a_human_approved_row(self):
        csv = self.write_csv(
            "sample_id,form,suggested_lemma,part_of_speech,machine_gloss,features,reviewer_decision,reviewer_correction,reviewer_comment\n"
            "sample-a,casa,casa,noun,house,{},,,\n"
            "sample-a,casas,casa,noun,houses,{},APPROVE,,confirmed\n"
        )
        result = importer.import_csv(csv)
        self.assertEqual([row["human_approved"] for row in result["rows"]], [False, True])
        self.assertEqual(result["human_approved_count"], 1)
        self.assertEqual(result["rows"][0]["approval_origin"], "none")
        self.assertEqual(result["rows"][1]["approval_origin"], "explicit_tutor_csv_decision")

    def test_fix_requires_a_correction_and_unknown_decision_is_rejected(self):
        blank_fix = self.write_csv(
            "sample_id,form,suggested_lemma,part_of_speech,machine_gloss,features,reviewer_decision,reviewer_correction,reviewer_comment\n"
            "sample-a,hablé,hablar,verb,I spoke,{},FIX,,wrong gloss\n"
        )
        with self.assertRaisesRegex(ValueError, "FIX requires"):
            importer.import_csv(blank_fix)
        unknown = self.write_csv(
            "sample_id,form,suggested_lemma,part_of_speech,machine_gloss,features,reviewer_decision,reviewer_correction,reviewer_comment\n"
            "sample-a,casa,casa,noun,house,{},YES,,\n"
        )
        with self.assertRaisesRegex(ValueError, "reviewer_decision"):
            importer.import_csv(unknown)


if __name__ == "__main__":
    unittest.main()
