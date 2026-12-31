import VersionCheck from '@/components/VersionCheck';
import { publicVersion } from '@/lib/public-version';
import { profileMetadata } from '@/lib/share';
import { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getLeaderboardData, fetchPlayerProfile, fetchEditors } from '@/lib/sdl-data';
import PlayerClient from './player-client';

interface Props {
  params: Promise<{ username: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { username } = await params;
  return profileMetadata(username);
}


export const dynamic = 'force-dynamic';

export default async function PlayerPage({ params }: Props) {
  const { username } = await params;
  const decodedUsername = username;
  
  const [player, editors] = await Promise.all([
    fetchPlayerProfile(decodedUsername),
    fetchEditors(),
  ]);

  if (!player) {
    notFound();
  }

  const allLeaderboardData = await getLeaderboardData();
  const allPlayers = [...allLeaderboardData.leaderboard, ...allLeaderboardData.unrankedPlayers];
  const playerIndex = allPlayers.findIndex(p => p.user.toLowerCase() === player.user.toLowerCase());

  return <>
  <VersionCheck scope="leaderboard" version={await publicVersion('leaderboard')} />
  <PlayerClient 
    player={player}
    editors={editors}
    playerIndex={playerIndex}
    allPlayers={allPlayers}
  /></>;
}
