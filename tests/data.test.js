import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { check } from '../app/checker.js';
import { normalizeCurriculum } from '../app/content.js';
import { isUnitUnlocked } from '../app/state.js';

const readJson = async (path) => JSON.parse(await readFile(new URL(path, import.meta.url), 'utf8'));
const sentences = await readJson('../data/sentences.json');
const curriculum = await readJson('../data/curriculum.json');

test('curriculum feed object is normalized to its units array', () => {
  assert.equal(normalizeCurriculum(curriculum), curriculum.units);
  assert.equal(normalizeCurriculum(curriculum.units), curriculum.units);
  assert.throws(() => normalizeCurriculum({ units: null }), /units array/);
});

test('unlock-all bypasses the previous-unit completion gate', () => {
  const units = curriculum.units;
  assert.equal(isUnitUnlocked('A1.2', units, sentences, { settings: { unlockAll: false }, completed: {} }), false);
  assert.equal(isUnitUnlocked('A1.2', units, sentences, { settings: { unlockAll: true }, completed: {} }), true);
});

test('all A1 units include at least forty drills', () => {
  for (const unit of curriculum.units.filter((item) => item.level === 'A1')) {
    assert.ok(sentences.filter((item) => item.unit === unit.id).length >= 40, unit.id);
  }
  assert.equal(new Set(sentences.map((item) => item.id)).size, sentences.length);
});

test('every shipped accepted translation passes the same checker used by the app', () => {
  for (const sentence of sentences) {
    for (const answer of sentence.es) {
      assert.equal(check(answer, sentence).correct, true, `${sentence.id}: ${answer}`);
    }
  }
});

test('each populated sentence concept is introduced by its unit or earlier', () => {
  for (const sentence of sentences) {
    const at = curriculum.units.findIndex((unit) => unit.id === sentence.unit);
    assert.ok(at >= 0, sentence.id);
    const introduced = new Set(curriculum.units.slice(0, at + 1).flatMap((unit) => unit.concepts_introduced));
    assert.ok(introduced.has(sentence.concept), `${sentence.id}: ${sentence.concept}`);
  }
});
