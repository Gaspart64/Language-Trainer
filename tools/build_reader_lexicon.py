#!/usr/bin/env python3
"""Build the offline Spanish Reader dictionary from Kaikki's English-Wiktionary JSONL.

The downloaded source is cached outside the published app data. Runtime assets are JSON shards.
"""
from __future__ import annotations

import argparse
import datetime as dt
import gzip
import importlib.metadata
import json
import re
import shutil
import sys
import unicodedata
import urllib.request
from collections import defaultdict
from pathlib import Path
from typing import Any, Iterable

ROOT = Path(__file__).resolve().parents[1]
SOURCE_URL = "https://kaikki.org/dictionary/Spanish/kaikki.org-dictionary-Spanish.jsonl"
CACHE_DIR = ROOT / ".cache" / "reader-lexicon"
SOURCE_FILE = CACHE_DIR / "kaikki-Spanish.jsonl"
META_FILE = CACHE_DIR / "kaikki-Spanish.meta.json"
OUTPUT_DIR = ROOT / "data" / "reader"
BYTE_BUDGET = 4 * 1024 * 1024
WORD_PATTERN = re.compile(r"^[\w\-’']+$", re.UNICODE)
TOKEN_RE = re.compile(r"[^\W\d_]+(?:['’][^\W\d_]+)*", re.UNICODE)

IRREGULAR_VERBS = {
    "be": {"present": {"1sing": "am", "2sing": "are", "3sing": "is", "1plur": "are", "2plur": "are", "3plur": "are"}, "past": "was", "past_plural": "were", "participle": "been", "gerund": "being"},
    "go": {"past": "went", "participle": "gone", "gerund": "going", "present": {"3sing": "goes"}},
    "have": {"past": "had", "participle": "had", "gerund": "having", "present": {"3sing": "has"}},
    "do": {"past": "did", "participle": "done", "gerund": "doing", "present": {"3sing": "does"}},
    "say": {"past": "said", "participle": "said"}, "make": {"past": "made", "participle": "made"},
    "come": {"past": "came", "participle": "come"}, "see": {"past": "saw", "participle": "seen"},
    "get": {"past": "got", "participle": "gotten"}, "take": {"past": "took", "participle": "taken"},
    "give": {"past": "gave", "participle": "given"}, "know": {"past": "knew", "participle": "known"},
    "think": {"past": "thought", "participle": "thought"}, "tell": {"past": "told", "participle": "told"},
    "find": {"past": "found", "participle": "found"}, "write": {"past": "wrote", "participle": "written"},
    "read": {"past": "read", "participle": "read"}, "eat": {"past": "ate", "participle": "eaten"},
    "drink": {"past": "drank", "participle": "drunk"}, "speak": {"past": "spoke", "participle": "spoken"},
    "run": {"past": "ran", "participle": "run"}, "buy": {"past": "bought", "participle": "bought"},
    "bring": {"past": "brought", "participle": "brought"}, "leave": {"past": "left", "participle": "left"},
    "feel": {"past": "felt", "participle": "felt"}, "become": {"past": "became", "participle": "become"},
    "begin": {"past": "began", "participle": "begun"}, "teach": {"past": "taught", "participle": "taught"},
    "pay": {"past": "paid", "participle": "paid"}, "put": {"past": "put", "participle": "put"},
    "stand": {"past": "stood", "participle": "stood"}, "sit": {"past": "sat", "participle": "sat"},
}
IRREGULAR_PLURALS = {
    "child": "children", "person": "people", "man": "men", "woman": "women", "foot": "feet",
    "tooth": "teeth", "goose": "geese", "mouse": "mice", "ox": "oxen", "sheep": "sheep", "fish": "fish",
}
PERSON_PRONOUN = {"1sing": "I", "2sing": "you", "3sing": "", "1plur": "we", "2plur": "you", "3plur": ""}


def compact_json(value: Any) -> bytes:
    return (json.dumps(value, ensure_ascii=False, separators=(",", ":"), sort_keys=True) + "\n").encode("utf-8")


def clean_text(value: Any) -> str:
    text = str(value or "")
    text = re.sub(r"<[^>]+>", " ", text)
    text = re.sub(r"\[[^\]]*\]", " ", text)
    text = re.sub(r"\s+", " ", text).strip(" \t\r\n.;,:–—")
    return unicodedata.normalize("NFC", text)


def short_gloss(value: Any) -> str:
    text = clean_text(value)
    text = re.split(r"\s*(?:[,;/])\s*|\s*\(", text, maxsplit=1)[0].strip()
    words = re.findall(r"[\w]+(?:[-’'][\w]+)*", text, re.UNICODE)
    if not words:
        return ""
    if len(words) <= 3:
        return text
    return " ".join(words[:3])


def norm(value: Any) -> str:
    return unicodedata.normalize("NFC", str(value or "").replace("’", "'").strip().lower())


def fold_letter(letter: str) -> str:
    if letter == "ñ":
        return "ñ"
    base = unicodedata.normalize("NFD", letter)[0]
    return base.lower() if base.isalpha() and base.isascii() else "other"


def shard_key(form: str) -> str:
    value = norm(form)
    return fold_letter(value[0]) if value and value[0].isalpha() else "other"


def tag_set(values: Any) -> set[str]:
    if not isinstance(values, list):
        values = [values] if values else []
    return {re.sub(r"[\s_]+", "-", str(value).strip().lower()) for value in values if str(value).strip()}


def is_form_only(sense: dict[str, Any]) -> bool:
    tags = tag_set(sense.get("tags"))
    return bool(tags & {"form-of", "form of", "alt-of", "alternative-form-of"}) or bool(sense.get("form_of"))


def sense_records(raw_senses: Any) -> tuple[str, list[dict[str, Any]], bool]:
    eligible: list[tuple[str, set[str]]] = []
    for sense in raw_senses if isinstance(raw_senses, list) else []:
        if not isinstance(sense, dict) or is_form_only(sense):
            continue
        tags = tag_set(sense.get("tags"))
        if tags & {"obsolete", "dated", "archaic"}:
            continue
        glosses = sense.get("glosses") or []
        if isinstance(glosses, str):
            glosses = [glosses]
        cleaned_glosses = [clean_text(item) for item in glosses if clean_text(item)]
        # wiktextract stores section headings (not definitions) in a sense's gloss list.
        gloss = next((item for item in cleaned_glosses if not re.match(r"^(?:senses relating to|figurative senses|literal senses|senses of)\b", item, re.I)), "")
        if gloss:
            eligible.append((gloss, tags))
    if not eligible:
        return "", [], False

    non_spain = [item for item in eligible if "spain" not in item[1]]
    spain_only = not non_spain and any("spain" in tags for _, tags in eligible)
    selected = non_spain or eligible
    full: list[dict[str, Any]] = []
    seen = set()
    for gloss, tags in selected:
        if gloss in seen:
            continue
        seen.add(gloss)
        record: dict[str, Any] = {"gloss": gloss}
        retained_tags = sorted(tag for tag in tags if tag not in {"obsolete", "dated", "archaic", "form-of", "spain"})
        if retained_tags:
            record["tags"] = retained_tags
        full.append(record)
        if len(full) >= 6:
            break
    brief = short_gloss(selected[0][0])
    if spain_only and brief:
        brief = f"{brief} (Spain)"
    return brief, full, spain_only


def canonical_pos(pos: Any) -> str:
    value = norm(pos)
    aliases = {
        "adj": "adjective", "a": "adjective", "adv": "adverb", "v": "verb", "n": "noun",
        "prep": "preposition", "adp": "preposition", "conj": "conjunction", "pron": "pronoun",
        "det": "determiner", "interj": "interjection", "intj": "interjection", "num": "numeral",
        "part": "particle", "prop": "proper noun", "name": "proper noun", "aux": "auxiliary verb",
        "sconj": "subordinating conjunction", "cconj": "coordinating conjunction",
    }
    return aliases.get(value, value or "other")


def features_from_tags(tags: Any, gender: Any = "") -> dict[str, str]:
    values = list(tag_set(tags))
    if gender:
        values.extend(tag_set(gender))
    result: dict[str, str] = {}
    for tag in values:
        t = tag.replace("-", "_")
        if t in {"masculine", "masc", "male"}:
            result["gender"] = "masc"
        elif t in {"feminine", "fem", "female"}:
            result["gender"] = "fem"
        elif t in {"singular", "sing"}:
            result["number"] = "sing"
        elif t in {"plural", "plur"}:
            result["number"] = "plur"
        elif re.search(r"(^|_)(first|1st|1)_?person", t) or t in {"first_person", "1st_person"}:
            result["person"] = "1"
        elif re.search(r"(^|_)(second|2nd|2)_?person", t) or t in {"second_person", "2nd_person"}:
            result["person"] = "2"
        elif re.search(r"(^|_)(third|3rd|3)_?person", t) or t in {"third_person", "3rd_person"}:
            result["person"] = "3"
        elif t in {"present", "pres"}:
            result["tense"] = "present"
        elif t in {"preterite", "past", "pret", "simple_past"}:
            result["tense"] = "past"
        elif t in {"imperfect", "imperfective", "impf"}:
            result["tense"] = "imperfect"
        elif t in {"future", "fut"}:
            result["tense"] = "future"
        elif t in {"conditional", "cond"}:
            result["tense"] = "conditional"
        elif t in {"subjunctive", "subj"}:
            result["mood"] = "subjunctive"
        elif t in {"indicative", "ind"}:
            result["mood"] = "indicative"
        elif t in {"imperative", "imp"}:
            result["mood"] = "imperative"
        elif t in {"infinitive", "inf"}:
            result["verbForm"] = "infinitive"
        elif t in {"gerund", "gerundive"}:
            result["verbForm"] = "gerund"
        elif t in {"participle", "past_participle", "past-participle"}:
            result["verbForm"] = "participle"
        elif t in {"active", "passive"}:
            result["voice"] = t
        elif t in {"comparative", "superlative", "positive"}:
            result["degree"] = t
    return result


def english_base(gloss: str) -> str:
    value = gloss.strip()
    value = re.split(r"\s*(?:[,;/])\s*|\s*\(", value, maxsplit=1)[0].strip()
    value = re.sub(r"^(?:to|a|an|the)\s+", "", value, flags=re.I)
    return value.strip()


def regular_past(base: str) -> str | None:
    if not re.fullmatch(r"[a-z]+", base):
        return None
    if base.endswith("e"):
        return base + "d"
    if len(base) > 2 and base.endswith("y") and base[-2] not in "aeiou":
        return base[:-1] + "ied"
    if len(base) > 3 and re.search(r"[^aeiou][aeiou][^aeiouwxy]$", base):
        return None
    return base + "ed"


def regular_ing(base: str) -> str | None:
    if not re.fullmatch(r"[a-z]+", base):
        return None
    if base.endswith("ie"):
        return base[:-2] + "ying"
    if base.endswith("e") and not base.endswith(("ee", "ye")):
        return base[:-1] + "ing"
    if len(base) > 3 and re.search(r"[^aeiou][aeiou][^aeiouwxy]$", base):
        return None
    return base + "ing"


def third_person(base: str) -> str:
    if base.endswith(("s", "x", "z", "ch", "sh", "o")):
        return base + "es"
    if len(base) > 1 and base.endswith("y") and base[-2] not in "aeiou":
        return base[:-1] + "ies"
    return base + "s"


def pluralize_phrase(gloss: str) -> str | None:
    words = gloss.split()
    if not words or len(words) > 3:
        return None
    target = words[-1].lower()
    if target in IRREGULAR_PLURALS:
        plural = IRREGULAR_PLURALS[target]
    elif not re.fullmatch(r"[a-z]+", target):
        return None
    elif target.endswith(("s", "x", "z", "ch", "sh")):
        plural = target + "es"
    elif len(target) > 1 and target.endswith("y") and target[-2] not in "aeiou":
        plural = target[:-1] + "ies"
    elif target.endswith("fe"):
        plural = target[:-2] + "ves"
    elif target.endswith("f"):
        plural = target[:-1] + "ves"
    else:
        plural = target + "s"
    words[-1] = plural
    return " ".join(words)


def form_gloss(gloss: str, pos: str, features: dict[str, str]) -> tuple[str, bool]:
    fallback = gloss
    p = canonical_pos(pos)
    if p in {"noun", "proper noun"} and features.get("number") == "plur":
        value = pluralize_phrase(english_base(gloss))
        return (value, False) if value else (fallback, True)
    if p not in {"verb", "auxiliary verb"}:
        return gloss, False
    base = english_base(gloss).lower()
    if not re.fullmatch(r"[a-z]+", base):
        return fallback, True
    tense = features.get("tense", "")
    mood = features.get("mood", "")
    verb_form = features.get("verbForm", "")
    person = features.get("person", "")
    number = features.get("number", "")
    key = f"{person}{'plur' if number == 'plur' else 'sing'}" if person else ""
    irregular = IRREGULAR_VERBS.get(base, {})

    if verb_form == "infinitive":
        return f"to {base}", False
    if verb_form == "gerund":
        value = irregular.get("gerund") or regular_ing(base)
        return (value, False) if value else (fallback, True)
    if verb_form == "participle":
        value = irregular.get("participle") or regular_past(base)
        return (value, False) if value else (fallback, True)
    if mood == "imperative":
        return f"{base}!", False
    if not key:
        return fallback, True

    pronoun = PERSON_PRONOUN[key]
    if mood == "subjunctive":
        if tense in {"", "present"}:
            subjunctive_subject = {"1sing": "I", "2sing": "you", "3sing": "he/she/it", "1plur": "we", "2plur": "you", "3plur": "they"}[key]
            return f"that {subjunctive_subject} {base}", False
        return fallback, True
    if tense == "present":
        present = irregular.get("present", {}).get(key)
        if not present:
            if base == "can":
                present = "can"
            else:
                present = third_person(base) if key == "3sing" else base
        return f"{f'{pronoun} ' if pronoun else ''}{present}", False
    if tense == "imperfect":
        if base == "be":
            past = irregular.get("past")
            if key in {"1plur", "2plur", "3plur"}:
                past = irregular.get("past_plural")
            return (f"{f'{pronoun} ' if pronoun else ''}{past}", False) if past else (fallback, True)
        if key == "1sing":
            return f"used to {base}", False
        return f"{f'{pronoun} ' if pronoun else ''}used to {base}", False
    if tense == "past":
        past = irregular.get("past")
        if base == "be" and key in {"1plur", "2plur", "3plur"}:
            past = irregular.get("past_plural")
        past = past or regular_past(base)
        return (f"{f'{pronoun} ' if pronoun else ''}{past}", False) if past else (fallback, True)
    if tense == "future":
        return f"{f'{pronoun} ' if pronoun else ''}will {base}", False
    if tense == "conditional":
        if key == "1sing":
            return f"would {base}", False
        return f"{f'{pronoun} ' if pronoun else ''}would {base}", False
    return fallback, True


def haber_form_gloss(surface: str, features: dict[str, str]) -> tuple[str, bool]:
    """Use English auxiliary haber forms; contextual existential readings are refined in the Reader."""
    form = norm(surface)
    if form == "hay":
        return "there is", False
    tense = features.get("tense", "")
    person = features.get("person", "")
    number = features.get("number", "sing")
    key = f"{person}{'plur' if number == 'plur' else 'sing'}" if person else ""
    pronoun = PERSON_PRONOUN.get(key, "")
    if tense == "present":
        verb = "has" if key == "3sing" else "have"
        if key == "1sing":
            pronoun = "I"
        elif key == "2sing":
            pronoun = "you"
        elif key == "1plur":
            pronoun = "we"
        elif key == "2plur":
            pronoun = "you"
        return (f"{pronoun} {verb}" if pronoun else verb), False
    if tense in {"past", "imperfect"}:
        return (f"{pronoun} had" if pronoun and key not in {"1sing"} else "had"), False
    if tense == "future":
        return (f"{pronoun} will have" if pronoun and key != "1sing" else "will have"), False
    if tense == "conditional":
        return (f"{pronoun} would have" if pronoun and key != "1sing" else "would have"), False
    if features.get("verbForm") == "infinitive":
        return "to have", False
    return "to have", True


def valid_form(value: Any) -> str:
    form = norm(value)
    return form if form and WORD_PATTERN.fullmatch(form) and any(ch.isalpha() for ch in form) else ""


def extract_form_of(sense: dict[str, Any]) -> list[str]:
    raw = sense.get("form_of") or sense.get("form-of") or []
    if isinstance(raw, dict):
        raw = [raw]
    if isinstance(raw, str):
        raw = [raw]
    result = []
    for item in raw if isinstance(raw, list) else []:
        if isinstance(item, dict):
            word = item.get("word") or item.get("lemma") or item.get("form")
        else:
            word = item
        if word:
            result.append(norm(word))
    return result


def download_source(path: Path, url: str, force: bool = False) -> dict[str, Any]:
    path.parent.mkdir(parents=True, exist_ok=True)
    if not force and path.exists() and META_FILE.exists():
        try:
            meta = json.loads(META_FILE.read_text("utf-8"))
            if meta.get("source_url") == url and meta.get("content_length") == path.stat().st_size:
                print(f"Using cached source ({path.stat().st_size:,} bytes; downloaded {meta.get('downloaded_at', 'unknown')}).")
                return meta
        except (OSError, json.JSONDecodeError):
            pass

    temp = path.with_suffix(path.suffix + ".part")
    request = urllib.request.Request(url, headers={"User-Agent": "Language-Trainer Spanish Reader dictionary builder/1.0"})
    print(f"Downloading {url}", flush=True)
    with urllib.request.urlopen(request, timeout=120) as response, temp.open("wb") as output:
        total = int(response.headers.get("Content-Length", "0") or 0)
        downloaded = 0
        while True:
            block = response.read(1024 * 1024)
            if not block:
                break
            output.write(block)
            downloaded += len(block)
            if downloaded % (128 * 1024 * 1024) < len(block):
                print(f"  downloaded {downloaded:,}" + (f" / {total:,}" if total else "") + " bytes", flush=True)
    actual = temp.stat().st_size
    if total and actual != total:
        temp.unlink(missing_ok=True)
        raise RuntimeError(f"Incomplete source download: expected {total:,} bytes, received {actual:,}.")
    temp.replace(path)
    meta = {
        "source_url": url,
        "downloaded_at": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
        "content_length": actual,
        "last_modified": response.headers.get("Last-Modified", ""),
        "etag": response.headers.get("ETag", ""),
    }
    META_FILE.write_text(json.dumps(meta, indent=2) + "\n", "utf-8")
    print(f"Downloaded {actual:,} bytes.", flush=True)
    return meta


def read_source_candidates(path: Path) -> tuple[dict[str, dict[str, Any]], int]:
    candidates: dict[str, dict[str, Any]] = {}
    row_count = 0
    with path.open("r", encoding="utf-8") as source:
        for line_number, line in enumerate(source, 1):
            if not line.strip():
                continue
            row_count += 1
            try:
                record = json.loads(line)
            except json.JSONDecodeError as error:
                raise ValueError(f"Invalid JSON at line {line_number}: {error}") from error
            if record.get("lang_code") != "es" and record.get("lang") != "Spanish":
                continue
            word = valid_form(record.get("word"))
            if not word:
                continue
            pos = canonical_pos(record.get("pos"))
            gloss, senses, _ = sense_records(record.get("senses"))
            if not gloss:
                continue
            lemma_record = candidates.setdefault(word, {"lemma": word, "analyses": {}})
            analysis = lemma_record["analyses"].setdefault(pos, {"pos": pos, "gloss": gloss, "senses": [], "forms": [], "features": features_from_tags(record.get("tags"), record.get("gender"))})
            if not analysis["gloss"]:
                analysis["gloss"] = gloss
            known_senses = {sense["gloss"] for sense in analysis["senses"]}
            for sense in senses:
                if sense["gloss"] not in known_senses and len(analysis["senses"]) < 6:
                    analysis["senses"].append(sense)
                    known_senses.add(sense["gloss"])
            for form in record.get("forms") or []:
                if not isinstance(form, dict):
                    continue
                surface = valid_form(form.get("form"))
                if not surface:
                    continue
                tagged = features_from_tags(form.get("tags"), form.get("gender"))
                analysis["forms"].append({"form": surface, "features": tagged})
    print(f"Read {row_count:,} JSONL rows; retained {len(candidates):,} glossed headwords.", flush=True)
    return candidates, row_count


def add_analysis(forms: dict[str, list[dict[str, Any]]], surface: str, lemma: str, source: dict[str, Any], features: dict[str, str], frequency: float) -> None:
    form = valid_form(surface)
    if not form:
        return
    gloss = source["gloss"]
    generated, fallback = haber_form_gloss(form, features) if lemma == "haber" else form_gloss(gloss, source["pos"], features)
    item = {
        "lemma": lemma,
        "pos": source["pos"],
        "features": features,
        "gloss": gloss,
        "formGloss": generated,
        "fallback": fallback,
        "frequency": frequency,
    }
    bucket = forms.setdefault(form, [])
    signature = (item["lemma"], item["pos"], json.dumps(item["features"], sort_keys=True), item["formGloss"])
    if all((old["lemma"], old["pos"], json.dumps(old["features"], sort_keys=True), old["formGloss"]) != signature for old in bucket):
        bucket.append(item)


def build(input_path: Path, source_meta: dict[str, Any], source_url: str, target_lemmas: int, allow_over_budget: bool = False) -> dict[str, Any]:
    try:
        from wordfreq import zipf_frequency
    except ImportError as error:
        raise RuntimeError("Install the pinned ranking dependency with: python3 -m pip install -r requirements-reader.txt") from error
    try:
        wordfreq_version = importlib.metadata.version("wordfreq")
    except importlib.metadata.PackageNotFoundError:
        wordfreq_version = "unknown"
    if wordfreq_version != "3.1.1":
        raise RuntimeError(f"Expected wordfreq==3.1.1, found {wordfreq_version}; install requirements-reader.txt.")

    candidates, source_rows = read_source_candidates(input_path)
    if len(candidates) < target_lemmas:
        raise RuntimeError(f"Only {len(candidates):,} glossed Spanish headwords were available; the requested minimum is {target_lemmas:,}.")
    ranked = sorted(
        ((float(zipf_frequency(word, "es")), word) for word in candidates),
        key=lambda item: (-item[0], item[1]),
    )
    selected = ranked[:target_lemmas]
    selected_words = {word for _, word in selected}
    frequencies = {word: score for score, word in selected}
    form_data: dict[str, list[dict[str, Any]]] = {}
    lemma_data: dict[str, list[dict[str, Any]]] = {}
    for lemma in selected_words:
        record = candidates[lemma]
        lemma_entries = []
        for pos, analysis in sorted(record["analyses"].items()):
            if not analysis["gloss"]:
                continue
            lemma_entries.append({"pos": pos, "gloss": analysis["gloss"], "senses": analysis["senses"][:6], "frequency": frequencies[lemma], "features": analysis["features"]})
            add_analysis(form_data, lemma, lemma, analysis, analysis["features"], frequencies[lemma])
            seen_forms = set()
            for form in analysis["forms"]:
                signature = (form["form"], json.dumps(form["features"], sort_keys=True))
                if signature in seen_forms:
                    continue
                seen_forms.add(signature)
                add_analysis(form_data, form["form"], lemma, analysis, form["features"], frequencies[lemma])
        lemma_data[lemma] = lemma_entries

    # A second streaming pass adds standalone inflection records whose base lemma is in the selected set.
    forms_added_from_form_entries = 0
    with input_path.open("r", encoding="utf-8") as source:
        for line in source:
            if not line.strip():
                continue
            record = json.loads(line)
            if record.get("lang_code") != "es" and record.get("lang") != "Spanish":
                continue
            surface = valid_form(record.get("word"))
            if not surface:
                continue
            pos = canonical_pos(record.get("pos"))
            for sense in record.get("senses") or []:
                if not isinstance(sense, dict) or not is_form_only(sense):
                    continue
                features = features_from_tags(sense.get("tags") or record.get("tags"), sense.get("gender") or record.get("gender"))
                for lemma in extract_form_of(sense):
                    if lemma not in selected_words:
                        continue
                    candidate = candidates[lemma]["analyses"]
                    source_analysis = candidate.get(pos)
                    if source_analysis is None and len(candidate) == 1:
                        source_analysis = next(iter(candidate.values()))
                    if source_analysis is None:
                        continue
                    before = len(form_data.get(surface, []))
                    add_analysis(form_data, surface, lemma, source_analysis, features, frequencies[lemma])
                    forms_added_from_form_entries += int(len(form_data.get(surface, [])) > before)

    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    (OUTPUT_DIR / "manifest.json").unlink(missing_ok=True)
    for old in (OUTPUT_DIR / "shards").glob("*.json") if (OUTPUT_DIR / "shards").exists() else []:
        old.unlink()
    shard_dir = OUTPUT_DIR / "shards"
    shard_dir.mkdir(parents=True, exist_ok=True)
    form_shards: dict[str, dict[str, list[dict[str, Any]]]] = defaultdict(dict)
    lemma_shards: dict[str, dict[str, list[dict[str, Any]]]] = defaultdict(dict)
    for form, analyses in form_data.items():
        form_shards[shard_key(form)][form] = sorted(analyses, key=lambda entry: (-entry["frequency"], entry["lemma"], entry["pos"]))
    for lemma, analyses in lemma_data.items():
        lemma_shards[shard_key(lemma)][lemma] = analyses

    form_files: dict[str, str] = {}
    lemma_files: dict[str, str] = {}
    shard_sizes: dict[str, dict[str, int]] = {}
    gzip_total = 0
    for key, bucket in sorted(form_shards.items()):
        name = f"shards/forms-{key}.json"
        payload = compact_json({"kind": "forms", "shard": key, "forms": bucket})
        (OUTPUT_DIR / name).write_bytes(payload)
        compressed = len(gzip.compress(payload, compresslevel=9, mtime=0))
        gzip_total += compressed
        form_files[key] = name
        shard_sizes[name] = {"bytes": len(payload), "gzip_bytes": compressed}
    for key, bucket in sorted(lemma_shards.items()):
        name = f"shards/lemmas-{key}.json"
        payload = compact_json({"kind": "lemmas", "shard": key, "lemmas": bucket})
        (OUTPUT_DIR / name).write_bytes(payload)
        compressed = len(gzip.compress(payload, compresslevel=9, mtime=0))
        gzip_total += compressed
        lemma_files[key] = name
        shard_sizes[name] = {"bytes": len(payload), "gzip_bytes": compressed}

    support_gzip = sum(
        len(gzip.compress(path.read_bytes(), compresslevel=9, mtime=0))
        for path in OUTPUT_DIR.glob("*.json") if path.name != "manifest.json"
    )
    gzip_total += support_gzip

    sorted_lemmas = [{"lemma": word, "frequency": score} for score, word in selected]
    manifest = {
        "version": 1,
        "source": "Spanish entries extracted from English Wiktionary by Kaikki/wiktextract",
        "source_url": source_url,
        "source_downloaded_at": source_meta.get("downloaded_at", ""),
        "source_last_modified": source_meta.get("last_modified", ""),
        "source_bytes": source_meta.get("content_length", input_path.stat().st_size),
        "generated_at": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
        "wordfreq_version": wordfreq_version,
        "frequency_language": "es",
        "lemma_count": len(sorted_lemmas),
        "form_count": len(form_data),
        "analysis_count": sum(len(entries) for entries in form_data.values()),
        "form_entry_count": forms_added_from_form_entries,
        "source_rows": source_rows,
        "support_gzip_bytes": support_gzip,
        "gzip_bytes_excluding_manifest": gzip_total,
        "gzip_budget_bytes": BYTE_BUDGET,
        "form_shards": form_files,
        "lemma_shards": lemma_files,
        "shard_sizes": shard_sizes,
        "top_lemmas": sorted_lemmas[:1000],
    }
    manifest_payload = compact_json(manifest)
    manifest_gzip = len(gzip.compress(manifest_payload, compresslevel=9, mtime=0))
    total_gzip = gzip_total + manifest_gzip
    if total_gzip >= BYTE_BUDGET and not allow_over_budget:
        raise RuntimeError(f"Reader data is {total_gzip:,} bytes gzip (manifest included), over the {BYTE_BUDGET:,}-byte budget.")
    (OUTPUT_DIR / "manifest.json").write_bytes(manifest_payload)
    summary = {key: manifest[key] for key in ("lemma_count", "form_count", "analysis_count", "form_entry_count", "source_rows", "source_downloaded_at", "source_last_modified")}
    summary["gzip_bytes"] = total_gzip
    summary["manifest_gzip_bytes"] = manifest_gzip
    print(json.dumps(summary, ensure_ascii=False, indent=2), flush=True)
    return manifest


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", type=Path, help="Use an existing JSONL source instead of downloading it.")
    parser.add_argument("--source-url", default=SOURCE_URL, help="Kaikki JSONL source URL.")
    parser.add_argument("--target-lemmas", type=int, default=15000)
    parser.add_argument("--refresh", action="store_true", help="Download the source again even if a verified cache exists.")
    parser.add_argument("--allow-over-budget", action="store_true", help="Write shards for diagnosis even when the gzip budget is exceeded.")
    args = parser.parse_args()
    if args.target_lemmas < 1000:
        parser.error("--target-lemmas must be at least 1000.")
    if args.input:
        source = args.input.resolve()
        meta = {"source_url": args.source_url, "content_length": source.stat().st_size, "downloaded_at": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"), "last_modified": "local input"}
    else:
        meta = download_source(SOURCE_FILE, args.source_url, args.refresh)
        source = SOURCE_FILE
    try:
        build(source, meta, args.source_url, args.target_lemmas, args.allow_over_budget)
    except Exception as error:
        print(f"ERROR: {error}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
