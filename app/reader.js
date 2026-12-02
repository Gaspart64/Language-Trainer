import { escapeHtml } from './render.js';

const normalize = (value = '') => String(value).normalize('NFC').toLocaleLowerCase('es').replace(/[’]/g, "'");
const wordPattern = /^[\p{L}\p{M}]+(?:['’][\p{L}\p{M}]+)*$/u;
const DEFAULT_READER_PASSAGE = 'El libro es nuevo. La casa es pequeña.';

function canonicalFeatures(entry) {
  const aliases = {
    masc: 'gender=masc', masculine: 'gender=masc', fem: 'gender=fem', feminine: 'gender=fem',
    sing: 'number=sing', singular: 'number=sing', plur: 'number=plur', plural: 'number=plur',
    pres: 'tense=pres', present: 'tense=pres', pret: 'tense=pret', preterite: 'tense=pret',
    past: 'tense=past', impf: 'tense=impf', imperfect: 'tense=impf', fut: 'tense=fut', future: 'tense=fut',
    cond: 'tense=cond', conditional: 'tense=cond',
  };
  return `${entry.feats || ''}|${entry.gender || ''}`.split(/[|,]/u).map((part) => {
    const value = part.trim();
    if (!value) return '';
    const [rawKey, rawValue] = value.split('=');
    if (rawValue) {
      const key = rawKey.toLocaleLowerCase('en');
      const feature = rawValue.toLocaleLowerCase('en');
      if (key === 'gender') return `gender=${feature.startsWith('fem') ? 'fem' : 'masc'}`;
      if (key === 'number') return `number=${feature.startsWith('plur') ? 'plur' : 'sing'}`;
      if (key === 'person' || key === 'tense' || key === 'mood' || key === 'verbform' || key === 'case' || key === 'degree' || key === 'voice') return `${key}=${feature}`;
    }
    const alias = aliases[value.toLocaleLowerCase('en')];
    if (alias) return alias;
    if (/^[123]$/u.test(value)) return `person=${value}`;
    return value.toLocaleLowerCase('en');
  }).filter(Boolean).sort().join('|');
}

function addEntry(map, key, entry) {
  if (!key) return;
  const values = map.get(key) || [];
  const signature = `${normalize(entry.lemma)}|${entry.pos}|${entry.gloss}|${canonicalFeatures(entry)}`;
  const duplicateIndex = values.findIndex((value) => `${normalize(value.lemma)}|${value.pos}|${value.gloss}|${canonicalFeatures(value)}` === signature);
  if (duplicateIndex < 0) values.push(entry);
  else if (String(entry.feats).length > String(values[duplicateIndex].feats).length) values[duplicateIndex] = entry;
  map.set(key, values);
}

function tokenGlossEntry(token, glossByLemma) {
  const form = normalize(token.form || '');
  const lemma = normalize(token.lemma || token.form || '');
  const isDeterminer = String(token.pos || '').toUpperCase() === 'DET';
  const definition = (isDeterminer && glossByLemma.get(form)) || glossByLemma.get(lemma) || glossByLemma.get(form);
  if (!definition) return null;
  if (isDeterminer && ['el', 'la', 'los', 'las'].includes(form)) {
    const feminine = ['la', 'las'].includes(form) || (form === 'el' && /(?:^|[|=])(?:Fem|Gender=Fem)(?:$|[|=])/i.test(token.feats || ''));
    return { ...definition, gloss: `the (${feminine ? 'feminine' : 'masculine'} article)` };
  }
  if (isDeterminer && ['un', 'una', 'unos', 'unas'].includes(form)) {
    const feminine = ['una', 'unas'].includes(form);
    return { ...definition, gloss: `a/an (${feminine ? 'feminine' : 'masculine'} article)` };
  }
  return definition;
}

export function buildReaderLexicon(sentences = [], curriculum = []) {
  const units = Array.isArray(curriculum) ? curriculum : curriculum?.units || [];
  const glossByLemma = new Map();
  for (const unit of units) {
    for (const item of unit.new_lemmas || []) {
      const lemma = normalize(item.lemma || '');
      const gloss = String(item.gloss || '').trim();
      if (lemma && gloss && !glossByLemma.has(lemma)) glossByLemma.set(lemma, item);
    }
  }

  const forms = new Map();
  const lemmas = new Map();
  const phrases = new Map();
  const frequencies = new Map();

  for (const [lemma, item] of glossByLemma) {
    const entry = {
      lemma: String(item.lemma).normalize('NFC'),
      gloss: String(item.gloss).trim(),
      pos: item.pos || '',
      gender: item.gender || '',
      feats: '',
    };
    if (lemma.includes(' ')) addEntry(phrases, lemma, entry);
    else addEntry(lemmas, lemma, entry);
  }

  for (const sentence of sentences) {
    let previousMultiword = null;
    for (const token of sentence.tokens || []) {
      const form = normalize(token.form || '');
      const lemma = normalize(token.lemma || token.form || '');
      if (!form || !lemma) continue;
      const definition = tokenGlossEntry(token, glossByLemma);
      if (!definition?.gloss) continue;
      const entry = {
        lemma: String(token.lemma || token.form).normalize('NFC'),
        gloss: String(definition.gloss).trim(),
        pos: token.pos || definition.pos || '',
        gender: definition.gender || '',
        feats: String(token.feats || ''),
      };
      if (lemma.includes(' ')) {
        addEntry(phrases, lemma, entry);
        if (previousMultiword !== lemma) frequencies.set(lemma, (frequencies.get(lemma) || 0) + 1);
        previousMultiword = lemma;
        continue;
      }
      previousMultiword = null;
      addEntry(forms, form, entry);
      frequencies.set(form, (frequencies.get(form) || 0) + 1);
    }
  }

  return { forms, lemmas, phrases, frequencies };
}

function matchPhrase(chunks, start, phrase) {
  const words = phrase.split(' ');
  const matched = [];
  let cursor = start;
  for (let index = 0; index < words.length; index += 1) {
    const chunk = chunks[cursor];
    if (!chunk || !wordPattern.test(chunk) || normalize(chunk) !== words[index]) return null;
    matched.push(chunk);
    cursor += 1;
    if (index < words.length - 1) {
      const whitespace = chunks[cursor];
      if (!whitespace || !/^\s+$/u.test(whitespace)) return null;
      matched.push(whitespace);
      cursor += 1;
    }
  }
  return { end: cursor, text: matched.join('') };
}

export function parseReaderPassage(text, lexicon) {
  const chunks = String(text || '').match(/[\p{L}\p{M}]+(?:['’][\p{L}\p{M}]+)*|\s+|[^\p{L}\p{M}\s]+/gu) || [];
  const phraseKeys = [...(lexicon?.phrases?.keys?.() || [])].sort((a, b) => b.split(' ').length - a.split(' ').length);
  const parts = [];
  const words = [];
  let cursor = 0;

  while (cursor < chunks.length) {
    const chunk = chunks[cursor];
    if (!wordPattern.test(chunk)) {
      parts.push({ type: 'text', text: chunk });
      cursor += 1;
      continue;
    }

    let phraseMatch = null;
    let phraseKey = '';
    for (const key of phraseKeys) {
      phraseMatch = matchPhrase(chunks, cursor, key);
      if (phraseMatch) { phraseKey = key; break; }
    }

    const key = phraseMatch ? phraseKey : normalize(chunk);
    const surface = phraseMatch?.text || chunk;
    const entries = phraseMatch
      ? (lexicon.phrases.get(phraseKey) || [])
      : (lexicon.forms.get(key) || lexicon.lemmas.get(key) || []);
    const frequency = lexicon.frequencies.get(key) || lexicon.frequencies.get(normalize(entries[0]?.lemma || '')) || 0;
    const word = { type: 'word', index: words.length, key, text: surface, entries, frequency };
    parts.push(word);
    words.push(word);
    cursor = phraseMatch?.end || cursor + 1;
  }

  return { parts, words };
}

export function revealedReaderWordKeys(model, helperPercent) {
  const percentage = Math.max(0, Math.min(100, Number(helperPercent) || 0));
  const unique = new Map();
  for (const word of model?.words || []) {
    if (!word.entries.length || unique.has(word.key)) continue;
    unique.set(word.key, word.frequency || 0);
  }
  const ranked = [...unique.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'es'));
  const count = percentage === 0 ? 0 : Math.ceil(ranked.length * percentage / 100);
  return new Set(ranked.slice(0, count).map(([key]) => key));
}

const POS_LABELS = {
  ADJ: 'adjective', ADP: 'preposition', ADV: 'adverb', AUX: 'auxiliary verb', CONJ: 'conjunction',
  CCONJ: 'coordinating conjunction', DET: 'determiner', INTJ: 'interjection', NOUN: 'noun',
  NUM: 'number', PART: 'particle', PRON: 'pronoun', PROPN: 'proper noun', SCONJ: 'subordinating conjunction',
  VERB: 'verb',
};

export function formatReaderMorphology(entry) {
  if (!entry) return '';
  const labels = [];
  const pos = POS_LABELS[String(entry.pos || '').toUpperCase()];
  if (pos) labels.push(pos);
  const features = `${entry.feats || ''}|${entry.gender || ''}`;
  if (/(?:^|[|=])Masc(?:uline)?(?:$|[|=])/i.test(features)) labels.push('masculine');
  else if (/(?:^|[|=])Fem(?:inine)?(?:$|[|=])/i.test(features)) labels.push('feminine');
  if (/(?:^|[|=])Plur(?:al)?(?:$|[|=])/i.test(features)) labels.push('plural');
  else if (/(?:^|[|=])Sing(?:ular)?(?:$|[|=])/i.test(features)) labels.push('singular');
  const person = features.match(/Person[=:]([123])/i)?.[1] || features.match(/(?:^|\|)([123])(?:\||$)/)?.[1];
  if (person) labels.push(`${({ 1: 'first', 2: 'second', 3: 'third' })[person]} person`);
  if (/(?:Tense[=:])?(?:Pres|Present)\b/i.test(features)) labels.push('present');
  else if (/(?:Tense[=:])?(?:Pret|Past|Preterite)\b/i.test(features)) labels.push('preterite');
  else if (/(?:Tense[=:])?(?:Impf|Imperfect)\b/i.test(features)) labels.push('imperfect');
  else if (/(?:Tense[=:])?(?:Fut|Future)\b/i.test(features)) labels.push('future');
  else if (/(?:Tense[=:])?(?:Cond|Conditional)\b/i.test(features)) labels.push('conditional');
  if (/Mood[=:]Sub/i.test(features)) labels.push('subjunctive');
  if (/VerbForm[=:]Inf|(?:^|\|)Inf(?:$|\|)/i.test(features)) labels.push('infinitive');
  return labels.join(' · ');
}

function passageHtml(model, revealed, selectedIndex) {
  return model.parts.map((part) => {
    if (part.type === 'text') return escapeHtml(part.text);
    const gloss = part.entries[0]?.gloss || '';
    const isRevealed = Boolean(gloss && revealed.has(part.key));
    const isSelected = part.index === selectedIndex;
    const label = part.entries.length
      ? `Show dictionary details for ${part.text}`
      : `Check ${part.text}; no bundled glossary entry yet`;
    return `<span class="reader-word-wrap"><button class="reader-word${isRevealed ? ' is-revealed' : ''}${isSelected ? ' is-selected' : ''}${part.entries.length ? '' : ' is-unknown'}" type="button" data-reader-word="${part.index}" aria-pressed="${isSelected}" aria-label="${escapeHtml(label)}">${escapeHtml(part.text)}</button>${isRevealed ? `<span class="reader-gloss" lang="en">${escapeHtml(gloss)}</span>` : ''}</span>`;
  }).join('');
}

function vocabularyHtml(model, revealed, selectedIndex) {
  const seen = new Set();
  const entries = [];
  for (const word of model.words) {
    if (!word.entries.length || !revealed.has(word.key) || seen.has(word.key)) continue;
    seen.add(word.key);
    entries.push(word);
  }
  if (!entries.length) return '<p class="reader-empty-note">Raise the helper to reveal glosses for known words.</p>';
  return entries.map((word) => `<button class="reader-vocab-row${word.index === selectedIndex ? ' is-selected' : ''}" type="button" data-reader-vocab-word="${word.index}" aria-pressed="${word.index === selectedIndex}"><span lang="es">${escapeHtml(word.text)}</span><span aria-hidden="true">→</span><strong>${escapeHtml(word.entries[0].gloss)}</strong></button>`).join('');
}

function detailsHtml(word) {
  if (!word) return '<p class="reader-empty-note">Tap a Spanish word to see its lemma, English gloss, and any available grammar details.</p>';
  if (!word.entries.length) return `<p class="reader-selected-form" lang="es">${escapeHtml(word.text)}</p><p class="reader-empty-note">This word is outside the app’s current offline course glossary, so no English meaning is shown.</p>`;
  const readingCount = new Set(word.entries.map((entry) => `${normalize(entry.lemma)}|${entry.pos}|${entry.gloss}`)).size;
  const alternatives = readingCount > 1 ? '<p class="reader-ambiguity">This spelling has more than one possible reading. Use the sentence context to choose.</p>' : '';
  const entries = word.entries.map((entry) => {
    const morphology = formatReaderMorphology(entry) || 'course vocabulary';
    return `<article class="reader-entry"><span class="reader-lemma" lang="es">${escapeHtml(entry.lemma)}</span><strong>${escapeHtml(entry.gloss)}</strong><small>${escapeHtml(morphology)}</small></article>`;
  }).join('');
  return `<p class="reader-selected-form" lang="es">${escapeHtml(word.text)}</p>${alternatives}${entries}`;
}

export function mountInterlinearReader(app, { sentences = [], curriculum = [], onHome = () => {}, showToast = () => {} } = {}) {
  const lexicon = buildReaderLexicon(sentences, curriculum);
  let sourceText = DEFAULT_READER_PASSAGE;
  let model = null;
  let helperPercent = 30;
  let selectedIndex = null;

  app.innerHTML = `<section class="reader-page">
    <div class="reader-heading"><button class="text-link" id="reader-home" type="button">← Home</button><p class="eyebrow">Spanish · Interlinear Reader</p><h1>Read Spanish word by word.</h1><p>Paste a short passage. The helper reveals familiar English glosses first while keeping the Spanish word order intact.</p></div>
    <form class="reader-input-card" id="reader-form">
      <label for="reader-input">Spanish passage</label>
      <textarea id="reader-input" maxlength="1500" rows="5" spellcheck="false" autocapitalize="sentences" placeholder="Paste up to 1,500 characters of Spanish text">${escapeHtml(sourceText)}</textarea>
      <div class="reader-input-footer"><span id="reader-char-count" aria-live="polite">${sourceText.length} / 1,500</span><button class="primary-button" type="submit">Read</button></div>
      <div class="reader-examples"><span>Try a sample:</span><button class="text-link" id="reader-example" type="button">A1 · El libro es nuevo.</button></div>
    </form>
    <section class="reader-workspace" aria-label="Interlinear reading tools">
      <div class="reader-helper-control"><label for="reader-helper">Helper</label><input id="reader-helper" type="range" min="0" max="100" step="5" value="30" disabled><output id="reader-helper-value" for="reader-helper">30%</output><span id="reader-match-count" class="reader-match-count">Read a passage to begin.</span></div>
      <div class="reader-columns">
        <section class="reader-text-panel" aria-labelledby="reader-output-title"><div class="reader-panel-heading"><div><p class="eyebrow">Text</p><h2 id="reader-output-title" tabindex="-1">Your passage</h2></div></div><p class="reader-text" id="reader-display" lang="es">Read a passage above to see the interlinear view.</p></section>
        <aside class="reader-sidebar"><section class="reader-detail-panel" aria-labelledby="reader-detail-title"><h3 id="reader-detail-title">Word study</h3><div id="reader-details"><p class="reader-empty-note">Tap a Spanish word to see its lemma, English gloss, and any available grammar details.</p></div></section><section class="reader-vocabulary-panel" aria-labelledby="reader-vocabulary-title"><h3 id="reader-vocabulary-title">Words in English</h3><div id="reader-vocabulary"><p class="reader-empty-note">Glossed words will appear here as the helper reveals them.</p></div></section></aside>
      </div>
    </section>
    <p class="reader-disclaimer">Works offline using the app’s current A1 course vocabulary. Unknown words remain visible but unglossed; a word may have several possible readings. Course vocabulary is awaiting tutor review.</p>
  </section>`;

  const input = app.querySelector('#reader-input');
  const count = app.querySelector('#reader-char-count');
  const display = app.querySelector('#reader-display');
  const details = app.querySelector('#reader-details');
  const vocabulary = app.querySelector('#reader-vocabulary');
  const helper = app.querySelector('#reader-helper');
  const helperValue = app.querySelector('#reader-helper-value');
  const matchCount = app.querySelector('#reader-match-count');

  app.querySelector('#reader-home').addEventListener('click', onHome);
  input.addEventListener('input', () => { count.textContent = `${input.value.length} / 1,500`; });
  app.querySelector('#reader-example').addEventListener('click', () => {
    input.value = DEFAULT_READER_PASSAGE;
    count.textContent = `${input.value.length} / 1,500`;
    input.focus();
  });
  app.querySelector('#reader-form').addEventListener('submit', (event) => {
    event.preventDefault();
    if (!input.value.trim()) { showToast('Paste a Spanish passage before reading.'); input.focus(); return; }
    sourceText = input.value;
    model = parseReaderPassage(sourceText, lexicon);
    helperPercent = 30;
    selectedIndex = null;
    helper.value = String(helperPercent);
    helper.disabled = false;
    helperValue.value = `${helperPercent}%`;
    renderResults();
    app.querySelector('#reader-output-title').focus();
  });
  helper.addEventListener('input', () => {
    helperPercent = Number(helper.value);
    helperValue.value = `${helperPercent}%`;
    renderResults();
  });
  display.addEventListener('click', (event) => {
    const button = event.target.closest('[data-reader-word]');
    if (button) selectWord(Number(button.dataset.readerWord));
  });
  vocabulary.addEventListener('click', (event) => {
    const button = event.target.closest('[data-reader-vocab-word]');
    if (button) selectWord(Number(button.dataset.readerVocabWord));
  });

  function selectWord(index) {
    selectedIndex = Number.isInteger(index) ? index : null;
    renderSelection();
  }

  function renderSelection() {
    const selected = model?.words[selectedIndex] || null;
    for (const button of display.querySelectorAll('[data-reader-word]')) {
      const isSelected = Number(button.dataset.readerWord) === selectedIndex;
      button.classList.toggle('is-selected', isSelected);
      button.setAttribute('aria-pressed', String(isSelected));
    }
    for (const button of vocabulary.querySelectorAll('[data-reader-vocab-word]')) {
      const isSelected = Number(button.dataset.readerVocabWord) === selectedIndex;
      button.classList.toggle('is-selected', isSelected);
      button.setAttribute('aria-pressed', String(isSelected));
    }
    details.innerHTML = detailsHtml(selected);
  }

  function renderResults() {
    if (!model) return;
    const revealed = revealedReaderWordKeys(model, helperPercent);
    const known = new Set(model.words.filter((word) => word.entries.length).map((word) => word.key));
    display.innerHTML = passageHtml(model, revealed, selectedIndex);
    vocabulary.innerHTML = vocabularyHtml(model, revealed, selectedIndex);
    matchCount.textContent = `${revealed.size} of ${known.size} known word${known.size === 1 ? '' : 's'} revealed`;
    renderSelection();
  }
}
