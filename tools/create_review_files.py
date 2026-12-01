import csv
import json
from pathlib import Path
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment
from openpyxl.worksheet.datavalidation import DataValidation

ROOT=Path(__file__).resolve().parents[1]
REVIEW=ROOT/'review'; REVIEW.mkdir(exist_ok=True)
DATA=ROOT/'data'
with (DATA/'curriculum.json').open(encoding='utf-8') as f: curriculum=json.load(f)
with (DATA/'sentences.json').open(encoding='utf-8') as f: sentences=json.load(f)
with (DATA/'concepts.json').open(encoding='utf-8') as f: concepts=json.load(f)
HEADERS=['id','level','unit','english','hint','spanish_primary','other_accepted_spanish','concept','rule_text_shown','machine_checks_passed','disputed_flag','reviewer_decision','reviewer_correction','reviewer_comment']

def make_row(item):
    concept=item.get('concept') or ''
    status=item.get('review',{}).get('status','pending_machine_checks')
    checked=';'.join(item.get('review',{}).get('checks',[]))
    rule_text=lambda v: str(v).replace('**','')
    return [item['id'],item.get('level',''),item.get('unit',''),item.get('en',''),item.get('hint',''),(item.get('es') or [''])[0],'; '.join((item.get('es') or [])[1:]),concept,rule_text(item.get('rule_overrides',{}).get((item.get('tokens') or [{}])[0].get('form',''),item.get('rule_short') or concepts.get(concept,{}).get('rule_short',''))),checked,'yes' if status=='disputed' else 'no','','','']

rows=[make_row(item) for item in sentences]
unit_order={u['id']:i for i,u in enumerate(curriculum['units'])}
status={s['id']:s.get('review',{}).get('status','') for s in sentences}
rows.sort(key=lambda r:(0 if r[10]=='yes' else 1, 0 if status.get(r[0])!='tatoeba' else 1, unit_order.get(r[2],999),r[0]))

def write_csv(path, data):
    with path.open('w',encoding='utf-8-sig',newline='') as f:
        w=csv.writer(f); w.writerow(HEADERS); w.writerows(data)

def write_xlsx(path,data):
    wb=Workbook(); ws=wb.active; ws.title='Review'
    ws.append(HEADERS)
    for row in data: ws.append(row)
    ws.freeze_panes='A2'; ws.auto_filter.ref=ws.dimensions
    ws.row_dimensions[1].height=32
    for cell in ws[1]:
        cell.font=Font(bold=True,color='FFFFFF'); cell.fill=PatternFill('solid',fgColor='355E44'); cell.alignment=Alignment(wrap_text=True,vertical='center')
    widths=[17,9,10,36,24,40,40,30,56,35,14,22,42,42]
    for idx,width in enumerate(widths,1): ws.column_dimensions[chr(64+idx)].width=width
    validation=DataValidation(type='list',formula1='"APPROVE,FIX,REJECT"',allow_blank=True); ws.add_data_validation(validation); validation.add(f'L2:L{max(2,ws.max_row)}')
    wb.save(path)

write_csv(REVIEW/'review_sheet.csv',rows)
write_xlsx(REVIEW/'review_sheet.xlsx',rows)
# Coverage-first list: at most four rows per unit, with additional A1-A2 rows where available.
by_unit={}
for row in rows: by_unit.setdefault(row[2],[]).append(row)
priority=[]
for unit in curriculum['units']:
    group=by_unit.get(unit['id'],[])
    target=4 if unit['level'] in ('A1','A2') else 3
    priority.extend(group[:target])
# Do not fabricate records to reach 150; add more actual items round-robin across populated units.
if len(priority)<150:
    chosen={r[0] for r in priority}
    leftovers=[[r for r in by_unit.get(u['id'],[]) if r[0] not in chosen] for u in curriculum['units']]
    while len(priority)<150 and any(leftovers):
        for group in leftovers:
            if group and len(priority)<150:
                priority.append(group.pop(0))
priority=priority[:150]
write_csv(REVIEW/'review_sheet_priority.csv',priority)
print(f'Wrote review rows: {len(rows)}; priority rows: {len(priority)} (no synthetic review rows)')
