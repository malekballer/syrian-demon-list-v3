import { profileMetadata } from '@/lib/share';
import { Metadata } from 'next';
import { Suspense } from 'react';
import Client from './leaderboard-client';
import { getLeaderboardData, fetchEditors } from '@/lib/sdl-data';

export async function generateMetadata(): Promise<Metadata> {
  const { leaderboard } = await getLeaderboardData();
  return profileMetadata(leaderboard[0]?.user ?? '', '/leaderboard');
}

export const revalidate = 60;

export default async function LeaderboardPage() {
  const [data, editors] = await Promise.all([getLeaderboardData(), fetchEditors()]);
  return (
    <Suspense fallback={null}>
      <Client initialLeaderboard={data.leaderboard} initialUnranked={data.unrankedPlayers}
        initialEditors={editors} initialSelected={0} initialQuery="" initialGovFilter={null} initialSortBy="score" initialSortOrder="desc" />
    </Suspense>
  );
}