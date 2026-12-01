import test from 'node:test';
import assert from 'node:assert/strict';
import { correctedAnswerHtml } from '../app/explanation-view.js';

test('the correction line strikes wrong words and highlights insertions and replacements', () => {
  const html = correctedAnswerHtml({
    comparison: 'La casa son grandes.',
    diffTokens: [
      { type: 'deletion', typed: 'El' },
      { type: 'insertion', expected: 'La' },
      { type: 'equal', typed: 'casa' },
      { type: 'substitution', typed: 'es', expected: 'son' },
      { type: 'equal', typed: 'grandes' },
    ],
  });
  assert.match(html, /<s>El<\/s>/);
  assert.match(html, /class="explain-right">La<\/span>/);
  assert.match(html, /<s>es<\/s>/);
  assert.match(html, /class="explain-right">son<\/span>/);
  assert.ok(html.endsWith('grandes.'));
});

test('accent corrections show the typed and accepted forms', () => {
  const html = correctedAnswerHtml({ comparison: 'El café.', diffTokens: [
    { type: 'equal', typed: 'El' },
    { type: 'accent', typed: 'cafe', expected: 'café' },
  ] });
  assert.match(html, /<s>cafe<\/s>/);
  assert.match(html, /class="explain-right">café<\/span>/);
});

test('an unreliable alignment falls back to the accepted model answer', () => {
  assert.equal(
    correctedAnswerHtml({ tooFar: true, comparison: 'La fruta es amarilla.', diffTokens: [] }),
    '<span class="explain-right">La fruta es amarilla.</span>',
  );
});

test('a missing Spanish opening question mark appears as an accepted correction', () => {
  const html = correctedAnswerHtml({ comparison: '¿Dónde está la casa?', diffTokens: [
    { type: 'equal', typed: 'Dónde' },
    { type: 'equal', typed: 'está' },
    { type: 'equal', typed: 'la' },
    { type: 'equal', typed: 'casa' },
  ] }, 'Dónde está la casa?');
  assert.ok(html.startsWith('<span class="explain-right">¿</span>'));
  assert.ok(html.endsWith('casa?'));
  const alreadyPunctuated = correctedAnswerHtml({ comparison: '¿Dónde está la casa?', diffTokens: [
    { type: 'equal', typed: 'Dónde' },
    { type: 'equal', typed: 'está' },
    { type: 'equal', typed: 'la' },
    { type: 'equal', typed: 'casa' },
  ] }, '¿Dónde está la casa?');
  assert.ok(alreadyPunctuated.startsWith('¿Dónde'));
});

test('learner-provided text is escaped before it enters the correction view', () => {
  const html = correctedAnswerHtml({ comparison: '<script>alert(1)</script>', diffTokens: [
    { type: 'substitution', typed: '<img>', expected: '<b>' },
  ] });
  assert.doesNotMatch(html, /<img>|<b>|<script>/);
  assert.match(html, /&lt;img&gt;/);
  assert.match(html, /&lt;b&gt;/);
});
