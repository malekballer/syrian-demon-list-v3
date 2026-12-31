
import {translate as uiText,useLanguage as useUiLocale} from "@/components/Language";
import { LevelName, T } from '@/components/Language';
import GovernorateIcon from '@/components/GovernorateIcon';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import type { PanelPlayer as Player, PanelRecord as Row, PanelLevel as Level } from './queue-client';

const day = (s?:string|null) => s?.slice(0,10) || '—';
const url = (s?:string|null) => s && /^https?:\/\//i.test(s) ? s : undefined;
const pageSize = 15;
function useFilters(initial: Record<string,string>) {
  const uiLocale=useUiLocale();
  const [values,set] = useState(initial);
  const [index,page] = useState(0);
  function field(key:string, label:string, choices?:string[]) {
    const props = {value:values[key], onChange:(e:React.ChangeEvent<HTMLInputElement|HTMLSelectElement>)=>{
      set({...values,[key]:e.target.value}); page(0);
    }};
    return <label className="admin-field"><span>{key==='region' && <GovernorateIcon name={values[key]} />}<T text={label}/></span>{choices ?
      <select {...props}>{choices.map(choice=><option value={choice} key={choice}><T text={choice}/></option>)}</select> :
      <input {...props} type="search" placeholder={uiText("Search…",uiLocale)} />}</label>;
  }
  function paginate<T>(rows:T[]) {
    const last = Math.max(0,Math.ceil(rows.length/pageSize)-1);
    const current = Math.min(last,index);
    return {items:rows.slice(current*pageSize,(current+1)*pageSize),
      pager:<div data-tools=""><strong aria-live="polite">{rows.length} <T text="results"/></strong>
        <button onClick={()=>{set(initial);page(0)}}><T text={"Reset filters"}/></button>
        <button disabled={!current} onClick={()=>page(current-1)}><T text={"Previous"}/></button>
        {current+1} / {last+1}
        <button disabled={current===last} onClick={()=>page(current+1)}><T text={"Next"}/></button>
      </div>};
  }
  return {values,field,paginate};
}

export function Directory({create,busy,players,members,canStaff,showBans,canBan,canRegion,select}:{
  create:(name:string)=>void; busy:boolean; players:Player[]; members:string[]; canStaff:boolean; showBans:boolean; canBan:boolean; canRegion:boolean;
  select:(player:Player,task:string)=>void;
}) {
  const {values:v,field,paginate} = useFilters({q:'',type:'All',status:'All',region:'All'});
  const type = (p:Player)=> p.staff_roles.length || p.is_admin || p.is_editor ? 'Staff' : p.linked ? 'Linked' : 'Placeholder';
  const {items,pager} = paginate(players.filter(p=>
    [p.username,p.handle,p.id,p.country_code].some(x=>x?.toLowerCase().includes(v.q.trim().toLowerCase())) &&
    (v.type==='All'||type(p)===v.type) && (v.status==='All'||(p.banned?'Banned':'Active')===v.status) &&
    (v.region==='All'||(p.governorate||'Unset')===v.region)));
  return <section className="admin-card" data-desk="">
    <h2><T text={"Players"}/></h2>
    {canStaff&&<details><summary><T text="Create placeholder"/></summary>
      <form data-tools="" onSubmit={e=>{e.preventDefault();create(String(new FormData(e.currentTarget).get('username')));}}>
        <label className="admin-field"><T text="Player name"/><input name="username" required maxLength={48}/></label>
        <button disabled={busy}><T text="Create placeholder"/></button>
      </form>
    </details>}
    <div data-filters="">{field('q','Name, handle, ID or country')}{field('type','Account type',['All','Linked','Placeholder','Staff'])}
      {showBans && field('status','Account status',['All','Active','Banned'])}
      {field('region','Governorate',['All',...new Set(players.map(p=>p.governorate || 'Unset').sort())])}</div>
    {pager}
    <div data-scroll=""><table><thead><tr><th><T text={"Player"}/></th><th><T text="Type"/></th><th><T text={"Location"}/></th><th><T text="Joined"/></th>{showBans&&<th><T text={"Status"}/></th>}<th><T text="Manage"/></th></tr></thead>
      <tbody>{items.map(p=><tr key={p.id}><td><div data-person="">{p.avatar_url&&<img src={p.avatar_url} alt="" />}
        <div><a href={'/player/'+encodeURIComponent(p.username)} target="_blank" rel="noopener">{p.username} ↗</a>
        <small>{p.handle || p.id.slice(0,8)}</small></div></div></td>
        <td><T text={type(p)}/><small>{p.staff_roles.join(' · ')}</small></td><td><GovernorateIcon name={p.governorate} />{[p.country_code,p.governorate].filter(Boolean).join(' · ')||'—'}</td>
        <td>{day(p.created_at)}</td>{showBans&&<td><b data-state={p.banned?'rejected':'approved'}>{p.banned?<T text={'Banned'}/>:<T text={'Active'}/>}</b></td>}
        <td><div data-tools="">{canRegion&&(members.includes(p.id)||p.governorate)&&<button onClick={()=>select(p,'region')}><T text="Region"/></button>}
        {canStaff&&<button onClick={()=>select(p,'staff')}><T text="Roles"/></button>}
        {canBan&&<button onClick={()=>select(p,'ban')}><T text={"Ban settings"}/></button>}
        {!canBan&&!canStaff&&<a href={'/player/'+encodeURIComponent(p.username)}><T text={"Profile"}/></a>}</div></td></tr>)}</tbody></table></div>
    {!items.length&&<p><T text="No players match these filters."/></p>}
  </section>;
}

type Props = {rows:Row[]; players:Map<string,Player>; levels:Map<number,Level>; viewer:string; manager:boolean;
  canCreate:boolean; canPlace:boolean; busy:boolean; execute:(body:object,message:string,done?:()=>void)=>void};
const status = (r:Row)=>r.status||'pending';
const owns = (r:Row,id:string)=>r.player_id===id||r.submitted_by===id;
const unlisted = (r:Row)=>!r.demon_id||!!r.unlisted_level_name;
const eligible = (r:Row,id:string)=>status(r)==='pending'&&!owns(r,id)&&(!r.reviewed_by||r.reviewed_by===id);

export function Reviews(props:Props) {
  const uiLocale=useUiLocale();
  const {rows,players,levels,viewer,busy,execute}=props;
  const router=useRouter();
  const [refreshing,start]=useTransition();
  const [selected,open]=useState('');
  const [checked,check]=useState<string[]>([]);
  const [note,write]=useState('');
  const {values:v,field,paginate}=useFilters({q:'',reviewer:'',status:'Pending',device:'All',type:'All',sort:'Oldest first',assignment:'All'});
  const name=(r:Row)=>levels.get(r.demon_id??-1)?.name || r.unlisted_level_name || 'Unknown level';
  const reviewer=(r:Row)=>players.get(r.reviewed_by||'')?.username || (r.reviewed_by?'Staff':'Unassigned');
  const date=(r:Row)=>v.sort==='Last updated'?r.reviewed_at||r.created_at:r.created_at;
  const filtered=rows.filter(r=>
    (v.status==='All'||status(r)===v.status.toLowerCase()) &&
    (v.assignment==='All'||(v.assignment==='Mine'?r.reviewed_by===viewer:!r.reviewed_by)) &&
    (v.device==='All'||(r.platform||'pc').toLowerCase()===v.device.toLowerCase()) &&
    (v.type==='All'||(v.type==='Unlisted'?unlisted(r):!unlisted(r))) &&
    reviewer(r).toLowerCase().includes(v.reviewer.trim().toLowerCase()) &&
    [r.id,name(r),players.get(r.player_id)?.username,players.get(r.player_id)?.handle,r.notes,r.reject_reason,r.mod_category,r.unlisted_gd_id,levels.get(r.demon_id??-1)?.gd_level_id,
      ...r.staffNotes?.map(n=>n.note)??[],...(Array.isArray(r.history)?r.history.map(h=>h?.note):[])]
      .some(s=>String(s??'').toLowerCase().includes(v.q.trim().toLowerCase()))
  ).sort((a,b)=>((Date.parse(date(a)||'')||0)-(Date.parse(date(b)||'')||0))*(v.sort==='Oldest first'?1:-1));
  const {items,pager}=paginate(filtered);
  const active=rows.find(r=>r.id===selected);
  const available=items.filter(r=>eligible(r,viewer));
  const picked=available.filter(r=>checked.includes(r.id));
  const next=filtered.find(r=>eligible(r,viewer)&&!r.reviewed_by&&(props.canPlace||!unlisted(r)));
  function decide(result:string) {
    const ids=picked.filter(r=>result==='rejected'||!unlisted(r)).map(r=>r.id);
    if (!ids.length||!confirm((result==='approved'?'Accept ':'Deny ')+ids.length+' submissions with the same public note?')) return;
    execute({ids,status:result,review_note:note,reject_reason:note},'Decisions saved.',()=>{check([]);write('')});
  }
  if(active) return <Review key={active.id} {...props} row={active} back={()=>open('')} />;
  return <section className="admin-card" data-desk="">
    <div data-tools=""><h2><T text={"Submissions review"}/></h2>
      <button disabled={busy||refreshing} onClick={()=>start(()=>router.refresh())}>{refreshing?<T text={'Refreshing…'}/>:<T text={'Refresh'}/>}</button>
      <button disabled={busy||!next} onClick={()=>next&&execute({id:next.id,action:'claim'},'Submission claimed.',()=>open(next.id))}><T text={"Claim next"}/></button>
    </div>
    {props.canCreate&&<details><summary><T text={"Create submission"}/></summary>
      <form data-filters="" onSubmit={e=>{
        e.preventDefault();
        const form=e.currentTarget;
        execute({...Object.fromEntries(new FormData(form)),action:'create_pending'},'Submitted for another reviewer.',()=>form.reset());
      }}>
        <label className="admin-field"><T text={"Level"}/><select name="demonId" required><option value=""><T text={"Select level"}/></option>
          {[...levels.values()].map(l=><option value={l.id} key={l.id}><LevelName name={l.name}/></option>)}</select></label>
        <label className="admin-field"><T text={"Player"}/><select name="playerId" required><option value=""><T text={"Select player"}/></option>
          {[...players.values()].map(p=><option value={p.id} key={p.id}>{p.username}</option>)}</select></label>
        <label className="admin-field"><T text={"Device"}/><select name="platform"><option value="pc"><T text={"PC"}/></option><option value="mobile"><T text={"Mobile"}/></option><option value="other"><T text={"Other"}/></option></select></label>
        <label className="admin-field"><T text={"Completion link"}/><input name="videoUrl" type="url" required/></label>
        <button disabled={busy}><T text={"Send for review"}/></button>
      </form>
    </details>}
    <div data-filters="">{field('q','Level, player, ID or notes')}{field('reviewer','Reviewer')}
      {field('status','Status',['All','Pending','Approved','Rejected'])}{field('assignment','Assignment',['All','Unassigned','Mine'])}
      {field('device','Device',['All','PC','Mobile','Other'])}{field('type','Run',['All','Listed','Unlisted'])}
      {field('sort','Sort by',['Oldest first','Newest first','Last updated'])}</div>
    {pager}
    {picked.length>0&&<div data-tools=""><label className="admin-field"><T text="Public note for"/> {picked.length} <T text="selected"/><input maxLength={500} value={note} onChange={e=>write(e.target.value)}/></label>
      <button disabled={busy||picked.every(unlisted)} onClick={()=>decide('approved')}><T text="Accept listed ("/>{picked.filter(r=>!unlisted(r)).length})</button>
      <button className="admin-danger" disabled={busy} onClick={()=>decide('rejected')}><T text="Deny selected"/></button>
      <button onClick={()=>check([])}><T text={"Clear"}/></button></div>}
    <div data-scroll=""><table><thead><tr><th><input type="checkbox" aria-label={uiText("Select eligible page",uiLocale)} disabled={!available.length} checked={!!picked.length&&picked.length===available.length}
      onChange={e=>check(e.target.checked?available.map(r=>r.id):[])} /></th>
      <th><T text={"Submitted"}/></th><th><T text="Updated"/></th><th><T text={"Status"}/></th><th><T text={"Level"}/></th><th><T text={"Player"}/></th><th><T text={"Reviewer"}/></th><th><T text={"Device"}/></th><th><T text="Action"/></th></tr></thead>
      <tbody>{items.map(r=><tr key={r.id}><td><input type="checkbox" aria-label={'Select '+name(r)} checked={eligible(r,viewer)&&checked.includes(r.id)} disabled={!eligible(r,viewer)}
        onChange={e=>check(e.target.checked?[...checked,r.id]:checked.filter(id=>id!==r.id))}/></td>
        <td>{day(r.created_at)}</td><td>{day(r.reviewed_at||r.created_at)}</td><td><b data-state={status(r)}><T text={status(r)}/></b></td>
        <td><strong><LevelName name={name(r)}/></strong><small>{levels.get(r.demon_id??-1)?.position?'#'+levels.get(r.demon_id!)?.position:<T text={'Unlisted'}/>}</small></td>
        <td>{players.get(r.player_id)?.username||'Unknown'}<small>{players.get(r.player_id)?.handle}</small></td>
        <td>{reviewer(r)}</td><td>{r.platform||'PC'}</td>
        <td><button onClick={()=>open(r.id)}>{eligible(r,viewer)?<T text={'Review'}/>:<T text={'View'}/>}</button></td></tr>)}</tbody></table></div>
    {!items.length&&<p><T text={"No submissions match these filters."}/></p>}
  </section>;
}

function Review({row:r,rows,viewer,players,levels,busy,manager,canPlace,execute,back}:Props&{row:Row;back:()=>void}) {
  const uiLocale=useUiLocale();
  const [note,write]=useState('');
  const [internal,setInternal]=useState('');
  const [gd,setGd]=useState(String(r.unlisted_gd_id||''));
  const [decision,choose]=useState('');
  const p=players.get(r.player_id);
  const level=levels.get(r.demon_id??-1);
  const accepted=rows.filter(x=>x.player_id===r.player_id&&x.status==='approved'&&x.id!==r.id);
  const duplicate=accepted.find(x=>r.demon_id?x.demon_id===r.demon_id:r.unlisted_gd_id&&levels.get(x.demon_id??-1)?.gd_level_id===r.unlisted_gd_id);
  const mine=owns(r,viewer);
  const locked=r.reviewed_by&&r.reviewed_by!==viewer;
  const yt=url(r.video_url)?.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?.*?v=|embed\/|live\/|shorts\/))([\w-]{11})/i)?.[1];
  const history=Array.isArray(r.history)?r.history.filter(Boolean):[];
  const approve=decision==='approved';
  const needsId=unlisted(r)&&approve;
  const saveNote=()=>execute({id:r.id,action:'note',note:internal},'Staff note saved.',()=>setInternal(''));
  return <section className="admin-card" data-desk="">
    <div data-tools=""><button onClick={back}><T text="← Submissions"/></button><h2>{level?.position?'#'+level.position+' ':''}<LevelName name={level?.name||r.unlisted_level_name||''}/></h2>
      <b data-state={status(r)}><T text={status(r)}/></b>
      {r.reviewed_by&&<span>{status(r)==='pending'?<T text={'Claimed'}/>:<T text={'Reviewed'}/>} <T text="by"/> {players.get(r.reviewed_by)?.username||'Staff'}</span>}
      {!mine&&status(r)==='pending'&&(!locked||manager)&&<button disabled={busy} onClick={()=>execute({id:r.id,action:r.reviewed_by?'release':'claim'},'Assignment updated.')}>{r.reviewed_by?<T text={'Release claim'}/>:<T text={'Claim submission'}/>}</button>}
    </div>
    {duplicate&&<div className="admin-alert admin-alert--pending"><T text="Existing record"/> {url(duplicate.video_url)&&<a target="_blank" rel="noopener" href={url(duplicate.video_url)}><T text="Compare video ↗"/></a>}</div>}
    {mine&&<div className="admin-alert admin-alert--error"><T text="Another reviewer must handle your submission."/></div>}
    <div data-review="">
      <div>{yt?<iframe title={uiText("Completion video",uiLocale)} src={'https://www.youtube-nocookie.com/embed/'+yt} allowFullScreen />:<p><T text="Inline preview unavailable. Open the completion link to review."/></p>}
        <div data-tools="">{url(r.video_url)&&<a target="_blank" rel="noopener noreferrer" href={url(r.video_url)}><T text="Completion video ↗"/></a>}
        {url(r.raw_footage)?<a target="_blank" rel="noopener noreferrer" href={url(r.raw_footage)}><T text={"Raw footage"}/> ↗</a>:<T text={'No raw footage'}/>}</div>
        <h3><T text="Submission notes"/></h3><p>{r.notes||'None provided'}</p>
      </div>
      <div>
        <div data-person="">{p?.avatar_url&&<img src={p.avatar_url} alt=""/>}<div><strong>{p?.username}</strong>
          <small>{p?.handle} · {accepted.length} <T text="other approved records"/></small></div></div>
        <dl>{[['Submitted',day(r.created_at)],['Device',r.platform||'PC'],['Mod menu',r.mod_category],['GD ID',level?.gd_level_id||r.unlisted_gd_id]].map(([k,x])=><div key={k}><dt>{k}</dt><dd>{x||'—'}</dd></div>)}</dl>
        {eligible(r,viewer)&&<>
          <label className="admin-field"><T text="Staff note · reviewers only"/><textarea maxLength={1000} value={internal} onChange={e=>setInternal(e.target.value)}/></label>
          <button disabled={busy||!internal.trim()} onClick={saveNote}><T text={"Save staff note"}/></button>
          <hr/>
          <label className="admin-field"><T text="Decision"/><select value={decision} onChange={e=>choose(e.target.value)}><option value=""><T text="Choose decision"/></option>
            <option disabled={unlisted(r)&&!canPlace} value="approved"><T text={"Accept"}/></option><option value="rejected"><T text={"Deny"}/></option></select></label>
          {unlisted(r)&&!canPlace&&<small><T text="Accepting an unlisted level requires Add Level permission."/></small>}
          {needsId&&<label className="admin-field"><T text="Add level by GD ID"/><input value={gd} inputMode="numeric" onChange={e=>setGd(e.target.value)}/></label>}
          <label className="admin-field"><T text="Public reviewer note · also posted to Discord"/><textarea maxLength={500} value={note} onChange={e=>write(e.target.value)} /></label>
          {internal.trim()&&<small><T text="Save or clear the staff note before deciding."/></small>}
          <button disabled={busy||!decision||!!internal.trim()||(needsId&&!gd)} className={decision==='rejected'?'admin-danger':''}
            onClick={()=>execute({id:r.id,status:decision,gdLevelId:gd,review_note:note,reject_reason:note,expectedCreated:r.created_at},'Decision saved.',back)}><T text={"Save decision"}/></button>
        </>}
        {r.reject_reason&&<p>{r.reject_reason}</p>}
      </div>
    </div>
    <h3><T text={"History"}/></h3>
    <div data-scroll=""><table><thead><tr><th><T text={"Date"}/></th><th><T text={"Status"}/></th><th><T text="Author"/></th><th><T text={"Notes"}/></th></tr></thead>
      <tbody>{[...history,...(r.staffNotes||[]).map(n=>({...n,status:'Staff only',reviewerName:n.author}))]
        .sort((a,b)=>Date.parse(b.date)-Date.parse(a.date)).map((h,i)=><tr key={i}><td>{day(h.date)}</td><td><T text={h.status}/></td><td>{h.reviewerName||h.author}</td><td>{h.note}</td></tr>)}</tbody>
    </table></div>{!history.length&&!r.staffNotes?.length&&<small><T text="No history recorded."/></small>}
  </section>;
}
