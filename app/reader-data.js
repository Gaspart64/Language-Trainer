const LETTER_RE = /^[a-zñ]$/u;
const TOKEN_RE = /[\p{L}\p{M}]+(?:['’][\p{L}\p{M}]+)*/gu;
const CLITICS = [
  ['melo', ['me', 'lo']], ['mela', ['me', 'la']], ['melos', ['me', 'los']], ['melas', ['me', 'las']],
  ['telo', ['te', 'lo']], ['tela', ['te', 'la']], ['telos', ['te', 'los']], ['telas', ['te', 'las']],
  ['selo', ['se', 'lo']], ['sela', ['se', 'la']], ['selos', ['se', 'los']], ['selas', ['se', 'las']],
  ['noslo', ['nos', 'lo']], ['nosla', ['nos', 'la']], ['noslos', ['nos', 'los']], ['noslas', ['nos', 'las']],
  ['oslo', ['os', 'lo']], ['osla', ['os', 'la']], ['oslos', ['os', 'los']], ['oslas', ['os', 'las']],
  ['me', ['me']], ['te', ['te']], ['se', ['se']], ['nos', ['nos']], ['os', ['os']],
  ['lo', ['lo']], ['la', ['la']], ['los', ['los']], ['las', ['las']],
];
const CONTRACTIONS = { al: ['a', 'el'], del: ['de', 'el'] };

export const normalizeReaderForm = (value = '') => String(value).normalize('NFC').toLocaleLowerCase('es').replace(/[’]/gu, "'");

export function readerShardKey(form) {
  const first = [...normalizeReaderForm(form)][0] || '';
  if (first === 'ñ') return 'ñ';
  const folded = first.normalize('NFD').replace(/[\u0300-\u036f]/gu, '');
  return LETTER_RE.test(folded) ? folded : 'other';
}

export function extractReaderTokens(text = '') {
  return [...String(text).normalize('NFC').matchAll(TOKEN_RE)].map(([surface]) => surface);
}

function removeSpanishAccent(value) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/gu, '').normalize('NFC');
}

function plausibleVerbBase(value) {
  const form = normalizeReaderForm(removeSpanishAccent(value));
  return form.length >= 2 && /(?:ar|er|ir|ando|iendo|yendo|ado|ido|to|so|cho|a|e|i|o|an|en|as|es|amos|emos|imos|aron|ieron|ó|ió)$/u.test(form);
}

export function candidateCliticParts(surface) {
  const form = normalizeReaderForm(surface);
  for (const [suffix, pronouns] of CLITICS) {
    if (!form.endsWith(suffix) || form.length <= suffix.length) continue;
    const base = removeSpanishAccent(form.slice(0, -suffix.length));
    if (plausibleVerbBase(base)) return [base, ...pronouns];
  }
  return [];
}

export function splitSpanishClitics(surface, hasForm) {
  const parts = candidateCliticParts(surface);
  if (!parts.length) return [];
  if (typeof hasForm === 'function' && !hasForm(parts[0])) return [];
  if (hasForm instanceof Set && !hasForm.has(parts[0])) return [];
  return parts;
}

export function contractionParts(surface) {
  return CONTRACTIONS[normalizeReaderForm(surface)]?.slice() || [];
}

function distinctLookupForms(text) {
  const forms = new Set(extractReaderTokens(text).map(normalizeReaderForm));
  for (const form of [...forms]) {
    const cliticParts = candidateCliticParts(form);
    if (cliticParts.length) for (const part of cliticParts) forms.add(part);
    const contraction = contractionParts(form);
    for (const part of contraction) forms.add(part);
  }
  return [...forms];
}

export function createReaderDataLoader({
  baseUrl = './data/reader/',
  fetchImpl = (...args) => globalThis.fetch(...args),
  cacheStorage = globalThis.caches,
  locationHref = () => globalThis.location?.href,
} = {}) {
  const jsonCache = new Map();
  const lemmaShards = new Map();
  let manifestPromise = null;
  const base = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;

  async function fetchJson(path) {
    const url = `${base}${path}`;
    if (jsonCache.has(url)) return jsonCache.get(url);
    const pending = Promise.resolve().then(async () => {
      const response = await fetchImpl(url, { cache: 'no-cache' });
      if (!response || !response.ok) throw new Error(`Dictionary request failed for ${path} (${response?.status ?? 'no response'}).`);
      return response.json();
    });
    jsonCache.set(url, pending);
    try {
      const value = await pending;
      jsonCache.set(url, Promise.resolve(value));
      return value;
    } catch (error) {
      jsonCache.delete(url);
      throw error;
    }
  }

  async function loadManifest() {
    if (!manifestPromise) {
      manifestPromise = fetchJson('manifest.json').then((value) => {
        if (value?.version !== 1 || !value.form_shards || !value.lemma_shards) throw new Error('The Reader dictionary manifest has an unsupported format.');
        return value;
      }).catch((error) => { manifestPromise = null; throw error; });
    }
    return manifestPromise;
  }

  async function hasCachedFiles(paths) {
    const currentHref = typeof locationHref === 'function' ? locationHref() : locationHref;
    if (!cacheStorage?.match || !currentHref) return false;
    try {
      const checks = await Promise.all(paths.map((path) => cacheStorage.match(new URL(`${base}${path}`, currentHref).href)));
      return checks.every(Boolean);
    } catch {
      return false;
    }
  }

  async function loadForText(text) {
    const manifest = await loadManifest();
    const formsToFind = distinctLookupForms(text);
    const keys = [...new Set(formsToFind.map(readerShardKey))].sort();
    const formPaths = keys.map((key) => manifest.form_shards[key]).filter(Boolean);
    const shardResults = await Promise.all(formPaths.map((path) => fetchJson(path)));
    const forms = new Map();
    for (const shard of shardResults) {
      for (const [surface, analyses] of Object.entries(shard.forms || {})) forms.set(surface, analyses);
    }
    const cached = await hasCachedFiles(['manifest.json', ...formPaths]);
    return {
      forms,
      lemmas: new Map(),
      phrases: new Map(),
      frequencies: new Map(),
      manifest,
      requestedFormShards: formPaths.slice(),
      offlineAvailable: cached,
      async loadLemmaDetails(lemma) {
        const normalized = normalizeReaderForm(lemma);
        const lemmaKey = readerShardKey(normalized);
        const path = manifest.lemma_shards[lemmaKey];
        if (!path) return [];
        let pending = lemmaShards.get(path);
        if (!pending) {
          pending = fetchJson(path);
          lemmaShards.set(path, pending);
        }
        let shard;
        try { shard = await pending; } catch (error) { lemmaShards.delete(path); throw error; }
        const details = shard.lemmas?.[normalized] || [];
        return Array.isArray(details) ? details : [];
      },
      async hasOfflineCopy() {
        return hasCachedFiles(['manifest.json', ...formPaths, ...lemmaShards.keys()]);
      },
    };
  }

  return { loadManifest, loadForText, fetchJson };
}
