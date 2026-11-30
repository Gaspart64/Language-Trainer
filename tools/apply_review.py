import csv, json, sys
from datetime import datetime, timezone
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]; DATA=ROOT/'data'; REPORTS=ROOT/'reports'; REPORTS.mkdir(exist_ok=True)
if len(sys.argv)!=2: raise SystemExit('Usage: python3 tools/apply_review.py review/review_sheet.csv')
source=Path(sys.argv[1]); sentences=json.loads((DATA/'sentences.json').read_text(encoding='utf-8'))
by_id={s['id']:s for s in sentences}; log=[]; backfill=[]
with source.open(encoding='utf-8-sig',newline='') as f:
    for row in csv.DictReader(f):
        item=by_id.get((row.get('id') or '').strip())
        if not item: continue
        decision=(row.get('reviewer_decision') or '').strip().upper()
        if decision not in ('APPROVE','FIX','REJECT'): continue
        before=item.get('review',{}).get('status','pending_machine_checks')
        note=(row.get('reviewer_comment') or '').strip()
        if decision=='APPROVE':
            item['review']={'status':'human_approved','checks':item.get('review',{}).get('checks',[]),'notes':note,'reviewed_at':datetime.now(timezone.utc).isoformat()}
        elif decision=='FIX':
            correction=(row.get('reviewer_correction') or '').strip()
            if correction:
                item['es']=[correction]+[v for v in item.get('es',[])[1:]]
                item['review']={'status':'disputed','checks':[],'notes':f'Correction imported; rerun every automated check before approval. {note}'.strip()}
        elif decision=='REJECT':
            item['review']={'status':'rejected','checks':item.get('review',{}).get('checks',[]),'notes':note}
            backfill.append({'id':item['id'],'unit':item['unit'],'reason':note})
        log.append({'at':datetime.now(timezone.utc).isoformat(),'id':item['id'],'decision':decision,'before':before,'after':item['review']['status'],'comment':note})
(DATA/'sentences.json').write_text(json.dumps(sentences,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
log_path=REPORTS/'review_log.csv'; exists=log_path.exists()
with log_path.open('a',encoding='utf-8',newline='') as f:
    w=csv.DictWriter(f,fieldnames=['at','id','decision','before','after','comment'])
    if not exists: w.writeheader()
    w.writerows(log)
if backfill:
    (REPORTS/'backfill_required.json').write_text(json.dumps(backfill,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print(f'Applied {len(log)} decisions; {sum(1 for x in log if x["decision"]=="APPROVE")} approvals; {len(backfill)} rejected items require quota backfill.')
print('FIX rows remain disputed; run the full verification pipeline before assigning machine_checked. Human approval is only set by APPROVE rows.')
