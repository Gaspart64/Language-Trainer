#!/usr/bin/env python3
"""Assemble the A2 content (data/sentences.json, data/curriculum.json, data/concepts.json).

Usage (repository root):   python3 tools/build_a2.py
Safe to re-run: existing A2 sentences and A2 vocabulary are replaced, A1 is never touched.

Sentences are authored in tools/a2_sentences.py. Every token's lemma, part of speech and features come from
tools/a2_lexicon.py, which generates each word form from its lemma. The build fails (and writes nothing) if any
word is unknown or ambiguous, if a sentence uses vocabulary from a later unit, or if a unit does not have 40 drills.
"""
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import a2_lexicon as L  # noqa: E402
import a2_sentences as S  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / 'data'
QUOTA = 40
VERB_CONCEPT = re.compile(r'^(stem_change|reflexive|conocer|preterite|imperfect|past|present_perfect|imperative|usted)(\.|$)')
CONCEPT_LEMMAS = {
    'frequency.adverbs': {'siempre', 'nunca', 'normalmente', 'frecuentemente', 'vez'},
    'comparatives': {'más', 'menos', 'tan', 'mejor', 'peor', 'mayor', 'menor'},
    'superlatives': {'más', 'menos', 'mejor', 'peor', 'mayor', 'menor'},
    'por.vs.para.basic': {'por', 'para'},
}


def capital(text):
    return text[:1].upper() + text[1:]


def parse_line(line):
    parts = [p.strip() for p in line.split(' | ')]
    if len(parts) != 3 and len(parts) != 2:
        raise ValueError(f'bad line: {line}')
    en, es = parts[0], parts[1]
    opts = {}
    if ' ; ' in es:  # options are attached to the Spanish field
        es, rest = es.split(' ; ', 1)
        for item in rest.split(' ; '):
            key, _, value = item.partition('=')
            opts[key.strip()] = value.strip()
    return en, es.strip(), opts


def spanish_variants(es, opts):
    """Return (primary, [alternates])."""
    alts = []
    match = re.match(r'^\((\w+)\)\s+(.*)$', es)
    if match:  # optional subject pronoun
        pronoun, rest = match.groups()
        primary = capital(rest)
        alts.append(f'{pronoun} {rest}')
    else:
        primary = es
        first = re.match(r'^(\w+)\s+(.*)$', es)
        if first and first.group(1).lower() in L.SUBJECT_PRONOUNS:
            alts.append(capital(first.group(2)))
    for item in (opts.get('alt') or '').split(' // '):
        if item.strip():
            alts.append(item.strip())
    unique = []
    for alt in alts:
        if alt != primary and alt not in unique:
            unique.append(alt)
    return primary, unique


def parse_fixes(opts):
    fixes = {}
    for pair in (opts.get('fix') or '').split(','):
        if pair.strip():
            form, _, tag = pair.partition('=')
            fixes[form.strip().lower()] = tag.strip()
    return fixes


def mark_concept(tokens, concept):
    """Put the sentence concept on the token the explanation should be about."""
    def finite(token):
        return token['pos'] in ('VERB', 'AUX') and 'VerbForm=Inf' not in token['feats'] and 'VerbForm=Part' not in token['feats']
    target = None
    if VERB_CONCEPT.match(concept):
        target = next((t for t in tokens if finite(t)), None)
        if concept == 'conocer.vs.saber':
            target = next((t for t in tokens if t['lemma'] in ('conocer', 'saber')), target)
        if concept == 'usted.ustedes':
            target = next((t for t in tokens if t['lemma'] in ('usted', 'ustedes')), target)
    elif concept.startswith(('object.', 'pronoun.')):
        target = next((t for t in tokens if t['pos'] == 'PRON' and t['form'].lower() in L.CLITICS), None)
    elif concept in CONCEPT_LEMMAS:
        target = next((t for t in tokens if t['lemma'] in CONCEPT_LEMMAS[concept]), None)
    if target is not None:
        target['concept'] = concept


def rule_overrides(tokens, lexicon):
    overrides = {}
    for token in tokens:
        note = None
        if token['pos'] in ('VERB', 'AUX') and 'VerbForm=Inf' not in token['feats']:
            note = lexicon.verb_note(token)
        elif token['pos'] == 'PRON' and token['form'].lower() in S.CLITIC_NOTES and token['lemma'] == token['form'].lower():
            note = S.CLITIC_NOTES[token['form'].lower()]
        if note:
            overrides[token['form'].lower()] = note
            overrides[token['form']] = note
    return overrides


def main():
    curriculum = json.loads((DATA / 'curriculum.json').read_text(encoding='utf-8'))
    sentences = json.loads((DATA / 'sentences.json').read_text(encoding='utf-8'))
    concepts = json.loads((DATA / 'concepts.json').read_text(encoding='utf-8'))
    sentences = [s for s in sentences if s['level'] != 'A2']
    units = curriculum['units']
    for unit in units:
        if unit['level'] == 'A2':
            unit['new_lemmas'] = []
    lexicon = L.Lexicon(curriculum, S.EXTRA_VOCAB)
    allowed = {item['lemma'] for unit in units if unit['level'] == 'A1' for item in unit['new_lemmas']}
    errors, built = [], []
    for unit in (u for u in units if u['level'] == 'A2'):
        block = S.UNITS.get(unit['id'])
        if block is None:
            errors.append(f"{unit['id']}: no authored sentences")
            continue
        concept = None
        number = 0
        unit_sentences = []
        for raw in block.strip().splitlines():
            line = raw.strip()
            if not line:
                continue
            if line.startswith('##'):
                concept = line[2:].strip()
                if concept not in S.RULES or concept not in unit['concepts_introduced']:
                    errors.append(f"{unit['id']}: concept {concept} is not introduced by this unit or has no rule text")
                continue
            number += 1
            sid = f"{unit['id']}-{number:03d}"
            try:
                en, es, opts = parse_line(line)
                primary, alts = spanish_variants(es, opts)
                tokens, problems = lexicon.annotate(primary, parse_fixes(opts), concept)
                for alt in alts:  # every alternate must also be made of known words
                    _, alt_problems = lexicon.annotate(alt, parse_fixes(opts), concept, lenient=True)
                    problems += [f'(alternate "{alt}") {p}' for p in alt_problems]
            except Exception as exc:  # noqa: BLE001
                errors.append(f'{sid}: {exc}')
                continue
            for problem in problems:
                errors.append(f'{sid} {primary}: {problem}')
            if problems:
                continue
            mark_concept(tokens, concept)
            record = {
                'id': sid, 'level': 'A2', 'unit': unit['id'], 'en': en, 'hint': opts.get('hint', ''),
                'es': [primary] + alts, 'tokens': tokens, 'concept': concept, 'rule_short': S.RULES[concept],
                'rule_overrides': rule_overrides(tokens, lexicon), 'source': 'authored',
                'review': {'status': 'pending_machine_checks', 'checks': ['schema', 'self_answer_check', 'lexicon_annotation'],
                           'notes': 'Human review required; not native-speaker verified.'},
            }
            if opts.get('noverb'):
                record['allow_no_verb'] = True  # e.g. "Gracias por la ayuda." has no finite verb on purpose
            unit_sentences.append(record)
        if number != QUOTA:
            errors.append(f"{unit['id']}: {number} drills, expected {QUOTA}")
        # vocabulary: whatever this unit uses that earlier units did not introduce is introduced here
        introduced = []
        for item in unit_sentences:
            for token in item['tokens']:
                lemma = token['lemma']
                if token['pos'] == 'PROPN' or lemma in allowed or any(lemma == x['lemma'] for x in introduced):
                    continue
                info = lexicon.lemma_info.get(lemma)
                if not info:
                    errors.append(f"{item['id']}: lemma '{lemma}' has no vocabulary entry")
                    continue
                entry = {'lemma': lemma, 'pos': info['pos'], 'gloss': info['gloss']}
                if info.get('gender'):
                    entry['gender'] = {'M': 'Masc', 'F': 'Fem'}.get(info['gender'][:1], info['gender'])
                introduced.append(entry)
        unit['new_lemmas'] = introduced
        allowed |= {x['lemma'] for x in introduced}
        built.extend(unit_sentences)
    if errors:
        print('\n'.join(errors))
        print(f'{len(errors)} problem(s); nothing written')
        return 1
    for concept, text in S.RULES.items():
        if concept in concepts:
            concepts[concept]['rule_short'] = text
    sentences.extend(built)
    (DATA / 'curriculum.json').write_text(json.dumps(curriculum, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    (DATA / 'sentences.json').write_text(json.dumps(sentences, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    (DATA / 'concepts.json').write_text(json.dumps(concepts, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    generated = {'units': [{'id': u['id'], 'new_lemmas': u['new_lemmas']} for u in units if u['level'] == 'A2'], 'note': 'Provenance copy of the A2 vocabulary written by tools/build_a2.py'}
    (DATA / 'generated' / 'A2.json').write_text(json.dumps(generated, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(f'Built {len(built)} A2 drills across {len({s["unit"] for s in built})} units; {sum(len(u["new_lemmas"]) for u in units if u["level"] == "A2")} new lemmas')
    return 0


if __name__ == '__main__':
    sys.exit(main())
