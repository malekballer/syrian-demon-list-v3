'use client';
import {useLanguage} from './Language';

// gdLevelId spans are rendered separately, so proper names and links stay intact.
const phrases:[RegExp,string,string][]=[
  [/\blevels removed\s*—\s*First victor privated their completion videos:/gi,'مراحل حُذفت لأن أول من أنهاها جعل فيديوهات الإنجاز خاصة:','niveaux retirés car le premier vainqueur a rendu ses vidéos privées :'],
  [/\b(?:has been|was) placed (?:at|to)/gi,'أُدرجت في المرتبة','a été ajouté au rang'],
  [/\b(?:has been|was) removed(?: from the list)?/gi,'حُذفت من القائمة','a été retiré de la liste'],
  [/\b(?:has been|was) (?:raised|moved|lowered) from/gi,'انتقلت من المرتبة','est passé du rang'],
  [/\bto (?=#\d)/gi,'إلى المرتبة ','au rang '],
  [/\band below\b/gi,'وتحت','et derrière'],
  [/\babove\b/gi,'فوق','devant'],
  [/\bbelow\b/gi,'تحت','derrière'],
  [/\bthe list\b/gi,'القائمة','la liste'],
];
export function ChangeText({text}:{text:string}){
  const lang=useLanguage();
  if(lang==='en')return text;
  const localized=phrases.reduce((s,[pattern,ar,fr])=>s.replace(pattern,lang==='ar'?ar:fr),text);
  return lang==='ar'?localized.replace(/#\d+/g,'\u2066$&\u2069').replaceAll(', ','، '):localized;
}
