import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { site } from '@/lib/share';
import { getSdlData, getLeaderboardData, fetchActivity, type LevelWithRecords, type LeaderboardEntry, type ActivityItem } from '@/lib/sdl-data';
import HomeClient from '@/app/home-client';

export const revalidate = 60;

const homeUrl = new URL('/', site).href;

export const metadata: Metadata = {
  alternates: {
    canonical: homeUrl,
  },
  openGraph: {
    siteName: "Syrian Demon List",
    type: "website",
    title: "Syrian Demon List",
    description: "The official Syrian Demon List, ranking the hardest Geometry Dash levels completed by Syrian players.",
    url: homeUrl,
    images: [
      {
        url: new URL("/list_icon.png", site).href,
        width: 1080,
        height: 1080,
        alt: "Syrian Demon List",
      },
    ],
  },
};

const websiteJsonLd = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: "Syrian Demon List",
  alternateName: ["SDL"],
  url: homeUrl,
};

interface HomeProps {
  searchParams: Promise<{ level?: string }>;
}

export default async function Home({ searchParams }: HomeProps) {
  const { level } = await searchParams;
  if (level) {
    redirect(`/list/${level}`);
  }

  const [levelsData, leaderboardData, activity] = await Promise.all([
    getSdlData(),
    getLeaderboardData(),
    fetchActivity(),
  ]);

  const levels: LevelWithRecords[] = levelsData.levels;
  const leaderboard: LeaderboardEntry[] = [...leaderboardData.leaderboard, ...leaderboardData.unrankedPlayers];
  const totalRecords = leaderboard.reduce(
    (sum, p) => sum + p.verified.length + p.completed.length + p.progressed.length,
    0
  );
  const totalPlayers = leaderboard.filter(
    (p) => p.verified.length > 0 || p.completed.length > 0 || p.progressed.length > 0 || p.total > 0
  ).length;

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(websiteJsonLd).replace(/</g, '\\u003c'),
        }}
      />
      <HomeClient
        levelIds={levels.map(level => level.gd_level_id ?? level.id)}
        initialLevels={levels.slice(0, 5).map(({ id, gd_level_id, name, publisher, verifier, records }) => ({
          id, gd_level_id, name, publisher, verifier,
          victor: (records.find(record => record.percent === 100) ?? records[0])?.user,
        }))}
        initialTop5Players={leaderboard.slice(0, 5).map(({ user, pfp_url, governorate, total }) => ({ user, pfp_url, governorate, total }))}
        initialTotalRecords={totalRecords}
        initialTotalPlayers={totalPlayers}
        initialActivity={activity as ActivityItem[]}
      />
    </>
  );
}
