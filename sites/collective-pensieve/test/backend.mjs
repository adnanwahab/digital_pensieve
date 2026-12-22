/** SQL-backed Cloudflare test adapter; migrations run unchanged against SQLite. */
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';

export const TEST_SECRET='this-is-a-long-demo-secret-with-32-chars';
export function createBackend({migrations=true,secret=TEST_SECRET}={}){
  const sqlite=new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys=ON');
  if(migrations){
    const directory=new URL('../migrations/',import.meta.url);
    for(const file of readdirSync(directory).filter(x=>x.endsWith('.sql')).sort())sqlite.exec(readFileSync(new URL(file,directory),'utf8'));
  }
  const r2Objects=new Map(),r2Metadata=new Map(),messages=[];
  const calls={r2Head:0,r2Get:0,r2Put:0,r2Delete:0,d1Reads:0,d1Writes:0,queueSend:0};
  const DB={
    prepare(sql){
      let args=[];
      const statement={
        sql,
        bind(...values){args=values;return statement;},
        async first(column){calls.d1Reads++;const value=sqlite.prepare(sql).get(...args)||null;return value&&column?value[column]:value;},
        async all(){calls.d1Reads++;const results=sqlite.prepare(sql).all(...args);return {success:true,results,meta:{duration:0,rows_read:results.length,rows_written:0}};},
        async run(){calls.d1Writes++;const result=sqlite.prepare(sql).run(...args);return {success:true,results:[],meta:{changes:Number(result.changes),last_row_id:Number(result.lastInsertRowid),duration:0,rows_read:0,rows_written:Number(result.changes)}};},
        async raw(){return sqlite.prepare(sql).all(...args).map(row=>Object.values(row));}
      };
      return statement;
    },
    async batch(statements){
      sqlite.exec('BEGIN');
      try{const results=[];for(const statement of statements)results.push(await statement.run());sqlite.exec('COMMIT');return results;}
      catch(error){sqlite.exec('ROLLBACK');throw error;}
    },
    async exec(sql){sqlite.exec(sql);return {count:1,duration:0};}
  };
  function objectMetadata(key){
    const bytes=r2Objects.get(key);
    if(!bytes)return null;
    const metadata=r2Metadata.get(key)||{};
    return {key,size:bytes.byteLength,etag:createHash('md5').update(bytes).digest('hex'),uploaded:metadata.uploaded||new Date(),httpMetadata:{...metadata.httpMetadata},customMetadata:{...metadata.customMetadata}};
  }
  const R2={
    async head(key){calls.r2Head++;return objectMetadata(key);},
    async get(key){
      calls.r2Get++;const bytes=r2Objects.get(key);if(!bytes)return null;
      return {...objectMetadata(key),body:new Blob([bytes]).stream(),arrayBuffer:async()=>bytes.slice().buffer,text:async()=>new TextDecoder().decode(bytes),json:async()=>JSON.parse(new TextDecoder().decode(bytes))};
    },
    async put(key,value,options={}){
      calls.r2Put++;
      const bytes=typeof value==='string'?new TextEncoder().encode(value):value instanceof Uint8Array?value.slice():new Uint8Array(await new Response(value).arrayBuffer());
      r2Objects.set(key,bytes);
      r2Metadata.set(key,{...options,uploaded:new Date()});
      return objectMetadata(key);
    },
    async delete(key){calls.r2Delete++;r2Objects.delete(key);r2Metadata.delete(key);},
    async list({prefix='',cursor,limit=1000}={}){
      const keys=[...r2Objects.keys()].filter(key=>key.startsWith(prefix)&&(!cursor||key>cursor)).sort();
      const selected=keys.slice(0,limit);
      return {objects:selected.map(objectMetadata),truncated:keys.length>selected.length,cursor:keys.length>selected.length?selected.at(-1):undefined};
    }
  };
  const queue={async sendBatch(batch){calls.queueSend+=batch.length;messages.push(...batch.map(x=>x.body));},async send(body){calls.queueSend++;messages.push(body);}};
  const env={JOURNALS:R2,META_DB:DB,ARCHIVE_QUEUE:queue,ADMIN_KEY:secret};
  const rows=table=>new Map(sqlite.prepare(`SELECT * FROM ${table}`).all().map(row=>[`${row.day}:${table==='journal_shards'?row.pack_index:row.id??''}`,row]));
  return {env,sqlite,db:sqlite,r2Objects,r2Metadata,messages,calls,close:()=>sqlite.close(),get shards(){return rows('journal_shards');},get overrides(){return rows('journal_overrides');},get archiveRuns(){return new Map(sqlite.prepare('SELECT * FROM archive_runs').all().map(row=>[row.day,row]));}};
}
export const mockBackend=createBackend;
