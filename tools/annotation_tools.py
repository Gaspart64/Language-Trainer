#!/usr/bin/env python3
"""Deterministic checks and repairs for the word-level annotations in data/sentences.json.

Why this exists: hints and explanations read each token's lemma, part of speech and grammar features.
Automatic tagging left wrong values in A1.3-A1.8 (e.g. "Estudias" tagged as a proper noun, the lemma
"duchaber", "bebes" labelled third person), which produced wrong hints and wrong explanations. These tools
re-derive the present-tense verb analysis from the endings and check agreement, so mistakes are caught
without a Spanish speaker.

Usage (from the repository root):
    python3 tools/annotation_tools.py check     # report problems, exit 1 if any
    python3 tools/annotation_tools.py repair    # apply the deterministic repairs and write the log

Scope: present-tense verbs of the A1 inventory, article/noun/adjective agreement, pronoun lemmas.
It does NOT judge whether a Spanish sentence is natural; that still needs a human reviewer.
"""
import json
import re
import sys
from collections import defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import a2_lexicon  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / 'data'
LOG = ROOT / 'reports' / 'annotation_repair_log.md'

ENDS = {'ar': ['o', 'as', 'a', 'amos', 'an'], 'er': ['o', 'es', 'e', 'emos', 'en'], 'ir': ['o', 'es', 'e', 'imos', 'en']}
PERSONS = [('1', 'Sing'), ('2', 'Sing'), ('3', 'Sing'), ('1', 'Plur'), ('3', 'Plur')]  # no vosotros (Latin American Spanish)
IRREGULAR = {
    'ser': ['soy', 'eres', 'es', 'somos', 'son'], 'estar': ['estoy', 'estás', 'está', 'estamos', 'están'],
    'tener': ['tengo', 'tienes', 'tiene', 'tenemos', 'tienen'], 'ir': ['voy', 'vas', 'va', 'vamos', 'van'],
    'hacer': ['hago', 'haces', 'hace', 'hacemos', 'hacen'], 'poder': ['puedo', 'puedes', 'puede', 'podemos', 'pueden'],
    'querer': ['quiero', 'quieres', 'quiere', 'queremos', 'quieren'], 'saber': ['sé', 'sabes', 'sabe', 'sabemos', 'saben'],
    'venir': ['vengo', 'vienes', 'viene', 'venimos', 'vienen'], 'salir': ['salgo', 'sales', 'sale', 'salimos', 'salen'],
    'haber': [None, None, 'hay', None, None],
}
CLITICS = {'me', 'te', 'se', 'nos'}
# Pronoun-like words whose lemma should be the word itself, because the curriculum lists each as its own entry
# (spaCy folded them into "él"/"yo"/"ese", which made the hints show the wrong English).
OWN_LEMMA = {'ella', 'ellos', 'nosotros', 'me', 'te', 'se', 'nos', 'le', 'les', 'esa', 'esas', 'esta', 'estas', 'esos', 'estos'}
ARTICLES = {'el': ('Masc', 'Sing'), 'la': ('Fem', 'Sing'), 'los': ('Masc', 'Plur'), 'las': ('Fem', 'Plur'),
            'un': ('Masc', 'Sing'), 'una': ('Fem', 'Sing'), 'unos': ('Masc', 'Plur'), 'unas': ('Fem', 'Plur')}
PROPER = {'maría': 'María', 'ana': 'Ana', 'luis': 'Luis', 'pedro': 'Pedro', 'sofía': 'Sofía', 'méxico': 'México'}
FEM_EL_NOUNS = {'agua'}  # feminine nouns that take el before a stressed a: el agua
NOT_VERBS = {('A1.6-011', 'trabajo')}  # "el trabajo" is the noun, not "I work"

# Vocabulary the A1 sentences already use but the unit lists never introduced.
LEMMA_ADDITIONS = {
    'A1.4': [{'lemma': 'México', 'pos': 'PROPN', 'gloss': 'Mexico'}, {'lemma': 'Ana', 'pos': 'PROPN', 'gender': 'Fem', 'gloss': 'Ana'}],
    'A1.5': [{'lemma': 'aquí', 'pos': 'ADV', 'gloss': 'here'}],
    'A1.7': [{'lemma': 'junto', 'pos': 'ADV', 'gloss': 'next to (junto a)'}],
    'A1.8': [{'lemma': 'por', 'pos': 'ADP', 'gloss': 'in / during (por la mañana, por la tarde, por la noche)'},
             {'lemma': 'medio', 'pos': 'ADJ', 'gloss': 'half (as in "y media")'},
             {'lemma': 'cumpleaños', 'pos': 'NOUN', 'gloss': 'birthday'}],
}
# Individual token corrections that are not covered by the general rules.
TOKEN_FIXES = {
    ('A1.4-002', 'fría'): {'lemma': 'frío', 'pos': 'ADJ', 'feats': 'Gender=Fem|Number=Sing'},
    ('A1.4-027', 'cuánta'): {'lemma': 'cuánto', 'pos': 'DET', 'feats': 'Gender=Fem|Number=Sing'},
    ('A1.5-030', 'pesos'): {'lemma': 'peso', 'pos': 'NOUN', 'feats': 'Gender=Masc|Number=Plur'},
    ('A1.6-011', 'juntos'): {'lemma': 'juntos', 'pos': 'ADV', 'feats': ''},
    ('A1.6-034', 'juntos'): {'lemma': 'juntos', 'pos': 'ADV', 'feats': ''},
    ('A1.7-022', 'junto'): {'lemma': 'junto', 'pos': 'ADV', 'feats': ''},
    ('A1.8-027', 'media'): {'lemma': 'medio', 'pos': 'ADJ', 'feats': 'Gender=Fem|Number=Sing'},
    ('A1.8-004', 'ocho'): {'lemma': 'ocho', 'pos': 'NUM', 'feats': 'NumType=Card'},
    ('A1.8-005', 'diez'): {'lemma': 'diez', 'pos': 'NUM', 'feats': 'NumType=Card'},
    ('A1.4-028', 'por'): {'lemma': 'por qué'}, ('A1.4-028', 'qué'): {'lemma': 'por qué'},
    ('A1.4-040', 'por'): {'lemma': 'por qué'}, ('A1.4-040', 'qué'): {'lemma': 'por qué'},
}
# Sentences that broke the vocabulary/concept gate (words or possessives/personal "a" taught in a later unit).
# Each is replaced by an equally simple sentence built only from earlier vocabulary.
REPLACEMENTS = {
    'A1.3-014': {'en': 'I use the notebook.', 'es': ['Uso el cuaderno.'], 'tokens': [('Uso', 'usar', 'VERB', '1', 'Sing'), ('el', 'el', 'DET', 'Masc', 'Sing'), ('cuaderno', 'cuaderno', 'NOUN', 'Masc', 'Sing')]},
    'A1.3-016': {'en': 'He prepares the food.', 'es': ['Él prepara la comida.', 'prepara la comida.'], 'tokens': [('Él', 'él', 'PRON', None, 'Sing'), ('prepara', 'preparar', 'VERB', '3', 'Sing'), ('la', 'el', 'DET', 'Fem', 'Sing'), ('comida', 'comida', 'NOUN', 'Fem', 'Sing')]},
    'A1.3-025': {'en': 'I travel with María.', 'es': ['Viajo con María.'], 'tokens': [('Viajo', 'viajar', 'VERB', '1', 'Sing'), ('con', 'con', 'ADP', None, None), ('María', 'María', 'PROPN', None, None)]},
    'A1.4-005': {'en': 'They sell fruit at the store.', 'es': ['Ellos venden fruta en la tienda.', 'venden fruta en la tienda.'], 'tokens': [('Ellos', 'ellos', 'PRON', None, 'Plur'), ('venden', 'vender', 'VERB', '3', 'Plur'), ('fruta', 'fruta', 'NOUN', 'Fem', 'Sing'), ('en', 'en', 'ADP', None, None), ('la', 'el', 'DET', 'Fem', 'Sing'), ('tienda', 'tienda', 'NOUN', 'Fem', 'Sing')]},
    'A1.4-006': {'en': 'He runs in the garden.', 'es': ['Él corre en el jardín.', 'corre en el jardín.'], 'tokens': [('Él', 'él', 'PRON', None, 'Sing'), ('corre', 'correr', 'VERB', '3', 'Sing'), ('en', 'en', 'ADP', None, None), ('el', 'el', 'DET', 'Masc', 'Sing'), ('jardín', 'jardín', 'NOUN', 'Masc', 'Sing')]},
    'A1.4-013': {'en': 'You run in the garden.', 'es': ['Corres en el jardín.'], 'tokens': [('Corres', 'correr', 'VERB', '2', 'Sing'), ('en', 'en', 'ADP', None, None), ('el', 'el', 'DET', 'Masc', 'Sing'), ('jardín', 'jardín', 'NOUN', 'Masc', 'Sing')]},
}
SENTENCE_FIXES = {'A1.7-022': {'concept': 'contractions.al_del'}}  # the point of this sentence is "al", not possessives


def paradigm(infinitive):
    reflexive = infinitive.endswith('se')
    base = infinitive[:-2] if reflexive else infinitive
    if base in IRREGULAR:
        return IRREGULAR[base]
    return [base[:-2] + ending for ending in ENDS[base[-2:]]]


def build_form_table(units):
    verbs = [item['lemma'] for unit in units for item in unit['new_lemmas'] if item.get('pos') == 'VERB']
    table = defaultdict(list)
    for verb in verbs:
        for (person, number), form in zip(PERSONS, paradigm(verb)):
            if form:
                table[form].append((verb, person, number))
    # "me gusta / le gustan": gustar also takes 3rd-person forms
    return table


def finite_feats(person, number):
    return f'Mood=Ind|Number={number}|Person={person}|Tense=Pres|VerbForm=Fin'


def read_feats(feats):
    """Return (gender, number, person, present?) from either feature format used in the data."""
    text = str(feats or '')
    gender = re.search(r'\b(Masc|Fem)\b', text)
    number = re.search(r'\b(Sing|Plur)\b', text)
    person = re.search(r'Person=(\d)', text) or re.search(r'(?:^|\|)([123])(?:\||$)', text)
    present = 'Tense=Pres' in text or bool(re.search(r'(?:^|\|)Pres(?:\||$)', text))
    return (gender.group(1) if gender else None, number.group(1) if number else None,
            person.group(1) if person else None, present)


def is_infinitive(token):
    form = token['form'].lower()
    return form == token['lemma'].lower() and form.endswith(('ar', 'er', 'ir', 'arse', 'erse', 'irse'))


def pick_candidate(candidates, previous_forms, existing_lemma):
    clitic = bool(previous_forms) and previous_forms[-1] in CLITICS
    pool = [c for c in candidates if c[0].endswith('se') == clitic] or [c for c in candidates if not c[0].endswith('se')]
    if len(pool) > 1:
        same = [c for c in pool if c[0] == existing_lemma]
        pool = same or pool
    return pool[0] if len(pool) == 1 else None


def token_kind(token):
    feats = str(token['feats'] or '')
    if 'VerbForm=Inf' in feats:
        return 'inf'
    if 'VerbForm=Part' in feats:
        return 'part'
    if 'Mood=Imp' in feats:
        return 'imp'
    if 'Tense=Past' in feats or re.search(r'(?:^|\|)Past(?:\||$)', feats):
        return 'pret'
    if 'Tense=Imp' in feats:
        return 'imperf'
    if 'Tense=Pres' in feats or re.search(r'(?:^|\|)Pres(?:\||$)', feats):
        return 'pres'
    return 'inf' if is_infinitive(token) else 'unknown'


def candidate_matches(token, cand):
    if cand['lemma'] != token['lemma'] or cand['pos'] not in ('VERB', 'AUX'):
        return False
    parts = cand['tag'].split(':')
    kind = token_kind(token)
    if parts[1] != kind:
        return False
    if kind in ('inf', 'part'):
        return True
    _, _, person, _ = read_feats(token['feats'])
    _, number, _, _ = read_feats(token['feats'])
    return (person, number) == (parts[2][0], 'Sing' if parts[2][1] == 'S' else 'Plur')


def load():
    curriculum = json.loads((DATA / 'curriculum.json').read_text(encoding='utf-8'))
    sentences = json.loads((DATA / 'sentences.json').read_text(encoding='utf-8'))
    return curriculum, sentences


def verb_expectation(sentence, index, table):
    token = sentence['tokens'][index]
    forms = [t['form'].lower() for t in sentence['tokens'][:index]]
    return pick_candidate(table.get(token['form'].lower(), []), forms, token['lemma'])


def check(curriculum, sentences):
    """Return a list of (sentence id, token form, problem) tuples."""
    units = curriculum['units']
    table = build_form_table(units)
    lexicon = a2_lexicon.Lexicon(curriculum)
    unit_index = {u['id']: i for i, u in enumerate(units)}
    problems = []
    for s in sentences:
        allowed = {item['lemma'] for u in units[:unit_index[s['unit']] + 1] for item in u['new_lemmas']}
        tokens = s['tokens']
        words = re.findall(r"\w+", s['es'][0])
        if [t['form'] for t in tokens] != words:
            problems.append((s['id'], '*', 'token forms do not match the first accepted Spanish answer'))
        has_finite = False
        for i, t in enumerate(tokens):
            form = t['form'].lower()
            gender, number, person, present = read_feats(t['feats'])
            candidates = lexicon.analyses(form)
            if t['pos'] in ('VERB', 'AUX'):
                kind = token_kind(t)
                if kind in ('pres', 'pret', 'imperf', 'imp'):
                    has_finite = True
                if not any(candidate_matches(t, c) for c in candidates):
                    wanted = ', '.join(c['tag'] for c in candidates) or 'no known verb form'
                    problems.append((s['id'], t['form'], f"verb analysis {t['lemma']}/{kind} does not match any known form ({wanted})"))
            elif any(c['pos'] == t['pos'] and c['lemma'] == t['lemma'] for c in candidates):
                pass  # the lexicon knows this exact analysis (e.g. "como" as a conjunction, "ayuda" as a noun)
            elif form in table and (s['id'], form) not in NOT_VERBS and t['pos'] in ('PROPN', 'ADJ', 'NOUN', 'SCONJ', 'NUM', 'X'):
                problems.append((s['id'], t['form'], f"tagged {t['pos']} but is a present-tense form of {table[form][0][0]}"))
            if t['pos'] == 'PROPN' and form in PROPER and t['lemma'] != PROPER[form]:
                problems.append((s['id'], t['form'], f"proper name lemma should be {PROPER[form]}"))
            if form in OWN_LEMMA and t['pos'] in ('PRON', 'DET') and t['lemma'] != form:
                problems.append((s['id'], t['form'], f"lemma {t['lemma']} should be {form} (the hint would show the wrong English)"))
            if form in ARTICLES and t['pos'] == 'DET' and (gender, number) != ARTICLES[form]:
                problems.append((s['id'], t['form'], f'article features {gender}/{number} should be {ARTICLES[form]}'))
            if form in ARTICLES and t['pos'] == 'DET' and i + 1 < len(tokens) and tokens[i + 1]['pos'] == 'NOUN':
                noun_gender, noun_number, _, _ = read_feats(tokens[i + 1]['feats'])
                if noun_gender and noun_gender != ARTICLES[form][0] and tokens[i + 1]['lemma'] not in FEM_EL_NOUNS:
                    problems.append((s['id'], tokens[i + 1]['form'], f"noun gender {noun_gender} conflicts with article {t['form']}"))
            if t['pos'] == 'ADJ':
                expected_gn = ('Masc', 'Plur') if form.endswith('os') else ('Fem', 'Plur') if form.endswith('as') else ('Masc', 'Sing') if form.endswith('o') else ('Fem', 'Sing') if form.endswith('a') else None
                if expected_gn and (gender, number) != expected_gn:
                    problems.append((s['id'], t['form'], f'adjective features {gender}/{number} should be {expected_gn}'))
            if t['pos'] == 'NUM' and gender is None and False:
                pass
            if t['lemma'] not in allowed and t['pos'] != 'PUNCT':
                problems.append((s['id'], t['form'], f"lemma '{t['lemma']}' not introduced by unit {s['unit']}"))
        if not has_finite and not s.get('allow_no_verb'):
            problems.append((s['id'], '*', 'no finite verb token'))
    return problems


def repair(curriculum, sentences):
    """Apply the repairs in place and return a list of human-readable change descriptions."""
    changes = []
    units = curriculum['units']
    unit_by_id = {u['id']: u for u in units}
    for unit_id, additions in LEMMA_ADDITIONS.items():
        have = {item['lemma'] for item in unit_by_id[unit_id]['new_lemmas']}
        for item in additions:
            if item['lemma'] not in have and not any(item['lemma'] in {x['lemma'] for x in u['new_lemmas']} for u in units[:units.index(unit_by_id[unit_id]) + 1]):
                unit_by_id[unit_id]['new_lemmas'].append(dict(item))
                changes.append(('curriculum', unit_id, item['lemma'], f"added to the unit's vocabulary ({item['gloss']})"))
    first_seen = set()
    for unit in units:  # a lemma is introduced once, in the earliest unit that lists it
        kept = []
        for item in unit['new_lemmas']:
            if item['lemma'] in first_seen:
                changes.append(('curriculum', unit['id'], item['lemma'], 'duplicate vocabulary entry removed (introduced earlier)'))
            else:
                first_seen.add(item['lemma'])
                kept.append(item)
        unit['new_lemmas'] = kept
    table = build_form_table(units)
    by_id = {s['id']: s for s in sentences}
    for sid, new in REPLACEMENTS.items():
        s = by_id[sid]
        if s['es'] == new['es']:
            continue
        old_en, old_es = s['en'], s['es'][0]
        s['en'], s['es'] = new['en'], list(new['es'])
        tokens = []
        for form, lemma, pos, a, b in new['tokens']:
            if pos in ('VERB', 'AUX'):
                feats = finite_feats(a, b)
            elif pos == 'PRON':
                feats = f'Number={b}'
            elif pos in ('DET', 'NOUN'):
                feats = f'Gender={a}|Number={b}'
            else:
                feats = ''
            tokens.append({'form': form, 'lemma': lemma, 'pos': pos, 'feats': feats, 'concept': s['concept'] if pos == 'VERB' else None})
        s['tokens'] = tokens
        s['rule_overrides'] = {k: v for k, v in s.get('rule_overrides', {}).items() if k in {t['form'] for t in tokens}}
        note = ' Sentence replaced because the original used vocabulary or grammar from a later unit; not native-speaker verified.'
        s.setdefault('review', {})['notes'] = (s['review'].get('notes', '') + note).strip()
        changes.append(('sentence', sid, f'{old_es} -> {new["es"][0]}', f'"{old_en}" replaced by "{new["en"]}" (vocabulary/concept gate)'))
    for sid, fix in SENTENCE_FIXES.items():
        for key, value in fix.items():
            if by_id[sid].get(key) != value:
                changes.append(('sentence', sid, key, f'{by_id[sid].get(key)} -> {value}'))
                by_id[sid][key] = value
    for s in sentences:
        if s['level'] != 'A1':
            continue
        for i, t in enumerate(s['tokens']):
            form = t['form'].lower()
            before = (t['lemma'], t['pos'], t['feats'])
            fix = TOKEN_FIXES.get((s['id'], form))
            if fix:
                t.update(fix)
            expected = None
            force = t['pos'] not in ('VERB', 'AUX') and form in table and (s['id'], form) not in NOT_VERBS and t['pos'] in ('PROPN', 'ADJ', 'NOUN', 'SCONJ', 'NUM', 'X')
            if (t['pos'] in ('VERB', 'AUX') and not is_infinitive(t)) or force:
                expected = verb_expectation(s, i, table)
            if expected:
                lemma, person, number = expected
                gender, num, per, present = read_feats(t['feats'])
                if t['pos'] not in ('VERB', 'AUX') or t['lemma'] != lemma or per != person or num != number or not present:
                    t['lemma'], t['feats'] = lemma, finite_feats(person, number)
                    if t['pos'] not in ('VERB', 'AUX'):
                        t['pos'] = 'VERB'
            if form in OWN_LEMMA and t['pos'] in ('PRON', 'DET'):
                t['lemma'] = form
            if t['pos'] == 'PROPN' and form in PROPER:
                t['lemma'] = PROPER[form]
            if form in ARTICLES and t['pos'] == 'DET':
                gender, number = ARTICLES[form]
                t['feats'] = f'Gender={gender}|Number={number}' if 'Gender=' in t['feats'] or not t['feats'] else f'{gender}|{number}'
            after = (t['lemma'], t['pos'], t['feats'])
            if after != before:
                changes.append(('token', s['id'], f"{t['form']}", f'{before[0]}/{before[1]}/{before[2]} -> {after[0]}/{after[1]}/{after[2]}'))
    return changes


def write_log(changes):
    LOG.parent.mkdir(exist_ok=True)
    old = [l for l in LOG.read_text(encoding='utf-8').splitlines() if l.startswith('| ') and not l.startswith('| Kind')] if LOG.exists() else []
    rows = [f'| {kind} | {item} | {str(detail).replace("|", "/")} | {str(change).replace("|", "/")} |' for kind, item, detail, change in changes]
    rows = old + [r for r in rows if r not in old]
    lines = ['# Annotation repair log', '',
             'Generated by `python3 tools/annotation_tools.py repair`. These are corrections to word-level tags, vocabulary lists and a few replaced sentences.',
             'No sentence was approved or promoted by this tool; replaced sentences are marked as needing native-speaker review.', '',
             '| Kind | Item | Detail | Change |', '|---|---|---|---|']
    lines.extend(rows)
    LOG.write_text('\n'.join(lines) + '\n', encoding='utf-8')


def dump(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


def main(argv):
    command = argv[1] if len(argv) > 1 else 'check'
    curriculum, sentences = load()
    if command == 'check':
        problems = check(curriculum, sentences)
        for sid, form, message in problems:
            print(f'{sid}\t{form}\t{message}')
        print(f'{len(problems)} annotation problem(s)')
        return 1 if problems else 0
    if command == 'repair':
        changes = repair(curriculum, sentences)
        dump(DATA / 'curriculum.json', curriculum)
        dump(DATA / 'sentences.json', sentences)
        generated = DATA / 'generated' / 'A1.json'
        if generated.exists():  # keep the provenance copy of the A1.3-A1.8 unit lists in sync
            data = json.loads(generated.read_text(encoding='utf-8'))
            by_id = {u['id']: u for u in curriculum['units']}
            for unit in data['units']:
                unit['new_lemmas'] = by_id[unit['id']]['new_lemmas']
            dump(generated, data)
        write_log(changes)
        print(f'{len(changes)} change(s) applied; log written to {LOG.relative_to(ROOT)}')
        return 0
    print(__doc__)
    return 2


if __name__ == '__main__':
    sys.exit(main(sys.argv))
