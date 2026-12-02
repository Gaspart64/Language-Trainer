#!/usr/bin/env python3
"""Spanish word-form generator used to annotate (and later re-check) the A2+ sentences.

It knows the verb paradigms the A1-A2 units need (present with stem changes, preterite, imperfect, past participle,
commands for tú / usted / ustedes), noun and adjective inflection, and a table of function words. Every form that the
authored sentences use is *generated from a lemma*, never typed by hand, so a wrong tag cannot come from a typo.

Limits: Latin American Spanish only (no vosotros); regular spelling changes (-car/-gar/-zar) are covered, other
orthographic verbs are not. Ambiguous forms (come = he eats / eat!, fue = was / went) must be resolved with a `fix`.
"""
import json
import re
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PERSONS = [('1', 'Sing'), ('2', 'Sing'), ('3', 'Sing'), ('1', 'Plur'), ('3', 'Plur')]
SUBJECT_TEXT = ['I', 'you (tú)', 'he / she / you (usted)', 'we', 'they / you all (ustedes)']
TENSE_LABEL = {'pres': 'Present', 'pret': 'Preterite', 'imperf': 'Imperfect'}
TENSE_USE = {
    'pres': '',
    'pret': 'Use the preterite for a finished action or event in the past.',
    'imperf': 'Use the imperfect for a past habit, a description, or an action in progress.',
}
STEM = {'e>ie': ('e', 'ie'), 'o>ue': ('o', 'ue'), 'e>i': ('e', 'i'), 'u>ue': ('u', 'ue'), 'o>u': ('o', 'u')}

IRR_PRES = {
    'ser': ['soy', 'eres', 'es', 'somos', 'son'], 'estar': ['estoy', 'estás', 'está', 'estamos', 'están'],
    'ir': ['voy', 'vas', 'va', 'vamos', 'van'], 'tener': ['tengo', 'tienes', 'tiene', 'tenemos', 'tienen'],
    'hacer': ['hago', 'haces', 'hace', 'hacemos', 'hacen'], 'poder': ['puedo', 'puedes', 'puede', 'podemos', 'pueden'],
    'querer': ['quiero', 'quieres', 'quiere', 'queremos', 'quieren'], 'saber': ['sé', 'sabes', 'sabe', 'sabemos', 'saben'],
    'venir': ['vengo', 'vienes', 'viene', 'venimos', 'vienen'], 'salir': ['salgo', 'sales', 'sale', 'salimos', 'salen'],
    'haber': ['he', 'has', 'ha', 'hemos', 'han'], 'dar': ['doy', 'das', 'da', 'damos', 'dan'],
    'ver': ['veo', 'ves', 've', 'vemos', 'ven'], 'decir': ['digo', 'dices', 'dice', 'decimos', 'dicen'],
    'poner': ['pongo', 'pones', 'pone', 'ponemos', 'ponen'], 'traer': ['traigo', 'traes', 'trae', 'traemos', 'traen'],
    'seguir': ['sigo', 'sigues', 'sigue', 'seguimos', 'siguen'], 'conocer': ['conozco', 'conoces', 'conoce', 'conocemos', 'conocen'],
}
IRR_PRET = {
    'ser': ['fui', 'fuiste', 'fue', 'fuimos', 'fueron'], 'ir': ['fui', 'fuiste', 'fue', 'fuimos', 'fueron'],
    'hacer': ['hice', 'hiciste', 'hizo', 'hicimos', 'hicieron'], 'tener': ['tuve', 'tuviste', 'tuvo', 'tuvimos', 'tuvieron'],
    'estar': ['estuve', 'estuviste', 'estuvo', 'estuvimos', 'estuvieron'], 'poder': ['pude', 'pudiste', 'pudo', 'pudimos', 'pudieron'],
    'poner': ['puse', 'pusiste', 'puso', 'pusimos', 'pusieron'], 'querer': ['quise', 'quisiste', 'quiso', 'quisimos', 'quisieron'],
    'saber': ['supe', 'supiste', 'supo', 'supimos', 'supieron'], 'venir': ['vine', 'viniste', 'vino', 'vinimos', 'vinieron'],
    'decir': ['dije', 'dijiste', 'dijo', 'dijimos', 'dijeron'], 'traer': ['traje', 'trajiste', 'trajo', 'trajimos', 'trajeron'],
    'dar': ['di', 'diste', 'dio', 'dimos', 'dieron'], 'ver': ['vi', 'viste', 'vio', 'vimos', 'vieron'],
}
IRR_IMPERF = {
    'ser': ['era', 'eras', 'era', 'éramos', 'eran'], 'ir': ['iba', 'ibas', 'iba', 'íbamos', 'iban'],
    'ver': ['veía', 'veías', 'veía', 'veíamos', 'veían'],
}
IRR_PART = {'abrir': 'abierto', 'escribir': 'escrito', 'describir': 'descrito', 'hacer': 'hecho', 'decir': 'dicho',
            'ver': 'visto', 'poner': 'puesto', 'volver': 'vuelto'}
IMP_TU = {'decir': 'di', 'hacer': 'haz', 'ir':'ve', 'poner': 'pon', 'salir': 'sal', 'tener': 'ten', 'venir': 'ven', 'ser': 'sé'}
IMP_USTED = {'ir': 'vaya', 'ser': 'sea', 'estar': 'esté', 'saber': 'sepa', 'dar': 'dé'}
# Present-tense stem change is applied to persons yo, tú, él, ellos (not nosotros).
STEM_VERBS = {
    'querer': 'e>ie', 'poder': 'o>ue', 'pensar': 'e>ie', 'empezar': 'e>ie', 'entender': 'e>ie', 'preferir': 'e>ie',
    'cerrar': 'e>ie', 'perder': 'e>ie', 'dormir': 'o>ue', 'volver': 'o>ue', 'almorzar': 'o>ue', 'costar': 'o>ue',
    'encontrar': 'o>ue', 'recordar': 'o>ue', 'jugar': 'u>ue', 'pedir': 'e>i', 'servir': 'e>i', 'repetir': 'e>i',
    'despertarse': 'e>ie', 'acostarse': 'o>ue', 'sentarse': 'e>ie', 'vestirse': 'e>i', 'divertirse': 'e>ie',
    'sentirse': 'e>ie', 'acordarse': 'o>ue',
}
# Third-person preterite stem change of -ir verbs (durmió, pidió).
PRET_STEM = {'dormir': 'o>u', 'pedir': 'e>i', 'servir': 'e>i', 'repetir': 'e>i', 'seguir': 'e>i', 'vestirse': 'e>i',
             'divertirse': 'e>i', 'sentirse': 'e>i'}
ENDINGS = {
    'pres': {'ar': ['o', 'as', 'a', 'amos', 'an'], 'er': ['o', 'es', 'e', 'emos', 'en'], 'ir': ['o', 'es', 'e', 'imos', 'en']},
    'pret': {'ar': ['é', 'aste', 'ó', 'amos', 'aron'], 'er': ['í', 'iste', 'ió', 'imos', 'ieron'], 'ir': ['í', 'iste', 'ió', 'imos', 'ieron']},
    'imperf': {'ar': ['aba', 'abas', 'aba', 'ábamos', 'aban'], 'er': ['ía', 'ías', 'ía', 'íamos', 'ían'], 'ir': ['ía', 'ías', 'ía', 'íamos', 'ían']},
}
VOWELS = 'aeiouáéíóú'


def change_stem(base, kind):
    old, new = STEM[kind]
    i = base.rfind(old)
    return base[:i] + new + base[i + 1:]


def split_lemma(lemma):
    """('levantarse') -> ('levantar', True)"""
    if lemma.endswith('arse') or lemma.endswith('erse') or lemma.endswith('irse'):
        return lemma[:-2], True
    return lemma, False


def spell_yo_pret(base, ending_class):
    if ending_class != 'ar':
        return None
    if base.endswith('c'):
        return base[:-1] + 'qué'
    if base.endswith('g'):
        return base + 'ué'
    if base.endswith('z'):
        return base[:-1] + 'cé'
    return None


def paradigm(lemma, tense):
    """Five forms (yo, tú, él, nosotros, ellos) of a finite tense."""
    inf, _ = split_lemma(lemma)
    cls = inf[-2:]
    base = inf[:-2]
    if tense == 'pres':
        if inf in IRR_PRES:
            return list(IRR_PRES[inf])
        forms = [base + e for e in ENDINGS['pres'][cls]]
        kind = STEM_VERBS.get(lemma) or STEM_VERBS.get(inf)
        if kind:
            changed = change_stem(base, kind)
            for i in (0, 1, 2, 4):
                forms[i] = changed + ENDINGS['pres'][cls][i]
        return forms
    if tense == 'pret':
        if inf in IRR_PRET:
            return list(IRR_PRET[inf])
        if base and base[-1] in 'aeo' and cls in ('er', 'ir'):  # leer: leí, leyó, leyeron
            return [base + 'í', base + 'íste', base + 'yó', base + 'ímos', base + 'yeron']
        forms = [base + e for e in ENDINGS['pret'][cls]]
        special = spell_yo_pret(base, cls)
        if special:
            forms[0] = special
        kind = PRET_STEM.get(lemma) or PRET_STEM.get(inf)
        if kind:
            changed = change_stem(base, kind)
            forms[2] = changed + ENDINGS['pret'][cls][2]
            forms[4] = changed + ENDINGS['pret'][cls][4]
        return forms
    if tense == 'imperf':
        if inf in IRR_IMPERF:
            return list(IRR_IMPERF[inf])
        return [base + e for e in ENDINGS['imperf'][cls]]
    raise ValueError(tense)


def participle(lemma):
    inf, _ = split_lemma(lemma)
    if inf in IRR_PART:
        return IRR_PART[inf]
    base = inf[:-2]
    if inf.endswith('ar'):
        return base + 'ado'
    return base + ('ído' if base and base[-1] in 'aeo' else 'ido')


def usted_command(lemma):
    inf, _ = split_lemma(lemma)
    if inf in IMP_USTED:
        return IMP_USTED[inf]
    yo = paradigm(lemma, 'pres')[0]
    stem = yo[:-1] if yo.endswith('o') else yo
    if inf.endswith('ar'):
        if stem.endswith('c'):
            stem = stem[:-1] + 'qu'
        elif stem.endswith('g'):
            stem += 'u'
        elif stem.endswith('z'):
            stem = stem[:-1] + 'c'
        return stem + 'e'
    return stem + 'a'


def tu_command(lemma):
    inf, _ = split_lemma(lemma)
    return IMP_TU.get(inf) or paradigm(lemma, 'pres')[2]


SAME_PLURAL = {'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'cumpleaños', 'crisis'}


def plural(word):
    if word in SAME_PLURAL:
        return word
    if word == 'país':
        return 'países'
    if word == 'joven':
        return 'jóvenes'
    if word == 'examen':
        return 'exámenes'
    if word.endswith('z'):
        return word[:-1] + 'ces'
    if word.endswith(('ón', 'án', 'ín')):
        return word[:-2] + {'ó': 'o', 'á': 'a', 'í': 'i'}[word[-2]] + 'nes'
    if word.endswith('és'):
        return word[:-2] + 'eses'
    if word.endswith(('á', 'é', 'í', 'ó', 'ú')):
        return word + ('es' if word.endswith(('í', 'ú')) else 's')
    if word.endswith(tuple('aeiou')):
        return word + 's'
    return word + 'es'


def adjective_forms(lemma):
    """[(form, gender, number)]"""
    if lemma.endswith('o'):
        stem = lemma[:-1]
        return [(stem + 'o', 'Masc', 'Sing'), (stem + 'a', 'Fem', 'Sing'), (stem + 'os', 'Masc', 'Plur'), (stem + 'as', 'Fem', 'Plur')]
    if lemma.endswith('or'):
        return [(lemma, 'Masc', 'Sing'), (lemma + 'a', 'Fem', 'Sing'), (lemma + 'es', 'Masc', 'Plur'), (lemma + 'as', 'Fem', 'Plur')]
    pl = plural(lemma)
    return [(lemma, None, 'Sing'), (pl, None, 'Plur')]


# Function words. (form) -> list of (lemma, pos, feats)
def _f(text):
    table = defaultdict(list)
    for row in text.strip().splitlines():
        form, lemma, pos, feats = [x.strip() for x in row.split(';')]
        table[form].append((lemma, pos, feats))
    return table


FUNCTION = _f("""
el;el;DET;Gender=Masc|Number=Sing
la;el;DET;Gender=Fem|Number=Sing
los;el;DET;Gender=Masc|Number=Plur
las;el;DET;Gender=Fem|Number=Plur
un;uno;DET;Gender=Masc|Number=Sing
una;uno;DET;Gender=Fem|Number=Sing
unos;uno;DET;Gender=Masc|Number=Plur
unas;uno;DET;Gender=Fem|Number=Plur
mi;mi;DET;Number=Sing
mis;mi;DET;Number=Plur
tu;tu;DET;Number=Sing
tus;tu;DET;Number=Plur
su;su;DET;Number=Sing
sus;su;DET;Number=Plur
nuestro;nuestro;DET;Gender=Masc|Number=Sing
nuestra;nuestro;DET;Gender=Fem|Number=Sing
nuestros;nuestro;DET;Gender=Masc|Number=Plur
nuestras;nuestro;DET;Gender=Fem|Number=Plur
este;este;DET;Gender=Masc|Number=Sing
esta;esta;DET;Gender=Fem|Number=Sing
estos;estos;DET;Gender=Masc|Number=Plur
estas;estas;DET;Gender=Fem|Number=Plur
ese;ese;DET;Gender=Masc|Number=Sing
esa;esa;DET;Gender=Fem|Number=Sing
esos;esos;DET;Gender=Masc|Number=Plur
esas;esas;DET;Gender=Fem|Number=Plur
yo;yo;PRON;Number=Sing
tú;tú;PRON;Number=Sing
él;él;PRON;Number=Sing
ella;ella;PRON;Number=Sing
usted;usted;PRON;Number=Sing
nosotros;nosotros;PRON;Number=Plur
ellos;ellos;PRON;Number=Plur
ustedes;ustedes;PRON;Number=Plur
ti;ti;PRON;Number=Sing
me;me;PRON;Number=Sing
te;te;PRON;Number=Sing
nos;nos;PRON;Number=Plur
lo;lo;PRON;Gender=Masc|Number=Sing
la;la;PRON;Gender=Fem|Number=Sing
los;los;PRON;Gender=Masc|Number=Plur
las;las;PRON;Gender=Fem|Number=Plur
le;le;PRON;Number=Sing
les;les;PRON;Number=Plur
se;se;PRON;
nada;nada;PRON;
qué;qué;PRON;
quién;quién;PRON;
cuánto;cuánto;PRON;
cómo;cómo;ADV;
dónde;dónde;ADV;
cuándo;cuándo;ADV;
y;y;CCONJ;
o;o;CCONJ;
pero;pero;CCONJ;
que;que;SCONJ;
porque;porque;SCONJ;
cuando;cuando;SCONJ;
mientras;mientras;SCONJ;
como;como;SCONJ;
a;a;ADP;
al;al;ADP;
de;de;ADP;
del;del;ADP;
en;en;ADP;
con;con;ADP;
para;para;ADP;
por;por;ADP;
sobre;sobre;ADP;
no;no;ADV;
muy;muy;ADV;
bien;bien;ADV;
mal;mal;ADV;
más;más;ADV;
menos;menos;ADV;
tan;tan;ADV;
ahora;ahora;ADV;
hoy;hoy;ADV;
ayer;ayer;ADV;
aquí;aquí;ADV;
también;también;ADV;
todavía;todavía;ADV;
temprano;temprano;ADV;
siempre;siempre;ADV;
nunca;nunca;ADV;
normalmente;normalmente;ADV;
frecuentemente;frecuentemente;ADV;
despacio;despacio;ADV;
cerca;cerca;ADV;
junto;junto;ADV;
juntos;juntos;ADV;
gracias;gracias;INTJ;
""")
CLITICS = {'me', 'te', 'se', 'nos', 'lo', 'la', 'los', 'las', 'le', 'les'}
SUBJECT_PRONOUNS = {'yo', 'tú', 'él', 'ella', 'usted', 'nosotros', 'ellos', 'ustedes'}


class Lexicon:
    def __init__(self, curriculum, extra_lines=''):
        self.glosses = {}
        self.forms = defaultdict(list)  # form -> [candidate dict]
        self.verbs = []
        self.lemma_info = {}
        for unit in curriculum['units']:
            for item in unit['new_lemmas']:
                self._register(item['lemma'], item['pos'], item.get('gloss', ''), item.get('gender'))
        for row in extra_lines.strip().splitlines():
            if not row.strip() or row.startswith('#'):
                continue
            parts = [p.strip() for p in row.split(';')]
            lemma, pos, gloss = parts[0], parts[1], parts[2]
            gender = parts[3] if len(parts) > 3 and parts[3] else None
            self._register(lemma, pos, gloss, gender, extra=True)
        self._build()

    def _register(self, lemma, pos, gloss, gender, extra=False):
        if lemma in self.lemma_info and not extra:
            return
        self.lemma_info[lemma] = {'lemma': lemma, 'pos': pos, 'gloss': gloss, 'gender': gender}

    def _add(self, form, lemma, pos, feats, tag):
        cand = {'lemma': lemma, 'pos': pos, 'feats': feats, 'tag': tag}
        if cand not in self.forms[form]:
            self.forms[form].append(cand)

    def _build(self):
        for form, rows in FUNCTION.items():
            for lemma, pos, feats in rows:
                self._add(form, lemma, pos, feats, f'{lemma}:{pos}')
        for lemma, info in self.lemma_info.items():
            pos = info['pos']
            if pos == 'VERB':
                self._build_verb(lemma)
            elif pos == 'NOUN':
                gender = {'M': 'Masc', 'F': 'Fem'}.get((info['gender'] or '')[:1])
                g = f'Gender={gender}|' if gender else ''
                self._add(lemma, lemma, 'NOUN', f'{g}Number=Sing', f'{lemma}:NOUN')
                if plural(lemma) != lemma:
                    self._add(plural(lemma), lemma, 'NOUN', f'{g}Number=Plur', f'{lemma}:NOUN')
            elif pos == 'ADJ' and lemma not in FUNCTION:
                for form, gender, number in adjective_forms(lemma):
                    g = f'Gender={gender}|' if gender else ''
                    self._add(form, lemma, 'ADJ', f'{g}Number={number}', f'{lemma}:ADJ')
            elif pos in ('PROPN', 'NUM', 'ADV', 'ADP', 'PRON', 'DET', 'CCONJ', 'SCONJ', 'INTJ'):
                if lemma.lower() not in self.forms and ' ' not in lemma:
                    self._add(lemma.lower(), lemma, pos, '', f'{lemma}:{pos}')
        self.forms['por qué'] = []

    def _build_verb(self, lemma):
        self.verbs.append(lemma)
        inf, reflexive = split_lemma(lemma)
        self._add(lemma if reflexive else inf, lemma, 'VERB', 'VerbForm=Inf', f'{lemma}:inf')
        if reflexive:
            self._add(inf, lemma, 'VERB', 'VerbForm=Inf', f'{lemma}:inf')
        for tense, code in (('pres', 'Pres'), ('pret', 'Past'), ('imperf', 'Imp')):
            for (person, number), form in zip(PERSONS, paradigm(lemma, tense)):
                aux = 'AUX' if inf == 'haber' else 'VERB'
                feats = f'Mood=Ind|Number={number}|Person={person}|Tense={code}|VerbForm=Fin'
                self._add(form, lemma, aux, feats, f'{lemma}:{tense}:{person}{number[0]}')
        if inf == 'haber':
            self._add('hay', lemma, 'AUX', 'Mood=Ind|Number=Sing|Person=3|Tense=Pres|VerbForm=Fin', f'{lemma}:pres:3S')
        self._add(participle(lemma), lemma, 'VERB', 'Gender=Masc|Number=Sing|Tense=Past|VerbForm=Part', f'{lemma}:part')
        if not reflexive and inf not in ('ser', 'estar', 'haber'):
            tu = tu_command(lemma)
            ud = usted_command(lemma)
            self._add(tu, lemma, 'VERB', 'Mood=Imp|Number=Sing|Person=2|VerbForm=Fin', f'{lemma}:imp:2S')
            self._add(ud, lemma, 'VERB', 'Mood=Imp|Number=Sing|Person=3|VerbForm=Fin', f'{lemma}:imp:3S')
            self._add(ud + 'n', lemma, 'VERB', 'Mood=Imp|Number=Plur|Person=3|VerbForm=Fin', f'{lemma}:imp:3P')
        elif inf == 'ser':
            self._add(tu_command(lemma), lemma, 'VERB', 'Mood=Imp|Number=Sing|Person=2|VerbForm=Fin', f'{lemma}:imp:2S')

    def analyses(self, form):
        return list(self.forms.get(form.lower(), []))

    # --- sentence annotation -------------------------------------------------------------------------
    def annotate(self, spanish, fixes=None, concept=None, lenient=False):
        """Return (tokens, problems). `fixes` maps a lowercase form to a substring of the wanted candidate tag."""
        fixes = {k.lower(): v for k, v in (fixes or {}).items()}
        words = re.findall(r'\w+', spanish)
        imperative_unit = bool(concept and concept.startswith('imperative'))
        past_unit = bool(concept and (concept.startswith('preterite') or concept.startswith('past.')))
        tokens, problems = [], []
        for i, word in enumerate(words):
            low = word.lower()
            cands = self.analyses(low)
            if low == 'por' and i + 1 < len(words) and words[i + 1].lower() == 'qué':
                tokens.append({'form': word, 'lemma': 'por qué', 'pos': 'ADP', 'feats': '', 'concept': None})
                continue
            if low == 'qué' and i and words[i - 1].lower() == 'por':
                tokens.append({'form': word, 'lemma': 'por qué', 'pos': 'PRON', 'feats': '', 'concept': None})
                continue
            if low in fixes:
                chosen = [c for c in cands if fixes[low] in c['tag']]
                if len(chosen) != 1:
                    problems.append(f'{word}: fix "{fixes[low]}" matches {len(chosen)} of {[c["tag"] for c in cands]}')
                    continue
                cand = chosen[0]
            else:
                pruned = list(cands)
                if not imperative_unit and len(pruned) > 1:
                    without = [c for c in pruned if ':imp:' not in c['tag']]
                    pruned = without or pruned
                pres_pret = {c['tag'].split(':')[1] for c in pruned if c['tag'].endswith(':1P')}
                if len(pruned) > 1 and {'pres', 'pret'} <= pres_pret:
                    keep = 'pret' if past_unit else 'pres'
                    pruned = [c for c in pruned if not c['tag'].endswith(':1P') or c['tag'].split(':')[1] == keep]
                prev_lemma = tokens[-1]['lemma'] if tokens else ''
                if any(c['tag'].endswith(':part') for c in pruned):
                    keep_part = prev_lemma == 'haber'
                    narrowed = [c for c in pruned if c['tag'].endswith(':part') == keep_part]
                    pruned = narrowed or pruned
                lemmas = {c['lemma'] for c in pruned}
                if len(pruned) > 1 and any(l.endswith('se') and l[:-2] in lemmas for l in lemmas):
                    # "llamo" could be llamar or llamarse; the plain verb is the default, a `fix` selects the reflexive
                    pruned = [c for c in pruned if not (c['lemma'].endswith('se') and c['lemma'][:-2] in lemmas)]
                cand = self._choose(low, pruned, words, i, tokens[-1] if tokens else None)
                if cand is None and lenient and pruned:
                    cand = pruned[0]
                if cand is None:
                    names = [c['tag'] for c in cands]
                    problems.append(f'{word}: unknown form' if not cands else f'{word}: ambiguous {names}')
                    continue
            tokens.append({'form': word, 'lemma': cand['lemma'], 'pos': cand['pos'], 'feats': cand['feats'], 'concept': None})
        return tokens, problems

    def _choose(self, low, cands, words, i, prev_token):
        if len(cands) == 1:
            return cands[0]
        if not cands:
            return None
        nxt = [c['pos'] for c in self.analyses(words[i + 1])] if i + 1 < len(words) else []
        prev = words[i - 1].lower() if i else ''
        prev_det = bool(prev_token) and (prev_token['pos'] == 'DET' or prev in ('al', 'del'))
        pos_set = {c['pos'] for c in cands}
        # article vs object pronoun: pronoun when a verb (and no noun/number/adjective) follows
        if {'DET', 'PRON'} <= pos_set and low in CLITICS:
            nounish = any(p in ('NOUN', 'ADJ', 'NUM') for p in nxt)
            verbish = any(p in ('VERB', 'AUX') for p in nxt)
            if verbish and not nounish:
                return next(c for c in cands if c['pos'] == 'PRON')
            if nounish and not verbish:
                return next(c for c in cands if c['pos'] == 'DET')
            return None
        # noun vs verb: determiner before -> noun, otherwise verb
        if 'NOUN' in pos_set and 'VERB' in pos_set and len(pos_set) == 2:
            wanted = 'NOUN' if prev_det else 'VERB'
            pick = [c for c in cands if c['pos'] == wanted]
            return pick[0] if len(pick) == 1 else None
        # same verb and tense, only 1st vs 3rd person singular (hablaba): decide from the subject before it
        if len(cands) == 2 and len({c['lemma'] for c in cands}) == 1 and {c['tag'].rsplit(':', 1)[1] for c in cands} == {'1S', '3S'}:
            if prev == 'yo':
                return next(c for c in cands if c['tag'].endswith('1S'))
            if prev in ('él', 'ella', 'usted') or any(c['pos'] in ('NOUN', 'PROPN') for c in self.analyses(prev)):
                return next(c for c in cands if c['tag'].endswith('3S'))
        return None

    def verb_note(self, token):
        """A one-sentence reminder of the form's paradigm, shown when the learner misses this word."""
        feats = token['feats']
        lemma = token['lemma']
        if 'VerbForm=Part' in feats:
            return f"**{token['form']}** is the past participle of **{lemma}**; use it after **haber** (he, has, ha, hemos, han)."
        if 'Mood=Imp' in feats:
            if 'Person=2' in feats:
                return f"**{token['form']}** is the tú command of **{lemma}**."
            return f"**{token['form']}** is the command form of **{lemma}** for usted or ustedes."
        tense = 'pret' if 'Tense=Past' in feats else 'imperf' if 'Tense=Imp' in feats else 'pres' if 'Tense=Pres' in feats else None
        if not tense:
            return None
        try:
            forms = paradigm(lemma, tense)
        except Exception:
            return None
        note = f"{TENSE_LABEL[tense]} of **{lemma}**: {', '.join(forms)}."
        if lemma.split(' ')[0] in ('ser', 'ir') and tense == 'pret':
            note = f"**ser** and **ir** share one preterite: {', '.join(forms)}."
        return f"{note} {TENSE_USE[tense]}".strip()


def load_lexicon(curriculum, extra_lines=''):
    return Lexicon(curriculum, extra_lines)
