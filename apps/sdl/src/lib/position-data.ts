import { cache } from 'react';
import { unstable_cache } from 'next/cache';
import { getSupabaseAdmin } from '@arab-gd/shared';
import archive from './legacy-positions.json';
import v3 from './v3-positions.json';
import { applyPositionEdits, type Timeline, type Frame, type PositionEdit } from './positions';

export const getTimeline = cache(unstable_cache(async (): Promise<Timeline> => {
  const frames: Frame[] = [...archive.frames];
  const names: Record<number,string> = { ...archive.names };
  let nextSnapshot = 0;
  function includeSnapshots(until: number) {
    while (nextSnapshot < v3.frames.length && Date.parse(v3.frames[nextSnapshot].date) <= until) {
      const snapshot = v3.frames[nextSnapshot++];
      for (const id of snapshot.order) names[id] = (v3.names as Record<number,string>)[id];
      frames.push(snapshot);
    }
  }
  const last = frames.at(-1)!.date;
  const admin = getSupabaseAdmin();
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await admin.from('gd_activity').select('id,kind,created_at,payload')
      .eq('list_id','syrian').gt('created_at',last)
      .in('kind',['rank_snapshot','level_placed','level_removed','level_raised','level_lowered','removed','raised','lowered','placed'])
      .order('created_at').order('id').range(offset,offset+499);
    if (error) throw error;
    for (const row of data || []) {
      includeSnapshots(Date.parse(row.created_at));
      const payload = row.payload || {};
      const prior = frames.at(-1)!;
      const date = new Date(row.created_at).toISOString();
      if (row.kind === 'rank_snapshot') {
        const ids: number[] = payload.order;
        if (!Array.isArray(ids) || !ids.length || !ids.every(Number.isSafeInteger) || new Set(ids).size !== ids.length) continue;
        for (const id of ids) if (typeof payload.names?.[id] === 'string') names[id] = payload.names[id];
        frames.push({ date, order: ids, saved: true });
        continue;
      }
      const name = String(payload.level_name || '').trim();
      const id = Number(payload.gd_level_id) || Number(Object.keys(names).find(k => names[Number(k)].toLowerCase() === name.toLowerCase()));
      if (!id) continue;
      if (name) names[id] = name;
      const order = [...prior.order];
      const before = order.indexOf(id);
      const removed = row.kind.endsWith('removed');
      if (before < 0 && !row.kind.endsWith('placed')) continue;
      if (before >= 0) order.splice(before,1);
      if (!removed) {
        const rank = Number(payload.position);
        if (!Number.isSafeInteger(rank) || rank < 1) continue;
        order.splice(rank-1,0,id);
      }
      if (prior.order.join() !== order.join()) frames.push({ date, order, changed: id });
    }
    if (!data || data.length < 500) break;
  }
  includeSnapshots(Infinity);
  const corrections = await admin.from('gd_activity').select('payload').eq('list_id','syrian')
    .eq('kind','position_edit').order('id');
  if (corrections.error) throw corrections.error;
  const edits = (corrections.data || []).map(row=>row.payload as PositionEdit);
  return { frames: applyPositionEdits(frames,edits), names, deleted: edits.filter(e=>e.deleted).map(({id,date})=>({id,date})) };
}, ['sdl-rank-timeline-v3'], { revalidate: 60, tags:['sdl-history'] }));
