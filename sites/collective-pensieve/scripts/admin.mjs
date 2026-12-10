/** Administrative client. Values come from a private file or environment, never CLI arguments. */
import {readFile,stat} from 'node:fs/promises';
const origin=new URL(process.env.PENSIEVE_API_URL||'https://collective-pensieve-synthetic.adnan-f-wahab.workers.dev');
if(origin.protocol!=='https:'||origin.username||origin.password)throw Error('HTTPS origin required');
const action=process.argv[2];
const allowed=['bootstrap','seed-pack','archive/start','archive/pause','archive/resume','archive/retry','archive/dispatch','archive/budget','archive/reconcile'];
if(!allowed.includes(action))throw Error(`Choose an admin action: ${allowed.join(', ')}`);
let key=process.env.PENSIEVE_ADMIN_KEY;
if(!key&&process.env.PENSIEVE_ADMIN_KEY_FILE){
 const path=process.env.PENSIEVE_ADMIN_KEY_FILE;
 if((await stat(path)).mode&0o077)throw Error('Admin credential file must have mode 0600');
 key=(await readFile(path,'utf8')).trim();
}
if(!key||key.length<24)throw Error('Configure PENSIEVE_ADMIN_KEY or a mode-0600 PENSIEVE_ADMIN_KEY_FILE');
let input='';for await(const chunk of process.stdin)input+=chunk;
const payload=input.trim()?JSON.parse(input):{};
const response=await fetch(origin.origin+'/api/admin/'+action,{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(60000)});
const body=await response.text();
if(!response.ok){console.error(`Admin operation HTTP ${response.status}: ${body}`);process.exitCode=1;}
else console.log(JSON.stringify(JSON.parse(body),null,2));
