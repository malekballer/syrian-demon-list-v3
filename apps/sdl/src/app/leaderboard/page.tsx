import { site } from '@/lib/share';
import VersionCheck from '@/components/VersionCheck';
import { publicVersion } from '@/lib/public-version';
import type { Metadata } from 'next';
import { Suspense } from 'react';
import Client from './leaderboard-client';
import { getLeaderboardData, fetchEditors } from '@/lib/sdl-data';

const leaderboardUrl = new URL('/leaderboard', site).href;

export const metadata: Metadata = {
  title: 'Leaderboard - Syrian Demon List',
  description:
    'View the national leaderboard for the official Syrian Demon List, ranking Syrian Geometry Dash players by points and completed Extreme Demons.',
  alternates: {
    canonical: leaderboardUrl,
  },
  openGraph: {
    siteName: 'Syrian Demon List',
    type: 'website',
    title: 'Leaderboard - Syrian Demon List',
    description:
      'View the national leaderboard for the official Syrian Demon List, ranking Syrian Geometry Dash players by points and completed Extreme Demons.',
    url: leaderboardUrl,
    images: [
      {
        url: new URL('/list_icon.png', site).href,
        width: 1080,
        height: 1080,
        alt: 'Syrian Demon List',
      },
    ],
  },
};

export const revalidate = 0;

export default async function LeaderboardPage() {
  const [data, editors] = await Promise.all([getLeaderboardData(), fetchEditors()]);
  return (
    <Suspense fallback={null}>
      <VersionCheck scope="leaderboard" version={await publicVersion('leaderboard')} />
      <Client
        initialLeaderboard={data.leaderboard}
        initialUnranked={data.unrankedPlayers}
        initialEditors={editors}
        initialSelected={0}
        initialQuery=""
        initialGovFilter={null}
        initialSortBy="score"
        initialSortOrder="desc"
      />
    </Suspense>
  );
}
