import test from 'node:test';
import assert from 'node:assert/strict';
import { check } from '../app/checker.js';
import { diffHtml, firstErrorLabel, ruleLineHtml, inlineMarkup } from '../app/render.js';
import { buildWordHints } from '../app/learning-aids.js';

const sentence = { es: ['Ella come pan.'], rule_short: 'Use **come** for she.' };

test('missing word is shown as expected word, never as struck-out empty text', () => {
  const r = check('Ella pan', sentence);
  assert.equal(r.errorKind, 'missing_word');
  assert.match(diffHtml(r.diffTokens), /right-word[^>]*>come/);
  assert.equal(firstErrorLabel(r.diffTokens), '<em>add</em> come:');
});
test('extra word is struck through and labelled remove', () => {
  const r = check('Ella come mucho pan', sentence);
  assert.equal(r.errorKind, 'extra_word');
  assert.match(diffHtml(r.diffTokens), /<s>mucho<\/s>/);
  assert.equal(firstErrorLabel(r.diffTokens), '<em>remove</em> mucho:');
});
test('substitution shows wrong then right', () => {
  const r = check('Ella como pan', sentence);
  assert.equal(firstErrorLabel(r.diffTokens), 'como ] come:');
});
test('rule markup becomes strong and html is escaped', () => {
  assert.equal(inlineMarkup('Use **come** <b>'), 'Use <strong>come</strong> &lt;b&gt;');
  assert.doesNotMatch(ruleLineHtml(check('Ella como pan', sentence)), /\*\*/);
});
test('multiword lemma hint appears once', () => {
  const hints = buildWordHints({ tokens: [{ form: 'Por', lemma: 'por qué', pos: 'ADV' }, { form: 'qué', lemma: 'por qué', pos: 'ADV' }] }, [{ new_lemmas: [{ lemma: 'por qué', gloss: 'why' }] }]);
  assert.equal(hints.length, 1);
});
