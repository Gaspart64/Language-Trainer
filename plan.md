# Build plan — Español por Composición

## Product and architecture

A static, single-user Spanish composition-drill PWA in vanilla JavaScript. No accounts, server, or database. Content lives in versioned JSON under `data/`; local progress and settings use `localStorage`, with JSON export/import. The client remains usable offline after its service worker caches the shell and content. A Python-based authoring/review toolchain validates JSON, vocabulary/concept gates, duplicates, review sheets, and review imports. Automated checks are screening, not human verification; review status is explicit on every sentence.

Implementation proceeds in the supplied stages: first the shell, pure `check()` and tests, plus A1.1–A1.2; then A1–A2; B1–B2; C1–C2. The checker normalizes Unicode and punctuation, compares every accepted answer, uses word-level edit alignment, and keeps accent-only issues soft unless strict accents are enabled. Non-soft errors feed a spaced Repete queue; users can submit a proposed valid answer to a local tutor-review list.

Curriculum structure follows the 44-unit outline in the user brief, using the Instituto Cervantes PCIC grammar/function inventories as the placement outline. Vocabulary frequency is an approximate guide rather than a hard CEFR equivalence. No content is described as native-speaker verified. The review workbook and in-app import path are part of the project, not an optional later backend.

## Project structure

- `index.html`, `app/`: responsive home, drill, settings and review flows; checker, state, and UI modules.
- `data/`: `curriculum.json`, `concepts.json`, `sentences.json`, `error_rules.json`, and the human-readable PCIC/frequency notes.
- `tools/`: content generation/validation, review-sheet generation, and review application scripts; tool whitelist documented in place.
- `review/`: tutor instructions, full and priority CSV/XLSX review sheets.
- `reports/`: verification summary, automated test output, rejected candidates, and review log.
- `tests/`: unit tests for normalization, variants, accent handling, token diff, error categories, queue behavior, and shipped-data gates.
- `public/`: app manifest, icons, service worker and `/manus-routes.json`.
- `README.md`, `CREDITS.md`: run/build/add-unit/review instructions and source attribution.

## Design

**Direction: calm bookish editorial study desk.** Warm off-white paper, dark ink, a restrained leaf green for success and oxblood red for errors. A high-contrast serif is used for prompts and headings, with a clear system sans serif for controls. The lesson card has a fine rule, compact level/unit header, generous prompt typography, and a single underlined answer field with a visible Enter affordance. Motion is limited to brief feedback transitions; no streaks, points, confetti, or game-like rewards. The mobile layout prioritizes the current prompt and keyboard, with accessible tap targets and an accent strip. The wordmark is an editorial “Español por Composición” logotype with a small open-book/diacritic mark; the ownable brand color is deep leaf green. Voice is calm and direct: “Translate the sentence.” “Try again from memory.”

## Data and verification boundaries

The first two units are authored as hand-reviewed text by the model, then checked with the project's available deterministic tests. The pipeline is designed to report precisely which external checks ran and which did not; it must never label an item `machine_checked` when required checks were skipped. All shipped items begin unapproved by a human. The import tool is the only path that can set `human_approved`.
