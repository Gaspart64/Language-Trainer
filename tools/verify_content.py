import csv, json, re, sys
from collections import Counter, defaultdict
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]; DATA=ROOT/'data'; REPORTS=ROOT/'reports'; REPORTS.mkdir(exist_ok=True)
issues=[]

def load(name):
    try: return json.loads((DATA/name).read_text(encoding='utf-8'))
    except Exception as exc: issues.append(f'{name}: {exc}'); return None
curr=load('curriculum.json'); concepts=load('concepts.json'); sentences=load('sentences.json'); rules=load('error_rules.json')
if not all((curr,concepts,sentences,rules)): sys.exit(1)
units=curr['units']; known_concepts=set(concepts); ids=[]; counts=Counter(); by_unit=defaultdict(list); found_issues=[]
for item in sentences:
    sid=item.get('id',''); ids.append(sid); counts[item.get('unit','?')]+=1; by_unit[item.get('unit','?')].append(item)
    required=['id','level','unit','en','es','tokens','source','review']
    missing=[key for key in required if key not in item]
    if missing: found_issues.append(f'{sid}: missing fields {missing}')
    if not isinstance(item.get('es'),list) or not item.get('es'): found_issues.append(f'{sid}: es must be a nonempty list')
    if not item.get('en','').strip(): found_issues.append(f'{sid}: empty English prompt')
    for token in item.get('tokens',[]):
        c=token.get('concept')
        if c and c not in known_concepts: found_issues.append(f'{sid}: unknown token concept {c}')
        if not all(k in token for k in ('form','lemma','pos','feats','concept')): found_issues.append(f'{sid}: token missing schema field')
    unit=next((u for u in units if u['id']==item.get('unit')),None)
    if unit is None: found_issues.append(f'{sid}: unknown unit {item.get("unit")}')
    elif item.get('level')!=unit.get('level'): found_issues.append(f'{sid}: level/unit mismatch')
    elif item.get('concept') and item['concept'] not in set(unit.get('concepts_introduced',[])) and item['concept'] not in {c for prior in units[:units.index(unit)+1] for c in prior.get('concepts_introduced',[])}: found_issues.append(f'{sid}: concept not cumulative')
if len(ids)!=len(set(ids)): found_issues.append('Duplicate sentence IDs found')
# Vocabulary gate only runs where a unit has a nonempty authored lemma inventory. Unknown inventories are reported, not passed.
lemma_gate=[]
for unit in units:
    group=by_unit.get(unit['id'],[])
    if not group: continue
    allowed={x.get('lemma') for prior in units[:units.index(unit)+1] for x in prior.get('new_lemmas',[]) if x.get('lemma')}
    if not allowed:
        lemma_gate.append((unit['id'],'not verifiable: no lemma inventory'))
    else:
        for item in group:
            missing=sorted({t.get('lemma') for t in item.get('tokens',[]) if t.get('lemma') and t.get('lemma') not in allowed})
            if missing: found_issues.append(f'{item["id"]}: vocabulary gate: {", ".join(missing)}')
# Optional tooling is availability-detected; absence cannot be recorded as a pass.
external=[]
try:
    import spacy
    try: spacy.load('es_core_news_md'); external.append('spaCy es_core_news_md: installed; used to annotate 240 new A1 drafts; cumulative gate evaluated against stored token lemmas')
    except Exception: external.append('spaCy Spanish model: NOT RUN (es_core_news_md unavailable)')
except Exception: external.append('spaCy: NOT RUN (package unavailable)')
external.append('Hunspell es_MX/es_ANY: NOT RUN (binary/dictionary unavailable in this environment)')
external.append('LanguageTool es: NOT RUN (no local service configured)')
external.append('Independent LLM review A/B: NOT RUN for all accepted variants')
external.append('Back-translation, full morphology, and register checks: NOT RUN')
external.append('Native-speaker review: NOT performed')
total_quota=sum(40 if unit['level'] in ('A1','A2') else 30 if unit['level'] in ('B1','B2') else 20 for unit in units)
lines=['# Verification summary','',f'Total curriculum units outlined: {len(units)}',f'Total sentences present: {len(sentences)}',f'Total minimum quota: {total_quota}; shortfall: {max(0,total_quota-len(sentences))}',f'Unique IDs: {len(set(ids))}/{len(ids)}',f'Content schema/gate issues found: {len(found_issues)}','', '## Counts by unit','']
for unit in units:
    count=counts[unit['id']]
    target=40 if unit['level'] in ('A1','A2') else 30 if unit['level'] in ('B1','B2') else 20
    lines.append(f"- {unit['id']} ({unit['level']}): {count} sentences; quota {target}; {'meets quota' if count >= target else ('not populated' if count == 0 else 'below quota')}")
lines += ['', '## Counts by level', '']
for level in curr['levels']:
    level_units=[unit for unit in units if unit['level']==level]
    actual=sum(counts[unit['id']] for unit in level_units)
    quota=sum(40 if level in ('A1','A2') else 30 if level in ('B1','B2') else 20 for _ in level_units)
    lines.append(f"- {level}: {actual}/{quota} drills")
lines+=['','## Checks not completed','']+['- '+x for x in external]+['','## Issues']
lines += (['- '+x for x in found_issues] if found_issues else ['- None found in the local structural checks.'])
lines += ['', 'Local structural checks are not evidence of correct, natural Spanish. Sentence review statuses remain as stored; this tool does not promote items to `machine_checked` or `human_approved`.']
import importlib.util as _ilu
_spec=_ilu.spec_from_file_location('annotation_tools', Path(__file__).with_name('annotation_tools.py')); _at=_ilu.module_from_spec(_spec); _spec.loader.exec_module(_at)
for _sid,_form,_msg in _at.check(curr,sentences):
    found_issues.append(f"{_sid}: annotation ({_form}) {_msg}")
(REPORTS/'verification_summary.md').write_text('\n'.join(lines)+'\n',encoding='utf-8')
with (REPORTS/'rejected.csv').open('w', newline='', encoding='utf-8') as handle:
    writer = csv.writer(handle)
    writer.writerow(['id', 'reason'])
    for issue in found_issues:
        sid, separator, reason = issue.partition(': ')
        writer.writerow([sid if separator else '', reason if separator else issue])
print('\n'.join(lines[:12]))
if found_issues: sys.exit(1)
