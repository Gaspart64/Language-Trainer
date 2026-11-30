# Verification summary

Total curriculum units outlined: 44
Total sentences present: 320
Total minimum quota: 1360; shortfall: 1040
Unique IDs: 320/320
Content schema/gate issues found: 72

## Learning-aid implementation status

- Optional pre-answer Hints use each sentence's token annotations and curriculum English glosses to show Spanish lemmas or article forms; unmatched tokens are omitted rather than guessed.
- Coverage check: all 320 current A1 drafts have at least one glossary-backed clue; median four clues per draft. This is clue availability, not a Spanish-quality or curriculum review.
- Post-answer explanations provide numbered correction-by-correction feedback, crossing out typed forms and highlighting accepted forms. They cover meaning and spelling/diacritics, article/adjective agreement, annotated verb features, subject omission, and word order where sentence annotations and curated rules support a specific explanation; useful phrase-level insertions are grouped. Unsupported rationales are not invented. Correct answers may reveal the sentence's applicable concise rules.
- These UI features require no runtime AI/API service and do not change the corpus review status or verification gates.
- Feature regression tests are in `tests/learning-aids.test.js`; full test suite result after this implementation: 29 passed, 0 failed. Syntax checks, `git diff --check`, and the static build also passed.

## Counts by unit

- A1.1 (A1): 40 sentences; quota 40; meets quota
- A1.2 (A1): 40 sentences; quota 40; meets quota
- A1.3 (A1): 40 sentences; quota 40; meets quota
- A1.4 (A1): 40 sentences; quota 40; meets quota
- A1.5 (A1): 40 sentences; quota 40; meets quota
- A1.6 (A1): 40 sentences; quota 40; meets quota
- A1.7 (A1): 40 sentences; quota 40; meets quota
- A1.8 (A1): 40 sentences; quota 40; meets quota
- A2.1 (A2): 0 sentences; quota 40; not populated
- A2.2 (A2): 0 sentences; quota 40; not populated
- A2.3 (A2): 0 sentences; quota 40; not populated
- A2.4 (A2): 0 sentences; quota 40; not populated
- A2.5 (A2): 0 sentences; quota 40; not populated
- A2.6 (A2): 0 sentences; quota 40; not populated
- A2.7 (A2): 0 sentences; quota 40; not populated
- A2.8 (A2): 0 sentences; quota 40; not populated
- B1.1 (B1): 0 sentences; quota 30; not populated
- B1.2 (B1): 0 sentences; quota 30; not populated
- B1.3 (B1): 0 sentences; quota 30; not populated
- B1.4 (B1): 0 sentences; quota 30; not populated
- B1.5 (B1): 0 sentences; quota 30; not populated
- B1.6 (B1): 0 sentences; quota 30; not populated
- B1.7 (B1): 0 sentences; quota 30; not populated
- B1.8 (B1): 0 sentences; quota 30; not populated
- B2.1 (B2): 0 sentences; quota 30; not populated
- B2.2 (B2): 0 sentences; quota 30; not populated
- B2.3 (B2): 0 sentences; quota 30; not populated
- B2.4 (B2): 0 sentences; quota 30; not populated
- B2.5 (B2): 0 sentences; quota 30; not populated
- B2.6 (B2): 0 sentences; quota 30; not populated
- B2.7 (B2): 0 sentences; quota 30; not populated
- B2.8 (B2): 0 sentences; quota 30; not populated
- C1.1 (C1): 0 sentences; quota 20; not populated
- C1.2 (C1): 0 sentences; quota 20; not populated
- C1.3 (C1): 0 sentences; quota 20; not populated
- C1.4 (C1): 0 sentences; quota 20; not populated
- C1.5 (C1): 0 sentences; quota 20; not populated
- C1.6 (C1): 0 sentences; quota 20; not populated
- C2.1 (C2): 0 sentences; quota 20; not populated
- C2.2 (C2): 0 sentences; quota 20; not populated
- C2.3 (C2): 0 sentences; quota 20; not populated
- C2.4 (C2): 0 sentences; quota 20; not populated
- C2.5 (C2): 0 sentences; quota 20; not populated
- C2.6 (C2): 0 sentences; quota 20; not populated

## Counts by level

- A1: 320/320 drills
- A2: 0/320 drills
- B1: 0/240 drills
- B2: 0/240 drills
- C1: 0/120 drills
- C2: 0/120 drills

## Checks not completed

- spaCy es_core_news_md: installed; used to annotate 240 new A1 drafts; cumulative gate evaluated against stored token lemmas
- Hunspell es_MX/es_ANY: NOT RUN (binary/dictionary unavailable in this environment)
- LanguageTool es: NOT RUN (no local service configured)
- Independent LLM review A/B: NOT RUN for all accepted variants
- Back-translation, full morphology, and register checks: NOT RUN
- Native-speaker review: NOT performed

## Issues
- A1.3-002: vocabulary gate: estudias
- A1.3-006: vocabulary gate: canto
- A1.3-007: vocabulary gate: caminas
- A1.3-014: vocabulary gate: teléfono, uso
- A1.3-016: vocabulary gate: su
- A1.3-018: vocabulary gate: maría, practico
- A1.3-022: vocabulary gate: dibujo
- A1.3-025: vocabulary gate: mi
- A1.3-028: vocabulary gate: cocinamos
- A1.3-031: vocabulary gate: canto
- A1.3-032: vocabulary gate: estudio
- A1.3-033: vocabulary gate: descansa
- A1.3-034: vocabulary gate: cocina
- A1.3-036: vocabulary gate: dibujan
- A1.3-037: vocabulary gate: ayudo
- A1.3-038: vocabulary gate: conversa
- A1.3-040: vocabulary gate: cocinamos
- A1.4-001: vocabulary gate: como
- A1.4-002: vocabulary gate: bebes, fría
- A1.4-005: vocabulary gate: mercado
- A1.4-006: vocabulary gate: parque
- A1.4-007: vocabulary gate: abro
- A1.4-008: vocabulary gate: méxico, vives
- A1.4-012: vocabulary gate: decido
- A1.4-013: vocabulary gate: corres, parque
- A1.4-016: vocabulary gate: comes
- A1.4-017: vocabulary gate: ana, bebe
- A1.4-026: vocabulary gate: bebes
- A1.4-027: vocabulary gate: bebes, cuánta
- A1.4-028: vocabulary gate: por
- A1.4-029: vocabulary gate: escribes
- A1.4-030: vocabulary gate: maría
- A1.4-032: vocabulary gate: asiste
- A1.4-033: vocabulary gate: escribes
- A1.4-034: vocabulary gate: maría
- A1.4-036: vocabulary gate: describser
- A1.4-038: vocabulary gate: bebes
- A1.4-040: vocabulary gate: por
- A1.5-009: vocabulary gate: aquí
- A1.5-022: vocabulary gate: aquí
- A1.5-028: vocabulary gate: aquí
- A1.5-030: vocabulary gate: pesos
- A1.5-032: vocabulary gate: aquí
- A1.6-002: vocabulary gate: vas
- A1.6-011: vocabulary gate: junto
- A1.6-020: vocabulary gate: quieres
- A1.6-026: vocabulary gate: sabes
- A1.6-032: vocabulary gate: vas
- A1.6-034: vocabulary gate: junto
- A1.7-022: vocabulary gate: junto
- A1.7-023: vocabulary gate: ana
- A1.7-026: vocabulary gate: llamas
- A1.7-027: vocabulary gate: luis
- A1.7-029: vocabulary gate: pedro
- A1.7-032: vocabulary gate: méxico
- A1.7-039: vocabulary gate: sofía
- A1.8-001: vocabulary gate: levanto
- A1.8-002: vocabulary gate: levantar
- A1.8-003: vocabulary gate: duchaber, por
- A1.8-004: vocabulary gate: lavar
- A1.8-005: vocabulary gate: duchan
- A1.8-006: vocabulary gate: lavar
- A1.8-007: vocabulary gate: cepillar, por
- A1.8-008: vocabulary gate: baña, por
- A1.8-009: vocabulary gate: levantar
- A1.8-010: vocabulary gate: levantar
- A1.8-011: vocabulary gate: lavar
- A1.8-012: vocabulary gate: duchaber
- A1.8-027: vocabulary gate: medio
- A1.8-031: vocabulary gate: cumpleaños
- A1.8-035: vocabulary gate: duchar, por
- A1.8-036: vocabulary gate: lavar, por

Local structural checks are not evidence of correct, natural Spanish. Sentence review statuses remain as stored; this tool does not promote items to `machine_checked` or `human_approved`.
