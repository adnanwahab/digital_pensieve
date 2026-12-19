/** Upload a small controlled set of synthetic R2 packs after deployment. */
const args=process.argv.slice(2);
function arg(name,defaultValue){const key='--'+name,at=args.indexOf(key);return at<0?defaultValue:args[at+1];}
const url=(process.env.PENSIEVE_API_URL||'').replace(/\/$/,''),key=process.env.PENSIEVE_ADMIN_KEY||'';
const packs=Number(arg('packs','1')),startPack=Number(arg('start-pack','0')),day=arg('day','2026-12-07');
if(!/^https:\/\//.test(url)||key.length<24)throw Error('Set PENSIEVE_API_URL=https://... and PENSIEVE_ADMIN_KEY (24+ characters).');
if(!Number.isSafeInteger(packs)||packs<1||packs>50||!Number.isSafeInteger(startPack)||startPack<0||startPack+packs>500000)throw Error('--packs 1–50 and --start-pack in the 0–499999 range are required.');
for(let i=0;i<packs;i++){
 const packIndex=startPack+i;
 const response=await fetch(`${url}/api/admin/seed-pack`,{method:'POST',headers:{'Authorization':`Bearer ${key}`,'Content-Type':'application/json'},body:JSON.stringify({day,packIndex,confirm:'WRITE_SYNTHETIC_RECORDS'})});
 const result=await response.json();if(!response.ok)throw Error(`Upload failed for pack ${packIndex}: ${result.error||response.status}`);
 console.log(`Pack ${packIndex}: ${result.wasWritten?'new R2 object':'existing R2 object'}, IDs ${result.firstId}–${result.lastId}`);
}
console.log('Seed complete. Query /api/storage to check physically archived counts.');
