import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildReaderLexicon, parseReaderPassage, mergeReaderLexicons } from '../app/reader-runtime.js';
import { createReaderDataLoader } from '../app/reader-data.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'data');
const SAMPLE_PATH = path.join(DATA, 'reader', 'samples.json');
const EXTRA_PATH = path.join(ROOT, 'tests', 'fixtures', 'reader-coverage-extra.json');
const REPORT_PATH = path.join(ROOT, 'reports', 'reader-lexicon-verification.md');

async function json(file) { return JSON.parse(await fs.readFile(file, 'utf8')); }
const sampleData = await json(SAMPLE_PATH);
const extras = await json(EXTRA_PATH);
const curriculum = await json(path.join(DATA, 'curriculum.json'));
const sentences = await json(path.join(DATA, 'sentences.json'));
const course = buildReaderLexicon(sentences, curriculum);

const fetchImpl = async (relativePath) => {
  const local = path.join(ROOT, relativePath.replace(/^\.\//u, ''));
  try {
    const content = await fs.readFile(local, 'utf8');
    return { ok: true, status: 200, json: async () => JSON.parse(content) };
  } catch (error) {
    return { ok: false, status: 404, json: async () => { throw error; } };
  }
};
const loader = createReaderDataLoader({
  fetchImpl,
  cacheStorage: { match: async () => ({}) },
  locationHref: 'https://reader-verification.invalid/',
});

const passages = [
  ...sampleData.samples.map((sample) => ({
    id: sample.id,
    genre: 'literary sample',
    title: sample.title,
    author: sample.author,
    text: sample.text,
    source: sample.source_url,
    license: sample.source_text_license,
  })),
  ...extras.passages.map((passage) => ({
    id: passage.id,
    genre: passage.genre,
    title: passage.title,
    author: passage.author,
    text: passage.text,
    source: passage.source_url,
    license: passage.license,
  })),
];

const results = [];
for (const passage of passages) {
  const dictionary = await loader.loadForText(passage.text);
  const lexicon = mergeReaderLexicons(dictionary, course);
  const model = parseReaderPassage(passage.text, lexicon);
  const glossed = model.words.filter((word) => word.entries.length > 0);
  const unknown = [];
  const unknownSet = new Set();
  for (const word of model.words) {
    if (!word.entries.length && !unknownSet.has(word.key)) {
      unknownSet.add(word.key);
      unknown.push(word.text);
    }
  }
  results.push({
    ...passage,
    tokenCount: model.words.length,
    glossedTokens: glossed.length,
    tokenCoverage: model.words.length ? glossed.length / model.words.length : 0,
    distinctCount: new Set(model.words.map((word) => word.key)).size,
    glossedDistinct: new Set(glossed.map((word) => word.key)).size,
    unknown,
  });
}

const tokenCount = results.reduce((sum, row) => sum + row.tokenCount, 0);
const glossedTokens = results.reduce((sum, row) => sum + row.glossedTokens, 0);
const literary = results.filter((row) => row.genre === 'literary sample');
const everyday = results.filter((row) => row.genre !== 'literary sample');
const everydayTokens = everyday.reduce((sum, row) => sum + row.tokenCount, 0);
const everydayGlossed = everyday.reduce((sum, row) => sum + row.glossedTokens, 0);
const pct = (value) => `${(value * 100).toFixed(1)}%`;
const lines = [
  '# Spanish Reader lexicon verification',
  '',
  `Generated from the local dictionary shards on ${new Date().toISOString()}. The build uses live Kaikki/Wiktionary Spanish entries and wordfreq Spanish ranking; see [CREDITS.md](../CREDITS.md) for attribution and source limitations.`,
  '',
  `- Passage set: ${results.length} independently sourced passages (${sampleData.samples.length} built-in excerpts, one Wikinoticias news paragraph, one Wikisource dialogue).`,
  `- All genres combined: ${glossedTokens} of ${tokenCount} word tokens glossed (${pct(tokenCount ? glossedTokens / tokenCount : 0)}).`,
  `- Non-literary news/dialogue fixtures: ${everydayGlossed} of ${everydayTokens} word tokens glossed (${pct(everydayTokens ? everydayGlossed / everydayTokens : 0)}). This small set is not a representative everyday-language corpus.`,
  `- Four literary samples: ${literary.reduce((sum, row) => sum + row.glossedTokens, 0)} of ${literary.reduce((sum, row) => sum + row.tokenCount, 0)} word tokens glossed (${pct(literary.reduce((sum, row) => sum + row.glossedTokens, 0) / Math.max(1, literary.reduce((sum, row) => sum + row.tokenCount, 0)))}).`,
  '',
  '## Passage results',
  '',
  '| Passage | Glossed tokens | Coverage | Distinct forms | Unglossed forms | Source / license |',
  '|---|---:|---:|---:|---|---|',
];
for (const row of results) {
  lines.push(`| ${row.title.replaceAll('|', '\\|')} | ${row.glossedTokens}/${row.tokenCount} | ${pct(row.tokenCoverage)} | ${row.glossedDistinct}/${row.distinctCount} | ${row.unknown.join(', ') || '—'} | [source](${row.source}) · ${row.license} |`);
}
lines.push(
  '',
  'Coverage counts Unicode word tokens including proper names as unglossed when detected; punctuation and numeric-only tokens are preserved by the Reader but excluded from word-token totals. This is a descriptive test set, not a general performance estimate. Literary sample coverage is reported separately and is not used to claim the ≥90% everyday-text target.',
  '',
  'News fixture license: Wikinoticias article page footer states CC BY 4.0 for post-2005 content; the site FAQ also displays legacy CC BY 2.5 information. The news excerpt is attributed to its page revision and the version nuance is preserved in the fixture. Dialogue and built-in Wikisource excerpts state CC BY-SA 4.0. No NASA article text is bundled because article-specific reuse permission was not established.',
);
await fs.mkdir(path.dirname(REPORT_PATH), { recursive: true });
await fs.writeFile(REPORT_PATH, `${lines.join('\n')}\n`, 'utf8');
console.log(JSON.stringify({
  report: REPORT_PATH,
  passages: results.map(({ id, tokenCount, glossedTokens, tokenCoverage, unknown }) => ({ id, tokenCount, glossedTokens, coverage: pct(tokenCoverage), unknown })),
  allPassages: { glossedTokens, tokenCount, coverage: pct(tokenCount ? glossedTokens / tokenCount : 0) },
  everyday: { glossedTokens: everydayGlossed, tokenCount: everydayTokens, coverage: pct(everydayTokens ? everydayGlossed / everydayTokens : 0) },
}, null, 2));
