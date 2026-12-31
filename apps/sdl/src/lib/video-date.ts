import {youtubeId} from './youtube-id';

export function videoSource(link:string){
  const id=youtubeId(link);
  if(id)return 'https://www.youtube.com/watch?v='+id;
  if(!URL.canParse(link))return;
  const {hostname,pathname}=new URL(link);
  const host=hostname.replace(/^www\./,'');
  if(host==='medal.tv' && /^\/(?:games\/[\w-]+\/)?clips\/[\w-]+\/?$/.test(pathname))return 'https://medal.tv'+pathname;
  if(host==='vimeo.com' && /^\/\d+$/.test(pathname))return 'https://vimeo.com'+pathname;
  if(host==='tiktok.com' && /^\/@[\w.-]+\/video\/\d{18,20}\/?$/.test(pathname))return 'https://www.tiktok.com'+pathname;
}
export async function videoDate(link:string){
  const source=videoSource(link);
  if(!source)return;
  if(source.startsWith('https://www.tiktok.com/')){
    const time=Number(BigInt(source.split('/video/')[1].replace('/','')) >> BigInt(32))*1000;
    if(time>=Date.UTC(2016,0)&&time<=Date.now())return new Date(time).toISOString();
    return;
  }
  const response=await fetch(source,{redirect:'error',signal:AbortSignal.timeout(8000),headers:{'Accept-Language':'en-US'}});
  if(!response.ok)return;
  const html=await response.text();
  const value=html.match(/<meta [^>]*(?:uploadDate|datePublished|article:published_time|video:release_date)["'][^>]*content=["']([^"']+)/i)?.[1]
    ||html.match(/"(?:uploadDate|datePublished|contentCreated|publishedAt)"\s*:\s*"([^"]+)"/i)?.[1];
  if(value && Number.isFinite(Date.parse(value)))return new Date(value).toISOString();
}
