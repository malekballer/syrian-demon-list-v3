export type Frame = { date: string; order: number[]; labels?: Record<number,string>; commit?: string; v3?: boolean; saved?: boolean; changed?: number; sources?: Record<number,string>; edits?: Record<number,string> };
export type Timeline = { names: Record<number, string>; frames: Frame[]; deleted?: {id:number; date:string}[] };
export type PositionRow = { rank: number; delta: number; cause: string; date: string; commit?: string; v3?: boolean; own: boolean; source?:string; edited?: boolean; estimated: boolean };

export function positionRows({ frames, names }: Timeline, id: number, live: number[]) {
  const rows: PositionRow[] = [];
  let prior: number[] = [];
  let previousRank = 0;
  for (const frame of [...frames, { date: '', order: live } as Frame]) {
    const rank = frame.order.indexOf(id) + 1;
    const correction = frame.edits?.[id];
    if (rank !== previousRank || correction) {
      const delta = previousRank && rank ? previousRank - rank : 0;
      let own = true;
      let cause = !rank ? 'Removed' : !previousRank ? (rows.length ? 'Re-entered' : 'Placed') : 'Moved';
      // Adjacent swaps alone cannot tell us which of the two levels was moved.
      const directMove = !frame.changed && Math.abs(delta) > 1 &&
        prior.filter(n => n !== id).join() === frame.order.filter(n => n !== id).join();
      if (delta && frame.changed !== id && !directMove) {
        const aboveBefore = new Set(prior.slice(0, previousRank - 1));
        const aboveNow = new Set(frame.order.slice(0, rank - 1));
        const crossed = delta < 0 ? [...aboveNow].filter(n => !aboveBefore.has(n)) : [...aboveBefore].filter(n => !aboveNow.has(n));
        const entrants = crossed.filter(n => delta < 0 ? !prior.includes(n) : !frame.order.includes(n));
        const candidate = crossed[0];
        const movedAcross = crossed.length === 1 &&
          Math.abs(prior.indexOf(candidate) - frame.order.indexOf(candidate)) > 1 &&
          prior.filter(n => n !== candidate).join() === frame.order.filter(n => n !== candidate).join();
        const others = frame.changed || entrants[0] || (movedAcross ? candidate : null);
        if (others && crossed.includes(others)) {
          const action = delta < 0 ? (prior.includes(others) ? 'moved above' : 'placed above')
            : (frame.order.includes(others) ? 'moved below' : 'removed above');
          cause = crossed.length === 1 ? `${names[others] || 'Another level'} ${action}`
            : `${crossed.length} levels ${delta < 0 ? 'entered' : 'left'} the ranks above`;
          own = false;
        } else if (!frame.changed) { cause = 'List reordered'; own = false; }
      }
      if (!frame.date) cause = 'Current ranking';
      rows.push({ rank, delta, cause: correction || cause, edited: !!correction, source:frame.sources?.[id], date: frame.date, commit: frame.commit, v3: frame.v3, own, estimated: !!frame.date && !frame.commit && !frame.saved });
    }
    prior = frame.order;
    previousRank = rank;
  }
  return rows.reverse();
}

// date is the stable source key, even when the event is rescheduled.
export type PositionEdit = { id:number; date:string; target?:string; deleted?:boolean; rank:number; cause:string };
export function applyPositionEdits(frames:Frame[], edits:PositionEdit[]) {
  if (!edits.length) return frames;
  const snapshots = new Map(frames.map(f=>[f.date,f]));
  const events = new Map<string,PositionEdit[]>();
  const skipped = new Map<string,Set<number>>();
  const dates = new Set(snapshots.keys());
  for (const edit of edits) {
    const {date,target,id,deleted} = edit;
    const when = target || date;
    if (!deleted && (!edit.cause || !Number.isSafeInteger(edit.rank) || edit.rank<0)) continue;
    if (!date.startsWith('manual:') && (deleted || when!==date)) {
      const ids = skipped.get(date) || new Set<number>();
      ids.add(id);
      skipped.set(date,ids);
    }
    if (deleted || (!target && !snapshots.has(date)) ||
        (!snapshots.has(when) && !Number.isFinite(Date.parse(when)))) continue;
    dates.add(when);
    events.set(when,[...(events.get(when)||[]),edit]);
  }
  const result:Frame[] = [];
  const carry = new Map<number,number>();
  for (const date of [...dates].sort((a,b)=>Date.parse(a)-Date.parse(b))) {
    const snapshot = snapshots.get(date);
    const prior = result.at(-1)?.order || [];
    const updates = events.get(date) || [];
    const frame:Frame = snapshot ? {...snapshot} : {date,order:prior,saved:true,changed:updates[0]?.id};
    const move = (id:number,rank:number) => {
      frame.order = frame.order.filter(n=>n!==id);
      if (rank) frame.order.splice(rank-1,0,id);
    };
    // Ignore only this level's source event, keeping other simultaneous changes.
    // Carry the correction through unchanged snapshots until its next real move.
    for (const id of skipped.get(date) || []) carry.set(id,frame.order.indexOf(id));
    for (const [id,original] of carry) {
      if (snapshot && snapshot.order.indexOf(id)!==original) carry.delete(id);
      else move(id,prior.indexOf(id)+1);
    }
    for (const {id,date:source,rank,cause,target} of updates) {
      if (!target && frame.order.includes(id)!==(rank>0)) continue;
      if (rank>frame.order.length+Number(!frame.order.includes(id))) continue;
      move(id,rank);
      frame.edits = {...frame.edits,[id]:cause};
      frame.sources = {...frame.sources,[id]:source};
    }
    result.push(frame);
  }
  return result;
}
