import test from 'node:test';
import assert from 'node:assert/strict';
import { buildReaderLexicon, parseReaderPassage, revealedReaderWordKeys, formatReaderMorphology, readerHelperStats, generateReaderFormGloss, mergeReaderLexicons } from '../app/reader.js';

const curriculum = [{ new_lemmas: [
  { lemma: 'libro', pos: 'NOUN', gender: 'Masc', gloss: 'book' },
  { lemma: 'ser', pos: 'VERB', gloss: 'to be' },
  { lemma: 'por qué', pos: 'ADV', gloss: 'why' },
] }];
const sentences = [{ tokens: [
  { form: 'El', lemma: 'el', pos: 'DET', feats: 'Masc|Sing' },
  { form: 'libro', lemma: 'libro', pos: 'NOUN', feats: 'Masc|Sing' },
  { form: 'es', lemma: 'ser', pos: 'VERB', feats: 'Pres|3|Sing' },
  { form: 'libro', lemma: 'libro', pos: 'NOUN', feats: 'Masc|Sing' },
  { form: 'libro', lemma: 'libro', pos: 'NOUN', feats: 'Masc|Sing' },
  { form: 'por', lemma: 'por qué', pos: 'ADV', feats: '' },
  { form: 'qué', lemma: 'por qué', pos: 'ADV', feats: '' },
] }];
const lexicon = buildReaderLexicon(sentences, curriculum);

test('reader tokenizes Spanish words while preserving punctuation and spacing', () => {
  const model = parseReaderPassage('¡El libro es nuevo!\n', lexicon);
  assert.equal(model.parts.map((part) => part.text).join(''), '¡El libro es nuevo!\n');
  assert.equal(model.words.map((word) => word.text).join('|'), 'El|libro|es|nuevo');
  assert.equal(model.words[1].entries[0].gloss, 'book');
  assert.equal(model.words[2].entries[0].lemma, 'ser');
  assert.equal(model.words[3].entries.length, 0);
});

test('reader matches multiword dictionary entries as one glossable phrase', () => {
  const model = parseReaderPassage('Dime por qué, por favor.', lexicon);
  const phrase = model.words.find((word) => word.key === 'por qué');
  assert.ok(phrase);
  assert.equal(phrase.text, 'por qué');
  assert.equal(phrase.entries[0].gloss, 'why');
  assert.equal(model.parts.map((part) => part.text).join(''), 'Dime por qué, por favor.');
});

test('helper percentage reveals frequent known words progressively and all known words at 100%', () => {
  const ranked = mergeReaderLexicons({ frequencies: new Map([['libro', 6], ['es', 5], ['por qué', 4]]) }, lexicon);
  const model = parseReaderPassage('libro libro es libro por qué', ranked);
  assert.equal(revealedReaderWordKeys(model, 0).size, 0);
  const partial = revealedReaderWordKeys(model, 30);
  assert.ok(partial.has('libro'));
  assert.ok(partial.size < revealedReaderWordKeys(model, 100).size);
  assert.deepEqual([...revealedReaderWordKeys(model, 100)].sort(), ['libro', 'por qué', 'es'].sort());
});

test('reader uses the visible article form for gendered glosses and deduplicates equivalent feature encodings', () => {
  const articleCurriculum = [{ new_lemmas: [
    { lemma: 'el', pos: 'DET', gloss: 'the masculine article' },
    { lemma: 'la', pos: 'DET', gloss: 'the feminine article' },
  ] }];
  const articleSentences = [{ tokens: [
    { form: 'el', lemma: 'el', pos: 'DET', feats: 'Masc|Sing' },
    { form: 'el', lemma: 'el', pos: 'DET', feats: 'Gender=Masc|Number=Sing' },
    { form: 'la', lemma: 'el', pos: 'DET', feats: 'Fem|Sing' },
    { form: 'las', lemma: 'el', pos: 'DET', feats: 'Gender=Fem|Number=Plur' },
  ] }];
  const articleLexicon = buildReaderLexicon(articleSentences, articleCurriculum);
  const model = parseReaderPassage('el la las', articleLexicon);
  assert.equal(articleLexicon.forms.get('el').length, 1);
  assert.equal(model.words[0].entries[0].gloss, 'the (masculine article)');
  assert.equal(model.words[1].entries[0].gloss, 'the (feminine article)');
  assert.equal(model.words[2].entries[0].gloss, 'the (feminine article)');
});

test('reader displays useful part-of-speech and inflection labels', () => {
  const model = parseReaderPassage('es', lexicon);
  assert.equal(formatReaderMorphology(model.words[0].entries[0]), 'verb · singular · third person · present');
});

test('helper percentage denominator includes unknown distinct words', () => {
  const ranked = mergeReaderLexicons({ frequencies: new Map([['desconocida', 9], ['libro', 4]]) }, lexicon);
  const model = parseReaderPassage('libro desconocida, libro', ranked);
  const half = readerHelperStats(model, 50);
  const all = readerHelperStats(model, 100);
  assert.equal(half.distinctCount, 2);
  assert.equal(half.revealedCount, 1);
  assert.equal(half.glossedCount, 0);
  assert.equal(all.distinctCount, 2);
  assert.equal(all.totalKnown, 1);
  assert.equal(all.glossedCount, 1);
});

test('form-gloss rules generate common irregular and plural English forms', () => {
  assert.deepEqual(generateReaderFormGloss('to be', 'verb', { features: { tense: 'present', person: '3', number: 'sing' } }), { gloss: 'is', fallback: false });
  assert.deepEqual(generateReaderFormGloss('to speak', 'verb', { features: { tense: 'past', person: '1', number: 'sing' } }), { gloss: 'I spoke', fallback: false });
  assert.deepEqual(generateReaderFormGloss('house', 'noun', { features: { number: 'plur' } }), { gloss: 'houses', fallback: false });
  assert.deepEqual(generateReaderFormGloss('fruit', 'noun', { features: { number: 'plur' } }), { gloss: 'fruits', fallback: false });
  assert.deepEqual(generateReaderFormGloss('to eat', 'verb', { features: { tense: 'present', mood: 'subjunctive', person: '3', number: 'plur' } }), { gloss: 'that they eat', fallback: false });
  assert.equal(generateReaderFormGloss('to paint', 'verb', {}).fallback, true);
});

test('context rules resolve articles, como, fue, vino, and trabajo while keeping alternatives', () => {
  const e = (lemma, pos, gloss, features = {}, frequency = 0) => ({ lemma, pos, gloss, features, frequency });
  const forms = new Map([
    ['la', [e('el', 'determiner', 'the', { gender: 'fem', number: 'sing' })]],
    ['el', [e('el', 'determiner', 'the', { gender: 'masc', number: 'sing' })]],
    ['casa', [e('casa', 'noun', 'house', { gender: 'fem', number: 'sing' })]],
    ['fue', [e('ser', 'verb', 'to be', { tense: 'past', person: '3', number: 'sing' }, 5), e('ir', 'verb', 'to go', { tense: 'past', person: '3', number: 'sing' }, 6)]],
    ['a', [e('a', 'preposition', 'to')]],
    ['bonita', [e('bonito', 'adjective', 'beautiful', { gender: 'fem', number: 'sing' })]],
    ['yo', [e('yo', 'pronoun', 'I')]],
    ['como', [e('comer', 'verb', 'to eat', { tense: 'present', person: '1', number: 'sing' }, 4), e('como', 'conjunction', 'as', {}, 3)]],
    ['manzanas', [e('manzana', 'noun', 'apple', { gender: 'fem', number: 'plur' })]],
    ['llueve', [e('llover', 'verb', 'to rain', { tense: 'present', person: '3', number: 'sing' })]],
    ['vino', [e('vino', 'noun', 'wine', { gender: 'masc', number: 'sing' }, 6), e('venir', 'verb', 'to come', { tense: 'past', person: '3', number: 'sing' }, 5)]],
    ['niño', [e('niño', 'noun', 'boy', { gender: 'masc', number: 'sing' })]],
    ['es', [e('ser', 'verb', 'to be', { tense: 'present', person: '3', number: 'sing' })]],
    ['caro', [e('caro', 'adjective', 'expensive', { gender: 'masc', number: 'sing' })]],
    ['trabajo', [e('trabajar', 'verb', 'to work', { tense: 'present', person: '1', number: 'sing' }, 4), e('trabajo', 'noun', 'work', { gender: 'masc', number: 'sing' }, 5)]],
    ['bueno', [e('bueno', 'adjective', 'good', { gender: 'masc', number: 'sing' })]],
  ]);
  const model = parseReaderPassage('La casa fue bonita. Fue a casa. Yo como manzanas. Como llueve. El vino es caro. El niño vino. El trabajo es bueno. Yo trabajo.', { forms, lemmas: new Map(), phrases: new Map(), frequencies: new Map() });
  const word = (form, occurrence = 0) => model.words.filter((item) => item.key === form)[occurrence];
  assert.equal(word('casa').entries[0].pos, 'noun');
  assert.equal(word('casa').entries[0].features.gender, 'fem');
  assert.equal(word('fue').entries[0].lemma, 'ser');
  assert.equal(word('fue').readingCount, 2);
  assert.equal(word('fue').autoPicked, true);
  assert.equal(word('fue', 1).properName, false);
  assert.equal(word('fue', 1).entries[0].lemma, 'ir');
  assert.equal(word('como').entries[0].lemma, 'comer');
  assert.equal(word('como', 1).entries[0].pos, 'conjunction');
  assert.equal(word('vino').entries[0].lemma, 'vino');
  assert.equal(word('vino', 1).entries[0].lemma, 'venir');
  assert.equal(word('trabajo').entries[0].pos, 'noun');
  assert.equal(word('trabajo', 1).entries[0].lemma, 'trabajar');
});

test('form gloss normalization handles parenthetical course notes and first-sense gloss lists', () => {
  assert.deepEqual(generateReaderFormGloss('to be (state/location)', 'verb', { features: { tense: 'present', person: '3', number: 'sing' } }), { gloss: 'is', fallback: false });
  assert.deepEqual(generateReaderFormGloss('to see, to tell, to observe', 'verb', { features: { tense: 'past', person: '1', number: 'sing' } }), { gloss: 'I saw', fallback: false });
  assert.deepEqual(generateReaderFormGloss('to be', 'verb', { features: { tense: 'conditional', person: '1', number: 'sing' } }), { gloss: 'would be', fallback: false });
});

test('context resolves fueron and clitic-adjacent dije; haber glosses follow auxiliary and existential use', () => {
  const e = (lemma, pos, gloss, features = {}, frequency = 0) => ({ lemma, pos, gloss, features, frequency });
  const forms = new Map([
    ['fueron', [e('ser', 'verb', 'to be', { tense: 'past', person: '3', number: 'plur' }, 6), e('ir', 'verb', 'to go', { tense: 'past', person: '3', number: 'plur' }, 5)]],
    ['al', [e('al', 'contraction', 'to the')]], ['cine', [e('cine', 'noun', 'cinema')]],
    ['se', [e('se', 'pronoun', 'oneself')]], ['lo', [e('lo', 'determiner', 'the', {}, 9), e('lo', 'pronoun', 'it')]],
    ['dije', [e('decir', 'verb', 'to say', { tense: 'past', person: '1', number: 'sing' }, 5), e('dije', 'noun', 'a locket', {}, 6)]],
    ['anoche', [e('anoche', 'adverb', 'last night')]],
    ['ha', [e('haber', 'verb', 'to have', { tense: 'present', person: '3', number: 'sing' })]],
    ['habíamos', [e('haber', 'verb', 'to have', { tense: 'imperfect', person: '1', number: 'plur' })]],
    ['habría', [e('haber', 'verb', 'to have', { tense: 'conditional', person: '3', number: 'sing' })]],
    ['llegado', [e('llegar', 'verb', 'to arrive', { verbForm: 'participle' })]],
    ['temprano', [e('temprano', 'adverb', 'early')]],
    ['hay', [e('haber', 'verb', 'to have', { tense: 'present', person: '3', number: 'sing' })]],
    ['tres', [e('tres', 'numeral', 'three')]], ['libros', [e('libro', 'noun', 'book', { number: 'plur' })]],
    ['tiempo', [e('tiempo', 'noun', 'time')]],
    ['hoy', [e('hoy', 'adverb', 'today')]], ['sur', [e('sur', 'noun', 'south')]],
  ]);
  const model = parseReaderPassage('Fueron al cine. Se lo dije anoche. Ha llegado temprano. Hay tres libros. Habíamos llegado. Habría tiempo. ¡Hoy! Sur.', { forms, lemmas: new Map(), phrases: new Map(), frequencies: new Map() });
  const word = (form) => model.words.find((item) => item.key === form);
  assert.equal(word('fueron').entries[0].lemma, 'ir');
  assert.equal(word('dije').entries[0].lemma, 'decir');
  const agreement = parseReaderPassage('Las casas son grandes.', { forms: new Map([
    ['las', [e('las', 'determiner', 'the', {}, 9), e('las', 'pronoun', 'them', {}, 8)]],
    ['casas', [e('casar', 'verb', 'to marry', { tense: 'present', person: '2', number: 'sing' }, 10), e('casa', 'noun', 'house', { number: 'plur' }, 4)]],
    ['son', [e('ser', 'verb', 'to be', { tense: 'present', person: '3', number: 'plur' })]],
  ]), lemmas: new Map(), phrases: new Map(), frequencies: new Map() });
  assert.equal(agreement.words.find((item) => item.key === 'casas').entries[0].lemma, 'casa');
  assert.equal(word('ha').entries[0].formGloss, 'has');
  assert.equal(word('hay').entries[0].formGloss, 'there are');
  assert.equal(word('habíamos').entries[0].formGloss, 'we had');
  assert.equal(word('habría').entries[0].formGloss, 'there would be');
  assert.equal(word('hoy').entries.length, 1);
  assert.equal(word('hoy').properName, false);
  assert.equal(word('sur').entries.length, 1);
  assert.equal(word('sur').properName, false);
});

test('clitic-attached imperatives use sourced base-verb imperative analyses', () => {
  const e = (lemma, gloss, features = {}) => ({ lemma, pos: 'verb', gloss, features });
  const forms = new Map([
    ['da', [e('dar', 'to give', { mood: 'imperative', person: '2', number: 'sing' }), e('dar', 'to give', { mood: 'indicative', tense: 'present', person: '3', number: 'sing' })]],
    ['di', [e('decir', 'to say, to tell', { mood: 'imperative', person: '2', number: 'sing' }), e('dar', 'to give', { mood: 'indicative', tense: 'past', person: '1', number: 'sing' })]],
    ['me', [{ lemma: 'yo', pos: 'pronoun', gloss: 'me' }]], ['lo', [{ lemma: 'lo', pos: 'pronoun', gloss: 'it' }]],
  ]);
  const model = parseReaderPassage('Dámelo. Dímelo.', { forms, lemmas: new Map(), phrases: new Map(), frequencies: new Map() });
  assert.equal(model.words[0].entries[0].lemma, 'dar');
  assert.equal(model.words[0].entries[0].formGloss, 'give!');
  assert.equal(model.words[1].entries[0].lemma, 'decir');
  assert.equal(model.words[1].entries[0].formGloss, 'say!');
});
