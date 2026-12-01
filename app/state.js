const STORAGE_KEY = 'esdrills-progress-v1';

export function initialState() {
  return {
    completed: {},
    queue: [],
    settings: { unlockAll: false, showUnreviewed: true, approvedOnly: false, strictAccents: false, fontSize: 1, theme: 'day' },
    validProposals: [],
    problemReports: [],
    seenOrder: [],
    placement: null,
  };
}

export function loadState(storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem(STORAGE_KEY);
    if (!raw) return initialState();
    const parsed = JSON.parse(raw);
    return { ...initialState(), ...parsed, settings: { ...initialState().settings, ...(parsed.settings || {}) } };
  } catch {
    return initialState();
  }
}

export function saveState(state, storage = globalThis.localStorage) {
  storage?.setItem(STORAGE_KEY, JSON.stringify(state));
}

export function completionRate(unit, sentences, state) {
  const ids = sentences.filter((item) => item.unit === unit).map((item) => item.id);
  if (!ids.length) return 0;
  return ids.filter((id) => state.completed[id]?.clean).length / ids.length;
}

export function isUnitUnlocked(unit, curriculum, sentences, state) {
  if (state.settings.unlockAll) return true;
  const index = curriculum.findIndex((item) => item.id === unit);
  if (index <= 0) return index === 0;
  return completionRate(curriculum[index - 1].id, sentences, state) >= 0.8;
}

export function recordCompletion(sentenceId, state, clean = true) {
  const current = state.completed[sentenceId] || { clean: false, attempts: 0 };
  state.completed[sentenceId] = { clean: Boolean(clean || current.clean), attempts: current.attempts + 1, lastSeen: Date.now() };
}

export function recordError(sentence, error, state) {
  const concept = error.concept || sentence.concept || 'general';
  const tokens = error.diffTokens || [];
  const wrong = tokens.find((item) => item.type === 'substitution' || item.type === 'deletion');
  const right = tokens.find((item) => item.type === 'substitution' || item.type === 'insertion');
  const timestamp = Date.now();
  const record = {
    id: `${sentence.id}:${concept}:${timestamp}`,
    sentenceId: sentence.id,
    concept,
    lemma: sentence.tokens?.find((token) => token.concept === concept)?.lemma || concept,
    wrongForm: wrong?.typed || '',
    rightForm: right?.expected || '',
    timestamp,
    afterCount: (state.seenOrder?.length || 0) + 3 + (timestamp % 6),
    dueAt: timestamp,
    successes: 0,
  };
  if (!state.queue.some((item) => item.sentenceId === sentence.id && item.concept === concept)) state.queue.push(record);
}

export function recordCleanQueueSuccess(sentence, state) {
  const matching = state.queue.filter((item) => item.concept === sentence.concept && item.sentenceId !== sentence.id);
  for (const item of matching) {
    item.successes = (item.successes || 0) + 1;
    item.dueAt = Date.now() + (item.successes === 1 ? 1 : 3) * 86400000;
  }
  state.queue = state.queue.filter((item) => item.successes < 2);
}

export function exportState(state) {
  return JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), state }, null, 2);
}

export function importState(text) {
  const parsed = JSON.parse(text);
  const incoming = parsed.state || parsed;
  if (!incoming || typeof incoming !== 'object' || !incoming.settings || !incoming.completed) throw new Error('This file is not an Español por Composición progress export.');
  return { ...initialState(), ...incoming, settings: { ...initialState().settings, ...incoming.settings } };
}
