import VersionCheck from '@/components/VersionCheck';
import { publicVersion } from '@/lib/public-version';
import { profileMetadata } from '@/lib/share';
import { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { getLeaderboardData, fetchPlayerProfile, fetchEditors } from '@/lib/sdl-data';
import LeaderboardClient from '../leaderboard-client';

interface Props {
  params: Promise<{ username: string }>;
  searchParams: Promise<{ q?: string; gov?: string; sort?: string; order?: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { username } = await params;
  return profileMetadata(username);
}

export const revalidate = 0;

export default async function LeaderboardUsernamePage({ params, searchParams }: Props) {
  const { username } = await params;
  const decodedUsername = username.trim().toLowerCase();
  const resolvedSearchParams = await searchParams;

  const [leaderboardData, editors] = await Promise.all([
    getLeaderboardData(),
    fetchEditors(),
  ]);

  const allPlayers = [...leaderboardData.leaderboard, ...leaderboardData.unrankedPlayers];
  let initialSelected = 0;

  if (allPlayers.length > 0) {
    const foundIndex = allPlayers.findIndex(
      (entry) => entry.user.toLowerCase().trim() === decodedUsername
    );
    if (foundIndex !== -1) {
      initialSelected = foundIndex;
    } else {
      const profile = await fetchPlayerProfile(decodedUsername);
      if (!profile) {
        notFound();
      }
      initialSelected = 0;
    }
  }

  return (
    <Suspense fallback={null}>
      <VersionCheck scope="leaderboard" version={await publicVersion('leaderboard')} />
      <LeaderboardClient
        initialLeaderboard={leaderboardData.leaderboard}
        initialUnranked={leaderboardData.unrankedPlayers}
        initialEditors={editors}
        initialSelected={initialSelected}
        initialProfile
        initialQuery={resolvedSearchParams.q || ''}
        initialGovFilter={resolvedSearchParams.gov || null}
        initialSortBy={(resolvedSearchParams.sort as 'score' | 'completions') || 'score'}
        initialSortOrder={(resolvedSearchParams.order as 'asc' | 'desc') || 'desc'}
      />
    </Suspense>
  );
}
