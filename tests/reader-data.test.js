import test from 'node:test';
import assert from 'node:assert/strict';
import { createReaderDataLoader, readerShardKey, splitSpanishClitics, contractionParts } from '../app/reader-data.js';

const shardNames = ['a', 'd', 'e', 'l', 'm'];
const manifest = {
  version: 1,
  form_shards: Object.fromEntries(shardNames.map((key) => [key, `shards/forms-${key}.json`])),
  lemma_shards: { d: 'shards/lemmas-d.json' },
};

function createMockLoader({ allCached = true } = {}) {
  const requests = [];
  const cached = new Set();
  const data = new Map([
    ['./data/reader/manifest.json', manifest],
    ...shardNames.map((key) => [`./data/reader/shards/forms-${key}.json`, { kind: 'forms', shard: key, forms: {} }]),
    ['./data/reader/shards/lemmas-d.json', { kind: 'lemmas', shard: 'd', lemmas: { dar: [{ pos: 'verb', gloss: 'to give', senses: [] }] } }],
  ]);
  const fetchImpl = async (url) => {
    requests.push(url);
    const normalized = url.replace(/^\.\//u, './');
    const value = data.get(normalized);
    if (!value) return { ok: false, status: 404, json: async () => ({}) };
    return { ok: true, status: 200, json: async () => value };
  };
  const cacheStorage = {
    match: async (url) => {
      if (allCached) return { url };
      return cached.has(url) ? { url } : null;
    },
  };
  return {
    requests,
    loader: createReaderDataLoader({ fetchImpl, cacheStorage, locationHref: 'https://example.test/app/' }),
  };
}

test('reader shard routing folds accents but keeps ñ separate', () => {
  assert.equal(readerShardKey('Árbol'), 'a');
  assert.equal(readerShardKey('Ñandú'), 'ñ');
  assert.equal(readerShardKey(''), 'other');
});

test('loader fetches only shards needed for passage forms and their clitic/contraction parts', async () => {
  const { loader, requests } = createMockLoader();
  const data = await loader.loadForText('¡Dámelo al del!');
  const formRequests = requests.filter((url) => url.includes('/forms-'));
  assert.deepEqual(formRequests.sort(), shardNames.map((key) => `./data/reader/shards/forms-${key}.json`).sort());
  assert.equal(new Set(formRequests).size, shardNames.length);
  assert.equal(data.requestedFormShards.length, shardNames.length);
  assert.equal(data.offlineAvailable, true);
  assert.deepEqual(splitSpanishClitics('dámelo', new Set(['da'])), ['da', 'me', 'lo']);
  assert.deepEqual(contractionParts('al'), ['a', 'el']);
  assert.deepEqual(contractionParts('del'), ['de', 'el']);
});

test('loader reuses fetched JSON and lazily loads each lemma shard once', async () => {
  const { loader, requests } = createMockLoader();
  const data = await loader.loadForText('Dámelo');
  await loader.loadForText('Dámelo');
  assert.equal(requests.filter((url) => url.endsWith('manifest.json')).length, 1);
  assert.equal(requests.filter((url) => url.includes('/forms-')).length, 3);
  assert.deepEqual(await data.loadLemmaDetails('dar'), [{ pos: 'verb', gloss: 'to give', senses: [] }]);
  assert.deepEqual(await data.loadLemmaDetails('dar'), [{ pos: 'verb', gloss: 'to give', senses: [] }]);
  assert.equal(requests.filter((url) => url.endsWith('lemmas-d.json')).length, 1);
  assert.equal(await data.hasOfflineCopy(), true);
});

test('loader does not claim an offline copy when a requested shard is missing from cache', async () => {
  const { loader } = createMockLoader({ allCached: false });
  const data = await loader.loadForText('al');
  assert.equal(data.offlineAvailable, false);
  assert.equal(await data.hasOfflineCopy(), false);
});
