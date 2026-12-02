import test from 'node:test';
import assert from 'node:assert/strict';
import { buildReaderLexicon, parseReaderPassage, revealedReaderWordKeys, formatReaderMorphology } from '../app/reader.js';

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
  const model = parseReaderPassage('libro libro es libro por qué', lexicon);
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
