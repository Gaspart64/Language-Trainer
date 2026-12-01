const WORDS = /[\p{L}\p{M}\p{N}]+(?:['’][\p{L}\p{M}]+)*/gu;

export function tokenize(value = '') {
  return String(value).normalize('NFC').replace(/[‘’]/g, "'").match(WORDS) || [];
}

function cleanInput(value = '') {
  return String(value)
    .normalize('NFC')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .trim()
    .replace(/\s+/g, '');
}

function accentKey(value) {
  return String(value).normalize('NFC').toLocaleLowerCase('es')
    .replace(/ñ/g, '\u0000')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/\u0000/g, 'ñ').normalize('NFC');
}

function exactKey(value) {
  return String(value).normalize('NFC').toLocaleLowerCase('es').replace(/[‘’]/g, "'");
}

function levenshtein(a, b, equal) {
  const rows = Array.from({ length: a.length + 1 }, () => Array(b.length + 1).fill(0));
  for (let i = 0; i <= a.length; i += 1) rows[i][0] = i;
  for (let j = 0; j <= b.length; j += 1) rows[0][j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      rows[i][j] = Math.min(
        rows[i - 1][j] + 1,
        rows[i][j - 1] + 1,
        rows[i - 1][j - 1] + (equal(a[i - 1], b[j - 1]) ? 0 : 1),
      );
    }
  }
  return rows[a.length][b.length];
}

function align(typed, expected, equal) {
  const d = Array.from({ length: typed.length + 1 }, () => Array(expected.length + 1).fill(0));
  for (let i = 0; i <= typed.length; i += 1) d[i][0] = i;
  for (let j = 0; j <= expected.length; j += 1) d[0][j] = j;
  for (let i = 1; i <= typed.length; i += 1) {
    for (let j = 1; j <= expected.length; j += 1) {
      d[i][j] = Math.min(
        d[i - 1][j] + 1,
        d[i][j - 1] + 1,
        d[i - 1][j - 1] + (equal(typed[i - 1], expected[j - 1]) ? 0 : 1),
      );
    }
  }
  const ops = [];
  let i = typed.length;
  let j = expected.length;
  while (i || j) {
    if (i && j && equal(typed[i - 1], expected[j - 1]) && d[i][j] === d[i - 1][j - 1]) {
      const same = exactKey(typed[i - 1]) === exactKey(expected[j - 1]);
      ops.push({ type: same ? 'equal' : 'accent', typed: typed[i - 1], expected: expected[j - 1] });
      i -= 1; j -= 1;
    } else if (i && j && d[i][j] === d[i - 1][j - 1] + 1) {
      ops.push({ type: 'substitution', typed: typed[i - 1], expected: expected[j - 1] });
      i -= 1; j -= 1;
    } else if (i && d[i][j] === d[i - 1][j] + 1) {
      ops.push({ type: 'deletion', typed: typed[i - 1], expected: null });
      i -= 1;
    } else {
      ops.push({ type: 'insertion', typed: null, expected: expected[j - 1] });
      j -= 1;
    }
  }
  return ops.reverse();
}

function punctuationIssues(answer, accepted) {
  const issues = [];
  const a = String(answer);
  const e = String(accepted);
  if (e.includes('¿') && !a.includes('¿')) issues.push({ type: 'punctuation', mark: '¿', message: 'Add the opening question mark.' });
  if (e.includes('¡') && !a.includes('¡')) issues.push({ type: 'punctuation', mark: '¡', message: 'Add the opening exclamation mark.' });
  return issues;
}

function categorizeError(diffTokens) {
  const first = diffTokens.find((item) => item.type !== 'equal' && item.type !== 'accent');
  if (!first) return null;
  if (first.type === 'insertion') return 'missing_word'; // expected word absent from the typed answer
  if (first.type === 'deletion') return 'extra_word'; // typed answer contains a word that is not expected
  const wrong = exactKey(first.typed);
  const right = exactKey(first.expected);
  if (['el', 'la', 'los', 'las', 'un', 'una', 'unos', 'unas'].includes(wrong) || ['el', 'la', 'los', 'las', 'un', 'una', 'unos', 'unas'].includes(right)) return 'gender_or_article';
  if (/(mos|is|n)$/.test(wrong) || /(mos|is|n)$/.test(right)) return 'person_or_number';
  if (/é|aste|iste|ó|aron|ieron/.test(wrong + right)) return 'tense';
  if (/e$|a$|es$|an$/.test(wrong) && /e$|a$|es$|an$/.test(right)) return 'mood_or_ending';
  return 'word_choice';
}

export function check(answer, sentence, options = {}) {
  const accepted = Array.isArray(sentence?.es) ? sentence.es : [];
  const typed = tokenize(answer);
  const strictAccents = Boolean(options.strictAccents);
  const equal = strictAccents
    ? (a, b) => exactKey(a) === exactKey(b)
    : (a, b) => accentKey(a) === accentKey(b);
  const candidates = accepted.map((text) => {
    const expected = tokenize(text);
    const distance = levenshtein(typed, expected, equal);
    return { text, expected, distance };
  }).sort((a, b) => a.distance - b.distance || a.text.length - b.text.length);

  if (!candidates.length) {
    return { correct: false, diffTokens: [], rule: '', concept: sentence?.concept || null, softIssues: [], comparison: '' };
  }
  const best = candidates[0];
  const diffTokens = align(typed, best.expected, equal);
  const accentIssues = strictAccents ? [] : diffTokens.filter((item) => item.type === 'accent').map((item) => ({
    type: 'accent', typed: item.typed, expected: item.expected, message: `Accent: ${item.expected}`,
  }));
  const softIssues = [...accentIssues, ...punctuationIssues(answer, best.text)];
  const distanceForThreshold = strictAccents
    ? levenshtein(typed, best.expected, (a, b) => exactKey(a) === exactKey(b))
    : best.distance;
  const threshold = Math.max(2, Math.ceil(best.expected.length * 0.55));
  const tooFar = distanceForThreshold > threshold;
  const correct = best.distance === 0 && (!strictAccents || accentIssues.length === 0);
  const concept = sentence?.concept || sentence?.tokens?.find((token) => token.concept)?.concept || null;
  const errorKind = categorizeError(diffTokens);
  const wrongOperation = diffTokens.find((item) => !['equal', 'accent'].includes(item.type));
  const rightForm = wrongOperation?.expected;
  const overrides = sentence?.rule_overrides || {};
  const concepts = options.concepts || {};
  const errorRules = options.errorRules || {};
  const conceptRule = concept ? (concepts[concept]?.rule_short || concepts[concept] || '') : '';
  const rule = correct ? '' : (rightForm && overrides[rightForm])
    || (concept && errorRules[`${concept}|${errorKind}`])
    || (concept && errorRules[concept])
    || sentence?.rule_short
    || conceptRule
    || '';

  return {
    correct,
    diffTokens: tooFar ? [] : diffTokens,
    rule,
    concept,
    softIssues,
    comparison: best.text,
    tooFar,
    distance: best.distance,
    errorKind,
  };
}
