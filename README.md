# Español por Composición

A static, single-user Spanish composition-drill PWA. It uses plain JavaScript, JSON content, browser `localStorage`, and no runtime backend or LLM/API calls.

## Run and build

Serve the project root over HTTP (service workers do not run from `file://`):

```bash
python3 -m http.server 3000
```

Open `http://localhost:3000`. Run the app tests with `node --test tests/*.test.js`; create the static output with `python3 tools/build.py` (output: `dist/`). The service worker is network-first, so a new deploy shows up on the next online visit with no version bump (bump `CACHE` only to purge old caches after deleting files). Run `python3 tools/annotation_tools.py check` after editing sentences; `verify_content.py` runs it too.

**A2 content (8 units, 320 drills)** is generated, not hand-tagged: edit `tools/a2_sentences.py` (sentences, alternates, hints, vocabulary) and run `python3 tools/build_a2.py`. Every word form is produced from its lemma by `tools/a2_lexicon.py` (stem changes, preterite, imperfect, participles, commands), so tags cannot drift; the build refuses unknown or ambiguous words and vocabulary from later units. All A2 drills are `pending_machine_checks`: the Spanish has had an automated grammar/tense review but no native-speaker review. Start with `review/review_sheet_priority.csv`.

## Current content status

The repository contains the full 44-unit CEFR outline and 320 authored sentences across A1.1–A1.8 (40 per A1 unit). A2–C2 remain unpopulated, leaving 1,040 drills below the 1,360 minimum. The 240 added A1.3–A1.8 records are drafts marked `pending_machine_checks`; the local verifier currently flags 72 cumulative-vocabulary exceptions. No item is human-approved, and no content should be treated as fully machine-checked or tutor-approved.

The A1 units are useful for reviewing the interaction and planned schema. Do not rely on this dataset as authoritative curriculum content until the verification report's remaining issues and a Spanish-speaking tutor review are addressed.

## Learning aids

Each current A1 drill has an optional, collapsed **Hints** disclosure. It uses the sentence's token annotations and curriculum English glosses to show Spanish lemmas or article forms as word clues; learners still choose the inflection and word order. A coverage check found at least one clue for all 320 current A1 drafts (median four clues), but a hint may omit a token when the current dictionary has no matching gloss. After submission, **Explain** opens a full-screen correction view: the English prompt and Spanish response appear above one explanation per correction, with wrong forms struck through and accepted forms highlighted. Phrase-level insertions can be grouped, and the reason can cover word meaning and spelling/diacritics, annotated article/adjective agreement or verb features, subject omission, and word order when supported by the sentence metadata and curated rules. Correct answers can also reveal concise rules. These features are deterministic and work offline; they use project-authored rules and vocabulary and do not reproduce the cited book's prose or examples.

Use the header moon/sun button to switch between day and night colors. The choice is saved with local progress and also applies to the full-screen Explain view.

## Interlinear reader

Open **Reader** from the header, paste up to 1,500 characters of Spanish, and choose **Read**. The helper reveals glosses for recognized words in descending frequency within the available course annotations, while preserving passage word order. Select a word to see its course lemma, English gloss, part of speech, and annotated morphology; revealed terms also appear in **Words in English**. Lookup uses the bundled A1 course vocabulary and works offline. Unknown words are left unglossed, and entries may be ambiguous; the current lesson vocabulary is awaiting tutor review.

## Content schema and adding units

`data/curriculum.json` is the source for CEFR levels, unit titles, concept IDs, and new lemmas. `data/concepts.json` maps concept IDs to one-sentence rules and optional tables. `data/sentences.json` stores one drill per record; each `es` field is an array of accepted translations, `tokens` annotates the expected Spanish forms, and `review.status` tracks its review state. `data/error_rules.json` holds concept/error-specific feedback rules.

When adding a unit, add the unit metadata and vocabulary first, then concepts and concise reviewed rules. Add sentence records with unique IDs, explicit target concept, English prompt, every defensible Latin American Spanish translation, token annotations, source attribution, and a review record. Run the validator and tests before exposing the unit. Keep every sentence within the cumulative vocabulary and grammar gate. Add a PCIC deviation note to `data/curriculum.md` when needed.

`tools/bootstrap_stage1.py` deterministically regenerates the outline, concept entries, error rules, and A1.1–A1.2 seed content. Editing generated files directly is acceptable for content work, but rerunning the bootstrap overwrites those files.

## Verification and review loop

Run `python3 tools/verify_content.py` to validate JSON, IDs, sentence record fields, cumulative lemma/concept gates where inventories are populated, and basic local consistency. The verifier records unavailable external checks rather than treating them as passed. The full requested pipeline additionally requires a Spanish spaCy model, Hunspell Spanish dictionary, LanguageTool, independent LLM review passes for each accepted answer, back-translation review, duplicate/register checks, and human review. This repository does not claim those checks were completed unless the report explicitly records them.

Generate tutor review files with `python3 tools/create_review_files.py`. Review `review/review_instructions.md` first. In the sheet, use `APPROVE`, `FIX`, or `REJECT`; fill the correction/comment fields as needed; then import the reviewed CSV in the app or run `python3 tools/apply_review.py review/review_sheet.csv`. Approval status is only assigned by the review importer. A FIX is returned to disputed/pending verification until the pipeline is rerun. REJECT hides the item and is recorded for quota backfill; it does not silently invent a replacement sentence.

Progress JSON, proposed alternative answers, and problem reports are exported from Settings. The app accepts reviewer CSV files. The Excel sheet is provided for convenient review and CSV export.

## Sources and variety

The level outline uses the Instituto Cervantes *Plan curricular* and a broad Spanish corpus frequency reference. Rank bands in `data/curriculum.md` are approximate editorial guidance, not an official PCIC or CEFR vocabulary mapping. The target is contemporary Latin American Spanish with `tú` and `ustedes`; `vosotros` is excluded from drills.

See `CREDITS.md` for attribution and source links.
