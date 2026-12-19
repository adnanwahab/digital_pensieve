import test from 'node:test';
import assert from 'node:assert/strict';
import {scenarios, eligible, reveal, classify, selfReports} from '../public/disagreement-observatory/engine.js';
import {collection, filterCollection, artworkUrl, museumUrl} from '../public/gallery/model.js';
import {paintingFrameAllow} from '../public/mueseum-mode/painting-links.js';
import {readFile} from 'node:fs/promises';
const file='disagreement-observatory.html';
for (const s of scenarios) test(s.title+' has six reachable fictional memories and a locked final branch',()=>{
 const found=[];
 assert.equal(reveal(s,found,s.mem[5][1]),-1);
 assert.equal(reveal(s,found,s.mem[0][2]),-1);
 for(let i=0;i<6;i++){
  assert.equal(eligible(s,found,i),true);
  assert.equal(reveal(s,found,s.mem[i][1]),i);
  found.push(i);
 }
 assert.equal(reveal(s,found,s.mem[0][1]),-1);
});
test('questions, concessions and simple claims are not ranked as disagreements',()=>{
 assert.equal(classify('What evidence supports this?').rank,-1);
 assert.equal(classify('I agree with you.').rank,-1);
 assert.equal(classify(scenarios[0].claim).rank,-1);
 assert.equal(classify('I disagree because the cost is too high.').rank,4);
 assert.equal(classify('You are an idiot.').rank,0);
 assert.equal(classify('No, that is wrong.').rank,3);
});
test('explicit user self-reports only',()=>{
 assert.deepEqual(selfReports('I need rest. I want quiet. I remember a reading room.'),{needs:['rest'],wants:['quiet'],memories:['a reading room']});
 assert.deepEqual(selfReports('What do you need?'),{needs:[],wants:[],memories:[]});
});
test('gallery discovery and active original microphone delegation',()=>{
 const items=collection([file,file,'support.json']);
 assert.equal(items.length,1);
 assert.equal(items[0].category,'Memory & mind');
 assert.deepEqual(filterCollection(items,'disagreement memories','Memory & mind').map(x=>x.path),[file]);
 assert.equal(museumUrl(file),'/?painting='+file);
 assert.equal(paintingFrameAllow(file,true,artworkUrl(file),'https://museum.example'),'microphone; autoplay; fullscreen');
 assert.match(paintingFrameAllow(file,false,artworkUrl(file),'https://museum.example'),/microphone 'none'/);
});
test('page links its local engine and standalone voice fallback',async()=>{
 const html=await readFile(new URL('../public/visualizations/'+file,import.meta.url),'utf8');
 assert.match(html,/from '\/disagreement-observatory\/engine\.js'/);
 assert.match(html,/href="\/visualizations\/disagreement-observatory\.html" target="_blank"/);
 assert.doesNotMatch(html,/chatgpt\.site|api\.openai\.com/);
});