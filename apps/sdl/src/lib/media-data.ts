import { getSupabaseAdmin } from '@arab-gd/shared';
import { createHash } from 'node:crypto';

export async function mediaEntries(kind:'record_date'|'video_date'|'level_translation'|'sdl_members'){
  const entries=new Map<string,string>();
  for(let i=0;;i+=500){
    const {data,error}=await getSupabaseAdmin().from('gd_activity').select('dedupe_key,payload')
      .eq('list_id','syrian').eq('kind',kind).order('dedupe_key').range(i,i+499);
    if(error)throw error;
    for(const row of data)if(typeof row.payload?.value==='string')entries.set(row.dedupe_key,row.payload.value);
    if(data.length<500)return entries;
  }
}
export function dateKey(kind:string,id:string,url:string){
  return kind+':syrian:'+id+':'+createHash('sha256').update(url).digest('hex');
}
export async function saveMedia(kind:string,key:string,value:string){
  const {error}=await getSupabaseAdmin().from('gd_activity').upsert({
    list_id:'syrian',kind,dedupe_key:key,payload:{value}
  },{onConflict:'dedupe_key'});
  if(error)throw error;
}
export async function withDates<T extends {id:string;video_url:string;sort_date?:string|null;video_uploaded_at?:string|null}>(rows:T[]){
  if(!rows.length)return [];
  const [manual,automatic]=await Promise.all([mediaEntries('record_date'),mediaEntries('video_date')]);
  return rows.map(r=>({...r,
    sort_date:(manual.get(dateKey('record_date',r.id,r.video_url))??r.sort_date)||null,
    video_uploaded_at:automatic.get(dateKey('video_date',r.id,r.video_url))||r.video_uploaded_at||null
  }));
}
