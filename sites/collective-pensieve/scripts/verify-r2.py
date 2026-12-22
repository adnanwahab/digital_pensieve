#!/usr/bin/env python3
"""Independent authenticated R2 gzip download and public API comparison; never emits credentials."""
import argparse,gzip,hashlib,json,os,subprocess,tempfile
from pathlib import Path

p=argparse.ArgumentParser()
p.add_argument('--api-url',default='https://collective-pensieve-synthetic.adnan-f-wahab.workers.dev')
p.add_argument('--account-id',default='f12249d05845494d385d80253a902b04')
p.add_argument('--day',default='2026-12-07')
p.add_argument('--packs',nargs='+',type=int,default=[0])
p.add_argument('--out',type=Path,default=Path('evidence/r2'))
args=p.parse_args();args.out.mkdir(parents=True,exist_ok=True)
if not args.api_url.startswith('https://') or '@' in args.api_url:raise ValueError('Public HTTPS origin required')

def public(path):
 r=subprocess.run(['curl','-fsS','--max-time','30',args.api_url.rstrip('/')+path],capture_output=True,text=True,check=True)
 return json.loads(r.stdout)

reports=[]
for index in args.packs:
 if not 0<=index<500000:raise ValueError('Pack out of range')
 key=f'archives/synthetic-pensieve-v3/{args.day}/{index//1000:04d}/pack-{index:07d}.json.gz'
 url=f'https://api.cloudflare.com/client/v4/accounts/{args.account_id}/r2/buckets/collective-pensieve-synthetic-journals/objects/{key}'
 target=args.out/f'pack-{index:07d}.json.gz'
 config='\n'.join(['url = '+json.dumps(url),'header = '+json.dumps('Authorization: Bearer '+os.environ['CLOUDFLARE_API_TOKEN']),'header = "Accept-Encoding: gzip"'])+'\n'
 with tempfile.NamedTemporaryFile() as headers:
  subprocess.run(['curl','--fail','--silent','--show-error','--max-time','30','--dump-header',headers.name,'--output',str(target),'--config','-'],input=config,text=True,capture_output=True,check=True)
  selected={}
  for line in Path(headers.name).read_text().splitlines():
   if ':' in line:
    name,value=line.split(':',1)
    if name.lower() in ['etag','content-type','content-encoding']:selected[name.lower()]=value.strip()
 raw=target.read_bytes();assert raw[:2]==b'\x1f\x8b','R2 transfer must preserve gzip bytes'
 archive=json.loads(gzip.decompress(raw));records=archive['records']
 assert archive['version']=='synthetic-pensieve-v3' and archive['day']==args.day and archive['packIndex']==index
 assert archive['synthetic'] is True and len(records)==1000
 assert [r['id'] for r in records]==list(range(index*1000+1,index*1000+1001))
 assert all(r['synthetic'] and r['day']==args.day and r['text'] and r['events'] for r in records)
 etag=selected.get('etag','').strip('"');md5=hashlib.md5(raw).hexdigest();assert etag==md5,'R2 ETag differs from downloaded bytes'
 checks=[]
 for record in [records[0],records[-1]]+([records[41]] if index==0 else []):
  served=public(f'/api/journal/{record["id"]}?day={args.day}')
  assert served=={**record,'stored':True,'storage':'r2-archive'}
  checks.append({'id':record['id'],'storage':served['storage'],'fullRecordMatchesR2':True})
 reports.append({'key':key,'records':len(records),'firstId':records[0]['id'],'lastId':records[-1]['id'],'compressedBytes':len(raw),'sha256':hashlib.sha256(raw).hexdigest(),'etagMatches':True,'generatorVersion':archive.get('generatorVersion','legacy-prose-v3'),'journalChecks':checks})
status=public('/api/status')
report={'observedAt':__import__('datetime').datetime.now(__import__('datetime').timezone.utc).isoformat(),'origin':args.api_url,'physicalArchivedJournals':status['physicalArchivedJournals'],'r2ArchiveObjects':status['r2ArchiveObjects'],'archives':reports}
(args.out/'report.json').write_text(json.dumps(report,indent=2)+'\n');print(json.dumps(report,indent=2))
