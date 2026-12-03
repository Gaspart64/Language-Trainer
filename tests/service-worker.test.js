import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';

async function loadWorker() {
  const source = await fs.readFile(new URL('../service-worker.js', import.meta.url), 'utf8');
  const handlers = new Map();
  const stored = new Map();
  let offline = false;
  const cacheName = 'esdrills-v6';
  const cache = {
    addAll: async () => {},
    put: async (request, response) => stored.set(typeof request === 'string' ? request : request.url, await response.text()),
    match: async (request) => {
      const key = typeof request === 'string' ? request : request.url;
      return stored.has(key) ? new Response(stored.get(key)) : undefined;
    },
  };
  const self = {
    location: { origin: 'https://reader.example.test' },
    clients: { claim: async () => {} },
    skipWaiting: async () => {},
    addEventListener: (type, listener) => handlers.set(type, listener),
  };
  const caches = {
    open: async (name) => { assert.equal(name, cacheName); return cache; },
    match: (request) => cache.match(request),
    keys: async () => [cacheName],
    delete: async () => true,
  };
  const context = vm.createContext({
    self,
    caches,
    URL,
    Response,
    fetch: async () => {
      if (offline) throw new Error('offline');
      return new Response('{"forms":{"casa":[]}}', { status: 200, headers: { 'content-type': 'application/json' } });
    },
  });
  vm.runInContext(source, context, { filename: 'service-worker.js' });
  return { handlers, stored, setOffline: (value) => { offline = value; } };
}

function fetchEvent(handler, url) {
  const event = {
    request: { method: 'GET', url, mode: 'cors' },
    respondWith(promise) { this.response = promise; },
  };
  handler(event);
  return event.response;
}

test('service worker persists a dictionary shard before returning it and serves the copy offline', async () => {
  const worker = await loadWorker();
  const url = 'https://reader.example.test/data/reader/shards/forms-c.json';
  const online = await fetchEvent(worker.handlers.get('fetch'), url);
  assert.equal(await online.text(), '{"forms":{"casa":[]}}');
  assert.equal(worker.stored.get(url), '{"forms":{"casa":[]}}');

  worker.setOffline(true);
  const offline = await fetchEvent(worker.handlers.get('fetch'), url);
  assert.equal(await offline.text(), '{"forms":{"casa":[]}}');
});
