import { logActivity } from './aredl';
import { getSupabaseAdmin } from '@arab-gd/shared';

export async function getSyrianEntries() {
  const admin = getSupabaseAdmin();
  const { data, error } = await admin
    .from('list_entries')
    .select('demon_id, position, aredl_rank')
    .eq('list_id', 'syrian')
    .order('position', { ascending: true });
  if (error) throw error;
  return data || [];
}

type Entry = { demon_id: number; position: number; aredl_rank: number | null };

export async function inGroups<T>(items: T[], write: (item: T) => Promise<void>) {
  for (let start = 0; start < items.length; start += 8) {
    const results = await Promise.allSettled(items.slice(start, start + 8).map(write));
    const failure = results.find(result => result.status === 'rejected');
    if (failure) throw failure.reason;
  }
}

// Move changed rows clear of occupied positions before assigning their final ranks.
export async function saveOrder(original: Entry[], ordered: Entry[], start = 1) {
  const admin = getSupabaseAdmin();
  const before = new Map(original.map(entry => [entry.demon_id, entry]));
  const changes = ordered.flatMap((entry, index) => {
    const previous = before.get(entry.demon_id);
    if (!previous) throw new Error('Unknown list entry');
    const position = start + index;
    if (previous.position === position && previous.aredl_rank === entry.aredl_rank) return [];
    return [{ previous, position, rank: entry.aredl_rank }];
  });
  const moved = changes.filter(change => change.previous.position !== change.position);
  const offset = Math.max(start + ordered.length, ...original.map(entry => entry.position)) + 1;
  async function write(id: number, values: { position: number; aredl_rank?: number | null }) {
    const { error } = await admin.from('list_entries').update(values).eq('list_id', 'syrian').eq('demon_id', id);
    if (error) throw error;
  }
  const stage = ({ previous }: typeof changes[number]) =>
    write(previous.demon_id, { position: previous.position + offset });
  try {
    await inGroups(moved, stage);
    await inGroups(changes, ({ previous, position, rank }) =>
      write(previous.demon_id, previous.aredl_rank === rank ? { position } : { position, aredl_rank: rank }));
  } catch (error) {
    // A failed request may have committed. Restore the snapshot before reporting failure.
    await inGroups(moved, stage);
    await inGroups(changes, ({ previous }) =>
      write(previous.demon_id, { position: previous.position, aredl_rank: previous.aredl_rank }));
    throw error;
  }
}

async function insertEntry(entries: Entry[], demonId: number, aredlRank: number | null) {
  const index = entries.findIndex(entry =>
    aredlRank !== null && entry.aredl_rank !== null && entry.aredl_rank > aredlRank);
  const position = index < 0 ? entries.length + 1 : index + 1;
  const tail = entries.slice(position - 1);
  await saveOrder(tail, tail, position + 1);
  const { error } = await getSupabaseAdmin().from('list_entries').insert({
    list_id: 'syrian', demon_id: demonId, position, aredl_rank: aredlRank,
  });
  if (error) {
    await saveOrder(tail.map(entry => ({ ...entry, position: entry.position + 1 })), tail, position);
    throw error;
  }
  return position;
}

export async function placeLevel(entries: Entry[], demon: { id: number; name: string }, numericId: number, aredlRank: number | null, author: string) {
  const position = await insertEntry(entries, demon.id, aredlRank);
  const admin = getSupabaseAdmin();

  const orderedEntries = [...(entries || [])].sort((a, b) => (a.position || 0) - (b.position || 0));
  const neighborIds = [
    orderedEntries[position - 2]?.demon_id,
    orderedEntries[position - 1]?.demon_id,
  ].filter((id): id is number => id !== undefined);
  const { data: neighbors } = neighborIds.length
    ? await admin.from('demons').select('id, name').in('id', neighborIds)
    : { data: [] as Array<{ id: number; name: string }> };
  const harder = neighbors?.find(n => n.id === orderedEntries[position - 2]?.demon_id)?.name;
  const easier = neighbors?.find(n => n.id === orderedEntries[position - 1]?.demon_id)?.name;
  const context = [easier && `above ${easier}`, harder && `below ${harder}`].filter(Boolean).join(' and ');

  await logActivity('level_placed', {
    level_id: demon.id,
    gd_level_id: numericId,
    level_name: demon.name,
    message: `${demon.name} has been placed at #${position}${context ? ', ' + context : ''}`,
    position,
    aredl_rank: aredlRank,
    author,
  });
  return position;
}
