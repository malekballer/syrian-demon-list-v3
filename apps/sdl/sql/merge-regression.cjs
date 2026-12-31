const {PGlite}=require('@electric-sql/pglite')
const assert=require('node:assert/strict')
const db=new PGlite()
const ids=[1,2,3].map(i=>'00000000-0000-4000-a000-00000000000'+i)
const [s,t,a]=ids
;(async()=>{
await db.exec(`create role anon;create role authenticated;create role service_role;
create table players(id uuid primary key,username text,discord_id text);
create table player_lists(player_id uuid,list_id text,primary key(player_id,list_id));
create table demons(id bigint primary key,name text);
create table merges(id text primary key,player_id uuid,status text,from_username text,to_username text,reviewer text,result jsonb,processed_at timestamptz);
create table gd_records(id uuid default gen_random_uuid() primary key,list_id text,player_id uuid,demon_id bigint,progress int default 100,video_url text,status text,unlisted_level_name text,history jsonb default '[]',unique(player_id,demon_id,list_id,progress));
insert into players(id,username) values ('${s}','old'),('${t}','new'),('${a}','admin');
insert into merges(id,player_id,status,from_username,to_username) values ('req','${t}','pending','old','new');
insert into gd_records(list_id,player_id,demon_id,status,video_url) values
('syrian','${s}',1,'approved','a'),('syrian','${t}',1,'approved','a'),('syrian','${s}',2,'approved','b'),('syrian','${t}',2,'rejected','c'),('syrian','${s}',3,'pending','d'),('syrian','${s}',null,'pending','e'),('other','${s}',4,'approved','f');`)
await db.exec(require('fs').readFileSync(require('path').join(__dirname, 'sdl-merge-records.sql'),'utf8'))
const merge=async(ver=null)=>(await db.query("select sdl_merge_records($1,$2,$3,'req',$4) as x",[...ids,ver])).rows[0].x
const rows=async()=>(await db.query('select * from gd_records order by id')).rows
await assert.rejects(db.query("select sdl_merge_records($1,$1,$2,null,null)",[s,a]),/different players/)
let p=await merge();assert.equal(p.records.length,4)
await db.exec("update gd_records set video_url='changed' where video_url='b'")
await assert.rejects(merge(p.version),/Records changed/)
p=await merge()
const before=await rows()
await db.exec("alter table merges add constraint simulate_failure check(status='pending')")
await assert.rejects(merge(p.version),/simulate_failure/)
assert.deepEqual(await rows(),before)
await db.exec('alter table merges drop constraint simulate_failure')
const result=await merge(p.version);assert.equal(result.archived,2);assert.equal(result.moved,4);assert.equal(result.archived_ids.length,2);assert.equal(result.moved_ids.length,4)
const after=await rows()
assert.deepEqual(before.map(x=>[x.id,x.video_url]),after.map(x=>[x.id,x.video_url]))
assert.equal(after.filter(x=>x.player_id===t&&x.status==='approved').length,2)
assert.equal(after.filter(x=>x.status==='merged'&&x.merged_demon_id&&x.merged_status).length,2)
assert.equal(after.find(x=>x.list_id==='other').player_id,s)
await assert.rejects(merge(p.version),/Request changed/)
console.log('PASS self-merge, stale preview, rollback, evidence preservation, same video, approved wins, pending, unlisted, cross-list isolation and replay')
await db.close()
})().catch(e=>{console.error(e.message,e.where);process.exitCode=1})
