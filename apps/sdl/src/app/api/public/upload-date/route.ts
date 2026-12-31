import {getSdlData} from '@/lib/sdl-data';
import {videoDate} from '@/lib/video-date';
import {unstable_cache} from 'next/cache';

const lookup=unstable_cache(async(link:string)=>(await videoDate(link))??null,['media-v2'],{revalidate:86400});
export async function GET(request:Request){
  const id=new URL(request.url).searchParams.get('record');
  const {levels}=await getSdlData();
  const record=levels.flatMap(l=>l.records).find(r=>r.id===id);
  if(!record)return Response.json(null,{status:404});
  try{return Response.json(record.uploadedAt||await lookup(record.link))}
  catch{return Response.json(null,{status:503})}
}
