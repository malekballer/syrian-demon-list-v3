import { cache } from 'react';
import { unstable_cache } from 'next/cache';
import {
  getRankedList,
  getApprovedRecords,
  getBannedUsernames,
  getAllSyrianPlayers,
  scoreSdl,
  getEditors as getEditorsDb,
  getSupabaseAdmin,
  type EditorFromDb,
  type ActivityItemFromDb,
  type Player,
  type GdRecord,
  type RankedDemon
} from '@arab-gd/shared';

export interface LevelWithRecords {
  rank: number;
  id: number;
  gd_level_id: number | null;
  name: string;
  creator: string | null;
  creators: string[];
  verifier: string | null;
  publisher: string | null;
  video_url: string | null;
  showcase_video_url: string | null;
  percent_to_qualify: number;
  tags: string[];
  thumbnail_url: string | null;
  password: string | null;
  is_platformer: boolean;
  aredl_rank: number | null;
  points_100: number;
  records: {
    user: string;
    pfp: string;
    percent: number;
    link: string;
    mobile: boolean;
    createdAt?: string;
    id?: string;
  }[];
}

export interface Editor {
  name: string;
  roles?: string[];
  role?: string;
  tag: string;
  pfp?: string;
  link?: string;
}

export type ActivityBadge = 'PLACED' | 'RAISED' | 'LOWERED' | 'REMOVED';

export interface ActivitySegment {
  text: string;
  gdLevelId?: number | null;
}

export interface ActivityItem {
  id: string;
  type: 'placed' | 'raised' | 'lowered' | 'removed';
  badge: ActivityBadge;
  levelName: string;
  levelId?: string;
  gdLevelId?: number;
  position: number;
  oldPosition?: number;
  message?: string;
  segments?: ActivitySegment[];
  easier?: string;
  easierId?: string;
  harder?: string;
  harderId?: string;
  date: string;
}

export interface SdlPageData {
  levels: LevelWithRecords[];
  bannedUsernames: Set<string>;
}

export interface LeaderboardEntry {
  user: string;
  total: number;
  verified: Array<{
    rank: number;
    level: string;
    score: number;
    link: string;
    levelId: number | null;
  }>;
  completed: Array<{
    rank: number;
    level: string;
    score: number;
    link: string;
    levelId: number | null;
  }>;
  progressed: Array<{
    rank: number;
    level: string;
    percent: number;
    score: number;
    link: string;
    levelId: number | null;
  }>;
  pfp_url: string | null;
  governorate: string | null;
  bio: string | null;
  spreadsheet: string | null;
  youtube: string | null;
  twitch: string | null;
  twitter: string | null;
  tiktok: string | null;
  discord_tag: string | null;
  socials?: Record<string, string | number | boolean | null>;
  profile_background_url?: string | null;
}

export interface LeaderboardData {
  leaderboard: LeaderboardEntry[];
  unrankedPlayers: LeaderboardEntry[];
}

// Share the three reads when home needs both rankings in a single render.
const loadRanks = cache(() => getRankedList('syrian'));
const loadRecords = cache(async () =>
  (await getApprovedRecords('syrian')).filter(record => record.is_private !== true)
);
const loadBans = cache(getBannedUsernames);

async function fetchSdlDataUncached(): Promise<SdlPageData> {
  const [rankedList, allApprovedRecords, bannedUsernames] = await Promise.all([
    loadRanks(),
    loadRecords(),
    loadBans(),
  ]);

  const recordsByDemon = new Map<number, LevelWithRecords['records']>();
  for (const record of allApprovedRecords) {
    const player = record.players;
    const username = player?.username?.trim() || '';
    if (!username || bannedUsernames.has(username.toLowerCase())) continue;
    const pfp = player?.avatar_url || `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100"><circle cx="50" cy="50" r="50" fill="%23b9a779"/><text x="50%" y="55%" dominant-baseline="middle" text-anchor="middle" fill="%23002623" font-size="40" font-family="sans-serif">?</text></svg>`;
    const existing = recordsByDemon.get(record.demon_id) || [];
    existing.push({
      user: username,
      pfp,
      percent: record.progress,
      link: record.video_url,
      mobile: record.notes?.toLowerCase().includes('mobile') || false,
      createdAt: record.created_at,
      id: String(record.id),
    });
    recordsByDemon.set(record.demon_id, existing);
  }

  for (const records of recordsByDemon.values()) {
    records.sort((a, b) => {
      if (b.percent !== a.percent) return b.percent - a.percent;
      const createdA = a.createdAt || '';
      const createdB = b.createdAt || '';
      if (createdA !== createdB) return createdA.localeCompare(createdB);
      return (a.id || '').localeCompare(b.id || '');
    });
  }

  const levels = rankedList
    .map((level) => ({
      rank: level.rank,
      id: level.id,
      gd_level_id: level.gd_level_id,
      name: level.name,
      creator: level.creator,
      creators: level.creators,
      verifier: level.verifier,
      publisher: level.publisher,
      video_url: level.video_url,
      showcase_video_url: recordsByDemon.get(level.id)?.find((record) => getEmbedUrl(record.link))?.link
        || (getEmbedUrl(level.video_url || '') ? level.video_url : null),
      percent_to_qualify: level.percent_to_qualify,
      tags: level.tags,
      thumbnail_url: level.thumbnail_url,
      password: level.password,
      is_platformer: level.is_platformer,
      aredl_rank: level.aredl_rank,
      points_100: level.points_100,
      records: recordsByDemon.get(level.id) || [],
    }))
    .filter((level) => level.records.length > 0)
    .map((level, index) => ({ ...level, rank: index + 1 }));

  return { levels, bannedUsernames };
}

const getCachedSdlData = unstable_cache(async () => {
  const data = await fetchSdlDataUncached();
  return { ...data, bannedUsernames: [...data.bannedUsernames] };
}, ['sdl-data-v2'], { revalidate: 60 });

export const getSdlData = cache(async (): Promise<SdlPageData> => {
  const data = await getCachedSdlData();
  return { ...data, bannedUsernames: new Set(data.bannedUsernames) };
});

export async function fetchLeaderboardData(): Promise<LeaderboardData> {
  const [rankedList, allApprovedRecords, bannedUsernames, allSyrianPlayers] = await Promise.all([
    loadRanks(),
    loadRecords(),
    loadBans(),
    getAllSyrianPlayers(),
  ]);

  const activeRecordCountByDemon = new Map<number, number>();
  for (const record of allApprovedRecords) {
    const username = record.players?.username?.trim();
    if (!username || bannedUsernames.has(username.toLowerCase())) continue;
    activeRecordCountByDemon.set(record.demon_id, (activeRecordCountByDemon.get(record.demon_id) || 0) + 1);
  }
  const activeLevels = rankedList.filter((level) => (activeRecordCountByDemon.get(level.id) || 0) > 0);
  const totalLevels = activeLevels.length;

  const levelIdByName = new Map<string, { rank: number; levelId: number; gdLevelId: number | null }>();
  activeLevels.forEach((level, index) => {
    const rank = index + 1;
    levelIdByName.set(level.name.trim().toLowerCase(), { rank, levelId: level.id, gdLevelId: level.gd_level_id });
  });

  const playerMap = new Map<string, LeaderboardEntry>();
  const backgroundByGdLevelId = new Map<string, string>();
  rankedList.forEach((level) => {
    if (level.gd_level_id && level.thumbnail_url) {
      backgroundByGdLevelId.set(String(level.gd_level_id), level.thumbnail_url);
    }
  });

  // Initialize playerMap with ALL Syrian players (not just those with records)
  allSyrianPlayers.forEach((player) => {
    if (!player?.username) return;
    
    const key = player.username.trim().toLowerCase();
    if (bannedUsernames.has(key)) return;

    const pfp = player?.avatar_url || `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100"><circle cx="50" cy="50" r="50" fill="%23b9a779"/><text x="50%" y="55%" dominant-baseline="middle" text-anchor="middle" fill="%23002623" font-size="40" font-family="sans-serif">?</text></svg>`;
    
    // Resolve Discord handle from socials
    let discordTag: string | null = null;
    if (player.socials?.discord_username) {
      discordTag = player.socials.discord_username.startsWith('@') ? player.socials.discord_username : `@${player.socials.discord_username}`;
    } else if (player.socials?.discord_tag) {
      discordTag = player.socials.discord_tag.startsWith('@') ? player.socials.discord_tag : `@${player.socials.discord_tag}`;
    } else if (player.discord_id) {
      discordTag = `@${player.username}`; // fallback to username if only discord_id exists
    }

    playerMap.set(key, {
      user: player.username,
      total: 0,
      verified: [],
      completed: [],
      progressed: [],
      pfp_url: pfp,
      governorate: player.governorate || null,
      bio: player.bio || null,
      spreadsheet: player.socials?.spreadsheet || null,
      youtube: player.socials?.youtube || null,
      twitch: player.socials?.twitch || null,
      twitter: player.socials?.twitter || null,
      tiktok: player.socials?.tiktok || null,
      discord_tag: discordTag,
      socials: { ...(player.socials || {}) },
      profile_background_url: player.socials?.profile_bg_level_id
        ? backgroundByGdLevelId.get(String(player.socials.profile_bg_level_id)) || null
        : null,
    });
  });

  // Process approved records for players who have them
  allApprovedRecords.forEach((record) => {
    const player = record.players;
    if (!player?.username) return;
    
    const key = player.username.trim().toLowerCase();
    if (bannedUsernames.has(key)) return;

    const levelInfo = levelIdByName.get(record.demon_id.toString()) || 
                      Array.from(levelIdByName.values()).find(l => l.levelId === record.demon_id);

    if (!levelInfo) return;

    const { rank, levelId, gdLevelId } = levelInfo;
    const levelData = activeLevels.find(l => l.id === levelId);
    const earnedScore = scoreSdl(rank, record.progress, levelData?.percent_to_qualify || 0, totalLevels);

    // Player should already exist in playerMap from allSyrianPlayers init
    let playerEntry = playerMap.get(key);
    if (!playerEntry) {
      // Fallback if somehow missing
      const pfp = player?.avatar_url || `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100"><circle cx="50" cy="50" r="50" fill="%23b9a779"/><text x="50%" y="55%" dominant-baseline="middle" text-anchor="middle" fill="%23002623" font-size="40" font-family="sans-serif">?</text></svg>`;
      
      let discordTag: string | null = null;
      if (player.socials?.discord_username) {
        discordTag = player.socials.discord_username.startsWith('@') ? player.socials.discord_username : `@${player.socials.discord_username}`;
      } else if (player.socials?.discord_tag) {
        discordTag = player.socials.discord_tag.startsWith('@') ? player.socials.discord_tag : `@${player.socials.discord_tag}`;
      } else if (player.discord_id) {
        discordTag = `@${player.username}`;
      }

      playerEntry = {
        user: player.username,
        total: 0,
        verified: [],
        completed: [],
        progressed: [],
        pfp_url: pfp,
        governorate: player.governorate || null,
        bio: player.bio || null,
        spreadsheet: player.socials?.spreadsheet || null,
        youtube: player.socials?.youtube || null,
        twitch: player.socials?.twitch || null,
        twitter: player.socials?.twitter || null,
        tiktok: player.socials?.tiktok || null,
        discord_tag: discordTag,
      };
      playerMap.set(key, playerEntry);
    }

    const recordObj = {
      rank,
      level: levelData?.name || 'Unknown',
      score: earnedScore,
      link: record.video_url,
      levelId: gdLevelId,
    };

    if (record.progress >= 100) {
      const existsIndex = playerEntry.completed.findIndex(c => c.level === recordObj.level);
      if (existsIndex !== -1) {
        playerEntry.total -= playerEntry.completed[existsIndex].score;
        playerEntry.completed[existsIndex] = recordObj;
        playerEntry.total += earnedScore;
      } else {
        const verifiedExists = playerEntry.verified.findIndex(v => v.level === recordObj.level);
        if (verifiedExists === -1) {
          playerEntry.completed.push(recordObj);
          playerEntry.total += earnedScore;
        }
      }
    } else {
      const identicalIndex = playerEntry.progressed.findIndex(p => p.level === recordObj.level);
      if (identicalIndex !== -1) {
        if (record.progress > playerEntry.progressed[identicalIndex].percent) {
          playerEntry.total -= playerEntry.progressed[identicalIndex].score;
          playerEntry.progressed[identicalIndex] = { ...recordObj, percent: record.progress };
          playerEntry.total += earnedScore;
        }
      } else {
        playerEntry.progressed.push({ ...recordObj, percent: record.progress });
        playerEntry.total += earnedScore;
      }
    }
  });

  const rankedListResult: LeaderboardEntry[] = [];
  const unrankedListResult: LeaderboardEntry[] = [];

  playerMap.forEach((player) => {
    player.verified.sort((a, b) => a.rank - b.rank);
    player.completed.sort((a, b) => a.rank - b.rank);
    player.progressed.sort((a, b) => a.rank - b.rank);

    const completionsCount = player.verified.length + player.completed.length;
    
    if (player.total > 0 || completionsCount > 0) {
      rankedListResult.push(player);
    } else {
      // Unranked players - set default values
      unrankedListResult.push({
        ...player,
        total: 0,
        verified: [],
        completed: [],
        progressed: [],
      });
    }
  });

  rankedListResult.sort((a, b) => {
    if (Math.abs(b.total - a.total) > 0.0001) {
      return b.total - a.total;
    }
    return a.user.localeCompare(b.user);
  });

  unrankedListResult.sort((a, b) => a.user.localeCompare(b.user));

  return {
    leaderboard: rankedListResult,
    unrankedPlayers: unrankedListResult,
  };
}

export const getLeaderboardData = cache(unstable_cache(fetchLeaderboardData, ['leaderboard-data'], { revalidate: 60 }));

export async function fetchPlayerProfile(username: string): Promise<LeaderboardEntry | null> {
  const data = await getLeaderboardData();
  const allPlayers = [...data.leaderboard, ...data.unrankedPlayers];
  const found = allPlayers.find(p => p.user.toLowerCase() === username.toLowerCase());
  return found || null;
}

export const fetchEditors = cache(unstable_cache(loadEditors, ['sdl-editors'], { revalidate: 60 }));

async function loadEditors(): Promise<Editor[]> {
  try {
    const dbEditors = await getEditorsDb('syrian');
    if (dbEditors && dbEditors.length > 0) {
      return dbEditors.map(e => ({
        name: e.name,
        roles: e.roles,
        role: e.roles[0],
        tag: e.tag,
        pfp: e.pfp,
        link: e.link,
      }));
    }
  } catch {
    // Fall through to JSON fallback
  }
  
  try {
    const res = await fetch(`${process.env.NEXT_PUBLIC_BASE_URL || ''}/data/editors.json`);
    if (!res.ok) return [];
    const jsonEditors = await res.json();
    return jsonEditors.map((e: Record<string, unknown>) => ({
      name: e.name as string,
      roles: (e.roles as string[]) || (e.role ? [e.role as string] : []),
      role: (e.role as string) || (e.roles as string[])?.[0],
      tag: e.tag as string,
      pfp: e.pfp as string | undefined,
      link: e.link as string | undefined,
    }));
  } catch {
    return [];
  }
}

function cleanLevelName(value: string): string {
  return value
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[*_`~]/g, '')
    .replace(/^\s*[•]+\s*/, '')
    .replace(/[.!?,;:]+$/g, '')
    .trim();
}

function normSlug(value: string): string {
  return cleanLevelName(value).toLowerCase().replace(/[^a-z0-9]/g, '');
}

function normKey(value: string): string {
  return cleanLevelName(value).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

type DemonLookup = {
  id: number;
  gd_level_id: number | null;
  name: string;
};

function buildDemonLookup(demons: DemonLookup[]) {
  const byKey = new Map<string, DemonLookup>();
  const bySlug = new Map<string, DemonLookup>();
  const byParenthesisStrippedSlug = new Map<string, DemonLookup[]>();
  for (const demon of demons) {
    const key = normKey(demon.name);
    const slug = normSlug(demon.name);
    if (key && !byKey.has(key)) byKey.set(key, demon);
    if (slug && !bySlug.has(slug)) bySlug.set(slug, demon);
    const strippedSlug = normSlug(demon.name.replace(/\([^)]*\)/g, ''));
    if (strippedSlug) {
      const matches = byParenthesisStrippedSlug.get(strippedSlug) || [];
      matches.push(demon);
      byParenthesisStrippedSlug.set(strippedSlug, matches);
    }
  }
  return {
    find(name: string) {
      const key = normKey(name);
      const slug = normSlug(name);
      const directMatch = byKey.get(key) || bySlug.get(slug);
      if (directMatch) return directMatch;
      const strippedSlug = normSlug(name.replace(/\([^)]*\)/g, ''));
      const strippedMatches = byParenthesisStrippedSlug.get(strippedSlug);
      return strippedMatches?.length === 1 ? strippedMatches[0] : undefined;
    },
    values() {
      return demons;
    },
  };
}

function tokenizeChangelogMessage(message: string, lookup: ReturnType<typeof buildDemonLookup>): ActivitySegment[] {
  const cleanedMessage = cleanLevelName(message.replace(/^(\s*(\[(PLACED|RAISED|LOWERED|REMOVED|MOVED)\]|[•*]))+\s*/i, ''));
  const ranges: Array<{ start: number; end: number; demon: DemonLookup }> = [];
  const patterns = [
    /^\s*(.+?)\s+(?:was placed|has been placed|was lowered|has been lowered|was raised|has been raised|was moved|has been moved|was removed|has been removed)\b/i,
    /\babove\s+(.+?)(?=\s+and\s+below\b|$)/i,
    /\bbelow\s+(.+)$/i,
  ];

  for (const pattern of patterns) {
    const match = cleanedMessage.match(pattern);
    if (!match || match.index === undefined) continue;
    const candidate = cleanLevelName(match[1]);
    const demon = lookup.find(candidate);
    if (!demon) continue;
    const start = cleanedMessage.toLowerCase().indexOf(candidate.toLowerCase(), match.index);
    if (start >= 0) ranges.push({ start, end: start + candidate.length, demon });
  }

  if (ranges.length === 0) {
    for (const demon of (lookup as ReturnType<typeof buildDemonLookup> & { values(): DemonLookup[] }).values()) {
      const candidate = demon.name;
      const start = cleanedMessage.toLowerCase().indexOf(candidate.toLowerCase());
      if (start >= 0) ranges.push({ start, end: start + candidate.length, demon });
    }
  }

  ranges.sort((a, b) => a.start - b.start);
  const segments: ActivitySegment[] = [];
  let cursor = 0;
  for (const range of ranges) {
    if (range.start < cursor) continue;
    if (range.start > cursor) segments.push({ text: cleanedMessage.slice(cursor, range.start) });
    segments.push({ text: range.demon.name, gdLevelId: range.demon.gd_level_id ?? range.demon.id });
    cursor = range.end;
  }
  if (cursor < cleanedMessage.length) segments.push({ text: cleanedMessage.slice(cursor) });
  return segments.length > 0 ? segments : [{ text: cleanedMessage || message }];
}

function activityBadge(kind: string, message: string): ActivityBadge {
  const text = `${kind} ${message}`.toLowerCase();
  if (text.includes('removed')) return 'REMOVED';
  if (text.includes('raised') || text.includes('promoted')) return 'RAISED';
  if (text.includes('lowered') || text.includes('demoted')) return 'LOWERED';
  if (text.includes('placed') || text.includes('added')) return 'PLACED';
  return 'PLACED';
}

function formatActivityMessage(item: ActivityItem): string {
  const neighbors = [
    item.easier ? `above ${item.easier}` : '',
    item.harder ? `below ${item.harder}` : '',
  ].filter(Boolean).join(' and ');
  if (item.type === 'placed') {
    const at = item.position ? ` at #${item.position}` : '';
    return `${item.levelName} was placed${at}${neighbors ? `, ${neighbors}` : ''}`;
  }
  if (item.type === 'removed') return `${item.levelName} has been removed from the list`;
  const movement = `${item.oldPosition ? ` from #${item.oldPosition}` : ''} to ${item.position ? `#${item.position}` : 'a new position'}`;
  return `${item.levelName} was ${item.type}${movement}${neighbors ? `, ${neighbors}` : ''}`;
}

export const fetchActivity = cache(unstable_cache(loadActivity, ['sdl-activity'], { revalidate: 60 }));

async function loadActivity(): Promise<ActivityItem[]> {
  try {
    const admin = getSupabaseAdmin();
    const [{ data, error }, { data: listEntries }] = await Promise.all([
      admin.from('gd_activity').select('id, kind, payload, created_at').eq('list_id', 'syrian').neq('kind', 'admin_audit').order('created_at', { ascending: false }).limit(20),
      admin.from('list_entries').select('demon:demons(id, gd_level_id, name)').eq('list_id', 'syrian'),
    ]);
    if (error) throw error;
    if (data && data.length > 0) {
      const demonList = (listEntries || [])
        .flatMap((entry) => (Array.isArray(entry.demon) ? entry.demon : entry.demon ? [entry.demon] : []))
        .filter((demon): demon is DemonLookup => Boolean(demon));
      const lookup = buildDemonLookup(demonList);
      const findDemon = (name: string) => lookup.find(name);
      return data.map((entry) => {
        const payload = entry.payload && typeof entry.payload === 'object' && !Array.isArray(entry.payload)
          ? entry.payload as Record<string, unknown>
          : {};
        const rawMessage = typeof payload.message === 'string' ? payload.message : '';
        const normalizedMessage = rawMessage.replace(/^(\s*(\[(PLACED|RAISED|LOWERED|REMOVED|MOVED)\]|[•*]))+\s*/i, '');
        const kind = String(entry.kind || 'custom');
        const badge = activityBadge(kind, normalizedMessage);
        const type = badge.toLowerCase() as ActivityItem['type'];
        const subjectMatch = normalizedMessage.match(/^\s*[*•]?\s*([^,.\n]+?)\s+(?:has been|was|moved to)/i);
        const rawLevelName = subjectMatch?.[1] || (typeof payload.level_name === 'string' ? payload.level_name : 'List update');
        const subject = findDemon(rawLevelName);
        const levelName = subject?.name || rawLevelName;
        const aboveMatch = normalizedMessage.match(/\babove\s+([^,.\n]+?)(?:\s+and\s+below|\s*$)/i);
        const belowMatch = normalizedMessage.match(/\bbelow\s+([^,.\n]+?)(?:\s*$)/i);
        const above = aboveMatch ? findDemon(aboveMatch[1].trim()) : undefined;
        const below = belowMatch ? findDemon(belowMatch[1].trim()) : undefined;
        const positionMatch = normalizedMessage.match(/(?:at|from|to)\s+#?(\d+)/i);
        const fromToMatch = normalizedMessage.match(/from\s+#?(\d+)\s+to\s+#?(\d+)/i);
        const gdLevelId = subject?.gd_level_id ?? subject?.id;
        const segments = normalizedMessage ? tokenizeChangelogMessage(normalizedMessage, lookup) : undefined;
        return {
          id: String(entry.id),
          type,
          badge,
          levelName,
          levelId: gdLevelId != null ? String(gdLevelId) : (payload.level_id != null ? String(payload.level_id) : undefined),
          gdLevelId,
          position: Number(payload.position) || (fromToMatch ? Number(fromToMatch[2]) : (positionMatch ? Number(positionMatch[1]) : 0)),
          oldPosition: Number(payload.old_position) || (fromToMatch ? Number(fromToMatch[1]) : undefined),
          message: formatActivityMessage({
            id: String(entry.id), type, badge, levelName, gdLevelId,
            levelId: gdLevelId != null ? String(gdLevelId) : undefined,
            position: Number(payload.position) || (fromToMatch ? Number(fromToMatch[2]) : (positionMatch ? Number(positionMatch[1]) : 0)),
            oldPosition: Number(payload.old_position) || (fromToMatch ? Number(fromToMatch[1]) : undefined),
            easier: above?.name || aboveMatch?.[1].trim(),
            easierId: above?.gd_level_id != null ? String(above.gd_level_id) : undefined,
            harder: below?.name || belowMatch?.[1].trim(),
            harderId: below?.gd_level_id != null ? String(below.gd_level_id) : undefined,
            date: entry.created_at,
          }),
          segments: segments?.map((segment) => {
            if (!segment.gdLevelId) return segment;
            const matched = lookup.find(segment.text);
            return { ...segment, gdLevelId: matched?.gd_level_id ?? matched?.id ?? segment.gdLevelId };
          }),
          easier: above?.name || (aboveMatch?.[1].trim()),
          easierId: above?.gd_level_id != null ? String(above.gd_level_id) : undefined,
          harder: below?.name || (belowMatch?.[1].trim()),
          harderId: below?.gd_level_id != null ? String(below.gd_level_id) : undefined,
          date: entry.created_at,
        };
      });
    }
  } catch {
    // Fall through to JSON fallback
  }
  
  try {
    const res = await fetch(`${process.env.NEXT_PUBLIC_BASE_URL || ''}/data/activity.json`);
    if (!res.ok) return [];
    const fallback = await res.json() as ActivityItem[];
    return fallback.map((item) => ({ ...item, badge: item.badge || item.type.toUpperCase() as ActivityBadge, message: typeof item.message === 'string' ? item.message : undefined }));
  } catch {
    return [];
  }
}

export function getEmbedUrl(url: string): string {
  const value = url.trim();
  const youtube = value.match(/(?:youtu\.be\/|youtube\.com\/(?:v\/|u\/\w\/|embed\/|watch\?v=))([^#&?]*)/i);
  if (youtube?.[1]) return `https://www.youtube.com/embed/${youtube[1]}`;
  const vimeo = value.match(/vimeo\.com\/(?:video\/)?(\d+)/i);
  if (vimeo?.[1]) return `https://player.vimeo.com/video/${vimeo[1]}`;
  return '';
}

export function getThumbnailStyle(id: number, gdLevelId?: number | null): string {
  const thumbnailId = gdLevelId ?? id;
  return `url('https://raw.githubusercontent.com/All-Rated-Extreme-Demon-List/Thumbnails/main/levels/full/${thumbnailId}.webp')`;
}

export function formatCreators(creators: string[]): string {
  if (!creators || !creators.length) return 'Unknown';
  return creators.join(', ');
}

export function calculateScore(rank: number, percent: number, minPercent: number, totalLevels: number): number {
  return scoreSdl(rank, percent, minPercent, totalLevels);
}
