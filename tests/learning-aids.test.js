import test from 'node:test';
import assert from 'node:assert/strict';
import { buildWordHints, buildExplanationRows } from '../app/learning-aids.js';

const curriculum = [{ new_lemmas: [
  { lemma: 'el', gloss: 'the (masculine article)' },
  { lemma: 'ser', gloss: 'to be' },
  { lemma: 'libro', gloss: 'book' },
  { lemma: 'frío', gloss: 'cold' },
  { lemma: 'rosa', gloss: 'rose' },
  { lemma: 'hablar', gloss: 'to speak' },
] }];
const concepts = {
  'article.gender': { rule_short: 'Choose the article that matches the noun’s grammatical gender.' },
  'ser.present.identity': { rule_short: 'Use present-tense ser to identify someone.' },
  'negation.no': { rule_short: 'Place no immediately before the conjugated verb to make a basic negative.' },
};

test('word hints map glosses to Spanish lemmas and preserve surface forms for articles', () => {
  const hints = buildWordHints({ tokens: [
    { form: 'El', lemma: 'el', pos: 'DET', feats: 'Masc|Sing' },
    { form: 'libro', lemma: 'libro', pos: 'NOUN' },
    { form: 'fría', lemma: 'frío', pos: 'ADJ', feats: 'Fem|Sing' },
    { form: 'es', lemma: 'ser', pos: 'VERB' },
  ] }, curriculum);
  assert.deepEqual(hints.map(({ english, spanish }) => [english, spanish]), [
    ['the (masculine article)', 'el'], ['book', 'libro'], ['cold', 'frío'], ['to be', 'ser'],
  ]);
});

test('article hints use the token gender rather than a shared lemma gloss', () => {
  const [hint] = buildWordHints({ tokens: [{ form: 'La', lemma: 'el', pos: 'DET', feats: 'Fem|Sing' }] }, curriculum);
  assert.equal(hint.english, 'the (feminine article)');
  assert.equal(hint.spanish, 'la');
});

test('a correction uses the expected token concept for its explanation', () => {
  const sentence = { concept: 'ser.present.identity', tokens: [
    { form: 'La', lemma: 'el', pos: 'DET', feats: 'Fem|Sing' },
    { form: 'casa', lemma: 'casa', pos: 'NOUN' },
  ] };
  const rows = buildExplanationRows(sentence, {
    correct: false,
    errorKind: 'gender_or_article',
    diffTokens: [{ type: 'substitution', typed: 'El', expected: 'La' }],
  }, concepts, {}, curriculum);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].change, 'substitution');
  assert.match(rows[0].text, /article that matches/);
});

test('missing and extra words each receive a correction explanation', () => {
  const sentence = { tokens: [{ form: 'un', lemma: 'uno', pos: 'DET' }] };
  const result = { correct: false, errorKind: 'missing_word', diffTokens: [
    { type: 'insertion', typed: null, expected: 'un' },
    { type: 'deletion', typed: 'muy', expected: null },
  ] };
  const rows = buildExplanationRows(sentence, result, concepts, {}, curriculum);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].change, 'insertion');
  assert.equal(rows[1].change, 'deletion');
  assert.match(rows[1].text, /does not include this extra word/);
});

test('correct answers can show relevant rule notes without adding an AI dependency', () => {
  const sentence = { tokens: [{ form: 'es', lemma: 'ser', pos: 'VERB', concept: 'ser.present.identity' }] };
  const rows = buildExplanationRows(sentence, { correct: true, diffTokens: [], softIssues: [] }, concepts, {}, curriculum);
  assert.equal(rows.length, 1);
  assert.match(rows[0].text, /identify someone/);
});

test('spelling corrections explain the missing letter and the target word meaning', () => {
  const sentence = { tokens: [{ form: 'rosa', lemma: 'rosa', pos: 'NOUN', feats: 'Fem|Sing' }] };
  const [row] = buildExplanationRows(sentence, {
    correct: false,
    errorKind: 'word_choice',
    diffTokens: [{ type: 'substitution', typed: 'roa', expected: 'rosa' }],
  }, concepts, {}, curriculum);
  assert.match(row.text, /Add the missing letter “s”/);
  assert.match(row.text, /means “rose”/);
});

test('article explanations name the nearby noun and its annotated agreement features', () => {
  const sentence = { tokens: [
    { form: 'La', lemma: 'la', pos: 'DET', feats: 'Fem|Sing' },
    { form: 'casa', lemma: 'casa', pos: 'NOUN', feats: 'Fem|Sing' },
  ] };
  const [row] = buildExplanationRows(sentence, {
    correct: false, errorKind: 'gender_or_article',
    diffTokens: [{ type: 'substitution', typed: 'El', expected: 'La' }],
  }, concepts, {}, curriculum);
  assert.match(row.text, /casa/);
  assert.match(row.text, /feminine singular/);
  assert.match(row.text, /definite article/);
});

test('verb explanations use the annotated person, number, tense, lemma, and gloss', () => {
  const sentence = { tokens: [{
    form: 'hablo', lemma: 'hablar', pos: 'VERB',
    feats: 'Mood=Ind|Number=Sing|Person=1|Tense=Pres|VerbForm=Fin',
    concept: 'present.ar.regular',
  }] };
  const [row] = buildExplanationRows(sentence, {
    correct: false, errorKind: 'person_or_number',
    diffTokens: [{ type: 'substitution', typed: 'hablas', expected: 'hablo' }],
  }, { ...concepts, 'present.ar.regular': { rule_short: 'Regular -ar verbs use present endings.' } }, {}, curriculum);
  assert.match(row.text, /present.*first-person singular/);
  assert.match(row.text, /hablar.*to speak/);
});

test('extra subject pronouns explain Spanish subject omission', () => {
  const sentence = { tokens: [{ form: 'hablo', lemma: 'hablar', pos: 'VERB', feats: 'Pres|1|Sing' }] };
  const [row] = buildExplanationRows(sentence, {
    correct: false, errorKind: 'extra_word',
    diffTokens: [{ type: 'deletion', typed: 'Yo', expected: null }],
  }, concepts, {}, curriculum);
  assert.match(row.text, /omits a subject pronoun/);
  assert.match(row.text, /hablo/);
});

test('pure word-order changes receive one order explanation', () => {
  const sentence = { tokens: [
    { form: 'La', lemma: 'la', pos: 'DET' },
    { form: 'casa', lemma: 'casa', pos: 'NOUN' },
  ] };
  const rows = buildExplanationRows(sentence, {
    correct: false, errorKind: 'word_choice',
    diffTokens: [
      { type: 'substitution', typed: 'casa', expected: 'La' },
      { type: 'substitution', typed: 'la', expected: 'casa' },
    ],
  }, concepts, {}, curriculum);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].change, 'order');
  assert.match(rows[0].text, /order differs/);
});

test('consecutive missing words are grouped into one phrase-level correction', () => {
  const sentence = { tokens: [
    { form: 'es', lemma: 'ser', pos: 'VERB', feats: 'Pres|3|Sing', concept: 'ser.present.identity' },
    { form: 'una', lemma: 'uno', pos: 'DET', feats: 'Fem|Sing' },
    { form: 'fruta', lemma: 'fruta', pos: 'NOUN', feats: 'Fem|Sing' },
  ] };
  const rows = buildExplanationRows(sentence, {
    correct: false, errorKind: 'missing_word',
    diffTokens: [
      { type: 'insertion', typed: null, expected: 'es' },
      { type: 'insertion', typed: null, expected: 'una' },
    ],
  }, concepts, {}, curriculum);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].to, 'es una');
  assert.match(rows[0].text, /feminine singular/);
  assert.match(rows[0].text, /ser/);
});

test('capitalization is explained as a note when the accepted answer is otherwise correct', () => {
  const rows = buildExplanationRows({ tokens: [] }, {
    correct: true,
    diffTokens: [{ type: 'equal', typed: 'la', expected: 'La' }],
    softIssues: [],
  }, concepts, {}, curriculum);
  assert.match(rows[0].text, /Capitalize “La”/);
});

test('plural noun forms are explained using token number features', () => {
  const sentence = { tokens: [{ form: 'libros', lemma: 'libro', pos: 'NOUN', feats: 'Masc|Plur' }] };
  const [row] = buildExplanationRows(sentence, {
    correct: false, errorKind: 'person_or_number',
    diffTokens: [{ type: 'substitution', typed: 'libro', expected: 'libros' }],
  }, concepts, {}, curriculum);
  assert.match(row.text, /annotated as plural/);
  assert.match(row.text, /more than one/);
  assert.doesNotMatch(row.text, /Replace .* to spell/);
});

test('accent and ñ corrections explain their Spanish spelling distinction', () => {
  const accent = buildExplanationRows({ tokens: [{ form: 'café', lemma: 'café', pos: 'NOUN' }] }, {
    correct: false, errorKind: 'word_choice',
    diffTokens: [{ type: 'substitution', typed: 'cafe', expected: 'café' }],
  }, concepts, {}, curriculum)[0];
  const enye = buildExplanationRows({ tokens: [{ form: 'señor', lemma: 'señor', pos: 'NOUN' }] }, {
    correct: false, errorKind: 'word_choice',
    diffTokens: [{ type: 'substitution', typed: 'senor', expected: 'señor' }],
  }, concepts, {}, curriculum)[0];
  assert.match(accent.text, /accent mark/);
  assert.match(enye.text, /distinct Spanish letter from n/);
});

test('reordered negative words use the curated negation rule', () => {
  const sentence = { tokens: [
    { form: 'no', lemma: 'no', pos: 'ADV', concept: 'negation.no' },
    { form: 'come', lemma: 'comer', pos: 'VERB' },
  ] };
  const [row] = buildExplanationRows(sentence, {
    correct: false, errorKind: 'word_choice',
    diffTokens: [
      { type: 'substitution', typed: 'come', expected: 'no' },
      { type: 'substitution', typed: 'no', expected: 'come' },
    ],
  }, concepts, {}, curriculum);
  assert.match(row.text, /immediately before the conjugated verb/);
});
