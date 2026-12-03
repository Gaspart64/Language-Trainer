# Reader gold-set verification

Generated 2026-12-03T05:47:21.224Z from the local generated Reader dictionary and the human-authored fixture at [reader-gold.json](../tests/fixtures/reader-gold.json). This is an evaluation set, not a training source.

The set contains 63 sentences. It includes present, preterite, imperfect, future, conditional, subjunctive, infinitive, gerund, participle, plural and agreement examples; clitics, al/del contractions, multiword expressions, pro-drop, and ambiguous *fue*, *vino*, *sé*, *ha*, *hay*, *como*, and *trabajo*.

- Lemma accuracy: 63/63 (100.0%).
- Part-of-speech accuracy: 63/63 (100.0%).
- Form-gloss accuracy: 63/63 (100.0%).
- Joint exact accuracy: 63/63 (100.0%).
- Gloss accuracy accepts only the primary expected gloss or a human-authored `gloss_alternates` synonym in the gold fixture; lemmas and parts of speech remain exact.

## Failures

No mismatches.

## Per-category scores

- agreement: 2/2 joint exact (100.0%).
- ambiguous: 12/12 joint exact (100.0%).
- auxiliary: 2/2 joint exact (100.0%).
- clitic: 6/6 joint exact (100.0%).
- conditional: 3/3 joint exact (100.0%).
- conjunction: 1/1 joint exact (100.0%).
- contraction: 4/4 joint exact (100.0%).
- future: 4/4 joint exact (100.0%).
- gerund: 1/1 joint exact (100.0%).
- imperative: 4/4 joint exact (100.0%).
- imperfect: 5/5 joint exact (100.0%).
- impersonal: 1/1 joint exact (100.0%).
- infinitive: 1/1 joint exact (100.0%).
- multiword-expression: 1/1 joint exact (100.0%).
- noun-after-article: 2/2 joint exact (100.0%).
- participle: 1/1 joint exact (100.0%).
- plural: 3/3 joint exact (100.0%).
- present: 19/19 joint exact (100.0%).
- preterite: 12/12 joint exact (100.0%).
- pro-drop: 27/27 joint exact (100.0%).
- subjunctive: 3/3 joint exact (100.0%).

A miss is reported, not silently corrected. Rule-based English inflection can be semantically approximate, and Kaikki may omit a clitic-attached form; these are intended weak spots for the review CSV workflow.
