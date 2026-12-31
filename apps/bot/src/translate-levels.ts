import {mediaEntries,saveMedia} from '../../sdl/src/lib/media-data';

// Only send public AREDL titles. Stop the batch when the provider is unavailable or rate limited.
async function translate(name:string,target:string){
  const url=new URL('https://api.mymemory.translated.net/get');
  url.searchParams.set('q',name);
  url.searchParams.set('langpair','en|'+target);
  const res=await fetch(url,{signal:AbortSignal.timeout(8000)});
  if(!res.ok)return;
  const data=await res.json();
  const value=data.responseData?.translatedText;
  if(Number(data.responseStatus)===200&&!data.quotaFinished&&typeof value==='string'&&value.trim()&&value.length<=180)return value.trim();
}
export async function translateLevels(names:string[]){
  const known=await mediaEntries('level_translation');
  let remaining=20;
  for(const name of new Set(names)){
    const key='level_translation:'+name;
    if(!name||known.has(key))continue;
    const ar=await translate(name,'ar');
    if(!ar)break;
    const fr=await translate(name,'fr');
    if(!fr)break;
    await saveMedia('level_translation',key,JSON.stringify([ar,fr]));
    if(!--remaining)break;
  }
}
