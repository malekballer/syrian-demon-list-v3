import {mediaEntries} from '@/lib/media-data';
import {unstable_cache} from 'next/cache';
const load=unstable_cache(async()=>{
  const rows=await mediaEntries('level_translation');
  return Object.fromEntries([...rows].map(([key,value])=>[key.slice('level_translation:'.length),JSON.parse(value)]));
},['translations-v1'],{revalidate:300});
export async function GET(){return Response.json(await load(),{headers:{'Cache-Control':'public,max-age=300'}})}
