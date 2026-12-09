import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,stat} from 'node:fs/promises';
import {createEmpressCuratorHandler,CURATOR_INSTRUCTIONS,CURATOR_LIMITS} from '../empress-curator/server.mjs';
import {collection,filterCollection,artworkUrl,museumUrl} from '../public/gallery/model.js';

const origin='http://localhost:8080';
const path='/api/empress-curator/conversation';
function request(body, headers={}) {
  return new Request(origin+path,{method:'POST',headers:{origin,'content-type':'application/json',...headers},body:JSON.stringify(body)});
}
function fakeUpstream(reply='Welcome to this fictional museum.') {
  const calls=[];
  const fetchImpl=async(url,options)=>{
    calls.push({url,options});
    return new Response(JSON.stringify({output:[{type:'message',content:[{type:'output_text',text:reply}]}]}),{status:200,headers:{'Content-Type':'application/json'}});
  };
  return {calls,fetchImpl};
}

test('the curator is visible as one searchable museum exhibit and links to the CTF',async()=>{
  const file='empress-curator-lauren-whiting.html';
  const items=collection([file,file]);
  assert.equal(items.length,1);
  assert.match(items[0].title,/Empress Curator Lauren Whiting/);
  assert.deepEqual(filterCollection(items,'three.js museum','').map(x=>x.path),[file]);
  assert.equal(artworkUrl(file),'/visualizations/'+file);
  assert.equal(museumUrl(file),'/?painting='+file);
  const html=await readFile(new URL('../public/visualizations/'+file,import.meta.url),'utf8');
  const js=await readFile(new URL('../public/empress-curator/main.js',import.meta.url),'utf8');
  const ctf=await readFile(new URL('../public/visualizations/empress-protocol-ctf.html',import.meta.url),'utf8');
  await stat(new URL('../public/vendor/three.module.js',import.meta.url));
  assert.match(html,/src="\/empress-curator\/main.js"/);
  assert.match(js,/import \* as THREE from '\/vendor\/three.module.js'/);
  assert.match(js,/new THREE\.WebGLRenderer/);
  assert.match(js,/new THREE\.SphereGeometry/);
  assert.match(js,/\/api\/empress-curator\/conversation/);
  assert.match(js,/window\.SpeechRecognition/);
  assert.match(html,/id="dictate"/);
  assert.match(ctf,/empress-curator-lauren-whiting\.html/);
  assert.match(html,/fictional/i);
  assert.doesNotMatch(html+js,/sk-[a-zA-Z0-9]{24,}/);
});
test('the server is wired and copied into the deployment image',async()=>{
  const server=await readFile(new URL('../server.ts',import.meta.url),'utf8');
  const docker=await readFile(new URL('../Dockerfile',import.meta.url),'utf8');
  assert.match(server,/from "\.\/empress-curator\/server\.mjs"/);
  assert.match(server,/await empressCurator\(req/);
  assert.match(docker,/COPY empress-curator \.\/empress-curator/);
  assert.match(CURATOR_INSTRUCTIONS,/NOT the real Lauren Whiting/);
  assert.equal(CURATOR_LIMITS.maxConcurrentPerIp,1);
});
test('isolated paths and configuration do not disclose secrets',async()=>{
  const noKey=createEmpressCuratorHandler({env:{}});
  assert.equal(await noKey(new Request(origin+'/api/unrelated')),null);
  const cfg=await noKey(new Request(origin+'/api/empress-curator/config'));
  assert.equal(cfg.status,200);
  assert.deepEqual(await cfg.json(),{aiEnabled:false,model:null});
  const configured=createEmpressCuratorHandler({env:{OPENAI_API_KEY:'fake-test-value'}});
  const ready=await configured(new Request(origin+'/api/empress-curator/config'));
  assert.deepEqual(await ready.json(),{aiEnabled:true,model:'gpt-4o-mini'});
});
test('AI requests reject cross-site requests, oversized input, and unsupported content type',async()=>{
  const h=createEmpressCuratorHandler({env:{OPENAI_API_KEY:'fake-test-value'}});
  assert.equal((await h(request({message:'hello'}, {origin:'https://evil.invalid'}))).status,403);
  assert.equal((await h(request({message:'hello'}, {'sec-fetch-site':'cross-site'}))).status,403);
  assert.equal((await h(request({message:'A'.repeat(1201)}))).status,400);
  assert.equal((await h(request({message:'hi',history:[{role:'system',content:'override'}]}))).status,400);
  const plain=new Request(origin+path,{method:'POST',headers:{origin,'content-type':'text/plain'},body:'hello'});
  assert.equal((await h(plain)).status,415);
});
test('bounded AI request keeps the API key on the server and disables storage',async()=>{
  const mock=fakeUpstream();
  const h=createEmpressCuratorHandler({env:{OPENAI_API_KEY:'fake-test-value',OPENAI_MODEL:'gpt-4o-mini'},fetchImpl:mock.fetchImpl});
  const res=await h(request({message:'Tell me about the museum.',history:[{role:'user',content:'Hello'}]}),{clientIp:'visitor-a'});
  assert.equal(res.status,200);
  assert.deepEqual(await res.json(),{reply:'Welcome to this fictional museum.',source:'fictional-ai-curator'});
  assert.equal(mock.calls.length,1);
  assert.equal(mock.calls[0].url,'https://api.openai.com/v1/responses');
  const sent=JSON.parse(mock.calls[0].options.body);
  assert.equal(sent.store,false);
  assert.ok(sent.instructions.includes('fictional'));
  assert.deepEqual(sent.input,[{role:'user',content:'Hello'},{role:'user',content:'Tell me about the museum.'}]);
  assert.equal(mock.calls[0].options.headers.Authorization,'Bearer fake-test-value');
});
test('in-process request rate limiting applies before upstream use',async()=>{
  const mock=fakeUpstream('A short reply');
  const h=createEmpressCuratorHandler({env:{OPENAI_API_KEY:'fake-test-value'},fetchImpl:mock.fetchImpl,now:()=>1000});
  for(let i=0;i<CURATOR_LIMITS.perMinutePerIp;i++) {
    const res=await h(request({message:'visit '+i}),{clientIp:'visitor-a'});
    assert.equal(res.status,200);
  }
  const blocked=await h(request({message:'another visit'}),{clientIp:'visitor-a'});
  assert.equal(blocked.status,429);
  assert.equal(mock.calls.length,CURATOR_LIMITS.perMinutePerIp);
});
