# Spanish Interlinear Reader — final verification

Prepared by Manus AI on 2026-12-03 (UTC) for branch `feat/reader-lexicon`.

## What changed

The Reader now uses a build-time offline dictionary derived from Spanish entries in English Wiktionary through Kaikki/wiktextract [1]. Lemmas are ranked globally with `wordfreq` 3.1.1 for Spanish (`es`). The build retains 15,000 ranked lemmas, sourced inflected forms, up to six senses per entry, and generated form-level English glosses. Runtime behavior includes lazy letter shards, service-worker caching and offline status, course-vocabulary precedence with the actual unit badge, contextual reading selection with alternatives, unknown-form honesty, clitic and contraction handling, saved-word exports, sample passages, optional `es-MX` speech when a matching browser voice exists, and tutor-review CSV import/export. No gloss has been marked tutor-approved automatically.

No drill records or drill/scoring modules were changed. `tools/build.py` only adds the existing credits file to the static distribution; the other app changes are confined to the Reader and its presentation/service-worker assets.

## Measured verification

The generated dataset contains 15,000 lemmas, 206,426 distinct forms, and 284,545 form analyses, including 23,300 standalone form-of analyses. Its 58 JSON files total 55,402,210 raw bytes and 2,554,157 gzip bytes including the manifest, versus the strict 4,194,304-byte budget. The largest JSON file compresses to 245,013 bytes. The data verifier found zero missing form analyses, zero empty lemma glosses, and all top 1,000 ranked lemmas glossed. Full output is in [the data-integrity report](reader-lexicon-verification.md).

The six-passage coverage test glossed 386 of 427 word tokens (90.4%) overall. The news and dialogue fixtures glossed 64 of 67 tokens (95.5%). The news paragraph had no unglossed forms; the dialogue excerpt left `Poncia`, `garbanzos`, and `Bernarda` unglossed. The four literary samples range from 87.0% to 92.2%; their remaining rare, historical, or proper-name forms are listed by passage in [the coverage report](reader-lexicon-verification.md). This is a small test set, not a representative corpus estimate.

The human-authored 63-sentence gold set scored 63/63 (100.0%) for lemma, part of speech, form gloss, and joint exact accuracy. A gloss synonym counts only when written explicitly in the fixture; lemma and POS must match exactly. This score applies to this evaluation set only and is not evidence of broad, independent human validation. See [the gold-set report](reader-gold-verification.md) for scope and scoring details.

Automated checks passed: `node --test tests/*.test.js` (67/67), the lexicon builder tests (9/9), the tutor-review importer tests (2/2), syntax checks, the data-integrity verifier, the coverage runner, and the gold runner. The headless Chromium flow passed at 390×844: service-worker control, settings unlock-all, passage paste/read, helper slider to 100%, tap on *es* to inspect *ser*, and offline reload with the cached dictionary. There were no page errors or horizontal overflow. The saved result is [the browser smoke report](reader-browser-smoke.json). This is browser emulation, not testing on physical phones or every browser.

## Attribution, licenses, and limitations

The dictionary and four built-in Wikisource transcriptions are attributed in `CREDITS.md` and distributed under CC BY-SA 4.0 [2]; the Reader identifies its dictionary source in the page footer. The wordfreq package is Apache-2.0, while its bundled frequency data is CC BY-SA 4.0 [3]. The Wikinoticias sample page footer states CC BY 4.0 for post-2005 content; legacy site pages may also show CC BY 2.5, so that version nuance is retained in the sample fixture and coverage report [4]. Article-specific reuse rights for the considered NASA text were not established, so it was excluded rather than republished. Source links, revisions, and attribution details are in [`CREDITS.md`](../CREDITS.md).

The Kaikki filtered dump used here was available and recorded with its download date and URL, but Kaikki describes filtered postprocessed dumps as deprecated; a future refresh may require a replacement extraction pipeline. The current build is reproducible from the ignored local source cache, but that 1.12 GB cache is not part of the app or commit. Rule-generated glosses and contextual choices remain fallible, particularly for literary/historical forms, proper names, dialect variants, and unusual sense distinctions. No Spanish-speaking tutor review has been completed. `es-MX` speech playback also depends on the voices installed in a learner’s browser/device.

[1]: https://kaikki.org/dictionary/Spanish/kaikki.org-dictionary-Spanish.jsonl "Kaikki Spanish JSONL dump"
[2]: https://creativecommons.org/licenses/by-sa/4.0/ "Creative Commons Attribution-ShareAlike 4.0 International"
[3]: https://pypi.org/project/wordfreq/ "wordfreq package"
[4]: https://en.wikinews.org/w/index.php?title=Una_semana_despu%C3%A9s_del_terremoto%2C_M%C3%A9xico_cuenta_98_muertos%2C_1997_r%C3%A9plicas_y_fuertes_da%C3%B1os_en_dos_estados&oldid=613409 "Wikinoticias Mexico earthquake article revision"
