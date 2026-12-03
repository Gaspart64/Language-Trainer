# Credits and sources

The A1.1–A1.2 starter sentences are authored for this project and are not copied from Tatoeba. No Tatoeba-derived material is currently included.

The curriculum outline is informed by the Instituto Cervantes *Plan curricular del Instituto Cervantes: Niveles de referencia para el español*, especially its grammar inventories for A1–A2 and C1–C2. The app uses those inventories as an outline and writes its own lesson text and examples.

Vocabulary frequency guidance references Mark Davies and Dee Gardner's *A Frequency Dictionary of Spanish* and the Corpus del Español frequency resources. Approximate rank bands and their limitations are documented in `data/curriculum.md`.

## Offline Reader dictionary

The Reader dictionary is built from Spanish entries extracted from **English Wiktionary** by Kaikki/wiktextract, using the filtered JSONL source at <https://kaikki.org/dictionary/Spanish/kaikki.org-dictionary-Spanish.jsonl>. The source file used for this build was downloaded on **2026-12-03 (UTC)**; the source endpoint reported a last-modified date of **2026-10-30**. The dump is generated from English Wiktionary, not from the Spanish-language Wiktionary edition. Kaikki notes that its filtered postprocessed dumps are deprecated and may be removed; the build script therefore accepts an alternate `--source-url`, while a future refresh may need the documented raw Wiktextract data and a new filtering step.

English Wiktionary contributors are the source-text authors. Kaikki/wiktextract is credited for extraction and post-processing. The Spanish entry text is available under **Creative Commons Attribution-ShareAlike 4.0 International (CC BY-SA 4.0)**. This project selects and normalizes senses, filters obsolete and dated labels, extracts inflection records, and generates rule-based form glosses. Those adaptations are distributed under CC BY-SA 4.0. Reusers must credit the source, link the license, indicate changes, and distribute adaptations under the same license without additional restrictions. See the [CC BY-SA 4.0 deed](https://creativecommons.org/licenses/by-sa/4.0/) and [Wiktionary's CC BY-SA page](https://en.wiktionary.org/wiki/Wiktionary:CC-BY-SA).

Global Spanish lemma ordering uses **wordfreq 3.1.1** (`wordfreq.zipf_frequency(..., "es")`), pinned in `requirements-reader.txt`. The package is Apache-2.0; wordfreq's bundled frequency data is CC BY-SA 4.0 and combines multiple published corpora and datasets. The frequency scores are ranking data, not Spanish dictionary definitions. See [wordfreq on PyPI](https://pypi.org/project/wordfreq/).

## Built-in sample excerpts

Each sample is a short, unmodernized excerpt of an underlying public-domain Spanish work. The packaged text is reproduced from the cited Wikisource transcription, whose text page identifies its transcription as CC BY-SA 4.0. The attribution and share-alike license apply to the transcribed text as packaged.

- Miguel de Cervantes, *El ingenioso hidalgo Don Quijote de la Mancha*, Parte primera, capítulo primero; 1905 Spanish-edition transcription, Wikisource revision 1420662: <https://es.wikisource.org/w/index.php?title=El_ingenioso_hidalgo_Don_Quijote_de_la_Mancha_%281905%29/Tomo_I/Cap%C3%ADtulo_I&oldid=1420662>.
- Anonymous, *La vida de Lazarillo de Tormes y de sus fortunas y adversidades*, Tratado primero; 1921 transcription of the 1554 work, Wikisource revision 1648197: <https://es.wikisource.org/w/index.php?title=El_Lazarillo_de_Tormes/Tratado_primero&oldid=1648197>.
- Pedro Calderón de la Barca, *La vida es sueño*, Jornada primera, scene excerpt; Wikisource transcription linked to a scanned edition, revision 1643271: <https://es.wikisource.org/w/index.php?title=La_vida_es_sue%C3%B1o/I&oldid=1643271>.
- Leopoldo Alas, Clarín, *La Regenta*, capítulo I; Wikisource transcription of the public-domain novel, revision 1391646: <https://es.wikisource.org/w/index.php?title=La_Regenta/Cap%C3%ADtulo_I&oldid=1391646>.

The sample transcriptions are CC BY-SA 4.0. Attribute the author, title, cited Wikisource transcription, and license when reusing them; identify any edits and share adaptations under CC BY-SA 4.0. The Reader includes a source link alongside each selected excerpt.

## Other project references

The app bundles no third-party images or fonts. Its interface uses system font stacks and browser APIs.

- Instituto Cervantes PCIC index: <https://cvc.cervantes.es/ensenanza/biblioteca_ele/plan_curricular/indice.htm>
- PCIC grammar inventory A1–A2: <https://cvc.cervantes.es/ensenanza/biblioteca_ele/plan_curricular/niveles/02_gramatica_inventario_a1-a2.htm>
- PCIC grammar inventory C1–C2: <https://cvc.cervantes.es/ensenanza/biblioteca_ele/plan_curricular/niveles/02_gramatica_inventario_c1-c2.htm>
- Corpus del Español resources: <https://www.corpusdelespanol.org/resources.asp>
- Wiktionary copyright and reuse summary: <https://en.wiktionary.org/wiki/Wiktionary:Copyrights>
- Wiktextract schema and project: <https://github.com/tatuylonen/wiktextract>
