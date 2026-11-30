import { check } from './checker.js';
import { normalizeCurriculum } from './content.js';
import { loadState, saveState, completionRate, isUnitUnlocked, recordCompletion, recordError, recordCleanQueueSuccess, exportState, importState } from './state.js';
import { buildWordHints, buildExplanationRows } from './learning-aids.js';

const app = document.querySelector('#app');
const toast = document.querySelector('#toast');
let state = loadState();
let curriculum = [];
let sentences = [];
let concepts = {};
let errorRules = {};
let active = null;
let current = null;
let answerState = null;
let placementMode = false;

const save = () => saveState(state);
const safe = (text) => String(text ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const showToast = (message) => { toast.textContent = message; toast.classList.add('visible'); setTimeout(() => toast.classList.remove('visible'), 2600); };
const unitMeta = (unitId) => curriculum.find((u) => u.id === unitId);

async function boot() {
  try {
    const [curriculumData, sentenceData, conceptData, errorRuleData] = await Promise.all([
      fetch('./data/curriculum.json').then((r) => r.json()),
      fetch('./data/sentences.json').then((r) => r.json()),
      fetch('./data/concepts.json').then((r) => r.json()),
      fetch('./data/error_rules.json').then((r) => r.json()),
    ]);
    curriculum = normalizeCurriculum(curriculumData);
    sentences = sentenceData;
    concepts = conceptData;
    errorRules = errorRuleData;
    document.querySelector('#settings-open').addEventListener('click', renderSettings);
    renderHome();
  } catch (error) {
    app.innerHTML = `<section class="empty-state"><h1>Learning files are not available yet</h1><p>${safe(error.message)}</p><p>Check that the site is being served from its project root.</p></section>`;
  }
}

function visibleSentences(unitId = null) {
  return sentences.filter((item) => {
    if (item.review?.status === 'rejected') return false;
    if (unitId && item.unit !== unitId) return false;
    if (state.settings.approvedOnly && item.review?.status !== 'human_approved') return false;
    if (!state.settings.showUnreviewed && item.review?.status !== 'human_approved') return false;
    return true;
  });
}

function renderHome() {
  active = null;
  placementMode = false;
  const levels = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
  const cards = levels.map((level) => {
    const units = curriculum.filter((unit) => unit.level === level);
    const unitRows = units.map((unit) => {
      const count = sentences.filter((item) => item.unit === unit.id).length;
      const unlocked = isUnitUnlocked(unit.id, curriculum, sentences, state) && count > 0;
      const pct = Math.round(completionRate(unit.id, sentences, state) * 100);
      const status = unlocked ? `${pct}%` : 'Locked';
      const unitSentences = sentences.filter((item) => item.unit === unit.id);
      const approved = unitSentences.filter((item) => item.review?.status === 'human_approved').length;
      const reviewed = count ? Math.round(approved / count * 100) : 0;
      return `<button class="unit-row ${unlocked ? '' : 'locked'}" data-unit="${safe(unit.id)}" ${unlocked ? '' : 'disabled'}>
        <span class="unit-number">${safe(unit.id)}</span><span class="unit-title">${safe(unit.title)}<small class="unit-review">${count ? `${reviewed}% human-approved` : 'Content not populated'}</small></span>
        <span class="unit-count">${count} sentences</span><span class="unit-progress">${status}</span>
      </button>`;
    }).join('');
    const levelSentences = sentences.filter((item) => item.level === level);
    const approved = levelSentences.filter((item) => item.review?.status === 'human_approved').length;
    return `<section class="level-section"><header class="level-heading"><h2>${level}</h2><span>${units.length} units · ${approved}/${levelSentences.length} human-approved</span></header><div class="unit-list">${unitRows}</div></section>`;
  }).join('');

  const placementReady = sentences.filter((item) => ['A1','A2','B1','C1'].includes(item.level)).length >= 10 && ['A1','A2','B1','C1'].every((level) => sentences.some((item) => item.level === level));
  app.innerHTML = `<section class="home-intro"><p class="eyebrow">Spanish, made active</p><h1>Write the sentence.<br><em>Learn by composing.</em></h1><p>Translate from English into Latin American Spanish. New material follows what you have already practiced; missed forms return in new contexts.</p>
    <div class="home-actions"><button class="primary-button" id="start-next">Continue learning</button><button class="secondary-button" id="placement" ${placementReady ? '' : 'disabled'} title="Available once A1, A2, B1, and C1 sample items are populated">Placement check</button><span class="queue-count">Repete queue <strong>${state.queue.length}</strong></span></div></section>
    <section class="curriculum">${cards}</section>`;
  document.querySelectorAll('[data-unit]').forEach((button) => button.addEventListener('click', () => startUnit(button.dataset.unit)));
  document.querySelector('#placement').addEventListener('click', startPlacement);
  document.querySelector('#start-next').addEventListener('click', () => {
    const first = curriculum.find((unit) => isUnitUnlocked(unit.id, curriculum, sentences, state));
    if (first) startUnit(first.id);
  });
}

function renderSettings() {
  active = null;
  app.innerHTML = `<section class="settings-page"><button class="text-link" id="back-home">← Home</button><p class="eyebrow">Your study space</p><h1>Settings</h1>
    <div class="settings-list">
      <label class="setting-row"><span><strong>Unlock all units</strong><small>Ignore the 80% completion gate.</small></span><input id="unlock-all" type="checkbox" ${state.settings.unlockAll ? 'checked' : ''}></label>
      <label class="setting-row"><span><strong>Show unreviewed sentences</strong><small>Items awaiting tutor review are currently ${state.settings.showUnreviewed ? 'included' : 'hidden'}.</small></span><input id="show-unreviewed" type="checkbox" ${state.settings.showUnreviewed ? 'checked' : ''}></label>
      <label class="setting-row"><span><strong>Approved only</strong><small>Practice only sentences a human reviewer has approved.</small></span><input id="approved-only" type="checkbox" ${state.settings.approvedOnly ? 'checked' : ''}></label>
      <label class="setting-row"><span><strong>Strict accents</strong><small>Accent differences count as errors.</small></span><input id="strict-accents" type="checkbox" ${state.settings.strictAccents ? 'checked' : ''}></label>
      <label class="setting-row"><span><strong>Prompt size</strong><select id="font-size"><option value="0.9">Compact</option><option value="1">Default</option><option value="1.18">Large</option><option value="1.35">Extra large</option></select></label>
    </div>
    <div class="settings-tools"><button id="export-progress" class="secondary-button">Export progress JSON</button><label class="secondary-button file-button">Import progress JSON<input id="import-progress" type="file" accept="application/json,.json" hidden></label>
    <button id="export-proposals" class="secondary-button">Export valid-answer proposals CSV</button><button id="export-reports" class="secondary-button">Export problem reports CSV</button><label class="secondary-button file-button">Import review CSV<input id="import-review" type="file" accept=".csv,text/csv" hidden></label><button id="reset-progress" class="danger-button">Reset progress</button></div>
    <p class="settings-note">Review approvals are stored per sentence. Importing a tutor's CSV can change review status; this static app never calls an LLM or remote API.</p></section>`;
  document.querySelector('#back-home').addEventListener('click', renderHome);
  for (const [id, key] of [['unlock-all', 'unlockAll'], ['show-unreviewed', 'showUnreviewed'], ['approved-only', 'approvedOnly'], ['strict-accents', 'strictAccents']]) {
    document.getElementById(id).addEventListener('change', (event) => {
      state.settings[key] = event.target.checked;
      save();
      if (key === 'unlockAll') {
        renderHome();
        showToast(state.settings.unlockAll ? 'All populated units are now available.' : 'The 80% unit gate is active again.');
      } else renderSettings();
    });
  }
  const size = document.querySelector('#font-size'); size.value = String(state.settings.fontSize || 1);
  size.addEventListener('change', () => { state.settings.fontSize = Number(size.value); document.documentElement.style.setProperty('--prompt-scale', state.settings.fontSize); save(); });
  document.querySelector('#export-progress').addEventListener('click', () => download('esdrills-progress.json', exportState(state), 'application/json'));
  document.querySelector('#import-progress').addEventListener('change', async (event) => {
    try { state = importState(await event.target.files[0].text()); save(); showToast('Progress imported.'); renderHome(); } catch (e) { showToast(e.message); }
  });
  document.querySelector('#export-proposals').addEventListener('click', () => exportRows('valid-answers.csv', ['sentence_id', 'answer', 'created_at'], state.validProposals.map((x) => [x.sentenceId, x.answer, x.createdAt])));
  document.querySelector('#export-reports').addEventListener('click', () => exportRows('problem-reports.csv', ['sentence_id', 'note', 'created_at'], state.problemReports.map((x) => [x.sentenceId, x.note, x.createdAt])));
  document.querySelector('#import-review').addEventListener('change', importReviewFile);
  document.querySelector('#reset-progress').addEventListener('click', () => {
    if (confirm('Reset all local progress, settings, queues, and tutor notes?')) {
      localStorage.removeItem('esdrills-progress-v1'); state = loadState(); renderHome();
    }
  });
}

function startUnit(unitId) {
  const available = visibleSentences(unitId);
  if (!available.length) { showToast('No sentences are available under the current review filters.'); return; }
  active = { unitId, list: available, index: 0 };
  placementMode = false;
  chooseNext();
}

function startPlacement() {
  const sample = sentences.filter((item) => ['A1', 'A2', 'B1', 'C1'].includes(item.level) && (!state.settings.approvedOnly || item.review?.status === 'human_approved'));
  if (sample.length < 10) { showToast('The placement check needs ten available sentences.'); return; }
  const selected = [];
  const bands = ['A1', 'A2', 'B1', 'C1'];
  for (const level of bands) {
    const candidates = sample.filter((item) => item.level === level);
    selected.push(...candidates.slice(0, Math.max(1, Math.round(10 / bands.length))));
  }
  active = { unitId: null, list: selected.slice(0, 10), index: 0 };
  placementMode = true;
  chooseNext();
}

function chooseNext() {
  answerState = null;
  const queueItem = state.queue.find((item) => item.dueAt <= Date.now() && state.seenOrder.length >= (item.afterCount || 0));
  if (queueItem) {
    const pool = sentences.filter((item) => item.id !== queueItem.sentenceId && item.concept === queueItem.concept && item.id !== state.seenOrder.at(-1));
    current = pool.length ? pool[0] : null;
    if (current) { renderDrill(); return; }
  }
  if (!active || active.index >= active.list.length) {
    if (placementMode) {
      const levelCounts = Object.create(null);
      const completedInPlacement = active?.list || [];
      for (const item of completedInPlacement) if (state.completed[item.id]?.clean) levelCounts[item.level] = (levelCounts[item.level] || 0) + 1;
      state.placement = { suggestedLevel: ['C1', 'B1', 'A2', 'A1'].find((level) => levelCounts[level]) || 'A1', completedAt: Date.now() };
      save();
      app.innerHTML = `<section class="empty-state"><p class="eyebrow">Placement check complete</p><h1>Suggested starting point: ${state.placement.suggestedLevel}</h1><p>This is only a suggestion. All units remain available according to your settings.</p><button class="primary-button" id="placement-home">Choose a unit</button></section>`;
      document.querySelector('#placement-home').addEventListener('click', renderHome);
      return;
    }
    renderHome(); return;
  }
  current = active.list[active.index++];
  if (current.id === state.seenOrder.at(-1) && active.list.length > 1) current = active.list[active.index++ % active.list.length];
  renderDrill();
}

function renderDrill() {
  if (!current) { showToast('No unused Repete variant is available for that item.'); renderHome(); return; }
  const meta = unitMeta(current.unit);
  const unitTitle = meta?.title || (placementMode ? 'Placement check' : current.unit);
  const reviewStatus = current.review?.status || 'machine_checked';
  const statusText = reviewStatus === 'human_approved' ? 'Human approved' : reviewStatus === 'machine_checked' ? 'Machine checks' : 'Pending review';
  app.innerHTML = `<section class="drill-shell">
    <div class="drill-top"><button class="text-link" id="drill-home">← Home</button><span class="review-badge ${reviewStatus === 'human_approved' ? 'approved' : ''}">${statusText}</span></div>
    <article class="drill-card">
      <div class="card-heading"><span>Español por Composición</span><span>${safe(current.level)} · Unit ${safe(current.unit)} — ${safe(unitTitle)}</span></div>
      <p class="prompt">${safe(current.en)}${current.hint ? ` <span class="hint">(${safe(current.hint)})</span>` : ''}</p>
      ${hintsHtml(current)}
      <form id="answer-form" class="answer-form" autocomplete="off"><label class="sr-only" for="answer-input">Spanish translation</label><input id="answer-input" name="answer" class="answer-input" autocapitalize="sentences" spellcheck="false" aria-describedby="feedback" ${answerState ? 'disabled' : ''}><button class="enter-button ${answerState && !answerState.result.correct ? 'wrong' : ''}" type="submit" aria-label="Submit answer">↵</button></form>
      <div class="accent-bar" aria-label="Spanish characters">${['á','é','í','ó','ú','ü','ñ','¿','¡'].map((char) => `<button type="button" data-char="${char}" aria-label="Insert ${char}">${char}</button>`).join('')}</div>
      <div id="feedback" class="feedback" aria-live="polite">${answerState ? feedbackHtml(answerState) : ''}</div>
      <div class="drill-actions"><button class="text-link" id="show-answer">Show answer</button><button class="text-link" id="report-problem">Report a problem</button>${answerState && !answerState.result.correct ? '<button class="text-link" id="valid-answer">My answer is also valid</button>' : ''}<button class="primary-button next-button" id="next" ${answerState ? '' : 'hidden'}>${placementMode ? 'Next placement item' : 'Next'} →</button></div>
    </article><div class="drill-foot"><span>${placementMode ? `Placement ${active.index} / ${active.list.length}` : `${safe(current.level)} · ${safe(current.unit)}`}</span><span>${sentences.filter((s) => s.unit === current.unit).length} sentences in unit</span></div>
  </section>`;
  const input = document.querySelector('#answer-input');
  document.querySelector('#drill-home').addEventListener('click', renderHome);
  document.querySelector('#answer-form').addEventListener('submit', (event) => { event.preventDefault(); if (!answerState) submitAnswer(input.value); else chooseNext(); });
  document.querySelector('#more-rule')?.addEventListener('click', () => {
    const detail = document.querySelector('.more-rule');
    detail.hidden = !detail.hidden;
  });
  document.querySelector('#next').addEventListener('click', chooseNext);
  document.querySelector('#show-answer').addEventListener('click', () => {
    if (!answerState) {
      const result = check('', current, { concepts, errorRules, strictAccents: state.settings.strictAccents });
      recordError(current, result, state); state.seenOrder.push(current.id); save();
      answerState = { answer: '', result, shown: true }; renderDrill();
    }
  });
  document.querySelector('#report-problem').addEventListener('click', () => {
    const note = prompt('What seems wrong with this sentence?');
    if (note?.trim()) { state.problemReports.push({ sentenceId: current.id, note: note.trim(), createdAt: new Date().toISOString() }); save(); showToast('Problem report saved locally.'); }
  });
  document.querySelector('#valid-answer')?.addEventListener('click', () => {
    state.validProposals.push({ sentenceId: current.id, answer: answerState.answer, createdAt: new Date().toISOString() }); save(); showToast('Proposal saved for your tutor.');
  });
  document.querySelectorAll('[data-char]').forEach((button) => button.addEventListener('click', () => {
    const char = button.dataset.char;
    const start = input.selectionStart ?? input.value.length;
    const end = input.selectionEnd ?? start;
    input.setRangeText(char, start, end, 'end'); input.focus();
  }));
  input.addEventListener('input', () => {
    const end = input.selectionStart ?? input.value.length;
    if (input.value.slice(0, end).endsWith('n~')) {
      const start = end - 2;
      input.value = `${input.value.slice(0, start)}ñ${input.value.slice(end)}`;
      input.setSelectionRange(start + 1, start + 1);
    }
  });
  if (!answerState) input.focus();
}

function submitAnswer(answer) {
  const result = check(answer, current, { concepts, errorRules, strictAccents: state.settings.strictAccents });
  answerState = { answer, result };
  state.seenOrder.push(current.id);
  state.seenOrder = state.seenOrder.slice(-12);
  if (result.correct) {
    recordCompletion(current.id, state, true);
    recordCleanQueueSuccess(current, state);
  } else {
    recordCompletion(current.id, state, false);
    recordError(current, result, state);
  }
  save(); renderDrill();
}

function feedbackHtml({ answer, result, shown }) {
  if (result.tooFar && !result.correct) return `<p class="compare-label">Compare with:</p><p class="compare-answer">${safe(result.comparison)}</p>${ruleHtml(result)}${softHtml(result)}${explanationHtml(result)}`;
  const diff = result.diffTokens.map((part) => {
    if (part.type === 'equal') return `<span>${safe(part.typed)}</span>`;
    if (part.type === 'accent') return `<span class="accent-soft" title="Accent difference">${safe(part.typed)}</span>`;
    if (part.type === 'substitution') return `<span class="wrong-word"><s>${safe(part.typed)}</s></span> <span class="right-word">${safe(part.expected)}</span>`;
    if (part.type === 'insertion') return `<span class="wrong-word"><s>${safe(part.typed)}</s></span>`;
    return `<span class="right-word">${safe(part.expected)}</span>`;
  }).join(' ');
  if (result.correct) return `<p class="correct-line">Correct.${result.softIssues.length ? ` <span class="soft-note">${result.softIssues.map((issue) => safe(issue.message)).join(' ')}</span>` : ''}</p>${softHtml(result)}${explanationHtml(result)}`;
  return `<p class="diff-line">${diff}</p>${ruleHtml(result)}${shown ? `<p class="compare-label">Answer:</p><p class="compare-answer">${safe(result.comparison)}</p>` : ''}${softHtml(result)}${explanationHtml(result)}<button class="text-link more-link" id="more-rule">More</button><div class="more-rule" hidden>${safe(current.rule_short || concepts[result.concept]?.rule_short || 'Review this form and try it in a new sentence.')}</div>`;
}

function hintsHtml(sentence) {
  const hints = buildWordHints(sentence, curriculum);
  const rows = hints.map((item) => `<li><span>${safe(item.english)}</span><span class="hint-arrow" aria-hidden="true">→</span><span lang="es">${safe(item.spanish)}</span></li>`).join('');
  return `<details class="hint-disclosure"><summary>Hints</summary><p class="disclosure-note">Clues show English meanings and Spanish words or lemmas; choose the forms and word order yourself.</p>${rows ? `<ol class="word-hints">${rows}</ol>` : '<p class="disclosure-note">Word clues are not available for this sentence yet.</p>'}</details>`;
}

function explanationHtml(result) {
  const rows = buildExplanationRows(current, result, concepts, errorRules, curriculum);
  if (!rows.length) return '';
  const items = rows.map((row) => {
    const wrong = row.from ? `<span class="explain-wrong"><s>${safe(row.from)}</s></span>` : '';
    const right = row.to ? `<span class="explain-right">${safe(row.to)}</span>` : '';
    const arrow = ' <span class="explain-arrow" aria-hidden="true">→</span> ';
    const change = row.kind === 'change'
      ? row.from && row.to ? `${wrong}${arrow}${right}`
        : !row.from && row.to ? `<em>add</em> ${right}`
          : `${wrong} <em>remove</em>`
      : safe(row.change);
    return `<li><strong class="explain-change">${change}</strong><p>${safe(row.text)}</p></li>`;
  }).join('');
  return `<details class="explanation-disclosure" ${result.correct ? '' : 'open'}><summary>${result.correct ? 'Explain the sentence' : 'Explain each correction'}</summary><ol>${items}</ol></details>`;
}

function ruleHtml(result) { return result.rule ? `<p class="rule-line"><span>${safe(result.diffTokens.find((p) => p.type === 'substitution')?.typed || '')} ] ${safe(result.diffTokens.find((p) => p.type === 'substitution')?.expected || '')}:</span> ${safe(result.rule)}</p>` : ''; }
function softHtml(result) { return result.softIssues.length ? `<p class="soft-note">${result.softIssues.map((item) => safe(item.message)).join(' ')}</p>` : ''; }

function download(name, content, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const anchor = document.createElement('a'); anchor.href = url; anchor.download = name; anchor.click(); URL.revokeObjectURL(url);
}
function csv(value) { return `"${String(value ?? '').replace(/"/g, '""')}"`; }
function exportRows(name, headers, rows) { download(name, [headers, ...rows].map((row) => row.map(csv).join(',')).join('\r\n'), 'text/csv;charset=utf-8'); }

function parseCsv(text) {
  const rows = []; let row = []; let cell = ''; let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (quoted && char === '"' && text[i + 1] === '"') { cell += '"'; i += 1; }
    else if (char === '"') quoted = !quoted;
    else if (char === ',' && !quoted) { row.push(cell); cell = ''; }
    else if ((char === '\n' || char === '\r') && !quoted) { if (char === '\r' && text[i + 1] === '\n') i += 1; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += char;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}
async function importReviewFile(event) {
  try {
    const rows = parseCsv(await event.target.files[0].text());
    const header = rows.shift().map((value) => value.trim());
    const idIndex = header.indexOf('id'); const decisionIndex = header.indexOf('reviewer_decision');
    const correctionIndex = header.indexOf('reviewer_correction'); const commentIndex = header.indexOf('reviewer_comment');
    if (idIndex < 0 || decisionIndex < 0) throw new Error('The review CSV must contain id and reviewer_decision columns.');
    let applied = 0;
    for (const row of rows) {
      const item = sentences.find((sentence) => sentence.id === row[idIndex]); if (!item) continue;
      const decision = (row[decisionIndex] || '').trim().toUpperCase();
      if (decision === 'APPROVE') { item.review = { ...item.review, status: 'human_approved', checks: item.review?.checks || [], notes: row[commentIndex] || '' }; applied += 1; }
      if (decision === 'FIX') {
        const fix = (row[correctionIndex] || '').trim();
        if (fix) { item.es = [fix, ...(item.es || []).slice(1)]; item.review = { ...item.review, status: 'disputed', notes: `Correction imported; rerun the full verification pipeline. ${row[commentIndex] || ''}` }; applied += 1; }
      }
      if (decision === 'REJECT') { item.review = { ...item.review, status: 'rejected', notes: row[commentIndex] || '' }; applied += 1; }
    }
    save(); showToast(`${applied} review decisions imported. Rejected items are hidden until the data is rebuilt.`); renderHome();
  } catch (error) { showToast(error.message); }
}

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && active) renderHome();
  if (event.key === 'Enter' && answerState && active && !event.target.closest('button')) {
    event.preventDefault();
    chooseNext();
  }
});

boot();
