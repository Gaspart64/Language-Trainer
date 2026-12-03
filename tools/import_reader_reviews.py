#!/usr/bin/env python3
"""Import tutor decisions from the Reader's sample-gloss review CSV."""
from __future__ import annotations

import argparse
import csv
import json
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_OUTPUT = ROOT / "data" / "reader" / "reviewed-sample-glosses.json"
REQUIRED = {
    "sample_id", "form", "suggested_lemma", "part_of_speech", "machine_gloss",
    "features", "reviewer_decision", "reviewer_correction", "reviewer_comment",
}
VALID_DECISIONS = {"", "APPROVE", "FIX", "REJECT"}


def import_csv(source: Path) -> dict[str, Any]:
    with source.open("r", encoding="utf-8-sig", newline="") as stream:
        reader = csv.DictReader(stream)
        headers = set(reader.fieldnames or [])
        missing = sorted(REQUIRED - headers)
        if missing:
            raise ValueError(f"CSV is missing required columns: {', '.join(missing)}")
        rows = []
        seen: set[tuple[str, str]] = set()
        for line_number, row in enumerate(reader, 2):
            sample_id = (row.get("sample_id") or "").strip()
            form = (row.get("form") or "").strip()
            if not sample_id or not form:
                continue
            decision = (row.get("reviewer_decision") or "").strip().upper()
            if decision not in VALID_DECISIONS:
                raise ValueError(f"Line {line_number}: reviewer_decision must be APPROVE, FIX, REJECT, or blank.")
            correction = (row.get("reviewer_correction") or "").strip()
            if decision == "FIX" and not correction:
                raise ValueError(f"Line {line_number}: FIX requires reviewer_correction.")
            key = (sample_id, form.casefold())
            if key in seen:
                raise ValueError(f"Line {line_number}: duplicate sample/form review row {sample_id}/{form}.")
            seen.add(key)
            human_approved = decision == "APPROVE"
            rows.append({
                "sample_id": sample_id,
                "form": form,
                "suggested_lemma": (row.get("suggested_lemma") or "").strip(),
                "part_of_speech": (row.get("part_of_speech") or "").strip(),
                "machine_gloss": (row.get("machine_gloss") or "").strip(),
                "features": (row.get("features") or "{}").strip() or "{}",
                "reviewer_decision": decision,
                "reviewer_correction": correction,
                "reviewer_comment": (row.get("reviewer_comment") or "").strip(),
                "reviewer_name": (row.get("reviewer_name") or "").strip(),
                "review_status": "human_approved" if human_approved else "awaiting_review" if not decision else "needs_correction",
                "human_approved": human_approved,
                "gloss": correction if decision == "FIX" else (row.get("machine_gloss") or "").strip(),
                "approval_origin": "explicit_tutor_csv_decision" if human_approved else "none",
            })
    return {
        "schema_version": 1,
        "source_csv": source.name,
        "imported_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "review_policy": "Rows are not human-approved unless reviewer_decision is explicitly APPROVE.",
        "rows": rows,
        "human_approved_count": sum(row["human_approved"] for row in rows),
        "awaiting_review_count": sum(row["review_status"] == "awaiting_review" for row in rows),
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("csv_file", type=Path)
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT)
    args = parser.parse_args()
    try:
        result = import_csv(args.csv_file)
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    except (OSError, ValueError, csv.Error) as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1
    print(json.dumps({"output": str(args.output), "rows": len(result["rows"]), "human_approved": result["human_approved_count"], "awaiting_review": result["awaiting_review_count"]}, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
