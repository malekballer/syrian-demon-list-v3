import { revalidateTag, revalidatePath } from 'next/cache';
import { getSupabaseAdmin } from '@arab-gd/shared';
import { requirePermission } from '@/lib/admin-auth';
import { logAdminAction } from '@/lib/admin-audit';
import { getSdlData } from '@/lib/sdl-data';
import { getTimeline } from '@/lib/position-data';

export async function POST(request:Request) {
  const auth = await requirePermission('manage_changelog');
  if ('response' in auth) return auth.response;
  const actor = auth.player;
  if (!actor.permissions.includes('*') && !actor.staff_roles.includes('admin')) {
    return Response.json({error:'Admin access required.'},{status:403});
  }
  const body = await request.json().catch(() => null);
  const {id,date,rank,cause,action,target} = body || {};
  const adding = action === 'add';
  const deleting = action === 'delete';
  if (!Number.isSafeInteger(id) || id <= 0 || typeof date !== 'string' ||
      !['add','edit','delete','restore'].includes(action)) {
    return Response.json({error:'Invalid history entry.'},{status:400});
  }
  const timeline = await getTimeline();
  const index = timeline.frames.findIndex(f => f.date === date);
  const frame = timeline.frames[index];
  const hidden = timeline.deleted?.some(e=>e.id===id && e.date===date);
  if (adding) {
    if (!(await getSdlData()).levels.some(l=>(l.gd_level_id ?? l.id)===id))
      return Response.json({error:'Unknown SDL level.'},{status:400});
  } else if (!(hidden && action==='restore') && (!frame ||
    (!frame.order.includes(id) && !timeline.frames[index-1]?.order.includes(id) && !frame.edits?.[id]))) {
    return Response.json({error:'History has changed. Refresh the list.'},{status:409});
  }
  const source = adding ? 'manual:'+crypto.randomUUID() : frame?.sources?.[id] || date;
  const reset = action==='restore' || (deleting && source.startsWith('manual:'));
  const key = 'syrian:position:' + id + ':' + source;
  const store = getSupabaseAdmin().from('gd_activity');
  if (!reset && !deleting) {
    if (typeof target !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(target) || !Number.isFinite(Date.parse(target)) ||
        Date.parse(target)>Date.now() || Date.parse(target)<Date.UTC(2013,7,13)) {
      return Response.json({error:'Choose a valid past date and time (UTC).'},{status:400});
    }
    const stamp = Date.parse(target);
    const collision = timeline.frames.some(f=>Date.parse(f.date)===stamp && (adding || f!==frame));
    if (collision) return Response.json({error:'That snapshot already exists. Choose another time.'},{status:409});
    const base = timeline.frames.filter(f=>Date.parse(f.date)<=stamp && !(f===frame && source.startsWith('manual:') && target!==date)).at(-1);
    const max = (base?.order.filter(n=>n!==id).length ?? 0)+1;
    if (!Number.isSafeInteger(rank) || rank<0 || rank>max || (!rank && !base?.order.includes(id) && (adding || frame?.order.includes(id))) ||
        typeof cause!=='string' || !cause.trim() || cause.length>160) {
      return Response.json({error:'Enter an event and a valid rank up to '+max+'. Zero means removal.'},{status:400});
    }
  }
  const payload = deleting ? {id,date:source,deleted:true,rank:0,cause:''}
    : {id,date:source,target,rank,cause:typeof cause==='string' ? cause.trim() : ''};
  const {error} = reset === true
    ? await store.delete().eq('list_id','syrian').eq('kind','position_edit').eq('dedupe_key',key)
    : await store.upsert({list_id:'syrian',kind:'position_edit',dedupe_key:key,
        payload},{onConflict:'dedupe_key'});
  if (error) return Response.json({error:'Could not save history.'},{status:500});
  revalidateTag('sdl-history',{expire:0});
  revalidatePath('/list','layout');
  const auditLogged = await logAdminAction(actor,deleting ? 'Deleted historical position' : adding ? 'Added historical position' : reset ? 'Restored historical position' : 'Corrected historical position',key);
  return Response.json({success:true,auditLogged});
}
