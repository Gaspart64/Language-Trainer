const normalize = (value = '') => String(value).normalize('NFC').toLocaleLowerCase('es');
const posOf = (token) => String(token?.pos || '').toUpperCase();

function glossaryFor(curriculum = []) {
  const glossary = new Map();
  for (const unit of curriculum) {
    for (const item of unit.new_lemmas || []) {
      if (item.lemma && item.gloss && !glossary.has(normalize(item.lemma))) {
        glossary.set(normalize(item.lemma), item.gloss);
      }
    }
  }
  return glossary;
}

function tokenGloss(token, curriculum) {
  const glossary = glossaryFor(curriculum);
  return glossary.get(normalize(token?.lemma || '')) || glossary.get(normalize(token?.form || '')) || '';
}

export function buildWordHints(sentence, curriculum = []) {
  const glossary = glossaryFor(curriculum);
  let previousMultiword = null;
  return (sentence?.tokens || []).flatMap((token) => {
    const lemma = normalize(token.lemma || token.form || '');
    // A multiword lemma (e.g. "por qué") is attached to each of its words; show it once.
    if (/\s/.test(lemma)) {
      if (previousMultiword === lemma) return [];
      previousMultiword = lemma;
    } else previousMultiword = null;
    const form = normalize(token.form || '');
    let gloss = glossary.get(lemma) || glossary.get(form);
    if (!gloss) return [];
    if (lemma === 'el' && /fem/i.test(token.feats || '')) gloss = 'the (feminine article)';
    const isArticle = posOf(token) === 'DET' && ['el', 'la', 'los', 'las', 'un', 'una', 'unos', 'unas'].includes(form);
    const spanish = isArticle ? token.form : (token.lemma || token.form);
    return [{ english: gloss, spanish: String(spanish).toLocaleLowerCase('es'), lemma: token.lemma || token.form }];
  });
}

function compatibleConcept(token, concept) {
  if (!concept) return false;
  const pos = posOf(token);
  if (concept.startsWith('article.') || concept.startsWith('possessive') || concept === 'demonstratives') return pos === 'DET';
  if (concept.startsWith('noun.')) return pos === 'NOUN';
  if (concept.startsWith('adj.')) return pos === 'ADJ';
  if (concept.startsWith('negation.')) return ['ADV', 'PART'].includes(pos);
  if (/^(ser|estar|present|preterite|imperfect|future|conditional|subjunctive|imperative|tener|ir|gustar|verb|stem_change|reflexive|conocer|past|usted)\./.test(concept) || concept === 'present_perfect') return ['VERB', 'AUX', 'PRON'].includes(pos) && (['VERB', 'AUX'].includes(pos) || /^usted\./.test(concept));
  if (/^(object|pronoun)\./.test(concept)) return pos === 'PRON';
  if (concept === 'frequency.adverbs') return pos === 'ADV' || pos === 'NOUN';
  if (concept === 'comparatives' || concept === 'superlatives') return ['ADV', 'ADJ'].includes(pos);
  if (concept === 'por.vs.para.basic') return pos === 'ADP';
  return false;
}

function inferredConcept(token, concepts = {}) {
  const form = normalize(token?.form || '');
  if (posOf(token) === 'DET' && ['el', 'la', 'los', 'las', 'un', 'una', 'unos', 'unas'].includes(form) && concepts['article.gender']) return 'article.gender';
  if (posOf(token) === 'ADJ' && concepts['adj.agreement.gender']) return 'adj.agreement.gender';
  if (['ADV', 'PART'].includes(posOf(token)) && form === 'no' && concepts['negation.no']) return 'negation.no';
  return null;
}

function usableRule(rule) {
  return Boolean(rule && !/grammatical context shown by the English sentence/i.test(rule));
}

function ruleFor(sentence, token, result, concepts = {}, errorRules = {}) {
  const form = token?.form || '';
  const overrides = sentence?.rule_overrides || {};
  const override = overrides[form] || overrides[normalize(form)];
  if (override) return override;
  const concept = [token?.concept, sentence?.concept].find((id) => compatibleConcept(token, id)) || inferredConcept(token, concepts);
  if (!concept) return '';
  const rule = errorRules[`${concept}|${result?.errorKind}`]
    || errorRules[concept]
    || concepts[concept]?.rule_short
    || (typeof concepts[concept] === 'string' ? concepts[concept] : '');
  return usableRule(rule) ? rule : '';
}

function featureGender(token) {
  const feats = String(token?.feats || '');
  if (/\b(?:Fem|Gender=Fem)\b/i.test(feats)) return 'feminine';
  if (/\b(?:Masc|Gender=Masc)\b/i.test(feats)) return 'masculine';
  return '';
}

function featureNumber(token) {
  const feats = String(token?.feats || '');
  if (/\b(?:Plur|Plural|Number=Plur)\b/i.test(feats)) return 'plural';
  if (/\b(?:Sing|Singular|Number=Sing)\b/i.test(feats)) return 'singular';
  return '';
}

function agreementLabel(token) {
  return [featureGender(token), featureNumber(token)].filter(Boolean).join(' ');
}

function nearbyNoun(tokens, index, direction = 'either') {
  const candidates = tokens.map((token, tokenIndex) => ({ token, tokenIndex }))
    .filter(({ token, tokenIndex }) => posOf(token) === 'NOUN' && tokenIndex !== index && Math.abs(tokenIndex - index) <= 3)
    .filter(({ tokenIndex }) => direction === 'either' || (direction === 'after' ? tokenIndex > index : tokenIndex < index))
    .sort((a, b) => Math.abs(a.tokenIndex - index) - Math.abs(b.tokenIndex - index));
  return candidates[0]?.token || null;
}

function articleExplanation(token, tokens, index) {
  const form = normalize(token?.form || '');
  const type = ['el', 'la', 'los', 'las'].includes(form) ? 'definite' : ['un', 'una', 'unos', 'unas'].includes(form) ? 'indefinite' : '';
  if (!type) return '';
  const noun = nearbyNoun(tokens, index, 'after');
  const nounForm = noun?.form || '';
  const features = agreementLabel(noun) || agreementLabel(token);
  if (nounForm && features) {
    return `The noun “${nounForm}” is annotated as ${features}; use the ${features} ${type} article “${token.form}” with it.`;
  }
  if (nounForm) return `Use the ${type} article “${token.form}” with the following noun “${nounForm}”; the article form depends on that noun.`;
  return `This ${type} article must agree with the noun it introduces; the accepted form here is “${token.form}”.`;
}

function nounNumberExplanation(token, typedForm = '') {
  const number = featureNumber(token);
  if (number === 'plural' && (!typedForm || normalize(typedForm) !== normalize(token.form))) {
    return `“${token.form}” is annotated as plural; use the plural noun form because the sentence refers to more than one.`;
  }
  if (number === 'singular' && typedForm && normalize(typedForm) !== normalize(token.form)) {
    return `This noun is annotated singular; use “${token.form}” rather than a plural form.`;
  }
  return '';
}

function adjectiveExplanation(token, tokens, index) {
  const noun = nearbyNoun(tokens, index);
  const features = agreementLabel(noun);
  if (!noun || !features) return '';
  return `“${token.form}” describes “${noun.form}”; that noun is annotated ${features}, so the adjective takes a matching ${features} form.`;
}

function verbFeatures(token) {
  const feats = String(token?.feats || '');
  const person = feats.match(/Person[=:](\d)/i)?.[1] || feats.match(/(?:^|\|)([123])(?:\||$)/)?.[1] || '';
  const number = featureNumber(token);
  const tense = /(?:Tense[=:])?Pres(?:ent)?\b/i.test(feats) ? 'present'
    : /(?:Tense[=:])?(?:Past|Pret|Preterite)\b/i.test(feats) ? 'preterite'
      : /Impf|Imperfect/i.test(feats) ? 'imperfect'
        : /Fut|Future/i.test(feats) ? 'future'
          : /Cond|Conditional/i.test(feats) ? 'conditional'
            : /Subj|Subjunctive/i.test(feats) ? 'subjunctive' : '';
  const mood = /Mood[=:]Sub/i.test(feats) ? 'subjunctive' : /Mood[=:]Ind/i.test(feats) ? 'indicative' : '';
  return { person, number, tense, mood };
}

function verbExplanation(token, curriculum) {
  const { person, number, tense, mood } = verbFeatures(token);
  if (!person || !number || !tense) return '';
  const personName = ({ '1|singular': 'first-person singular (I)', '2|singular': 'second-person singular (tú)', '3|singular': 'third-person singular', '1|plural': 'first-person plural (we)', '2|plural': 'second-person plural (ustedes)', '3|plural': 'third-person plural' })[`${person}|${number}`];
  if (!personName) return '';
  const lemma = token.lemma || token.form;
  const gloss = tokenGloss(token, curriculum);
  const meaning = gloss ? ` (“${gloss}”)` : '';
  const moodText = mood && mood !== tense ? ` ${mood}` : '';
  return `“${token.form}” is the ${tense}${moodText} ${personName} form of “${lemma}”${meaning}; its ending carries the subject/person information.`;
}

function stripMarks(value) {
  return String(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFC');
}

function oneLetterEdit(from, to) {
  const a = Array.from(from);
  const b = Array.from(to);
  let prefix = 0;
  while (prefix < a.length && prefix < b.length && a[prefix] === b[prefix]) prefix += 1;
  let suffix = 0;
  while (suffix < a.length - prefix && suffix < b.length - prefix && a[a.length - 1 - suffix] === b[b.length - 1 - suffix]) suffix += 1;
  if (b.length === a.length + 1) return { action: 'add', letter: b[prefix] };
  if (a.length === b.length + 1) return { action: 'remove', letter: a[prefix] };
  if (a.length === b.length && a.slice(prefix + 1).join('') === b.slice(prefix + 1).join('')) return { action: 'replace', letter: b[prefix], oldLetter: a[prefix] };
  return null;
}

function spellingExplanation(from, to, token, curriculum) {
  if (!from || !to || /\s/.test(from) || /\s/.test(to)) return '';
  const lowerFrom = normalize(from);
  const lowerTo = normalize(to);
  const gloss = tokenGloss(token, curriculum);
  const meaning = gloss ? ` “${to}” means “${gloss}”.` : '';
  if (lowerFrom === lowerTo) return '';
  if (lowerFrom.replace(/ñ/g, 'n') === lowerTo.replace(/ñ/g, 'n') && lowerFrom.includes('ñ') !== lowerTo.includes('ñ')) {
    return `Use “ñ” in “${to}”; ñ is a distinct Spanish letter from n.${meaning}`;
  }
  if (stripMarks(lowerFrom) === stripMarks(lowerTo)) {
    return `Write the accent mark in “${to}”; written accents are part of Spanish spelling.${meaning}`;
  }
  // Only diagnose single-letter lexical typos for base-form nouns. Ending changes
  // on verbs, adjectives, articles, and inflected nouns are explained as grammar.
  if (posOf(token) !== 'NOUN' || normalize(token?.form || '') !== normalize(token?.lemma || '')) return '';
  const edit = oneLetterEdit(lowerFrom, lowerTo);
  if (!edit) return '';
  if (edit.action === 'add') return `Add the missing letter “${edit.letter}” to form “${to}”.${meaning}`;
  if (edit.action === 'remove') return `Remove the extra letter “${edit.letter}” to form “${to}”.${meaning}`;
  return `Replace “${edit.oldLetter}” with “${edit.letter}” to spell “${to}”.${meaning}`;
}

const SUBJECT_PRONOUNS = new Set(['yo', 'tú', 'tu', 'él', 'ella', 'usted', 'nosotros', 'nosotras', 'ustedes', 'ellos', 'ellas']);

function targetTokensForGroup(tokens, start, end) {
  return tokens.slice(start, end).map((token, offset) => ({ token, index: start + offset }));
}

function groupExplanation(sentence, parts, targetTokens, concepts, errorRules, result, curriculum) {
  const from = parts.map((part) => part.typed).filter(Boolean).join(' ');
  const to = parts.map((part) => part.expected).filter(Boolean).join(' ');
  const type = parts[0]?.type;
  const details = [];

  if (type === 'deletion' && from && from.split(/\s+/).every((word) => SUBJECT_PRONOUNS.has(normalize(word)))) {
    const verb = sentence?.tokens?.find((token) => ['VERB', 'AUX'].includes(posOf(token)));
    const form = verb?.form ? ` The verb “${verb.form}” carries person/number information.` : '';
    details.push(`Spanish commonly omits a subject pronoun when it is clear from context; the accepted translation leaves “${from}” understood.${form}`);
  }
  if (type === 'insertion' && targetTokens.some(({ token }) => posOf(token) === 'PRON' && SUBJECT_PRONOUNS.has(normalize(token.form)))) {
    details.push(`The accepted translation keeps “${to}” explicit; retain the subject pronoun in this answer.`);
  }

  targetTokens.forEach(({ token, index }) => {
    const spelling = parts.length === 1 && parts[0].type === 'substitution'
      ? spellingExplanation(from, to, token, curriculum) : '';
    if (spelling) details.push(spelling);
    let agreementExplained = false;
    if (posOf(token) === 'DET') {
      const article = articleExplanation(token, sentence.tokens || [], index);
      if (article) {
        details.push(article);
        agreementExplained = Boolean(nearbyNoun(sentence.tokens || [], index, 'after') && agreementLabel(nearbyNoun(sentence.tokens || [], index, 'after')));
      }
    }
    if (posOf(token) === 'ADJ') {
      const agreement = adjectiveExplanation(token, sentence.tokens || [], index);
      if (agreement) {
        details.push(agreement);
        agreementExplained = true;
      }
    }
    if (posOf(token) === 'NOUN') {
      const number = nounNumberExplanation(token, parts.length === 1 ? from : '');
      if (number) {
        details.push(number);
        agreementExplained = true;
      }
    }
    if (['VERB', 'AUX'].includes(posOf(token))) {
      const verb = verbExplanation(token, curriculum);
      if (verb) details.push(verb);
    }
    const rule = ruleFor(sentence, token, result, concepts, errorRules);
    if (rule && !details.includes(rule) && !agreementExplained) details.push(rule);
    if (posOf(token) !== 'DET' && posOf(token) !== 'ADP' && posOf(token) !== 'AUX' && posOf(token) !== 'VERB' && posOf(token) !== 'PUNCT') {
      const gloss = tokenGloss(token, curriculum);
      if (gloss && !details.some((detail) => detail.includes(`means “${gloss}”`))) details.push(`“${token.form}” means “${gloss}”.`);
    }
  });

  if (type === 'insertion' && !details.length) details.push(`Add “${to}” here to express the meaning in the English prompt.`);
  if (type === 'deletion' && !details.length) details.push(`Remove “${from}”; the accepted translation does not include this extra word here.`);
  if (!details.length) details.push(`Use “${to}” in place of “${from}” to match the intended meaning and the accepted Spanish form.`);
  return { kind: 'change', change: type, from, to, text: [...new Set(details)].join(' ') };
}

function diffWords(diffTokens, key) {
  return (diffTokens || []).map((part) => part[key]).filter(Boolean);
}

function isPureReorder(diffTokens) {
  const typed = diffWords(diffTokens, 'typed').map(normalize);
  const expected = diffWords(diffTokens, 'expected').map(normalize);
  if (typed.length < 2 || typed.length !== expected.length) return false;
  const sort = (words) => [...words].sort().join('\u0000');
  return sort(typed) === sort(expected) && typed.join('\u0000') !== expected.join('\u0000');
}

function orderExplanation(sentence, result, concepts) {
  const typed = diffWords(result.diffTokens, 'typed').join(' ');
  const expected = diffWords(result.diffTokens, 'expected').join(' ');
  const expectedWords = diffWords(result.diffTokens, 'expected');
  const hasNegation = expectedWords.some((word) => normalize(word) === 'no')
    && (sentence.tokens || []).some((token) => ['VERB', 'AUX'].includes(posOf(token)));
  const rule = hasNegation ? concepts['negation.no']?.rule_short : '';
  const text = rule && usableRule(rule)
    ? `These words are in a different order. Follow the accepted order “${expected}”. ${rule}`
    : `These words are present, but their order differs from the accepted phrase. Use “${expected}” rather than “${typed}” here.`;
  return [{ kind: 'change', change: 'order', from: typed, to: expected, text }];
}

function correctAnswerNotes(sentence, result, concepts, errorRules) {
  const rows = [];
  const tokens = sentence?.tokens || [];
  const first = result.diffTokens?.find((part) => part.expected);
  if (first?.expected && first.typed && first.expected !== first.typed && normalize(first.expected) === normalize(first.typed)) {
    rows.push({ kind: 'note', change: `“${first.expected}”`, text: `Capitalize “${first.expected}” at the beginning of the sentence.` });
  }
  const seen = new Set();
  for (const token of tokens) {
    const concept = [token.concept, sentence?.concept].find((id) => compatibleConcept(token, id)) || inferredConcept(token, concepts);
    if (!concept || seen.has(concept)) continue;
    seen.add(concept);
    const rule = ruleFor(sentence, token, result, concepts, errorRules);
    if (rule) rows.push({ kind: 'note', change: `“${token.form}”`, text: rule });
  }
  for (const issue of result.softIssues || []) {
    if (issue.type === 'accent') rows.push({ kind: 'note', change: `“${issue.expected}”`, text: spellingExplanation(issue.typed, issue.expected, tokens.find((token) => normalize(token.form) === normalize(issue.expected)), []) || `Write the accent mark in “${issue.expected}”; written accents are part of Spanish spelling.` });
    if (issue.type === 'punctuation') rows.push({ kind: 'note', change: issue.mark, text: `Add the opening ${issue.mark === '¿' ? 'question' : 'exclamation'} mark at the beginning of the sentence.` });
  }
  return rows;
}

export function buildExplanationRows(sentence, result, concepts = {}, errorRules = {}, curriculum = []) {
  const tokens = sentence?.tokens || [];
  if (result?.tooFar) {
    const token = tokens.find((item) => ['VERB', 'AUX'].includes(posOf(item)));
    const rule = result.rule || ruleFor(sentence, token, result, concepts, errorRules);
    return [{ kind: 'note', change: rule ? 'Main point' : 'Compare with the model', text: rule || 'Compare the vocabulary, word order, and forms in your response with the accepted translation.' }];
  }
  if (result?.correct) return correctAnswerNotes(sentence, result, concepts, errorRules);

  const diff = result?.diffTokens || [];
  if (isPureReorder(diff)) return orderExplanation(sentence, result, concepts);

  const rows = [];
  let expectedIndex = 0;
  let typedIndex = 0;
  let operationIndex = 0;
  while (operationIndex < diff.length) {
    const part = diff[operationIndex];
    if (part.type === 'equal' || part.type === 'accent') {
      expectedIndex += 1;
      typedIndex += 1;
      operationIndex += 1;
      continue;
    }
    const type = part.type;
    const expectedStart = expectedIndex;
    const group = [];
    while (operationIndex < diff.length && diff[operationIndex].type === type) {
      const currentPart = diff[operationIndex];
      group.push(currentPart);
      if (currentPart.expected) expectedIndex += 1;
      if (currentPart.typed) typedIndex += 1;
      operationIndex += 1;
    }
    rows.push(groupExplanation(sentence, group, targetTokensForGroup(tokens, expectedStart, expectedIndex), concepts, errorRules, result, curriculum));
  }
  return rows;
}
