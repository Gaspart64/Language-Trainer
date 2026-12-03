#!/usr/bin/env python3
"""Verify the generated offline Spanish Reader dictionary and compressed-size budget."""
from __future__ import annotations

import argparse
import gzip
import json
import sys
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
DATA_DIR = ROOT / "data" / "reader"
DEFAULT_BUDGET = 4 * 1024 * 1024


def load_json(path: Path) -> Any:
    with path.open("r", encoding="utf-8") as stream:
        return json.load(stream)


def verify(data_dir: Path, budget: int = DEFAULT_BUDGET) -> dict[str, Any]:
    errors: list[str] = []
    manifest_path = data_dir / "manifest.json"
    if not manifest_path.exists():
        raise FileNotFoundError(f"Missing {manifest_path}; build the Reader dictionary first.")
    manifest = load_json(manifest_path)
    forms: dict[str, list[dict[str, Any]]] = {}
    lemmas: dict[str, list[dict[str, Any]]] = {}

    for key, relative in manifest.get("form_shards", {}).items():
        path = data_dir / relative
        if not path.exists():
            errors.append(f"missing form shard: {relative}")
            continue
        shard = load_json(path)
        if shard.get("kind") != "forms" or shard.get("shard") != key:
            errors.append(f"wrong form-shard metadata: {relative}")
        for form, analyses in shard.get("forms", {}).items():
            if not isinstance(analyses, list) or not analyses:
                errors.append(f"form {form!r} has no analysis list")
                continue
            forms[form] = analyses

    for key, relative in manifest.get("lemma_shards", {}).items():
        path = data_dir / relative
        if not path.exists():
            errors.append(f"missing lemma shard: {relative}")
            continue
        shard = load_json(path)
        if shard.get("kind") != "lemmas" or shard.get("shard") != key:
            errors.append(f"wrong lemma-shard metadata: {relative}")
        for lemma, entries in shard.get("lemmas", {}).items():
            if not isinstance(entries, list) or not entries:
                errors.append(f"lemma {lemma!r} has no analysis list")
                continue
            lemmas[lemma] = entries

    bad_form_count = 0
    analysis_count = 0
    for form, analyses in forms.items():
        for analysis in analyses:
            analysis_count += 1
            missing = [field for field in ("lemma", "pos", "features", "gloss", "formGloss") if field not in analysis]
            if missing:
                bad_form_count += 1
                errors.append(f"form {form!r} analysis missing fields {missing}")
                continue
            if not str(analysis.get("lemma", "")).strip() or not str(analysis.get("gloss", "")).strip() or not str(analysis.get("formGloss", "")).strip():
                bad_form_count += 1
                errors.append(f"form {form!r} has an empty lemma or gloss")
            if not isinstance(analysis.get("features"), dict):
                bad_form_count += 1
                errors.append(f"form {form!r} has non-object features")
            if analysis["lemma"] not in lemmas:
                errors.append(f"form {form!r} references missing lemma {analysis['lemma']!r}")

    empty_lemma_glosses = 0
    for lemma, entries in lemmas.items():
        for entry in entries:
            gloss = str(entry.get("gloss", "")).strip()
            if not gloss:
                empty_lemma_glosses += 1
                errors.append(f"lemma {lemma!r} has an empty short gloss")
            if len(entry.get("senses", [])) > 6:
                errors.append(f"lemma {lemma!r} has more than six senses")
            for sense in entry.get("senses", []):
                if not str(sense.get("gloss", "")).strip():
                    errors.append(f"lemma {lemma!r} has an empty full sense")

    top = manifest.get("top_lemmas", [])
    if len(top) < 1000:
        errors.append(f"manifest lists only {len(top)} top-ranked lemmas; at least 1,000 required")
    for item in top[:1000]:
        lemma = item.get("lemma", "")
        if not lemma or lemma not in lemmas or not any(str(entry.get("gloss", "")).strip() for entry in lemmas.get(lemma, [])):
            errors.append(f"top-1,000 lemma {lemma!r} is absent or unglossed")
    if manifest.get("lemma_count", 0) < 15000 or len(lemmas) < 15000:
        errors.append(f"only {min(manifest.get('lemma_count', 0), len(lemmas)):,} lemmas; 15,000 required")
    if manifest.get("wordfreq_version") != "3.1.1" or manifest.get("frequency_language") != "es":
        errors.append("frequency provenance must be wordfreq 3.1.1 for language 'es'")

    json_files = sorted(data_dir.rglob("*.json"))
    raw_bytes = sum(path.stat().st_size for path in json_files)
    gzip_bytes = sum(len(gzip.compress(path.read_bytes(), compresslevel=9, mtime=0)) for path in json_files)
    gzip_bytes_excluding_manifest = sum(
        len(gzip.compress(path.read_bytes(), compresslevel=9, mtime=0))
        for path in json_files if path != manifest_path
    )
    max_shard_gzip = max((len(gzip.compress(path.read_bytes(), compresslevel=9, mtime=0)) for path in json_files if path.name != "manifest.json"), default=0)
    if gzip_bytes >= budget:
        errors.append(f"Reader JSON totals {gzip_bytes:,} gzip bytes; limit is strictly below {budget:,}")
    if manifest.get("gzip_bytes_excluding_manifest") != gzip_bytes_excluding_manifest:
        errors.append(
            "manifest gzip_bytes_excluding_manifest="
            f"{manifest.get('gzip_bytes_excluding_manifest')} but actual non-manifest JSON total is {gzip_bytes_excluding_manifest}"
        )
    for name, metadata in manifest.get("shard_sizes", {}).items():
        path = data_dir / name
        if path.exists():
            actual = len(gzip.compress(path.read_bytes(), compresslevel=9, mtime=0))
            if metadata.get("gzip_bytes") != actual:
                errors.append(f"manifest gzip size for {name} is {metadata.get('gzip_bytes')}, actual {actual}")

    reviewed_path = data_dir / "reviewed-sample-glosses.json"
    if reviewed_path.exists():
        review_data = load_json(reviewed_path)
        for row in review_data.get("rows", []):
            if row.get("human_approved") is True and row.get("reviewer_decision") != "APPROVE":
                errors.append("a gloss is marked human-approved without an explicit APPROVE decision")

    return {
        "ok": not errors,
        "errors": errors,
        "lemma_count": len(lemmas),
        "manifest_lemma_count": manifest.get("lemma_count", 0),
        "form_count": len(forms),
        "analysis_count": analysis_count,
        "top_1000_glossed": len(top) >= 1000 and all(
            item.get("lemma") in lemmas and any(str(entry.get("gloss", "")).strip() for entry in lemmas[item["lemma"]])
            for item in top[:1000]
        ),
        "json_files": len(json_files),
        "raw_bytes": raw_bytes,
        "gzip_bytes": gzip_bytes,
        "gzip_bytes_excluding_manifest": gzip_bytes_excluding_manifest,
        "gzip_budget_bytes": budget,
        "largest_json_gzip_bytes": max_shard_gzip,
        "empty_lemma_glosses": empty_lemma_glosses,
        "bad_form_analyses": bad_form_count,
        "source_url": manifest.get("source_url", ""),
        "source_downloaded_at": manifest.get("source_downloaded_at", ""),
        "wordfreq_version": manifest.get("wordfreq_version", ""),
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data-dir", type=Path, default=DATA_DIR)
    parser.add_argument("--budget-bytes", type=int, default=DEFAULT_BUDGET)
    args = parser.parse_args()
    try:
        report = verify(args.data_dir, args.budget_bytes)
    except Exception as exc:
        print(json.dumps({"ok": False, "error": str(exc)}, ensure_ascii=False, indent=2), file=sys.stderr)
        return 1
    print(json.dumps(report, ensure_ascii=False, indent=2))
    return 0 if report["ok"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
