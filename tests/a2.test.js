import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { check } from '../app/checker.js';
import { buildWordHints, buildExplanationRows } from '../app/learning-aids.js';

const readJson = async (path) => JSON.parse(await readFile(new URL(path, import.meta.url), 'utf8'));
const sentences = await readJson('../data/sentences.json');
const curriculum = await readJson('../data/curriculum.json');
const concepts = await readJson('../data/concepts.json');
const errorRules = await readJson('../data/error_rules.json');
const a2 = sentences.filter((item) => item.level === 'A2');
const byId = new Map(sentences.map((item) => [item.id, item]));
const options = { concepts, errorRules };

test('every A2 unit has forty drills and every drill is pending review', () => {
  for (const unit of curriculum.units.filter((item) => item.level === 'A2')) {
    assert.equal(a2.filter((item) => item.unit === unit.id).length, 40, unit.id);
  }
  assert.ok(a2.every((item) => item.review.status === 'pending_machine_checks'));
  assert.ok(a2.every((item) => item.es.length >= 1 && item.tokens.length >= 1));
});

test('A2 drills only use vocabulary introduced by their unit or earlier', () => {
  const allowed = new Set();
  for (const unit of curriculum.units) {
    unit.new_lemmas.forEach((item) => allowed.add(item.lemma));
    for (const item of a2.filter((entry) => entry.unit === unit.id)) {
      for (const token of item.tokens) {
        assert.ok(token.pos === 'PROPN' || allowed.has(token.lemma), `${item.id}: ${token.lemma}`);
      }
    }
  }
});

test('every accepted A2 answer is graded correct, with and without strict accents', () => {
  for (const item of a2) {
    for (const answer of item.es) {
      assert.equal(check(answer, item, options).correct, true, `${item.id}: ${answer}`);
      assert.equal(check(answer, item, { ...options, strictAccents: true }).correct, true, `${item.id}: ${answer}`);
    }
  }
});

test('a missing accent on an irregular preterite is a soft accent issue, not a wrong answer', () => {
  const result = check('Él durmio en el jardín', byId.get('A2.5-039'), options);
  assert.equal(result.correct, true);
  assert.ok(result.softIssues.length >= 1);
});

test('wrong tense on a preterite drill points to the preterite paradigm', () => {
  const sentence = byId.get('A2.5-015'); // Hice la tarea.
  const result = check('Hago la tarea', sentence, options);
  assert.equal(result.correct, false);
  assert.match(result.rule, /Preterite of \*\*hacer\*\*: hice, hiciste, hizo, hicimos, hicieron/);
});

test('stem-change and imperfect notes carry the whole paradigm', () => {
  assert.match(byId.get('A2.1-014').rule_overrides.duermo, /duermo, duermes, duerme, dormimos, duermen/);
  assert.match(byId.get('A2.6-002').rule_overrides.vivíamos, /vivía, vivías, vivía, vivíamos, vivían/);
});

test('object pronoun sentences tag the clitic as a pronoun with its own lemma', () => {
  const sentence = byId.get('A2.3-001'); // Compro el libro y lo leo.
  const lo = sentence.tokens.find((token) => token.form === 'lo');
  assert.equal(lo.pos, 'PRON');
  assert.equal(lo.lemma, 'lo');
  const hints = buildWordHints(sentence, curriculum.units).map((hint) => hint.spanish);
  assert.ok(hints.includes('lo'));
});

test('ser and irregular preterite share one note and accept either verb meaning in the data', () => {
  const went = byId.get('A2.5-001');
  const was = byId.get('A2.5-006');
  assert.equal(went.tokens[0].lemma, 'ir');
  assert.equal(was.tokens.find((token) => token.form === 'fue').lemma, 'ser');
  assert.match(went.rule_overrides.fui, /ser\*\* and \*\*ir\*\* share one preterite/);
});

test('A2 explanations build for every drill without throwing', () => {
  for (const item of a2) {
    const wrong = check('xx', item, options);
    assert.doesNotThrow(() => buildExplanationRows(item, wrong, concepts, errorRules, curriculum.units), item.id);
  }
});
