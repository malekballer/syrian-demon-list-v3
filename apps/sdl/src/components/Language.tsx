'use client';
import {createContext,useContext,useEffect,useRef,useState,type ReactNode} from 'react';
import phrases from '@/lib/translations.json';
import french from '@/lib/french-levels.json';
import names from '@/lib/arabic-levels.json';

type Locale='en'|'ar'|'fr';
const key='sdl-language';
const Context=createContext<Locale>('en');
export const useLanguage=()=>useContext(Context);
export function detect(locale:string):Locale {
  const lang=locale.toLowerCase().split('-')[0];
  return lang==='ar'||lang==='fr'?lang:'en';
}
export function translate(value:string,lang:Locale) {
  if(lang==='en') return value;
  const pair=(phrases as Record<string,string[]>)[value.toLowerCase()];
  return Array.isArray(pair) ? pair[lang==='ar'?0:1] : value;
}
export function T({text}:{text:string}) {return translate(text,useLanguage());}
type Catalog=Record<string,string[]>;
const Levels=createContext<Catalog>({});
function titleFor(name:string,lang:Locale,levels:Catalog):string{
  if(lang==='en')return name;
  const ranked=name.match(/^(#[\d?]+ )(.+)$/);
  if(ranked)return ranked[1]+titleFor(ranked[2],lang,levels);
  const local=(lang==='ar'?names:french) as Record<string,string>;
  const label=local[name]||levels[name]?.[lang==='ar'?0:1];
  return typeof label==='string' ? '\u2066'+name+' ('+(lang==='ar'?'\u2067'+label+'\u2069':label)+')\u2069' : name;
}
export function LevelName({name}:{name:string}) {
  return titleFor(name,useLanguage(),useContext(Levels));
}
function useBrowserTitle(lang:Locale,levels:Catalog){
  const original=useRef(''),previous=useRef('');
  useEffect(()=>{
    const update=()=>{
      if(document.title!==previous.current)original.current=document.title;
      const raw=original.current;
      const profile=raw.match(/^(.+)'s Profile$/);
      const level=raw.match(/^(#\d+ - )(.+)$/);
      const title=profile&&lang!=='en'?(lang==='ar'?'الملف الشخصي لـ ':'Profil de ')+profile[1]:
        level?level[1]+titleFor(level[2],lang,levels):
        raw.split(/( - | · | \| )/).map(part=>translate(part,lang)).join('');
      if(document.title!==title)document.title=title;
      previous.current=document.title;
    };
    update();
    const observer=new MutationObserver(update);
    observer.observe(document.head,{childList:true,subtree:true,characterData:true});
    return ()=>observer.disconnect();
  },[lang,levels]);
}

const choices={en:'English',ar:'العربية',fr:'Français'};
const copy={
  en:['Welcome to SDL','Language','Appearance','Classic','Continue','Experimental effects may slow down your device.'],
  fr:['Bienvenue sur SDL','Langue','Apparence','Classique','Continuer','Les effets expérimentaux peuvent ralentir votre appareil.'],
  ar:['مرحبًا بك في SDL','اللغة','المظهر','كلاسيكي','متابعة','قد تؤثر المؤثرات التجريبية في أداء جهازك.']
};
function Languages({lang,change}:{lang:Locale;change:(lang:Locale)=>void}) {
  return <label>{copy[lang][1]}<select value={lang} onChange={e=>change(detect(e.target.value))}>
    {Object.entries(choices).map(([id,name])=><option key={id} value={id} lang={id}>{name}</option>)}
  </select></label>;
}
export function LanguageSettings(){
  const lang=useLanguage();
  return <section className="account-card" data-languages=""><Languages lang={lang} change={value=>{
    window.dispatchEvent(new CustomEvent('sdl-language',{detail:value}));
  }}/></section>;
}
export function LanguageProvider({children,saveTheme}:{children:ReactNode;saveTheme:(on:boolean)=>void}){
  const [lang,setLang]=useState<Locale>('en');
  const [glass,setGlass]=useState(false);
  const dialog=useRef<HTMLDialogElement>(null);
  function apply(value:Locale){
    document.documentElement.lang=value;
    document.documentElement.dir=value==='ar'?'rtl':'ltr';
    setLang(value);
  }
  function persist(value:Locale){
    apply(value);
    try{localStorage.setItem(key,value)}catch{}
  }
  useEffect(()=>{
    let saved=null;
    try{saved=localStorage.getItem(key);setGlass(localStorage.getItem('sdl-liquid-glass-alpha-v1')==='on')}catch{}
    apply(detect(saved || navigator.languages?.[0] || navigator.language || 'en'));
    if(!saved && !dialog.current?.open) dialog.current?.showModal();
    const update=(event:Event)=>persist(detect((event as CustomEvent<string>).detail));
    const sync=(e:StorageEvent)=>{if(e.key===key && e.newValue){ apply(detect(e.newValue));dialog.current?.close(); }};
    window.addEventListener(key,update);
    window.addEventListener('storage',sync);
    return ()=>{window.removeEventListener(key,update);window.removeEventListener('storage',sync)};
  },[]);
  const [levels,setLevels]=useState<Catalog>({});
  useBrowserTitle(lang,levels);
  useEffect(()=>{
    if(lang!=='en')fetch('/api/public/level-translations').then(async r=>{if(r.ok)setLevels(await r.json())}).catch(()=>{});
  },[lang]);
  const labels=copy[lang];
  return <Context.Provider value={lang}><Levels.Provider value={levels}>{children}</Levels.Provider>
    <dialog ref={dialog} data-languages="" aria-labelledby="welcome" onCancel={event=>event.preventDefault()}>
      <h2 id="welcome">{labels[0]}</h2>
      <Languages lang={lang} change={apply}/>
      <fieldset><legend>{labels[2]}</legend>
        {[false,true].map(on=><button type="button" key={String(on)} aria-pressed={glass===on} onClick={()=>setGlass(on)}>{on?translate('Liquid Glass',lang):labels[3]}</button>)}
      </fieldset>
      {glass && <p>{labels[5]}</p>}
      <button type="button" onClick={()=>{persist(lang);dialog.current?.close();saveTheme(glass)}}>{labels[4]}</button>
    </dialog>
  </Context.Provider>
}
