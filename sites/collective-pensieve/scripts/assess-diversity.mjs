/** Reproducible local prose audit. Counts variation without claiming human originality. */
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {GENRES,VERSION,generateJournal} from '../public/generator.mjs';

const sampleCount=Number(process.argv[2]||10000);
if(!Number.isSafeInteger(sampleCount)||sampleCount<10000||sampleCount>100000)throw Error('Use 10,000–100,000 samples');
const records=Array.from({length:sampleCount},(_,i)=>generateJournal(i+1));
const frequency=values=>{const counts=new Map();for(const value of values)counts.set(value,(counts.get(value)||0)+1);return counts;};
const maxCount=counts=>Math.max(0,...counts.values());
const quantile=(values,f)=>{const sorted=[...values].sort((a,b)=>a-b);return sorted[Math.min(sorted.length-1,Math.floor(sorted.length*f))]};
const normalize=text=>text.replace(/\b(?:FA-)?[A-Z]*\d[A-Z\d-]*\b/g,'<address>').replace(/\s+/g,' ').trim().toLowerCase();
const content=records.map(r=>normalize(r.text));
const paragraphs=records.flatMap(r=>r.text.split(/\n\s*\n/).map(p=>p.trim()).filter(p=>p.length>70));
const sentenceCounts=frequency(records.flatMap(r=>r.text.split(/[.!?]\s+/).map(s=>s.trim()).filter(s=>s.length>35)));
const charLengths=records.map(r=>r.text.length);
const groups=GENRES.map(genre=>{
 const group=records.filter(r=>r.genre===genre),texts=frequency(group.map(r=>r.text)),normalized=frequency(group.map(r=>normalize(r.text)));
 return {genre,count:group.length,uniqueTexts:texts.size,uniqueContentIgnoringAddresses:normalized.size,largestIdenticalTextGroup:maxCount(texts),minCharacters:Math.min(...group.map(r=>r.text.length)),maxCharacters:Math.max(...group.map(r=>r.text.length)),eventCounts:[...new Set(group.map(r=>r.events.length))].sort((a,b)=>a-b),voices:[...new Set(group.map(r=>r.voice))].length,documentStructures:[...new Set(group.map(r=>r.structure||'legacy-unlabelled'))].sort()};
});
const uniqueTexts=new Set(records.map(r=>r.text)).size;
const report={archiveVersion:VERSION,generatorRevisions:[...new Set(records.map(r=>r.generatorVersion||r.version))],sampleCount,range:`IDs 1..${sampleCount}, 2026-12-07`,uniqueTexts,exactDuplicateCount:sampleCount-uniqueTexts,uniqueContentIgnoringAddresses:new Set(content).size,formats:groups.length,voices:new Set(records.map(r=>r.voice)).size,moods:new Set(records.map(r=>r.mood)).size,perspectives:[...new Set(records.map(r=>r.perspective||'unspecified'))],eventCounts:[...new Set(records.map(r=>r.events.length))].sort((a,b)=>a-b),characters:{min:Math.min(...charLengths),p10:quantile(charLengths,.1),median:quantile(charLengths,.5),p90:quantile(charLengths,.9),max:Math.max(...charLengths),mean:Math.round(charLengths.reduce((a,b)=>a+b,0)/sampleCount)},paragraphs:{count:paragraphs.length,unique:new Set(paragraphs).size,largestRepeatedGroup:maxCount(frequency(paragraphs))},mostRepeatedLongSentences:[...sentenceCounts].filter(([,n])=>n>=sampleCount*.015).sort((a,b)=>b[1]-a[1]).slice(0,12).map(([sentence,count])=>({sentence,count})),genres:groups,limitations:'Combinatorial synthetic writing, not independent human authorship or a guarantee that every one of 500M full texts is unique. Address normalization prevents IDs alone from satisfying diversity checks. Repeated genre boilerplate is reported rather than hidden.'};
await mkdir(new URL('../reports/',import.meta.url),{recursive:true});
const destination=new URL(`../reports/diversity-${report.generatorRevisions[0]}.json`,import.meta.url);
await writeFile(destination,JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({...report,genres:undefined,mostRepeatedLongSentences:undefined,report:destination.pathname},null,2));
