#!/usr/bin/env python3
"""Read-only Cloudflare measured CPU/row/operation snapshot, no auth output."""
import argparse
import datetime
import json
import os
from pathlib import Path
import subprocess
import tempfile

parser=argparse.ArgumentParser()
parser.add_argument('--label',required=True)
parser.add_argument('--start',default='2026-12-08T00:00:00Z')
parser.add_argument('--end')
parser.add_argument('--out',type=Path,default=Path(__file__).resolve().parent.parent/'evidence')
args=parser.parse_args()
account='f12249d05845494d385d80253a902b04'
database='04109216-f017-4e36-b983-9df66b4381f8'
queue='a37240ffce7b4b4ba80601f00c8baac7'
bucket='collective-pensieve-synthetic-journals'
out=args.out
out.mkdir(parents=True,exist_ok=True)
end=args.end or datetime.datetime.now(datetime.timezone.utc).isoformat().replace('+00:00','Z')

def read_api(path,payload=None):
    config='silent\nshow-error\nmax-time = 45\nheader = '+json.dumps('Authorization: Bearer '+os.environ['CLOUDFLARE_API_TOKEN'])+'\nheader = "Accept: application/json"\n'
    command=['curl','--config','-','https://api.cloudflare.com/client/v4'+path]
    if payload is not None:
        config+='header = "Content-Type: application/json"\n'
        with tempfile.NamedTemporaryFile(mode='w',dir=out,suffix='.json') as handle:
            json.dump(payload,handle);handle.flush()
            result=subprocess.run(command+['--data-binary','@'+handle.name],input=config,capture_output=True,text=True,check=True)
    else:
        result=subprocess.run(command,input=config,capture_output=True,text=True,check=True)
    return json.loads(result.stdout)

timefilter='datetime_geq:'+json.dumps(args.start)+',datetime_leq:'+json.dumps(end)
query='''{viewer{accounts(filter:{accountTag:"'''+account+'''"}){
worker:workersInvocationsAdaptive(limit:1000,filter:{'''+timefilter+''',scriptName:"collective-pensieve-synthetic"}){sum{requests errors cpuTimeUs startupCpuTimeUs subrequests wallTime} avg{sampleInterval} quantiles{cpuTimeP50 cpuTimeP99} dimensions{eventType status scriptVersion}}
accountWorkers:workersInvocationsAdaptive(limit:1000,filter:{'''+timefilter+'''}){sum{requests errors cpuTimeUs startupCpuTimeUs}}
d1:d1AnalyticsAdaptiveGroups(limit:1000,filter:{'''+timefilter+''',databaseId:"'''+database+'''"}){sum{readQueries writeQueries rowsRead rowsWritten} avg{sampleInterval} count}
d1Storage:d1StorageAdaptiveGroups(limit:1000,filter:{'''+timefilter+''',databaseId:"'''+database+'''"}){max{databaseSizeBytes}}
r2:r2OperationsAdaptiveGroups(limit:1000,filter:{'''+timefilter+''',bucketName:"'''+bucket+'''"}){sum{requests responseBytes responseObjectSize} dimensions{actionType actionStatus responseStatusCode}}
r2Storage:r2StorageAdaptiveGroups(limit:1000,filter:{'''+timefilter+''',bucketName:"'''+bucket+'''"}){max{metadataSize objectCount payloadSize uploadCount} dimensions{storageClass}}
queue:queueMessageOperationsAdaptiveGroups(limit:1000,filter:{'''+timefilter+''',queueId:"'''+queue+'''"}){count sum{billableOperations bytes} avg{retryCount lagTime sampleInterval} dimensions{actionType outcome}}
}}}'''
result=read_api('/graphql',{'query':query})
report={'label':args.label,'accountId':account,'start':args.start,'end':end,'retrievedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'analytics':result,'queueRealtime':read_api(f'/accounts/{account}/queues/{queue}/metrics')}
filename=out/('usage-'+args.label+'.json')
filename.write_text(json.dumps(report,indent=2)+'\n')
print(json.dumps({'report':str(filename),**report},indent=2))
