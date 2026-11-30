import test from 'node:test';
import assert from 'node:assert/strict';
import { check } from '../app/checker.js';

const sentence = { id: 'A1.1-001', concept: 'ser.present.identity', es: ['La casa es grande.'], rule_short: 'Use **ser** for a basic characteristic.' };

test('case, final punctuation, repeated whitespace, and NFC normalization are accepted', () => {
  for (const answer of ['la casa es grande', ' LA CASA ES GRANDE. ', 'La   casa es grande.', 'la casa es grande.']) {
    assert.equal(check(answer, sentence).correct, true, answer);
  }
  assert.equal(check('El cafe\u0301 es grande.', { es: ['El café es grande.'] }).correct, true);
});

test('curly and straight apostrophes compare equivalently', () => {
  assert.equal(check("No es de el.", { es: ["No es de él."] }).correct, true);
  assert.equal(check("No es de él.", { es: ["No es de él."] }).correct, true);
});

test('opening Spanish punctuation is a soft issue', () => {
  const result = check('Dónde está la casa?', { es: ['¿Dónde está la casa?'] });
  assert.equal(result.correct, true);
  assert.ok(result.softIssues.some((issue) => issue.mark === '¿'));
});

test('missing accent is soft unless strict accents are enabled', () => {
  const example = { es: ['El café está frío.'] };
  const soft = check('El cafe esta frio.', example);
  assert.equal(soft.correct, true);
  assert.equal(soft.diffTokens.length, 4);
  assert.equal(soft.softIssues.filter((issue) => issue.type === 'accent').length, 3);
  assert.equal(check('El cafe esta frio.', example, { strictAccents: true }).correct, false);
});

test('accepted variants are all recognized', () => {
  const example = { es: ['Yo vivo en México.', 'Vivo en México.'] };
  assert.equal(check('Vivo en México.', example).correct, true);
  assert.equal(check('Yo vivo en México.', example).correct, true);
});

test('word alignment identifies substitutions, omissions, and insertions', () => {
  const s = { es: ['La sopa está fría.'], concept: 'estar.state', rule_short: 'Use estar for a temporary state.' };
  const replaced = check('La sopa es fría.', s);
  assert.equal(replaced.correct, false);
  assert.ok(replaced.diffTokens.some((part) => part.type === 'substitution' && part.typed === 'es' && part.expected === 'está'));
  assert.equal(replaced.rule, 'Use estar for a temporary state.');
  assert.ok(check('Sopa está fría.', s).diffTokens.some((part) => part.type === 'insertion' && part.expected === 'La'));
  assert.ok(check('La sopa está muy fría.', s).diffTokens.some((part) => part.type === 'deletion' && part.typed === 'muy'));
});

test('distance fallback shows compare-with rather than an unreliable diff', () => {
  const result = check('perro azul rápido gracias', { es: ['La sopa está fría.'] });
  assert.equal(result.tooFar, true);
  assert.deepEqual(result.diffTokens, []);
  assert.equal(result.comparison, 'La sopa está fría.');
});

test('the first wrong form can select a specific override rule', () => {
  const result = check('La sopa es fría.', {
    es: ['La sopa está fría.'],
    concept: 'estar.state',
    rule_overrides: { está: 'For a state, use **estar**.' },
  });
  assert.equal(result.rule, 'For a state, use **estar**.');
});

test('eighty accepted-answer cases pass the exact checker', () => {
  const cases = Array.from({ length: 80 }, (_, index) => ({
    id: `case-${index + 1}`,
    es: [`La casa es grande ${index + 1}.`, `Una casa es grande ${index + 1}.`],
  }));
  for (const item of cases) {
    assert.equal(check(item.es[0], item).correct, true, item.id);
    assert.equal(check(item.es[1], item).correct, true, item.id);
  }
});
