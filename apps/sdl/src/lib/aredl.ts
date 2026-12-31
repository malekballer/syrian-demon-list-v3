import { getSupabaseAdmin } from '@arab-gd/shared';

export const AREDL_LEVELS_URL = 'https://api.aredl.net/v2/api/aredl/levels';
export const AREDL_LEVEL_URL = 'https://api.aredl.net/v2/api/aredl/levels';

export interface AredlLevel {
  id: string;
  name: string;
  position: number;
  publisher_id?: string;
  points?: number;
  status?: string;
  level_id: number;
  tags?: unknown;
  two_player?: boolean;
  creators?: AredlCreator[];
  verifications?: { video_url?: string; hide_video?: boolean; submitted_by?: { global_name?: string; username?: string } }[];
  publisher?: { id?: string; username?: string; global_name?: string };
}

export interface AredlCreator {
  id: string;
  username?: string;
  global_name?: string;
}

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { headers: { Accept: 'application/json' }, cache: 'no-store', signal: AbortSignal.timeout(12000) });
  if (!response.ok) throw new Error(`AREDL request failed (${response.status})`);
  return response.json() as Promise<T>;
}

export async function getAredlLevels(): Promise<AredlLevel[]> {
  const levels = await fetchJson<AredlLevel[]>(AREDL_LEVELS_URL);
  return Array.isArray(levels) ? levels : [];
}

export async function getAredlLevel(uuid: string): Promise<AredlLevel> {
  return fetchJson<AredlLevel>(`${AREDL_LEVEL_URL}/${uuid}`);
}

export function extractTagNames(tags: unknown): string[] {
  if (!Array.isArray(tags)) return [];
  const names = tags.map((tag) => {
    if (typeof tag === 'string') return tag;
    if (tag && typeof tag === 'object' && 'name' in tag) {
      const name = (tag as { name?: unknown }).name;
      return typeof name === 'string' ? name : '';
    }
    return '';
  });
  return [...new Set(names.map((name) => name.trim()).filter(Boolean))];
}

export async function getAredlCreators(uuid: string): Promise<AredlCreator[]> {
  const creators = await fetchJson<AredlCreator[]>(`${AREDL_LEVEL_URL}/${uuid}/creators`);
  return Array.isArray(creators) ? creators : [];
}

export async function getGdbrowserLevel(gdLevelId: number): Promise<Record<string, unknown> | null> {
  try {
    return await fetchJson<Record<string, unknown>>(`https://gdbrowser.com/api/level/${gdLevelId}`);
  } catch {
    return null;
  }
}

export function creatorName(creator: AredlCreator): string {
  return creator.global_name || creator.username || creator.id;
}

export function verifierName(level: AredlLevel) {
  for (const item of level.verifications || []) {
    const player = item.submitted_by;
    const name = player?.global_name?.trim() || player?.username?.trim();
    if (name && name.toLowerCase() !== 'unknown') return name;
  }
  return null;
}

export function publicVerification(level: AredlLevel) {
  return level.verifications?.find(v => v.hide_video === false && v.video_url?.startsWith('https://'))?.video_url;
}

export async function upsertDemon(level: AredlLevel, creators: AredlCreator[]) {
  const admin = getSupabaseAdmin();
  const names = (creators.length ? creators : level.creators || []).map(creatorName);
  const publisher = level.publisher?.global_name || level.publisher?.username || null;
  const values = {
    gd_level_id: level.level_id,
    name: level.name,
    creator: names[0] || publisher,
    creators: names,
    ...(verifierName(level) ? { verifier: verifierName(level) } : {}),
    publisher,
    ...(publicVerification(level) ? {video_url: publicVerification(level)} : {}),
    percent_to_qualify: 100,
    tags: extractTagNames(level.tags),
    thumbnail_url: `https://raw.githubusercontent.com/All-Rated-Extreme-Demon-List/Thumbnails/main/levels/full/${level.level_id}.webp`,
    is_platformer: false,
    password: null,
  };
  const { data, error } = await admin.from('demons').upsert(values, { onConflict: 'gd_level_id' }).select().single();
  if (error) throw error;
  return data;
}

export async function logActivity(kind: string, payload: Record<string, unknown>, dedupeKey?: string) {
  const admin = getSupabaseAdmin();
  const { error } = await admin.from('gd_activity').insert({
    list_id: 'syrian',
    kind,
    payload,
    dedupe_key: dedupeKey || null,
  });
  if (error && error.code !== '23505') throw error;
}
