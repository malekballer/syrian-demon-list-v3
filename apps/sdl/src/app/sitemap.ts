import type { MetadataRoute } from 'next';
import { getLeaderboardData, getSdlData } from '@/lib/sdl-data';
import { site } from '@/lib/share';

// Avoids failing Docker builds if Supabase isn't reachable during `next build`;
// getSdlData() and getLeaderboardData() are already cached for 60s via unstable_cache.
export const dynamic = 'force-dynamic';

// Matches share.ts defaults and your indexed /leaderboard/baller URL.
// Switch to '/level' or '/player' if those are your canonical non-redirecting routes.
const LEVEL_BASE_PATH = '/list';
const PLAYER_BASE_PATH = '/leaderboard';

function encodeSegment(value: string): string {
  return encodeURIComponent(value).replace(/'/g, '%27');
}

function latestRecordDate(records: Array<{ createdAt?: string }>): Date | undefined {
  let latest = 0;
  for (const record of records) {
    if (!record.createdAt) continue;
    const ms = Date.parse(record.createdAt);
    if (!Number.isNaN(ms) && ms > latest) latest = ms;
  }
  return latest > 0 ? new Date(latest) : undefined;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = site.origin;

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: `${baseUrl}/` },
    { url: `${baseUrl}/list` },
    { url: `${baseUrl}/leaderboard` },
    { url: `${baseUrl}/roulette` },
    { url: `${baseUrl}/rules` },
    { url: `${baseUrl}/submit` },
    { url: `${baseUrl}/terms` },
    { url: `${baseUrl}/privacy` },
  ];

  const [levelsData, leaderboardData] = await Promise.all([
    getSdlData(),
    getLeaderboardData(),
  ]);

  const levelRoutes: MetadataRoute.Sitemap = levelsData.levels.map((level) => {
    const id = encodeSegment(String(level.gd_level_id ?? level.id));
    const lastModified = latestRecordDate(level.records);
    return {
      url: `${baseUrl}${LEVEL_BASE_PATH}/${id}`,
      ...(lastModified ? { lastModified } : {}),
    };
  });

  const playerRoutes: MetadataRoute.Sitemap = leaderboardData.leaderboard.map((player) => ({
    url: `${baseUrl}${PLAYER_BASE_PATH}/${encodeSegment(player.user)}`,
  }));

  return [...staticRoutes, ...levelRoutes, ...playerRoutes];
}
