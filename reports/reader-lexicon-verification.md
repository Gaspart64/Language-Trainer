# Spanish Reader lexicon verification

Generated from the local dictionary shards on 2026-12-03T05:47:39.168Z. The build uses live Kaikki/Wiktionary Spanish entries and wordfreq Spanish ranking; see [CREDITS.md](../CREDITS.md) for attribution and source limitations.

- Passage set: 6 independently sourced passages (4 built-in excerpts, one Wikinoticias news paragraph, one Wikisource dialogue).
- All genres combined: 386 of 427 word tokens glossed (90.4%).
- Non-literary news/dialogue fixtures: 64 of 67 word tokens glossed (95.5%). This small set is not a representative everyday-language corpus.
- Four literary samples: 322 of 360 word tokens glossed (89.4%).

## Passage results

| Passage | Glossed tokens | Coverage | Distinct forms | Unglossed forms | Source / license |
|---|---:|---:|---:|---|---|
| El ingenioso hidalgo Don Quijote de la Mancha | 87/100 | 87.0% | 59/72 | adarga, rocín, galgo, salpicón, quebrantos, lantejas, algún, añadidura, della, sayo, velludo, pantuflos, vellorí | [source](https://es.wikisource.org/wiki/El_ingenioso_hidalgo_Don_Quijote_de_la_Mancha_(1905)/Tomo_I/Cap%C3%ADtulo_I) · CC BY-SA 4.0 |
| La vida de Lazarillo de Tormes y de sus fortunas y adversidades | 95/106 | 89.6% | 60/71 | arrimarse, dellos, vínose, metióse, guisar, fué, frecuentando, caballerizas, conoscimiento, achaque, entrábase | [source](https://es.wikisource.org/wiki/El_Lazarillo_de_Tormes/Tratado_primero) · CC BY-SA 4.0 |
| La vida es sueño | 69/77 | 89.6% | 54/62 | Hipogrifo, escama, Destas, desbocas, despeñas, Faetonte, aspereza, enmarañada | [source](https://es.wikisource.org/wiki/La_vida_es_sue%C3%B1o/I) · CC BY-SA 4.0 |
| La Regenta | 71/77 | 92.2% | 46/52 | blanquecinas, rasgaban, estridente, remolinos, revolando, pliegues | [source](https://es.wikisource.org/wiki/La_Regenta/Cap%C3%ADtulo_I) · CC BY-SA 4.0 |
| Una semana después del terremoto, México cuenta 98 muertos, 1997 réplicas y fuertes daños en dos estados | 45/45 | 100.0% | 38/38 | — | [source](https://es.wikinews.org/w/index.php?title=Una_semana_despu%C3%A9s_del_terremoto,_M%C3%A9xico_cuenta_98_muertos,_1997_r%C3%A9plicas_y_fuertes_da%C3%B1os_en_dos_estados&oldid=613409) · CC BY 4.0 (article footer; legacy site pages may also show CC BY 2.5) |
| La casa de Bernarda Alba, Acto I | 19/22 | 86.4% | 18/21 | Poncia, garbanzos, Bernarda | [source](https://es.wikisource.org/w/index.php?title=La_casa_de_Bernarda_Alba/Acto_I&oldid=1635528) · CC BY-SA 4.0 |

Coverage counts Unicode word tokens including proper names as unglossed when detected; punctuation and numeric-only tokens are preserved by the Reader but excluded from word-token totals. This is a descriptive test set, not a general performance estimate. Literary sample coverage is reported separately and is not used to claim the ≥90% everyday-text target.

News fixture license: Wikinoticias article page footer states CC BY 4.0 for post-2005 content; the site FAQ also displays legacy CC BY 2.5 information. The news excerpt is attributed to its page revision and the version nuance is preserved in the fixture. Dialogue and built-in Wikisource excerpts state CC BY-SA 4.0. No NASA article text is bundled because article-specific reuse permission was not established.
