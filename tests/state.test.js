import test from 'node:test';
import assert from 'node:assert/strict';
import { initialState, loadState, importState } from '../app/state.js';

function fakeStorage(value) {
  return { getItem: () => value };
}

test('new progress defaults to day colors', () => {
  assert.equal(initialState().settings.theme, 'day');
});

test('legacy progress without a theme safely defaults to day colors', () => {
  const state = loadState(fakeStorage(JSON.stringify({ settings: { strictAccents: true }, completed: {} })));
  assert.equal(state.settings.theme, 'day');
  assert.equal(state.settings.strictAccents, true);
});

test('night color preference is restored from saved progress and retained on import', () => {
  const saved = { settings: { theme: 'night' }, completed: {} };
  assert.equal(loadState(fakeStorage(JSON.stringify(saved))).settings.theme, 'night');
  assert.equal(importState(JSON.stringify({ version: 1, state: saved })).settings.theme, 'night');
});
