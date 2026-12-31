'use client';
import {victorOrder} from '@/lib/victor-order';
import {useEffect,useState} from 'react';
import type {LevelWithRecords} from '@/lib/sdl-data';
import {useLanguage} from './Language';

export function useDatedRecords(records?:LevelWithRecords['records']){
  const [dates,setDates]=useState<Record<string,string>>({});
  useEffect(()=>{
    const controller=new AbortController();
    const pending=(records||[]).filter(r=>r.id&&!r.uploadedAt);
    async function load(){
      while(pending.length&&!controller.signal.aborted){
        const row=pending.shift()!;
        try{
          const res=await fetch('/api/public/upload-date?record='+encodeURIComponent(row.id!),{signal:controller.signal});
          const date=res.ok&&await res.json();
          if(typeof date==='string'&&Number.isFinite(Date.parse(date)))setDates(prev=>({...prev,[row.link]:date}));
        }catch{/* Unavailable dates remain last. */}
      }
    }
    for(let i=0;i<4;i++)void load();
    return ()=>controller.abort();
  },[records]);
  return (records||[]).map(r=>({...r,uploadedAt:r.uploadedAt||dates[r.link]}))
    .sort(victorOrder);
}
export default function UploadDate({uploadedAt}:{uploadedAt?:string|null}){
  const language=useLanguage();
  return uploadedAt && Number.isFinite(Date.parse(uploadedAt)) ?
    <time dir={language==='ar'?'rtl':'ltr'} dateTime={uploadedAt}>
      {new Date(uploadedAt).toLocaleDateString(language,{timeZone:'UTC',year:'numeric',month:'short',day:'numeric'})}
    </time>:null;
}
