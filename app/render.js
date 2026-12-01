// Pure HTML-rendering helpers for answer feedback. Kept free of DOM access so they can be unit-tested in Node.

export const escapeHtml = (text) => String(text ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

// Escapes text, then turns **emphasis** into <strong>. Rule text in the data files uses **word** markers;
// without this they would be shown with literal asterisks.
export function inlineMarkup(text) {
  return escapeHtml(text).replace(/\*\*([^*]+?)\*\*/g, '<strong>$1</strong>').replace(/\*\*/g, '');
}

// Alignment ops use these meanings (see checker.js):
//   substitution: typed word replaced by expected word
//   insertion:    expected word is MISSING from the typed answer (typed is null)
//   deletion:     typed word is EXTRA (expected is null)
export function diffHtml(diffTokens = []) {
  return diffTokens.map((part) => {
    if (part.type === 'equal') return `<span>${escapeHtml(part.typed)}</span>`;
    if (part.type === 'accent') return `<span class="accent-soft" title="Accent difference">${escapeHtml(part.typed)}</span>`;
    if (part.type === 'substitution') return `<span class="wrong-word"><s>${escapeHtml(part.typed)}</s></span> <span class="right-word">${escapeHtml(part.expected)}</span>`;
    if (part.type === 'insertion') return `<span class="right-word" title="Missing word">${escapeHtml(part.expected)}</span>`;
    if (part.type === 'deletion') return `<span class="wrong-word" title="Extra word"><s>${escapeHtml(part.typed)}</s></span>`;
    return '';
  }).filter(Boolean).join(' ');
}

// The first real error, described as a label for the rule line. Never returns a label with an empty side.
export function firstErrorLabel(diffTokens = []) {
  const part = diffTokens.find((item) => item.type === 'substitution' || item.type === 'insertion' || item.type === 'deletion');
  if (!part) return null;
  if (part.type === 'substitution' && part.typed && part.expected) return `${escapeHtml(part.typed)} ] ${escapeHtml(part.expected)}:`;
  if (part.type === 'insertion' && part.expected) return `<em>add</em> ${escapeHtml(part.expected)}:`;
  if (part.type === 'deletion' && part.typed) return `<em>remove</em> ${escapeHtml(part.typed)}:`;
  return null;
}

export function ruleLineHtml(result) {
  if (!result?.rule) return '';
  const label = result.tooFar ? null : firstErrorLabel(result.diffTokens);
  return `<p class="rule-line">${label ? `<span>${label}</span> ` : ''}${inlineMarkup(result.rule)}</p>`;
}
