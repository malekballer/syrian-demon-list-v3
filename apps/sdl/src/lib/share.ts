import type { Metadata } from 'next';
import { fetchPlayerProfile, getSdlData, type LeaderboardEntry, type LevelWithRecords } from './sdl-data';

export const site = new URL(
  process.env.NEXT_PUBLIC_SITE_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? 'https://' + process.env.VERCEL_PROJECT_PRODUCTION_URL
      : 'https://sdl.clowdertech.com')
);

export function completions(player: LeaderboardEntry) {
  return [...player.verified, ...player.completed].sort((a, b) => a.rank - b.rank);
}

export function points(value: number) {
  return value.toLocaleString('en-US', { maximumFractionDigits: 2 });
}

export async function findLevel(id: string) {
  const { levels } = await getSdlData();
  return levels.find(level => String(level.gd_level_id ?? level.id) === id || String(level.id) === id);
}

function card(title: string, description: string, path: string, image: string): Metadata {
  const pageUrl = new URL(path, site).href;
  const url = new URL('/api/og/' + image, site).href;
  return {
    title,
    description,
    alternates: { canonical: pageUrl },
    openGraph: {
      siteName: 'Syrian Demon List',
      type: 'website',
      title,
      description,
      url: pageUrl,
      images: [{ url, width: 1200, height: 630, type: 'image/png', alt: title }],
    },
    twitter: { card: 'summary_large_image', title, description, images: [url] },
  };
}

export function levelMetadata(level?: LevelWithRecords, path?: string): Metadata {
  if (!level) return { title: 'Level Not Found' };
  const id = level.gd_level_id ?? level.id;
  const details = [
    (level.publisher || level.creator) && 'Published by ' + (level.publisher || level.creator),
    level.verifier && 'Verified by ' + level.verifier,
    level.gd_level_id && 'ID ' + id,
    level.records.length + (level.records.length === 1 ? ' record' : ' records'),
  ].filter(Boolean);
  return card('#' + level.rank + ' - ' + level.name, details.join(' · '), path ?? '/list/' + id, 'level/' + id);
}

export async function profileMetadata(username: string, path?: string): Promise<Metadata> {
  const player = await fetchPlayerProfile(username.trim());
  if (!player) return { title: 'Player Not Found' };
  const id = encodeURIComponent(player.user);
  const wins = completions(player);
  const description = player.bio?.trim().slice(0, 220) || [
    points(player.total) + ' pts',
    wins.length + (wins.length === 1 ? ' completion' : ' completions'),
    wins.length && 'Hardest — ' + wins[0].level,
  ].filter(Boolean).join(' · ');
  return card(player.user + "'s Profile", description, path ?? '/leaderboard/' + id, 'player/' + id);
}
