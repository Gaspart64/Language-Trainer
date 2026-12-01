import { escapeHtml } from './render.js';

/**
 * Render the learner's aligned answer as a single correction line: removed or
 * replaced forms are struck through, while accepted forms are shown in green.
 * When the checker cannot trust a word-level alignment, show its model answer.
 */
export function correctedAnswerHtml(result = {}, answer = '') {
  const comparison = String(result.comparison || '');
  const diffTokens = Array.isArray(result.diffTokens) ? result.diffTokens : [];

  if (result.tooFar || !diffTokens.length) {
    return `<span class="explain-right">${escapeHtml(comparison)}</span>`;
  }

  const words = diffTokens.map((part) => {
    if (part.type === 'equal') return escapeHtml(part.typed);
    if (part.type === 'accent') {
      return `<span class="explain-wrong"><s>${escapeHtml(part.typed)}</s></span> <span class="explain-right">${escapeHtml(part.expected)}</span>`;
    }
    if (part.type === 'substitution') {
      return `<span class="explain-wrong"><s>${escapeHtml(part.typed)}</s></span> <span class="explain-right">${escapeHtml(part.expected)}</span>`;
    }
    if (part.type === 'insertion') return `<span class="explain-right">${escapeHtml(part.expected)}</span>`;
    if (part.type === 'deletion') return `<span class="explain-wrong"><s>${escapeHtml(part.typed)}</s></span>`;
    return '';
  }).filter(Boolean);

  const openingMarks = ['¿', '¡'].filter((mark) => comparison.startsWith(mark));
  const opening = openingMarks.map((mark) => String(answer).includes(mark)
    ? escapeHtml(mark)
    : `<span class="explain-right">${escapeHtml(mark)}</span>`).join('');
  const ending = comparison.match(/[.!?…]+["'’”)]*$/u)?.[0] || '';
  return `${opening}${words.join(' ')}${escapeHtml(ending)}`;
}
