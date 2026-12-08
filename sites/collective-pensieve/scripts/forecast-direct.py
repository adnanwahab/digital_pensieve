#!/usr/bin/env python3
"""Measured direct-uploader Free forecast, with ramp and R2 unit rounding."""
import argparse
import json
import math
from pathlib import Path

p=argparse.ArgumentParser()
p.add_argument('checkpoint',type=Path)
p.add_argument('--daily-d1-rows',type=int,default=80000)
p.add_argument('--daily-d1-reads',type=int,default=4000000)
p.add_argument('--base-db-bytes',type=int,default=0)
p.add_argument('--max-db-bytes',type=int,default=450000000)
p.add_argument('--variation-factor',type=float,default=1.15)
p.add_argument('--db-growth-factor',type=float,default=1.25)
p.add_argument('--reserve-usd',type=float,default=2)
p.add_argument('--output',type=Path)
p.add_argument('--provisional',action='store_true',help='Allow a100-pack early forecast; never authorizes launch')
a=p.parse_args()
checkpoint=json.loads(a.checkpoint.read_text())
m=checkpoint['metrics']
n=m['processedPacks']
assert n >= (100 if a.provisional else 1000),'Completed1M-record pilot required, or explicit --provisional for completed100K'
assert a.daily_d1_rows<=80000 and a.daily_d1_reads<=4000000
total=500000
factor=a.variation_factor
avg_bytes=m['archivedBytes']/n
writes_per=m['d1RowsWritten']/n
reads_per=m['d1RowsRead']/n
api_per=m['apiCalls']/n
api_days=api_per*total*factor/3/86400
write_days=writes_per*total*factor/a.daily_d1_rows
read_days=reads_per*total*factor/a.daily_d1_reads
wall_days=m['wallMs']/1000/n*total*factor/86400
days=math.ceil(max(api_days,write_days,read_days,wall_days))
stored_gb=avg_bytes*total*factor/1e9
class_a=m['r2ClassA']/n*total*factor
class_b=m['r2ClassB']/n*total*factor
db_growth=max(0,m['databaseBytes']-a.base_db_bytes)/n
projected_db=a.base_db_bytes+db_growth*total*a.db_growth_factor

def cost_for_offset(offset,allowances):
    cycles={}
    for day in range(days+30):
        cycle=(day+offset)//30
        c=cycles.setdefault(cycle,{'gbMonths':0,'classA':0,'classB':0})
        c['gbMonths']+=stored_gb*min((day+1)/days,1)/30
        if day<days:
            c['classA']+=class_a/days
            c['classB']+=class_b/days
    costs={'r2StorageUsd':0,'r2ClassAUsd':0,'r2ClassBUsd':0}
    for c in cycles.values():
        costs['r2StorageUsd']+=math.ceil(max(0,c['gbMonths']-(10 if allowances else 0)))*.015
        costs['r2ClassAUsd']+=math.ceil(max(0,c['classA']-(1000000 if allowances else 0))/1000000)*4.5
        costs['r2ClassBUsd']+=math.ceil(max(0,c['classB']-(10000000 if allowances else 0))/1000000)*.36
    costs['sumUsd']=sum(costs.values())
    costs['billingOffsetDays']=offset
    costs['modeledBillingCycles']=len(cycles)
    return costs

exhausted=max((cost_for_offset(i,False) for i in range(30)),key=lambda x:x['sumUsd'])
available=max((cost_for_offset(i,True) for i in range(30)),key=lambda x:x['sumUsd'])
projected=exhausted['sumUsd']+a.reserve_usd
report={
    'basis':'Completed direct Bun uploader pilot; Free D1 and Worker plan; all shared R2 allowances assumed exhausted for conservative case',
    'provisional':n<1000,
    'measuredPilotPacks':n,'averageCompressedBytes':avg_bytes,
    'measuredRowsWrittenPerPack':writes_per,'measuredRowsReadPerPack':reads_per,
    'measuredManagementCallsPerPack':api_per,'measuredLocalProcessCpuMs':m['processCpuMs'],
    'measuredDatabaseBytes':m['databaseBytes'],'databaseBaselineBytes':a.base_db_bytes,
    'projectedDatabaseBytes':math.ceil(projected_db),'databaseWithinSafetyLimit':projected_db<a.max_db_bytes,
    'variationAndRetryFactor':factor,'databaseGrowthFactor':a.db_growth_factor,
    'projectedDays':days,'limitingDays':{'managementApi':api_days,'d1Writes':write_days,'d1Reads':read_days,'observedPilotThroughput':wall_days},
    'finalStorageGBWithReserve':stored_gb,'r2ClassAOperationsWithReserve':math.ceil(class_a),'r2ClassBOperationsWithReserve':math.ceil(class_b),
    'storageRetentionAssumption':'Linear archive ramp over projectedDays, then 30 full days at final size; peaks and per-period rounding simulated for all30 renewal-day offsets',
    'conservativeR2CostNoAllowances':exhausted,'illustrativeR2CostAllAllowancesAvailable':available,
    'additionalReserveUsd':a.reserve_usd,'workersBaseUsd':0,'workerGenerationCpuUsd':0,'queueOperations':0,'d1FreeUsageUsd':0,
    'projectedTotalUsd':round(projected,3),'within25UsdProjection':projected<=25,
    'launchNotAuthorizedByThisReport':True,
    'remainingLaunchChecks':['Daily quota ledger includes existing account activity and persisted resume state','Actual D1 database remains under450MB safety threshold','No unauthenticated public mutation or paid plan change','Remote checkpoint/resume verified','Full approval records pilot timestamps, exact service counts, and projection inputs'],
    'limitations':['A projection is not an invoice maximum; spending outside this bounded upload is separate','Billing permission is absent, so allowance availability and renewal day are not verified','Unknown tax is not calculated; reserve must be retained','Free D1 storage or daily quota exhaustion stops indexing and requires pause, never automatic upgrade'],
}
rendered=json.dumps(report,indent=2)+'\n'
if a.output:a.output.write_text(rendered)
print(rendered,end='')
