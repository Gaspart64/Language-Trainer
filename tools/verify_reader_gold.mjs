import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildReaderLexicon, parseReaderPassage, mergeReaderLexicons, normalizeReaderForm } from '../app/reader-runtime.js';
import { createReaderDataLoader } from '../app/reader-data.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FIXTURE = path.join(ROOT, 'tests', 'fixtures', 'reader-gold.json');
const REPORT = path.join(ROOT, 'reports', 'reader-gold-verification.md');
const gold = JSON.parse(await fs.readFile(FIXTURE, 'utf8'));
const curriculum = JSON.parse(await fs.readFile(path.join(ROOT, 'data', 'curriculum.json'), 'utf8'));
const sentences = JSON.parse(await fs.readFile(path.join(ROOT, 'data', 'sentences.json'), 'utf8'));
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
const loader = createReaderDataLoader({ fetchImpl, cacheStorage: null, locationHref: '' });
const normalizeGloss = (value) => String(value || '').trim().toLocaleLowerCase('en').replace(/\s+/gu, ' ');
const rows = [];
for (const item of gold.sentences) {
  const dictionary = await loader.loadForText(item.sentence);
  const lexicon = mergeReaderLexicons(dictionary, course);
  const model = parseReaderPassage(item.sentence, lexicon);
  const target = normalizeReaderForm(item.target);
  const word = model.words.find((part) => normalizeReaderForm(part.text) === target || part.key === target);
  const actual = word?.entries?.[0] || null;
  const actualGloss = actual?.formGloss || actual?.gloss || '';
  const lemmaOk = normalizeReaderForm(actual?.lemma || '') === normalizeReaderForm(item.lemma);
  const posOk = String(actual?.pos || '').toLocaleLowerCase('en') === item.pos.toLocaleLowerCase('en');
  const acceptedGlosses = [item.gloss, ...(item.gloss_alternates || [])].map(normalizeGloss);
  const glossOk = acceptedGlosses.includes(normalizeGloss(actualGloss));
  rows.push({ ...item, acceptedGlosses: [item.gloss, ...(item.gloss_alternates || [])], actualLemma: actual?.lemma || '', actualPos: actual?.pos || '', actualGloss, lemmaOk, posOk, glossOk, found: Boolean(word), readingCount: word?.readingCount || 0 });
}
const count = rows.length;
const rate = (key) => rows.filter((row) => row[key]).length;
const percentage = (n) => `${(100 * n / Math.max(1, count)).toFixed(1)}%`;
const failures = rows.filter((row) => !row.lemmaOk || !row.posOk || !row.glossOk);
const tagNames = [...new Set(rows.flatMap((row) => row.tags))].sort();
const lines = [
  '# Reader gold-set verification',
  '',
  `Generated ${new Date().toISOString()} from the local generated Reader dictionary and the human-authored fixture at [reader-gold.json](../tests/fixtures/reader-gold.json). This is an evaluation set, not a training source.`,
  '',
  `The set contains ${count} sentences. It includes present, preterite, imperfect, future, conditional, subjunctive, infinitive, gerund, participle, plural and agreement examples; clitics, al/del contractions, multiword expressions, pro-drop, and ambiguous *fue*, *vino*, *sé*, *ha*, *hay*, *como*, and *trabajo*.`,
  '',
  `- Lemma accuracy: ${rate('lemmaOk')}/${count} (${percentage(rate('lemmaOk'))}).`,
  `- Part-of-speech accuracy: ${rate('posOk')}/${count} (${percentage(rate('posOk'))}).`,
  `- Form-gloss accuracy: ${rate('glossOk')}/${count} (${percentage(rate('glossOk'))}).`,
  `- Joint exact accuracy: ${rows.filter((row) => row.lemmaOk && row.posOk && row.glossOk).length}/${count} (${percentage(rows.filter((row) => row.lemmaOk && row.posOk && row.glossOk).length)}).`,
  '- Gloss accuracy accepts only the primary expected gloss or a human-authored `gloss_alternates` synonym in the gold fixture; lemmas and parts of speech remain exact.',
  '',
  '## Failures',
  '',
];
if (!failures.length) lines.push('No mismatches.');
else {
  lines.push('| Sentence / target | Expected lemma · POS · form gloss | Actual selected reading | Failed checks |');
  lines.push('|---|---|---|---|');
  for (const row of failures) {
    const checks = [!row.found && 'target missing', !row.lemmaOk && 'lemma', !row.posOk && 'POS', !row.glossOk && 'form gloss'].filter(Boolean).join(', ');
    lines.push(`| ${row.sentence.replaceAll('|', '\\|')} (**${row.target}**) | ${row.lemma} · ${row.pos} · ${row.acceptedGlosses.join(' / ')} | ${row.actualLemma || '—'} · ${row.actualPos || '—'} · ${row.actualGloss || '—'} | ${checks} |`);
  }
}
lines.push('', '## Per-category scores', '');
for (const tag of tagNames) {
  const group = rows.filter((row) => row.tags.includes(tag));
  const correct = group.filter((row) => row.lemmaOk && row.posOk && row.glossOk).length;
  lines.push(`- ${tag}: ${correct}/${group.length} joint exact (${(100 * correct / group.length).toFixed(1)}%).`);
}
lines.push('', 'A miss is reported, not silently corrected. Rule-based English inflection can be semantically approximate, and Kaikki may omit a clitic-attached form; these are intended weak spots for the review CSV workflow.');
await fs.mkdir(path.dirname(REPORT), { recursive: true });
await fs.writeFile(REPORT, `${lines.join('\n')}\n`, 'utf8');
const summary = {
  report: REPORT,
  sentences: count,
  lemma: { correct: rate('lemmaOk'), accuracy: percentage(rate('lemmaOk')) },
  partOfSpeech: { correct: rate('posOk'), accuracy: percentage(rate('posOk')) },
  formGloss: { correct: rate('glossOk'), accuracy: percentage(rate('glossOk')) },
  jointFailures: failures.length,
};
console.log(JSON.stringify(summary, null, 2));
if (count < 60) process.exitCode = 1;
