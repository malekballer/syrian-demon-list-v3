import { mergeHistory } from '@/lib/merge-requests';
import type { Metadata } from 'next';
import type { ComponentType } from 'react';
import { redirect } from 'next/navigation';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { resolveAuthPlayer } from '@/lib/auth-player';
import { getLeaderboardData, getSdlData } from '@/lib/sdl-data';
import AccountClient from './account-client';

export const metadata: Metadata = {
  title: 'Account Settings - Syrian Demon List',
  description: 'Manage your Syrian Demon List profile settings.',
  robots: {
    index: false,
    follow: false,
  },
};


export const dynamic = 'force-dynamic';

export default async function AccountPage() {
  const cookieStore = await cookies();
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll() {},
      },
    }
  );

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    redirect('/');
  }

  const resolved = await resolveAuthPlayer(user);
  if (!resolved) {
    redirect('/');
  }

  const [{ leaderboard, unrankedPlayers }, sdlData, merges] = await Promise.all([
    getLeaderboardData(),
    getSdlData(),
    mergeHistory(resolved.id),
  ]);
  const player = [...leaderboard, ...unrankedPlayers].find(
    (entry) => entry.user.toLowerCase() === resolved.username.toLowerCase()
  );
  const completedLevelNames = new Set([
    ...(player?.verified ?? []).map((level) => level.level),
    ...(player?.completed ?? []).map((level) => level.level),
  ]);
  const completedLevels = sdlData.levels
    .filter((level) => completedLevelNames.has(level.name))
    .map((level) => ({
      name: level.name,
      thumbnail_url: level.thumbnail_url,
      gd_level_id: level.gd_level_id,
    }));

  const accountClientProps = {
    previousNames: [...leaderboard, ...unrankedPlayers].map(p => p.user).filter(name => name !== resolved.username).sort(),
    mergeHistory: merges,
    initialProfile: {
      username: resolved.username,
      bio: resolved.bio ?? '',
      governorate: resolved.governorate ?? '',
      avatarUrl: resolved.avatar_url,
      socials: resolved.socials ?? {},
      disable_bg_pattern: resolved.disable_bg_pattern ?? false,
    },
    discordId: resolved.discord_id ?? '',
    discordUsername: resolved.socials?.discord_username || '',
    completedLevels,
  };

  const EnhancedAccountClient = AccountClient as ComponentType<typeof accountClientProps>;

  return <EnhancedAccountClient {...accountClientProps} />;
}
