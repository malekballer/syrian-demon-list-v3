import { getApprovedRecords } from '@arab-gd/shared';
import { fetchActivity, getSdlData } from '@/lib/sdl-data';

export async function GET() {
  const [{ levels, bannedUsernames }, approved, activity] = await Promise.all([
    getSdlData(), getApprovedRecords('syrian'), fetchActivity(),
  ]);
  const ranks = new Map(levels.map(level => [level.id, level]));
  const records = approved.flatMap(record => {
    const level = ranks.get(record.demon_id);
    const player = record.players?.username?.trim();
    if (!level?.gd_level_id || !player || record.is_private !== false || bannedUsernames.has(player.toLowerCase())) return [];
    return [{
      id: record.id,
      videoUrl: record.video_url,
      gdLevelId: level.gd_level_id,
      level: level.name,
      rank: level.rank,
      player,
      percent: record.progress,
      approvedAt: record.reviewed_at,
    }];
  });

  return Response.json({
    version: 1,
    levels: levels.map(level => ({
      gdLevelId: level.gd_level_id,
      name: level.name,
      rank: level.rank,
      aredlRank: level.aredl_rank,
      minimumPercent: level.percent_to_qualify,
      points: level.points_100,
    })),
    records,
    changes: activity.map(change => ({
      type: change.type,
      level: change.levelName,
      gdLevelId: change.gdLevelId ?? null,
      position: change.position,
      previousPosition: change.oldPosition ?? null,
      easier: change.easier ?? null,
      harder: change.harder ?? null,
      date: change.date,
    })),
  }, { headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=120' } });
}
