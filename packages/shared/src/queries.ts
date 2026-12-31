import { getSupabasePublic } from './supabase';
import { scoreForList } from './score';
import type { Demon, GdPack, GdRecord, ListId, Player, RankedDemon } from './types';

async function fetchAll<T>(queryBuilder: (from: number, to: number) => any): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await queryBuilder(from, from + 999);
    if (error) throw error;
    if (!data?.length) break;
    rows.push(...(data as T[]));
    if (data.length < 1000) break;
  }
  return rows;
}

export async function getRankedList(listId: ListId): Promise<RankedDemon[]> {
  const sb = getSupabasePublic();
  const entries = await fetchAll<{ position: number; aredl_rank: number | null; demons: Demon }>(
    (from, to) =>
      sb
        .from('list_entries')
        .select('position, aredl_rank, demons(*)')
        .eq('list_id', listId)
        .order('position', { ascending: true })
        .range(from, to)
  );

  const total = entries.length;
  return entries
    .filter((e) => e.demons)
    .map((e) => ({
      ...e.demons,
      rank: e.position,
      aredl_rank: e.aredl_rank,
      points_100: scoreForList(listId, e.position, 100, e.demons.percent_to_qualify, total),
    }));
}

export async function getApprovedRecords(listId: ListId) {
  const sb = getSupabasePublic();
  return fetchAll<GdRecord & { players: Player }>((from, to) =>
    sb
      .from('gd_records')
      .select('*, players:players!player_id(*)')
      .eq('list_id', listId)
      .eq('status', 'approved')
      .order('progress', { ascending: false })
      .order('created_at', { ascending: true })
      .order('id', { ascending: true })
      .range(from, to)
  );
}

export async function getBannedUsernames(): Promise<Set<string>> {
  const sb = getSupabasePublic();
  const { data, error } = await sb.from('banned_players').select('username');
  if (error) throw error;
  return new Set((data || []).map((r) => r.username.trim().toLowerCase()));
}

export async function getPacks(listId: ListId): Promise<GdPack[]> {
  const sb = getSupabasePublic();
  const { data, error } = await sb.from('gd_packs').select('*').eq('list_id', listId);
  if (error) throw error;
  return (data || []) as GdPack[];
}

export interface EditorFromDb {
  name: string;
  roles: string[];
  tag: string;
  pfp?: string;
  link?: string;
}

export async function getEditors(listId: ListId): Promise<EditorFromDb[]> {
  const sb = getSupabasePublic();
  const { data, error } = await sb
    .from('player_lists')
    .select(`
      staff_roles,
      players!player_lists_player_id_fkey (
        username,
        avatar_url,
        discord_id
      )
    `)
    .eq('list_id', listId)
    .not('staff_roles', 'is', null)
    .neq('staff_roles', '{}');

  if (error) throw error;

  if (!data || data.length === 0) {
    return [];
  }

  const editorMap = new Map<string, EditorFromDb>();

  for (const entry of data) {
    const player = Array.isArray(entry.players) ? entry.players[0] : entry.players;
    if (!player) continue;

    const roles = Array.isArray(entry.staff_roles) ? entry.staff_roles : [];
    if (roles.length === 0) continue;

    const name = player.username;
    const pfp = player.avatar_url || undefined;
    const link = `https://syrian-demon-list.vercel.app/leaderboard/${encodeURIComponent(name)}`;

    const rolePriority = { owner: 0, admin: 1, dev: 2, helper: 3, trial: 4 };
    const sortedRoles = [...roles].sort((a, b) => (rolePriority[a as keyof typeof rolePriority] ?? 5) - (rolePriority[b as keyof typeof rolePriority] ?? 5));
    
    const primaryRole = sortedRoles[0];
    const roleLabels: Record<string, string> = {
      owner: 'List Owner',
      admin: 'List Admin',
      dev: 'Developer',
      helper: 'List Helper',
      trial: 'Trial Editor',
    };
    const tag = roles.length > 1 
      ? roles.map(r => roleLabels[r] || r).join(' & ')
      : roleLabels[primaryRole] || primaryRole;

    if (!editorMap.has(name) || sortedRoles.length > (editorMap.get(name)?.roles.length || 0)) {
      editorMap.set(name, { name, roles: sortedRoles, tag, pfp, link });
    }
  }

  return Array.from(editorMap.values()).sort((a, b) => {
    const rolePriority = { owner: 0, admin: 1, dev: 2, helper: 3, trial: 4 };
    const aPriority = Math.min(...a.roles.map(r => rolePriority[r as keyof typeof rolePriority] ?? 5));
    const bPriority = Math.min(...b.roles.map(r => rolePriority[r as keyof typeof rolePriority] ?? 5));
    return aPriority - bPriority;
  });
}

export interface ActivityItemFromDb {
  id: string;
  type: 'placed' | 'raised' | 'lowered' | 'removed';
  levelName: string;
  levelId?: string;
  position: number;
  oldPosition?: number;
  easier?: string;
  easierId?: string;
  harder?: string;
  harderId?: string;
  date: string;
}

export async function getActivity(listId: ListId, limit = 20): Promise<ActivityItemFromDb[]> {
  const sb = getSupabasePublic();
  const { data, error } = await sb
    .from('gd_activity')
    .select('*')
    .eq('list_id', listId)
    .neq('kind', 'admin_audit')
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) throw error;

  if (!data || data.length === 0) {
    return [];
  }

  return data.map((item) => ({
    id: item.id,
    type: item.type,
    levelName: item.level_name,
    levelId: item.level_id?.toString(),
    position: item.position,
    oldPosition: item.old_position,
    easier: item.easier,
    easierId: item.easier_id?.toString(),
    harder: item.harder,
    harderId: item.harder_id?.toString(),
    date: item.created_at,
  }));
}

export async function getAllSyrianPlayers(): Promise<Player[]> {
  const sb = getSupabasePublic();
  const bannedUsernames = await getBannedUsernames();

  const recordPlayerIds = await fetchAll<{ player_id: string }>((from, to) =>
    sb
      .from('gd_records')
      .select('player_id')
      .eq('list_id', 'syrian')
      .eq('status', 'approved')
      .or('is_private.is.null,is_private.eq.false')
      .order('id')
      .range(from, to)
  );

  const members = await fetchAll<{ player_id: string }>((from, to) =>
    sb.from('player_lists').select('player_id').eq('list_id', 'syrian').order('player_id').range(from, to)
  );
  const ids = [...new Set([...members, ...recordPlayerIds].map(r => r.player_id))];
  const playersWithRecords: Player[] = [];
  for (let i = 0; i < ids.length; i += 100) {
    const { data, error } = await sb.from('players').select('*').in('id', ids.slice(i, i + 100));
    if (error) throw error;
    playersWithRecords.push(...(data || []));
  }

  const allPlayersMap = new Map<string, Player>();
  for (const p of playersWithRecords) {
    if (!p.username) continue;
    const key = p.username.trim().toLowerCase();
    if (bannedUsernames.has(key)) continue;
    allPlayersMap.set(p.id, p);
  }

  return Array.from(allPlayersMap.values());
}
