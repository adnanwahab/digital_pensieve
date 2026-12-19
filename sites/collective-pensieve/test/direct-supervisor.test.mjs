import test from 'node:test';
import assert from 'node:assert/strict';
import {supervise,nextUtcQuotaWindow} from '../scripts/run-direct-backfill.mjs';

test('direct supervisor waits only across its own daily guard and uses bounded waits',async()=>{
 let epoch=Date.parse('2026-12-08T23:59:50Z'),calls=0;const waits=[];
 const result=await supervise({}, {clock:()=>epoch,wait:async ms=>{waits.push(ms);epoch+=ms;},log:()=>{},run:async()=>++calls===1?{state:'waiting-daily-d1-quota',nextPack:123}:{state:'target-reached-awaiting-reconciliation',nextPack:1000}});
 assert.equal(calls,2);assert.equal(result.nextPack,1000);assert.ok(waits.every(ms=>ms<=30000));
 assert.equal(nextUtcQuotaWindow(Date.parse('2026-12-08T23:59:50Z')),Date.parse('2026-12-09T00:01:00Z'));
});

test('unexpected platform limits, budget failures and manual pauses never auto-restart',async()=>{
 for(const state of ['waiting-cloudflare-quota','waiting-api-rate-limit','waiting-budget-approval','paused-failure','paused-by-user']){
  let calls=0;const result=await supervise({}, {run:async()=>{calls++;return {state};},wait:async()=>assert.fail('Must not retry an unexpected failure'),log:()=>{}});
  assert.equal(calls,1);assert.equal(result.state,state);
 }
});
