import { escapeHtml } from './render.js';
import {
  createReaderDataLoader,
  normalizeReaderForm,
  extractReaderTokens,
  readerShardKey,
  splitSpanishClitics,
  contractionParts,
} from './reader-data.js';

const wordPattern = /^[\p{L}\p{M}]+(?:['’][\p{L}\p{M}]+)*$/u;
const DEFAULT_READER_PASSAGE = 'El libro es nuevo. La casa es pequeña.';
const READER_SAVED_KEY = 'esdrills-reader-saved-v1';
const dictionaryLoader = createReaderDataLoader();
const samplePromise = fetch('./data/reader/samples.json', { cache: 'no-cache' })
  .then((response) => { if (!response.ok) throw new Error('Sample texts are not available.'); return response.json(); })
  .catch(() => ({ samples: [] }));

const posAliases = {
  NOUN: 'noun', N: 'noun', VERB: 'verb', V: 'verb', AUX: 'auxiliary verb', ADJ: 'adjective', A: 'adjective',
  ADV: 'adverb', ADP: 'preposition', ADP: 'preposition', PREP: 'preposition', DET: 'determiner', ARTICLE: 'determiner',
  PRON: 'pronoun', PROPN: 'proper noun', NAME: 'proper noun', CONJ: 'conjunction', CCONJ: 'conjunction',
  SCONJ: 'subordinating conjunction', INTJ: 'interjection', NUM: 'numeral', PART: 'particle',
};
const POS_LABELS = {
  adjective: 'adjective', adverb: 'adverb', 'auxiliary verb': 'auxiliary verb', conjunction: 'conjunction',
  'coordinating conjunction': 'coordinating conjunction', determiner: 'determiner', interjection: 'interjection',
  noun: 'noun', numeral: 'number', particle: 'particle', pronoun: 'pronoun', 'proper noun': 'proper noun',
  preposition: 'preposition', 'subordinating conjunction': 'subordinating conjunction', verb: 'verb',
  contraction: 'contraction',
};
const irregularPlural = { child: 'children', person: 'people', man: 'men', woman: 'women', foot: 'feet', tooth: 'teeth', goose: 'geese', mouse: 'mice', sheep: 'sheep', fish: 'fish' };
const irregularVerbs = {
  be: { present: { '1sing': 'am', '2sing': 'are', '3sing': 'is', '1plur': 'are', '2plur': 'are', '3plur': 'are' }, past: 'was', pastPlural: 'were', participle: 'been', gerund: 'being' },
  go: { present: { '3sing': 'goes' }, past: 'went', participle: 'gone', gerund: 'going' },
  have: { present: { '3sing': 'has' }, past: 'had', participle: 'had', gerund: 'having' },
  do: { present: { '3sing': 'does' }, past: 'did', participle: 'done', gerund: 'doing' },
  say: { past: 'said', participle: 'said' }, make: { past: 'made', participle: 'made' }, come: { past: 'came', participle: 'come' },
  see: { past: 'saw', participle: 'seen' }, get: { past: 'got', participle: 'gotten' }, take: { past: 'took', participle: 'taken' },
  give: { past: 'gave', participle: 'given' }, know: { past: 'knew', participle: 'known' }, think: { past: 'thought', participle: 'thought' },
  tell: { past: 'told', participle: 'told' }, find: { past: 'found', participle: 'found' }, write: { past: 'wrote', participle: 'written' },
  read: { past: 'read', participle: 'read' }, eat: { past: 'ate', participle: 'eaten' }, speak: { past: 'spoke', participle: 'spoken' },
  run: { past: 'ran', participle: 'run' }, bring: { past: 'brought', participle: 'brought' }, buy: { past: 'bought', participle: 'bought' },
  leave: { past: 'left', participle: 'left' }, feel: { past: 'felt', participle: 'felt' }, become: { past: 'became', participle: 'become' },
  begin: { past: 'began', participle: 'begun' }, teach: { past: 'taught', participle: 'taught' }, put: { past: 'put', participle: 'put' },
};
const pronouns = { '1sing': 'I', '2sing': 'you', '3sing': '', '1plur': 'we', '2plur': 'you', '3plur': '' };
const subjunctivePronouns = { '1sing': 'I', '2sing': 'you', '3sing': 'he/she/it', '1plur': 'we', '2plur': 'you', '3plur': 'they' };

function canonicalPos(value = '') {
  const raw = String(value).toUpperCase();
  return posAliases[raw] || String(value || '').toLowerCase();
}

function featureObject(entry = {}) {
  if (entry.features && typeof entry.features === 'object' && !Array.isArray(entry.features)) return entry.features;
  const fields = `${entry.feats || ''}|${entry.gender || ''}`.split(/[|,]/u).map((part) => part.trim()).filter(Boolean);
  const features = {};
  const aliases = {
    masc: ['gender', 'masc'], masculine: ['gender', 'masc'], fem: ['gender', 'fem'], feminine: ['gender', 'fem'],
    sing: ['number', 'sing'], singular: ['number', 'sing'], plur: ['number', 'plur'], plural: ['number', 'plur'],
    pres: ['tense', 'present'], present: ['tense', 'present'], pret: ['tense', 'past'], preterite: ['tense', 'past'],
    past: ['tense', 'past'], impf: ['tense', 'imperfect'], imperfect: ['tense', 'imperfect'], fut: ['tense', 'future'], future: ['tense', 'future'],
    cond: ['tense', 'conditional'], conditional: ['tense', 'conditional'], subj: ['mood', 'subjunctive'], subjunctive: ['mood', 'subjunctive'],
    indicative: ['mood', 'indicative'], imperative: ['mood', 'imperative'], inf: ['verbForm', 'infinitive'], infinitive: ['verbForm', 'infinitive'],
    gerund: ['verbForm', 'gerund'], participle: ['verbForm', 'participle'],
  };
  for (const field of fields) {
    const [rawKey, rawValue] = field.split(/[=:]/u);
    const key = String(rawKey || '').toLowerCase();
    const value = String(rawValue || '').toLowerCase();
    if (value) {
      if (key === 'person') features.person = value[0];
      else if (key === 'gender') features.gender = value.startsWith('fem') ? 'fem' : 'masc';
      else if (key === 'number') features.number = value.startsWith('plur') ? 'plur' : 'sing';
      else if (key === 'tense') features.tense = ({ pres: 'present', pret: 'past', past: 'past', impf: 'imperfect', fut: 'future', cond: 'conditional' })[value] || value;
      else if (['mood', 'verbform', 'voice', 'degree', 'case'].includes(key)) features[key === 'verbform' ? 'verbForm' : key] = value;
      continue;
    }
    const low = field.toLowerCase();
    if (/^(?:1|2|3)$/.test(low)) { features.person = low; continue; }
    if (/^(?:first|1st|second|2nd|third|3rd)-person$/.test(low)) { features.person = ({ first: '1', '1st': '1', second: '2', '2nd': '2', third: '3', '3rd': '3' })[low.replace(/-person$/, '')]; continue; }
    const alias = aliases[low];
    if (alias) features[alias[0]] = alias[1];
  }
  return features;
}

function personKey(features) {
  const person = features.person;
  const number = features.number === 'plur' ? 'plur' : 'sing';
  return person ? `${person}${number}` : '';
}

function pluralizeEnglish(value) {
  const words = value.trim().split(/\s+/u);
  if (!words.length || words.length > 3) return null;
  const last = words.at(-1).toLowerCase();
  let plural;
  if (irregularPlural[last]) plural = irregularPlural[last];
  else if (!/^[a-z]+$/u.test(last)) return null;
  else if (/(?:s|x|z|ch|sh)$/u.test(last)) plural = `${last}es`;
  else if (/[^aeiou]y$/u.test(last)) plural = `${last.slice(0, -1)}ies`;
  else if (/fe$/u.test(last)) plural = `${last.slice(0, -2)}ves`;
  else if (/f$/u.test(last)) plural = `${last.slice(0, -1)}ves`;
  else plural = `${last}s`;
  words[words.length - 1] = plural;
  return words.join(' ');
}

function regularPast(base) {
  if (!/^[a-z]+$/u.test(base)) return null;
  if (base.endsWith('e')) return `${base}d`;
  if (/[^aeiou]y$/u.test(base)) return `${base.slice(0, -1)}ied`;
  if (/[^aeiou][aeiou][^aeiouwxy]$/u.test(base)) return null;
  return `${base}ed`;
}

function regularIng(base) {
  if (!/^[a-z]+$/u.test(base)) return null;
  if (base.endsWith('ie')) return `${base.slice(0, -2)}ying`;
  if (base.endsWith('e') && !/(?:ee|ye)$/u.test(base)) return `${base.slice(0, -1)}ing`;
  if (/[^aeiou][aeiou][^aeiouwxy]$/u.test(base)) return null;
  return `${base}ing`;
}

function thirdPerson(base) {
  if (/(?:s|x|z|ch|sh|o)$/u.test(base)) return `${base}es`;
  if (/[^aeiou]y$/u.test(base)) return `${base.slice(0, -1)}ies`;
  return `${base}s`;
}

function englishGlossHead(value) {
  return String(value || '').trim().replace(/\s*\([^)]*\)/gu, '').split(/[;,/]/u, 1)[0].trim();
}

export function generateReaderFormGloss(gloss, pos, entry = {}) {
  const features = featureObject(entry);
  const type = canonicalPos(pos || entry.pos);
  const fallback = String(gloss || '').trim();
  if (!fallback) return { gloss: '', fallback: true };
  const lemmaGloss = englishGlossHead(fallback) || fallback;
  if (type === 'noun' || type === 'proper noun') {
    if (features.number !== 'plur') return { gloss: lemmaGloss, fallback: false };
    const base = lemmaGloss.replace(/^(?:a|an|the)\s+/i, '');
    const plural = pluralizeEnglish(base);
    return plural ? { gloss: plural, fallback: false } : { gloss: lemmaGloss, fallback: true };
  }
  if (!['verb', 'auxiliary verb'].includes(type)) return { gloss: lemmaGloss, fallback: false };
  const base = lemmaGloss.replace(/^to\s+/i, '').trim().toLowerCase();
  if (!/^[a-z]+$/u.test(base)) return { gloss: lemmaGloss, fallback: true };
  const info = irregularVerbs[base] || {};
  const key = personKey(features);
  if (features.verbForm === 'infinitive') return { gloss: `to ${base}`, fallback: false };
  if (features.verbForm === 'gerund') {
    const form = info.gerund || regularIng(base);
    return form ? { gloss: form, fallback: false } : { gloss: fallback, fallback: true };
  }
  if (features.verbForm === 'participle') {
    const form = info.participle || regularPast(base);
    return form ? { gloss: form, fallback: false } : { gloss: fallback, fallback: true };
  }
  if (features.mood === 'imperative') return { gloss: `${base}!`, fallback: false };
  if (!key) return { gloss: lemmaGloss, fallback: true };
  const pronoun = pronouns[key];
  if (features.mood === 'subjunctive') {
    return features.tense === 'past' ? { gloss: lemmaGloss, fallback: true } : { gloss: `that ${subjunctivePronouns[key]} ${base}`, fallback: false };
  }
  if (features.tense === 'present') {
    const present = info.present?.[key] || (base === 'can' ? 'can' : key === '3sing' ? thirdPerson(base) : base);
    return { gloss: `${pronoun ? `${pronoun} ` : ''}${present}`, fallback: false };
  }
  if (features.tense === 'imperfect') {
    if (base === 'be') {
      const pastBe = ['1plur', '2plur', '3plur'].includes(key) ? 'were' : 'was';
      return { gloss: `${pronoun && key !== '1sing' ? `${pronoun} ` : ''}${pastBe}`, fallback: false };
    }
    return { gloss: `${pronoun && key !== '1sing' ? `${pronoun} ` : ''}used to ${base}`, fallback: false };
  }
  if (features.tense === 'past') {
    let past = info.past;
    if (base === 'be' && ['1plur', '2plur', '3plur'].includes(key)) past = info.pastPlural;
    past ||= regularPast(base);
    return past ? { gloss: `${pronoun ? `${pronoun} ` : ''}${past}`, fallback: false } : { gloss: lemmaGloss, fallback: true };
  }
  if (features.tense === 'future') return { gloss: `${pronoun ? `${pronoun} ` : ''}will ${base}`, fallback: false };
  if (features.tense === 'conditional') return { gloss: `${pronoun && key !== '1sing' ? `${pronoun} ` : ''}would ${base}`, fallback: false };
  return { gloss: fallback, fallback: true };
}

function addEntry(map, key, entry) {
  if (!key) return;
  const values = map.get(key) || [];
  const signature = `${normalizeReaderForm(entry.lemma)}|${canonicalPos(entry.pos)}|${entry.gloss}|${JSON.stringify(featureObject(entry))}`;
  const duplicate = values.findIndex((value) => `${normalizeReaderForm(value.lemma)}|${canonicalPos(value.pos)}|${value.gloss}|${JSON.stringify(featureObject(value))}` === signature);
  if (duplicate < 0) values.push(entry);
  else if (String(entry.feats || '').length > String(values[duplicate].feats || '').length) values[duplicate] = entry;
  map.set(key, values);
}

function courseTokenDefinition(token, glossByLemma) {
  const form = normalizeReaderForm(token.form || '');
  const lemma = normalizeReaderForm(token.lemma || token.form || '');
  const item = glossByLemma.get(lemma) || glossByLemma.get(form);
  if (!item) return null;
  const pos = canonicalPos(token.pos || item.pos);
  if (pos === 'determiner' && ['el', 'la', 'los', 'las'].includes(form)) {
    const feminine = ['la', 'las'].includes(form) || /(?:^|[|=])(?:Fem|Gender=Fem)(?:$|[|=])/iu.test(token.feats || '');
    return { ...item, gloss: `the (${feminine ? 'feminine' : 'masculine'} article)` };
  }
  if (pos === 'determiner' && ['un', 'una', 'unos', 'unas'].includes(form)) {
    const feminine = ['una', 'unas'].includes(form);
    return { ...item, gloss: `a/an (${feminine ? 'feminine' : 'masculine'} article)` };
  }
  return item;
}

export function buildReaderLexicon(sentences = [], curriculum = []) {
  const units = Array.isArray(curriculum) ? curriculum : curriculum?.units || [];
  const courseGlossByLemma = new Map();
  for (const unit of units) {
    for (const item of unit.new_lemmas || []) {
      const lemma = normalizeReaderForm(item.lemma || '');
      const gloss = String(item.gloss || '').trim();
      if (lemma && gloss && !courseGlossByLemma.has(lemma)) {
        courseGlossByLemma.set(lemma, { ...item, lemma: String(item.lemma).normalize('NFC'), gloss, courseUnit: unit.id || '' });
      }
    }
  }
  const forms = new Map();
  const lemmas = new Map();
  const phrases = new Map();
  const frequencies = new Map();
  for (const [lemma, item] of courseGlossByLemma) {
    const entry = { lemma: item.lemma, gloss: item.gloss, pos: canonicalPos(item.pos), gender: item.gender || '', feats: '', courseUnit: item.courseUnit, source: 'course' };
    if (lemma.includes(' ')) addEntry(phrases, lemma, entry);
    else addEntry(lemmas, lemma, entry);
  }
  for (const sentence of sentences || []) {
    let previousMultiword = null;
    for (const token of sentence.tokens || []) {
      const form = normalizeReaderForm(token.form || '');
      const lemma = normalizeReaderForm(token.lemma || token.form || '');
      if (!form || !lemma) continue;
      const definition = courseTokenDefinition(token, courseGlossByLemma);
      if (!definition?.gloss) continue;
      const entry = {
        lemma: String(token.lemma || token.form).normalize('NFC'),
        gloss: String(definition.gloss).trim(),
        pos: canonicalPos(token.pos || definition.pos),
        gender: definition.gender || '',
        feats: String(token.feats || ''),
        features: featureObject({ feats: token.feats || '', gender: definition.gender || '' }),
        courseUnit: definition.courseUnit || '',
        source: 'course',
      };
      if (lemma.includes(' ')) {
        addEntry(phrases, lemma, entry);
        previousMultiword = lemma;
        continue;
      }
      previousMultiword = null;
      addEntry(forms, form, entry);
    }
  }
  return { forms, lemmas, phrases, frequencies, courseGlossByLemma };
}

function overrideCourseEntry(entry, courseItem) {
  if (!courseItem) return entry;
  const pos = canonicalPos(entry.pos || courseItem.pos);
  const baseGloss = String(courseItem.gloss || entry.gloss || '').trim();
  const generated = generateReaderFormGloss(baseGloss, pos, entry);
  return { ...entry, pos, gloss: baseGloss, formGloss: generated.gloss, fallback: generated.fallback, courseUnit: courseItem.courseUnit, source: 'course' };
}

export function mergeReaderLexicons(dictionary = {}, course = { forms: new Map(), lemmas: new Map(), phrases: new Map() }) {
  const merged = {
    forms: new Map(),
    lemmas: new Map(),
    phrases: new Map(),
    frequencies: new Map(dictionary.frequencies || []),
    manifest: dictionary.manifest || null,
    requestedFormShards: dictionary.requestedFormShards || [],
    offlineAvailable: dictionary.offlineAvailable ?? false,
    loadLemmaDetails: dictionary.loadLemmaDetails || (async () => []),
    hasOfflineCopy: dictionary.hasOfflineCopy || (async () => false),
    courseGlossByLemma: course.courseGlossByLemma || new Map(),
  };
  const courseGloss = merged.courseGlossByLemma;
  const copyMap = (target, source) => {
    for (const [key, entries] of source || []) {
      const mapped = entries.map((entry) => overrideCourseEntry(entry, courseGloss.get(normalizeReaderForm(entry.lemma))));
      for (const entry of mapped) addEntry(target, key, entry);
    }
  };
  copyMap(merged.forms, dictionary.forms);
  copyMap(merged.lemmas, dictionary.lemmas);
  copyMap(merged.phrases, dictionary.phrases);
  copyMap(merged.forms, course.forms);
  copyMap(merged.lemmas, course.lemmas);
  copyMap(merged.phrases, course.phrases);

  // Course vocabulary replaces the short gloss for every sourced inflection of that lemma.
  for (const [key, entries] of merged.forms) {
    merged.forms.set(key, entries.map((entry) => overrideCourseEntry(entry, courseGloss.get(normalizeReaderForm(entry.lemma)))));
  }
  return merged;
}

function matchPhrase(chunks, start, phrase) {
  const words = phrase.split(' ');
  const matched = [];
  let cursor = start;
  for (let index = 0; index < words.length; index += 1) {
    const chunk = chunks[cursor];
    if (!chunk || !wordPattern.test(chunk) || normalizeReaderForm(chunk) !== words[index]) return null;
    matched.push(chunk);
    cursor += 1;
    if (index < words.length - 1) {
      const whitespace = chunks[cursor];
      if (!whitespace || !/^\s+$/u.test(whitespace)) return null;
      matched.push(whitespace);
      cursor += 1;
    }
  }
  return { end: cursor, text: matched.join('') };
}

function beginsNewSentence(chunks, cursor) {
  let index = cursor - 1;
  while (index >= 0 && /^\s+$/u.test(chunks[index])) index -= 1;
  while (index >= 0 && /^["'”’»)]$/u.test(chunks[index])) index -= 1;
  const openingMarks = new Set(['¡', '¿', '“', '‘', '«', '(', '[', '{']);
  while (index >= 0 && openingMarks.has(chunks[index])) index -= 1;
  while (index >= 0 && /^\s+$/u.test(chunks[index])) index -= 1;
  return index >= 0 && /^[.!?…]+$/u.test(chunks[index]);
}

function primaryContextEntry(word) {
  return word?.entries?.[0] || null;
}

function entryFeature(entry, name) {
  return featureObject(entry)[name] || '';
}

function contextScore(entry, word, previous, next) {
  let score = 0;
  const pos = canonicalPos(entry.pos);
  const lemma = normalizeReaderForm(entry.lemma);
  const prevForm = normalizeReaderForm(previous?.text || '');
  const previousLastForm = prevForm.split(/\s+/u).at(-1) || prevForm;
  const nextForm = normalizeReaderForm(next?.text || '');
  const prevPos = canonicalPos(primaryContextEntry(previous)?.pos || '');
  const nextPos = canonicalPos(primaryContextEntry(next)?.pos || '');
  const features = featureObject(entry);

  const previousHasPronounReading = (previous?.entries || []).some((candidate) => canonicalPos(candidate.pos) === 'pronoun');
  const previousHasArticleReading = (previous?.entries || []).some((candidate) => ['determiner', 'article'].includes(canonicalPos(candidate.pos)));
  const ambiguousObjectClitic = ['lo', 'la', 'los', 'las'].includes(previousLastForm);
  const previousIsClitic = ['me', 'te', 'se', 'le', 'nos', 'os', 'les'].includes(previousLastForm)
    || (ambiguousObjectClitic && previousHasPronounReading && (!previousHasArticleReading || (pos === 'verb' && nextPos !== 'verb')));
  if (!previousIsClitic && (['determiner', 'article'].includes(prevPos) || ['el', 'la', 'los', 'las', 'un', 'una', 'unos', 'unas', 'este', 'esta', 'mi', 'tu'].includes(prevForm))) {
    if (['noun', 'proper noun'].includes(pos)) score += 5;
    if (pos === 'verb') score -= 4;
    const prev = primaryContextEntry(previous);
    if (prev) {
      const df = featureObject(prev);
      if (df.gender && features.gender) score += df.gender === features.gender ? 2 : -2;
      if (df.number && features.number) score += df.number === features.number ? 2 : -2;
    }
  }
  if (['preposition'].includes(prevPos) && pos === 'noun') score += 1;
  if (['yo', 'tú', 'tu', 'usted', 'ustedes', 'él', 'ella', 'nosotros', 'nosotras', 'ellos', 'ellas'].includes(prevForm) && pos === 'verb') score += 3;
  if (previousIsClitic && pos === 'verb') score += 8;
  if (nextPos === 'determiner' && pos === 'verb') score += 1;

  if (word.key === 'como' || normalizeReaderForm(word.text) === 'como') {
    if (lemma === 'comer' && (['yo', 'tú', 'el', 'ella', 'usted'].includes(prevForm) || ['noun', 'determiner', 'proper noun'].includes(nextPos))) score += 4;
    if (pos === 'conjunction' || pos === 'subordinating conjunction') {
      if (prevForm === 'tan' || nextForm === 'si' || nextForm === 'cuando') score += 3;
      if (nextPos === 'verb') score += 1;
    }
  }
  if (word.key === 'fue' || normalizeReaderForm(word.text) === 'fue') {
    if (lemma === 'ir' && ['a', 'al', 'hacia', 'hasta'].includes(nextForm)) score += 6;
    if (lemma === 'ser' && (['adjective', 'noun', 'determiner'].includes(nextPos) || nextForm === 'un' || nextForm === 'una')) score += 3;
  }
  if (pos === 'verb' && lemma === 'ir' && ['a', 'al', 'hacia', 'hasta'].includes(nextForm)) score += 6;
  if (pos === 'verb' && lemma === 'ser' && ['adjective', 'noun', 'determiner'].includes(nextPos)) score += 2;
  if (word.key === 'vino' || normalizeReaderForm(word.text) === 'vino') {
    if (lemma === 'venir' && (['yo', 'él', 'ella', 'usted', 'ellos', 'ellas'].includes(prevForm) || !['determiner', 'article'].includes(prevPos))) score += 3;
    if ((lemma === 'vino' || pos === 'noun') && ['determiner', 'article'].includes(prevPos)) score += 5;
  }
  if (word.key === 'trabajo' || normalizeReaderForm(word.text) === 'trabajo') {
    if ((lemma === 'trabajo' || pos === 'noun') && ['determiner', 'article'].includes(prevPos)) score += 5;
    if (lemma === 'trabajar' && (['yo', 'tú', 'él', 'ella', 'usted'].includes(prevForm) || ['adverb', 'adjective'].includes(nextPos))) score += 4;
  }
  if (word.key === 'sé' || normalizeReaderForm(word.text) === 'sé') {
    if (lemma === 'saber' && nextForm === 'que') score += 5;
    if (lemma === 'ser' && ['adjective', 'noun'].includes(nextPos)) score += 4;
  }
  if (word.key === 'ha' || normalizeReaderForm(word.text) === 'ha') {
    if (lemma === 'haber' && (entryFeature(next?.entries?.[0] || {}, 'verbForm') === 'participle' || /(?:ado|ido|to|so|cho)$/u.test(nextForm))) score += 5;
  }
  if (word.key === 'hay' || normalizeReaderForm(word.text) === 'hay') {
    if (lemma === 'haber') score += 5;
  }
  return score;
}

function contextualFormEntry(entry, word, next) {
  if (normalizeReaderForm(entry.lemma) !== 'haber' || !['verb', 'auxiliary verb'].includes(canonicalPos(entry.pos))) return entry;
  const features = featureObject(entry);
  const key = personKey(features);
  const nextForm = normalizeReaderForm(next?.text || '');
  const nextEntry = primaryContextEntry(next);
  const nextFeatures = featureObject(nextEntry || {});
  const participle = nextFeatures.verbForm === 'participle' || /(?:ad[oa]s?|id[oa]s?|tos?|tas?|sos?|sas?|chos?|chas?|visto|puesto|hecho|dicho|escrito|abierto|vuelto)$/u.test(nextForm);
  let formGloss = '';
  if (participle) {
    if (features.tense === 'present') {
      formGloss = ({ '1sing': 'I have', '2sing': 'you have', '3sing': 'has', '1plur': 'we have', '2plur': 'you have', '3plur': 'have' })[key] || 'have';
    } else if (['past', 'imperfect'].includes(features.tense)) {
      formGloss = key === '1plur' ? 'we had' : key === '2plur' ? 'you had' : key === '2sing' ? 'you had' : 'had';
    } else if (features.tense === 'conditional') {
      formGloss = key === '1plur' ? 'we would have' : key === '2plur' ? 'you would have' : key === '2sing' ? 'you would have' : 'would have';
    } else if (features.tense === 'future') {
      formGloss = key === '1plur' ? 'we will have' : key === '2plur' ? 'you will have' : key === '2sing' ? 'you will have' : 'will have';
    }
  } else if (word.key === 'hay') {
    const pluralNumber = new Set(['dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'varios', 'varias', 'muchos', 'muchas', 'pocos', 'pocas', 'algunos', 'algunas', 'unos', 'unas']);
    const plural = pluralNumber.has(nextForm) || nextFeatures.number === 'plur';
    formGloss = plural ? 'there are' : 'there is';
  } else if (features.tense === 'conditional') {
    formGloss = 'there would be';
  } else if (features.tense === 'imperfect' || features.tense === 'past') {
    formGloss = nextFeatures.number === 'plur' ? 'there were' : 'there was';
  }
  return formGloss && formGloss !== entry.formGloss ? { ...entry, formGloss, fallback: false } : entry;
}

function uniqueReadings(entries) {
  const seen = new Set();
  return entries.filter((entry) => {
    const signature = `${normalizeReaderForm(entry.lemma)}|${canonicalPos(entry.pos)}|${entry.gloss}|${JSON.stringify(featureObject(entry))}`;
    if (seen.has(signature)) return false;
    seen.add(signature);
    return true;
  });
}

function chooseReadings(model) {
  const original = model.words.map((word) => word.entries.slice());
  for (let index = 0; index < model.words.length; index += 1) {
    const word = model.words[index];
    const entries = uniqueReadings(original[index]);
    if (!entries.length) { word.autoPicked = false; word.readingCount = 0; continue; }
    const previous = model.words[index - 1] ? { ...model.words[index - 1], entries: original[index - 1] } : null;
    const next = model.words[index + 1] ? { ...model.words[index + 1], entries: original[index + 1] } : null;
    const scored = entries.map((entry, originalIndex) => ({ entry, originalIndex, score: contextScore(entry, word, previous, next), frequency: Number(entry.frequency || 0) }));
    scored.sort((a, b) => b.score - a.score || b.frequency - a.frequency || a.originalIndex - b.originalIndex);
    word.entries = scored.map(({ entry }) => contextualFormEntry(entry, word, next));
    word.readingCount = entries.length;
    word.autoPicked = entries.length > 1;
    word.pickedBy = entries.length < 2 ? '' : scored[0].score > scored[1].score ? 'context' : 'global frequency';
  }
}

export function parseReaderPassage(text, lexicon = {}) {
  const chunks = String(text || '').match(/[\p{L}\p{M}]+(?:['’][\p{L}\p{M}]+)*|\s+|[^\p{L}\p{M}\s]+/gu) || [];
  const phraseKeys = [...(lexicon?.phrases?.keys?.() || [])].sort((a, b) => b.split(' ').length - a.split(' ').length);
  const parts = [];
  const words = [];
  let cursor = 0;
  while (cursor < chunks.length) {
    const chunk = chunks[cursor];
    if (!wordPattern.test(chunk)) {
      parts.push({ type: 'text', text: chunk });
      cursor += 1;
      continue;
    }
    let phraseMatch = null;
    let phraseKey = '';
    for (const key of phraseKeys) {
      phraseMatch = matchPhrase(chunks, cursor, key);
      if (phraseMatch) { phraseKey = key; break; }
    }
    const key = phraseMatch ? phraseKey : normalizeReaderForm(chunk);
    const surface = phraseMatch?.text || chunk;
    const sentenceStart = words.length === 0 || beginsNewSentence(chunks, cursor);
    const directEntries = phraseMatch
      ? (lexicon.phrases.get(phraseKey) || [])
      : (lexicon.forms?.get(key) || lexicon.lemmas?.get(key) || []);
    const cliticParts = !phraseMatch ? splitSpanishClitics(surface, (part) => lexicon.forms?.has(part) || lexicon.lemmas?.has(part)) : [];
    const baseEntries = cliticParts.length ? (lexicon.forms?.get(cliticParts[0]) || lexicon.lemmas?.get(cliticParts[0]) || []) : [];
    const imperativeEntries = baseEntries.filter((entry) => ['verb', 'auxiliary verb'].includes(canonicalPos(entry.pos)) && featureObject(entry).mood === 'imperative');
    const entries = imperativeEntries.length
      ? imperativeEntries.map((entry) => {
        const features = { ...featureObject(entry), mood: 'imperative' };
        const generated = generateReaderFormGloss(entry.gloss, entry.pos, { ...entry, features });
        return { ...entry, features, formGloss: generated.gloss, fallback: generated.fallback };
      })
      : directEntries;
    const properName = !phraseMatch && entries.length === 0 && isLikelyProperName(chunk, words.length, sentenceStart);
    const visibleEntries = properName ? [] : entries;
    const frequency = Number(visibleEntries[0]?.frequency ?? lexicon.frequencies?.get(key) ?? 0);
    const word = { type: 'word', index: words.length, key, text: surface, entries: visibleEntries.slice(), frequency, properName };
    parts.push(word);
    words.push(word);
    cursor = phraseMatch?.end || cursor + 1;
  }
  const model = { parts, words };
  chooseReadings(model);
  return model;
}

function uniqueWords(model) {
  const unique = new Map();
  for (const word of model?.words || []) {
    if (!unique.has(word.key)) unique.set(word.key, { key: word.key, frequency: Number(word.frequency || 0), known: word.entries.length > 0 });
    else if (word.entries.length) unique.get(word.key).known = true;
  }
  return [...unique.values()];
}

export function readerHelperStats(model, helperPercent) {
  const percentage = Math.max(0, Math.min(100, Number(helperPercent) || 0));
  const distinct = uniqueWords(model);
  const ranked = distinct.slice().sort((a, b) => b.frequency - a.frequency || a.key.localeCompare(b.key, 'es'));
  const count = percentage === 0 ? 0 : Math.ceil(ranked.length * percentage / 100);
  const revealed = new Set(ranked.slice(0, count).map((item) => item.key));
  const glossed = distinct.filter((item) => item.known && revealed.has(item.key)).length;
  return { revealed, distinctCount: distinct.length, glossedCount: glossed, totalKnown: distinct.filter((item) => item.known).length, revealedCount: count };
}

export function revealedReaderWordKeys(model, helperPercent) {
  return readerHelperStats(model, helperPercent).revealed;
}

export function formatReaderMorphology(entry) {
  if (!entry) return '';
  const labels = [];
  const pos = POS_LABELS[canonicalPos(entry.pos)];
  if (pos) labels.push(pos);
  const features = featureObject(entry);
  if (features.gender) labels.push(features.gender === 'fem' ? 'feminine' : 'masculine');
  if (features.number) labels.push(features.number === 'plur' ? 'plural' : 'singular');
  if (features.person) labels.push(`${({ 1: 'first', 2: 'second', 3: 'third' })[features.person] || features.person} person`);
  if (features.tense) labels.push(({ past: 'preterite', imperfect: 'imperfect', present: 'present', future: 'future', conditional: 'conditional' })[features.tense] || features.tense);
  if (features.mood === 'subjunctive') labels.push('subjunctive');
  else if (features.mood === 'imperative') labels.push('imperative');
  if (features.verbForm) labels.push(features.verbForm === 'infinitive' ? 'infinitive' : features.verbForm);
  if (features.voice) labels.push(features.voice);
  if (features.degree) labels.push(features.degree);
  return labels.join(' · ');
}

export function isLikelyProperName(surface, index = 0, sentenceStart = false) {
  return index > 0 && !sentenceStart && /^\p{Lu}/u.test(surface) && !/^(?:A|El|La|Los|Las|Un|Una|Yo|Tú|Él|Ella|Usted|Ustedes|Nosotros|Nosotras|Ellos|Ellas)$/u.test(surface);
}

function escapeAttr(value) { return escapeHtml(String(value ?? '')).replace(/`/gu, '&#96;'); }

function primaryGloss(word) {
  const entry = word?.entries?.[0];
  return entry?.formGloss || entry?.gloss || '';
}

function passageHtml(model, revealed, selectedIndex, saved) {
  return model.parts.map((part) => {
    if (part.type === 'text') return escapeHtml(part.text);
    const entry = part.entries[0];
    const gloss = primaryGloss(part);
    const isRevealed = Boolean(gloss && revealed.has(part.key));
    const isSelected = part.index === selectedIndex;
    const label = part.entries.length ? `Show dictionary details for ${part.text}` : `No entry for ${part.text}`;
    const glossHtml = isRevealed
      ? `<span class="reader-gloss" lang="en">${entry?.fallback ? `<em>${escapeHtml(gloss)}</em>` : escapeHtml(gloss)}</span>`
      : !entry ? '<span class="reader-no-entry">no entry</span>' : '';
    const courseBadge = entry?.courseUnit ? `<span class="reader-course-badge">${escapeHtml(`taught in ${entry.courseUnit}`)}</span>` : '';
    const isSaved = saved.has(`${part.key}|${normalizeReaderForm(entry?.lemma || '')}`);
    return `<span class="reader-word-wrap"><button class="reader-word${isRevealed ? ' is-revealed' : ''}${isSelected ? ' is-selected' : ''}${part.entries.length ? '' : ' is-unknown'}" type="button" data-reader-word="${part.index}" aria-pressed="${isSelected}" aria-label="${escapeAttr(label)}">${escapeHtml(part.text)}${isSaved ? '<span class="reader-saved-mark" aria-hidden="true">★</span>' : ''}</button>${glossHtml}${isRevealed ? courseBadge : ''}</span>`;
  }).join('');
}

function vocabularyHtml(model, revealed, selectedIndex) {
  const seen = new Set();
  const entries = [];
  for (const word of model.words) {
    if (!word.entries.length || !revealed.has(word.key) || seen.has(word.key)) continue;
    seen.add(word.key);
    entries.push(word);
  }
  if (!entries.length) return '<p class="reader-empty-note">Raise the helper to reveal glosses for recognized words.</p>';
  return entries.map((word) => {
    const entry = word.entries[0];
    const gloss = primaryGloss(word);
    return `<button class="reader-vocab-row${word.index === selectedIndex ? ' is-selected' : ''}" type="button" data-reader-vocab-word="${word.index}" aria-pressed="${word.index === selectedIndex}"><span lang="es">${escapeHtml(word.text)}</span><span aria-hidden="true">→</span><strong>${entry.fallback ? `<em>${escapeHtml(gloss)}</em>` : escapeHtml(gloss)}</strong>${entry.courseUnit ? `<small class="reader-course-badge">taught in ${escapeHtml(entry.courseUnit)}</small>` : ''}</button>`;
  }).join('');
}

function courseBadge(entry) {
  return entry.courseUnit ? `<span class="reader-course-badge">taught in ${escapeHtml(entry.courseUnit)}</span>` : '';
}

function lemmaSensesHtml(senses = []) {
  if (!senses.length) return '';
  const rows = senses.slice(0, 6).map((sense) => `<li>${escapeHtml(sense.gloss || sense)}${sense.tags?.length ? ` <small>(${escapeHtml(sense.tags.join(', '))})</small>` : ''}</li>`).join('');
  return `<details class="reader-senses"><summary>Other source senses (${Math.min(6, senses.length)})</summary><ol>${rows}</ol></details>`;
}

function segmentGloss(parts, lexicon) {
  return parts.map((part) => {
    const entry = lexicon.forms.get(normalizeReaderForm(part))?.[0] || lexicon.lemmas.get(normalizeReaderForm(part))?.[0];
    const gloss = entry?.formGloss || entry?.gloss;
    return `<span lang="es">${escapeHtml(part)}</span>${gloss ? ` <small>${escapeHtml(gloss)}</small>` : ''}`;
  }).join(' + ');
}

function detailsHtml(word, senseMap, lexicon, savedWords, sampleAttribution = '') {
  if (!word) return '<p class="reader-empty-note">Tap a Spanish word to see its lemma, source glosses, and available grammar details.</p>';
  if (!word.entries.length) {
    const properName = word.properName ?? isLikelyProperName(word.text, word.index);
    return `<p class="reader-selected-form" lang="es">${escapeHtml(word.text)}</p><p class="reader-no-entry-detail"><strong>No entry.</strong> ${properName ? 'This may be a proper name.' : 'No source dictionary analysis matched this form.'} No English gloss has been invented.</p>`;
  }
  const entries = word.entries;
  const isSaved = savedWords.has(`${word.key}|${normalizeReaderForm(entries[0].lemma)}`);
  const auto = word.autoPicked ? `<p class="reader-ambiguity"><strong>Auto-picked (${word.readingCount} readings)</strong> using ${escapeHtml(word.pickedBy || 'available context')}. All alternative readings remain listed below.</p>` : '';
  const componentParts = splitSpanishClitics(word.text, (part) => lexicon.forms.has(normalizeReaderForm(part)) || lexicon.lemmas.has(normalizeReaderForm(part)));
  const expanded = contractionParts(word.text);
  const segments = componentParts.length
    ? `<p class="reader-segments"><strong>Clitic split:</strong> ${segmentGloss(componentParts, lexicon)}</p>`
    : expanded.length ? `<p class="reader-segments"><strong>Contraction:</strong> ${segmentGloss(expanded, lexicon)}</p>` : '';
  const renderedEntries = entries.map((entry, index) => {
    const readingLabel = index === 0 ? 'Selected reading' : 'Alternative reading';
    const morphology = formatReaderMorphology(entry) || 'dictionary entry';
    const lemmaDetails = senseMap.get(`${normalizeReaderForm(entry.lemma)}|${canonicalPos(entry.pos)}`)
      || senseMap.get(`${normalizeReaderForm(entry.lemma)}|*`) || [];
    const senses = lemmaSensesHtml(lemmaDetails);
    const badge = courseBadge(entry);
    return `<article class="reader-entry${index === 0 ? ' is-primary' : ' is-alternative'}"><span class="reader-entry-label">${readingLabel}</span><span class="reader-lemma" lang="es">${escapeHtml(entry.lemma)}</span>${badge}<strong>${escapeHtml(entry.gloss || 'no entry')}</strong><small>${escapeHtml(morphology)}</small>${entry.fallback ? '<small class="reader-fallback-note">Form rule could not provide a reliable English inflection; italic lemma gloss shown.</small>' : ''}${senses}</article>`;
  }).join('');
  const attribution = sampleAttribution ? `<p class="reader-source-note">${escapeHtml(sampleAttribution)}</p>` : '';
  return `<p class="reader-selected-form" lang="es">${escapeHtml(word.text)}</p>${auto}${segments}<div class="reader-save-control"><button type="button" class="secondary-button" data-reader-save="${word.index}">${isSaved ? 'Remove saved word' : 'Save word'}</button></div>${renderedEntries}${attribution}`;
}

function safeReadSavedWords() {
  try {
    const value = JSON.parse(globalThis.localStorage?.getItem(READER_SAVED_KEY) || '[]');
    return Array.isArray(value) ? value : [];
  } catch { return []; }
}

function savedKey(item) { return `${normalizeReaderForm(item.surface)}|${normalizeReaderForm(item.lemma)}`; }

function csvCell(value) { return `"${String(value ?? '').replace(/"/gu, '""')}"`; }
function download(name, content, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const anchor = document.createElement('a');
  anchor.href = url; anchor.download = name; anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function exportCsv(name, headers, rows) {
  const text = [headers, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n');
  download(name, `\uFEFF${text}`, 'text/csv;charset=utf-8');
}

function asAnkiField(value) { return String(value ?? '').replace(/[\t\r\n]+/gu, ' ').trim(); }

function dedupeSampleWords(model) {
  const seen = new Set();
  return model.words.filter((word) => {
    if (seen.has(word.key)) return false;
    seen.add(word.key);
    return true;
  });
}

export function readerDisambiguationRules() {
  return [
    'A preceding article favors a noun and checks matching gender and number when tags are available.',
    'After a determiner, a noun reading is preferred over a verb reading.',
    'como favors comer when nearby subject/object cues fit a verb; tan, si, and clause cues favor the conjunction.',
    'fue favors ir before a/hacia/hasta and ser before adjective or nominal predicates.',
    'vino, trabajo, sé, ha, and hay use simple neighboring-word cues; unresolved ties fall back to the wordfreq-ranked reading.',
  ];
}

export function mountInterlinearReader(app, { sentences = [], curriculum = [], onHome = () => {}, showToast = () => {} } = {}) {
  const courseLexicon = buildReaderLexicon(sentences, curriculum);
  let lexicon = mergeReaderLexicons({}, courseLexicon);
  let sourceText = DEFAULT_READER_PASSAGE;
  let model = null;
  let helperPercent = 30;
  let selectedIndex = null;
  let passageSequence = 0;
  let detailsSequence = 0;
  let selectedSample = null;
  let sampleAttribution = '';
  let saved = safeReadSavedWords();
  let voices = [];

  app.innerHTML = `<section class="reader-page">
    <div class="reader-heading"><button class="text-link" id="reader-home" type="button">← Home</button><p class="eyebrow">Spanish · Interlinear Reader</p><h1>Read Spanish word by word.</h1><p>Paste a passage or choose a source text. The helper reveals globally common Spanish forms first while preserving the passage, punctuation, and word order.</p></div>
    <form class="reader-input-card" id="reader-form">
      <label for="reader-input">Spanish passage</label>
      <textarea id="reader-input" maxlength="1500" rows="5" spellcheck="false" autocapitalize="sentences" placeholder="Paste up to 1,500 characters of Spanish text">${escapeHtml(sourceText)}</textarea>
      <div class="reader-input-footer"><span id="reader-char-count" aria-live="polite">${sourceText.length} / 1,500</span><button class="primary-button" id="reader-submit" type="submit">Read</button></div>
      <div class="reader-examples"><label for="reader-sample-select">Public-domain work excerpt</label><select id="reader-sample-select"><option value="">Choose a sample…</option></select><button class="text-link" id="reader-use-sample" type="button" disabled>Use sample</button></div>
      <p id="reader-source-credit" class="reader-source-credit" aria-live="polite">Built-in excerpts show their source and license here.</p>
    </form>
    <section class="reader-workspace" aria-label="Interlinear reading tools">
      <div class="reader-helper-control"><label for="reader-helper">Helper</label><input id="reader-helper" type="range" min="0" max="100" step="5" value="30" disabled><output id="reader-helper-value" for="reader-helper">30%</output><span id="reader-match-count" class="reader-match-count">Read a passage to begin.</span></div>
      <p id="reader-dictionary-status" class="reader-dictionary-status" role="status" aria-live="polite">Dictionary data loads only for the forms used in the passage.</p>
      <div class="reader-toolbar"><button id="reader-speak" class="secondary-button" type="button" hidden>Listen (es-MX)</button><button id="reader-review-export" class="secondary-button" type="button" disabled>Export tutor review CSV</button><button id="reader-export-csv" class="secondary-button" type="button">Saved words CSV</button><button id="reader-export-anki" class="secondary-button" type="button">Saved words Anki TSV</button><span id="reader-saved-count" class="reader-saved-count">${saved.length} saved</span></div>
      <div class="reader-columns">
        <section class="reader-text-panel" aria-labelledby="reader-output-title"><div class="reader-panel-heading"><div><p class="eyebrow">Text</p><h2 id="reader-output-title" tabindex="-1">Your passage</h2></div></div><p class="reader-text" id="reader-display" lang="es">Read a passage above to see the interlinear view.</p></section>
        <aside class="reader-sidebar"><section class="reader-detail-panel" aria-labelledby="reader-detail-title"><h3 id="reader-detail-title">Word study</h3><div id="reader-details"><p class="reader-empty-note">Tap a Spanish word to see its lemma, source glosses, and available grammar details.</p></div></section><section class="reader-vocabulary-panel" aria-labelledby="reader-vocabulary-title"><h3 id="reader-vocabulary-title">Words in English</h3><div id="reader-vocabulary"><p class="reader-empty-note">Glossed words will appear here as the helper reveals them.</p></div></section></aside>
      </div>
    </section>
    <p class="reader-disclaimer">Dictionary entries are adapted from Spanish entries in English Wiktionary through Kaikki/wiktextract. Short senses are automatically selected and form glosses generated; none are tutor-approved. Frequency order uses wordfreq Spanish data. Unknown forms show “no entry.” Built-in excerpts are public-domain works reproduced from CC BY-SA 4.0 Wikisource transcriptions; see <a href="./CREDITS.md" target="_blank" rel="noopener">Credits and licenses</a>.</p>
    <p class="reader-footer-attribution">Text: English Wiktionary contributors; extraction: Kaikki/wiktextract. Changes: selected and normalized senses, inflection records, and generated form glosses. Adaptations are shared under <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener">CC BY-SA 4.0</a>; reuse must provide attribution, link the license, note changes, and keep adaptations under the same license.</p>
    <details class="reader-rules"><summary>How ambiguous readings are chosen</summary><ul>${readerDisambiguationRules().map((rule) => `<li>${escapeHtml(rule)}</li>`).join('')}</ul></details>
  </section>`;

  const input = app.querySelector('#reader-input');
  const count = app.querySelector('#reader-char-count');
  const display = app.querySelector('#reader-display');
  const details = app.querySelector('#reader-details');
  const vocabulary = app.querySelector('#reader-vocabulary');
  const helper = app.querySelector('#reader-helper');
  const helperValue = app.querySelector('#reader-helper-value');
  const matchCount = app.querySelector('#reader-match-count');
  const status = app.querySelector('#reader-dictionary-status');
  const sourceCredit = app.querySelector('#reader-source-credit');
  const sampleSelect = app.querySelector('#reader-sample-select');
  const useSample = app.querySelector('#reader-use-sample');
  const reviewExport = app.querySelector('#reader-review-export');
  const speakButton = app.querySelector('#reader-speak');
  const savedCount = app.querySelector('#reader-saved-count');
  const samplesState = { samples: [] };

  app.querySelector('#reader-home').addEventListener('click', onHome);
  input.addEventListener('input', () => {
    count.textContent = `${input.value.length} / 1,500`;
    selectedSample = null;
    sampleAttribution = '';
    sourceCredit.textContent = 'Built-in excerpts show their source and license here.';
  });
  sampleSelect.addEventListener('change', () => { useSample.disabled = !sampleSelect.value; });
  useSample.addEventListener('click', () => {
    selectedSample = samplesState.samples.find((sample) => sample.id === sampleSelect.value) || null;
    if (!selectedSample) return;
    input.value = selectedSample.text;
    count.textContent = `${input.value.length} / 1,500`;
    sampleAttribution = `${selectedSample.title} — ${selectedSample.author}; ${selectedSample.section}. ${selectedSample.source_name}, ${selectedSample.source_text_license || 'CC BY-SA 4.0'}.`;
    sourceCredit.innerHTML = `${escapeHtml(sampleAttribution)} <a href="${escapeAttr(selectedSample.source_revision_url || selectedSample.source_url)}" target="_blank" rel="noopener">Source revision</a>`;
    input.focus();
  });
  app.querySelector('#reader-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!input.value.trim()) { showToast('Paste a Spanish passage before reading.'); input.focus(); return; }
    sourceText = input.value;
    await readPassage(sourceText);
  });
  helper.addEventListener('input', () => {
    helperPercent = Number(helper.value);
    helperValue.value = `${helperPercent}%`;
    renderResults();
  });
  display.addEventListener('click', (event) => {
    const button = event.target.closest('[data-reader-word]');
    if (button) selectWord(Number(button.dataset.readerWord));
  });
  vocabulary.addEventListener('click', (event) => {
    const button = event.target.closest('[data-reader-vocab-word]');
    if (button) selectWord(Number(button.dataset.readerVocabWord));
  });
  details.addEventListener('click', (event) => {
    const button = event.target.closest('[data-reader-save]');
    if (button) toggleSaved(Number(button.dataset.readerSave));
  });
  app.querySelector('#reader-export-csv').addEventListener('click', () => {
    const headers = ['surface', 'lemma', 'part_of_speech', 'short_gloss', 'form_gloss', 'features', 'senses', 'source', 'course_unit'];
    const rows = saved.map((item) => [item.surface, item.lemma, item.pos, item.gloss, item.formGloss, JSON.stringify(item.features || {}), (item.senses || []).map((sense) => sense.gloss || sense).join(' | '), item.source || 'English Wiktionary via Kaikki', item.courseUnit || '']);
    exportCsv('spanish-reader-saved-words.csv', headers, rows);
  });
  app.querySelector('#reader-export-anki').addEventListener('click', () => {
    const rows = saved.map((item) => `${asAnkiField(item.surface)}\t${asAnkiField(`${item.lemma} — ${item.gloss}${item.formGloss && item.formGloss !== item.gloss ? `; form: ${item.formGloss}` : ''}${item.pos ? `; ${item.pos}` : ''}`)}`);
    download('spanish-reader-saved-words-anki.tsv', rows.join('\r\n'), 'text/tab-separated-values;charset=utf-8');
  });
  reviewExport.addEventListener('click', exportTutorReview);
  speakButton.addEventListener('click', speakPassage);
  globalThis.speechSynthesis?.addEventListener?.('voiceschanged', refreshVoices);
  refreshVoices();
  updateSavedCount();
  void loadSamples();

  async function loadSamples() {
    try {
      const data = await samplePromise;
      samplesState.samples = Array.isArray(data.samples) ? data.samples : [];
      for (const sample of samplesState.samples) {
        const option = document.createElement('option');
        option.value = sample.id;
        option.textContent = `${sample.title} — ${sample.section}`;
        sampleSelect.append(option);
      }
    } catch { /* A pasted passage remains available when sample metadata cannot be loaded. */ }
  }

  async function readPassage(text) {
    const sequence = ++passageSequence;
    status.textContent = 'Downloading dictionary…';
    helper.disabled = true;
    app.querySelector('#reader-submit').disabled = true;
    display.innerHTML = '<span class="reader-empty-note">Loading the dictionary shards needed for this passage…</span>';
    details.innerHTML = '<p class="reader-empty-note">Dictionary lookup is in progress.</p>';
    try {
      const dictionary = await dictionaryLoader.loadForText(text);
      if (sequence !== passageSequence) return;
      lexicon = mergeReaderLexicons(dictionary, courseLexicon);
      model = parseReaderPassage(text, lexicon);
      status.textContent = dictionary.offlineAvailable
        ? 'Passage dictionary available offline on this device.'
        : 'Dictionary loaded. Offline cache could not be confirmed; keep this page online until the service worker stores its shards.';
    } catch (error) {
      if (sequence !== passageSequence) return;
      lexicon = mergeReaderLexicons({}, courseLexicon);
      model = parseReaderPassage(text, lexicon);
      status.textContent = `Dictionary unavailable: ${error.message} Course vocabulary remains available; unknown forms are shown without invented glosses.`;
    }
    helperPercent = 30;
    selectedIndex = null;
    helper.value = String(helperPercent);
    helper.disabled = false;
    helperValue.value = `${helperPercent}%`;
    reviewExport.disabled = false;
    app.querySelector('#reader-submit').disabled = false;
    renderResults();
    app.querySelector('#reader-output-title').focus();
  }

  function selectWord(index) {
    selectedIndex = Number.isInteger(index) ? index : null;
    renderSelection();
  }

  async function renderSelection() {
    const current = model?.words[selectedIndex] || null;
    const sequence = ++detailsSequence;
    for (const button of display.querySelectorAll('[data-reader-word]')) {
      const isSelected = Number(button.dataset.readerWord) === selectedIndex;
      button.classList.toggle('is-selected', isSelected);
      button.setAttribute('aria-pressed', String(isSelected));
    }
    for (const button of vocabulary.querySelectorAll('[data-reader-vocab-word]')) {
      const isSelected = Number(button.dataset.readerVocabWord) === selectedIndex;
      button.classList.toggle('is-selected', isSelected);
      button.setAttribute('aria-pressed', String(isSelected));
    }
    details.innerHTML = detailsHtml(current, new Map(), lexicon, new Set(saved.map(savedKey)), sampleAttribution);
    if (!current?.entries.length || !lexicon.loadLemmaDetails) return;
    try {
      const detailsByLemma = new Map();
      await Promise.all(current.entries.map(async (entry) => {
        const key = `${normalizeReaderForm(entry.lemma)}|${canonicalPos(entry.pos)}`;
        try {
          const list = await lexicon.loadLemmaDetails(entry.lemma);
          const matching = list.find((item) => canonicalPos(item.pos) === canonicalPos(entry.pos));
          detailsByLemma.set(key, matching?.senses || []);
        } catch { detailsByLemma.set(key, []); }
      }));
      if (sequence !== detailsSequence || current !== model?.words[selectedIndex]) return;
      details.innerHTML = detailsHtml(current, detailsByLemma, lexicon, new Set(saved.map(savedKey)), sampleAttribution);
      const available = await lexicon.hasOfflineCopy?.();
      if (available) status.textContent = 'Passage glosses and requested sense data available offline on this device.';
    } catch { /* The short gloss remains usable even if the full sense shard is unavailable. */ }
  }

  function renderResults() {
    if (!model) return;
    const stats = readerHelperStats(model, helperPercent);
    display.innerHTML = passageHtml(model, stats.revealed, selectedIndex, new Set(saved.map(savedKey)));
    vocabulary.innerHTML = vocabularyHtml(model, stats.revealed, selectedIndex);
    matchCount.textContent = `${stats.glossedCount} of ${stats.distinctCount} words glossed`;
    renderSelection();
  }

  function toggleSaved(index) {
    const word = model?.words[index];
    const entry = word?.entries?.[0];
    if (!word || !entry) return;
    const item = {
      surface: word.text,
      lemma: entry.lemma,
      pos: canonicalPos(entry.pos),
      gloss: entry.gloss,
      formGloss: entry.formGloss || entry.gloss,
      features: featureObject(entry),
      senses: [],
      source: entry.source || 'English Wiktionary via Kaikki',
      courseUnit: entry.courseUnit || '',
    };
    const key = savedKey(item);
    if (saved.some((old) => savedKey(old) === key)) saved = saved.filter((old) => savedKey(old) !== key);
    else saved = [...saved, item];
    try { globalThis.localStorage?.setItem(READER_SAVED_KEY, JSON.stringify(saved)); } catch { showToast('This browser could not save the word locally.'); }
    updateSavedCount();
    renderResults();
  }

  function updateSavedCount() {
    savedCount.textContent = `${saved.length} saved`;
  }

  function exportTutorReview() {
    if (!model) return;
    const sampleId = selectedSample?.id || 'pasted-passage';
    const headers = ['sample_id', 'form', 'suggested_lemma', 'part_of_speech', 'machine_gloss', 'features', 'reviewer_decision', 'reviewer_correction', 'reviewer_comment', 'reviewer_name', 'human_approved'];
    const rows = dedupeSampleWords(model).map((word) => {
      const entry = word.entries[0] || {};
      return [sampleId, word.text, entry.lemma || '', canonicalPos(entry.pos || ''), entry.formGloss || entry.gloss || '', JSON.stringify(featureObject(entry)), '', '', '', '', ''];
    });
    exportCsv(`reader-tutor-review-${sampleId}.csv`, headers, rows);
  }

  function refreshVoices() {
    const synthesis = globalThis.speechSynthesis;
    if (!synthesis?.getVoices) { speakButton.hidden = true; return; }
    voices = synthesis.getVoices();
    speakButton.hidden = !voices.some((voice) => String(voice.lang || '').toLowerCase() === 'es-mx');
  }

  function speakPassage() {
    const synthesis = globalThis.speechSynthesis;
    const voice = voices.find((item) => String(item.lang || '').toLowerCase() === 'es-mx');
    if (!synthesis || !voice || !sourceText.trim()) return;
    synthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(sourceText);
    utterance.lang = 'es-MX';
    utterance.voice = voice;
    synthesis.speak(utterance);
  }

  return { readPassage };
}

export { normalizeReaderForm, normalizeReaderForm as normalizeReader, readerShardKey, extractReaderTokens, splitSpanishClitics, contractionParts };
