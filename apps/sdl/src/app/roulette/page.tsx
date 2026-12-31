import { Metadata } from 'next';
import { getSdlData } from '@/lib/sdl-data';
import RouletteClient from './roulette-client';

export const metadata: Metadata = {
  title: 'Roulette - Syrian Demon List',
  description: 'Extreme Demon Roulette for the Syrian Demon List.',
  openGraph: {
    siteName: 'Syrian Demon List',
    type: 'website',
    title: 'Roulette - Syrian Demon List',
    description: 'Extreme Demon Roulette for the Syrian Demon List.',
    url: 'https://syrian-demon-list.vercel.app/roulette',
    images: [{ url: '/list_icon.png', width: 192, height: 192, alt: 'Syrian Demon List' }],
  },
  other: { 'theme-color': '#b9a779' },
};

// Avoids failing Docker builds when SUPABASE_SERVICE_ROLE_KEY is absent; getSdlData() is cached for 60s.
export const dynamic = 'force-dynamic';

export default async function RoulettePage() {
  const data = await getSdlData();
  return <RouletteClient initialLevels={data.levels.map(({ id, gd_level_id, rank, name, thumbnail_url, video_url }) => ({ id, gd_level_id, rank, name, thumbnail_url, video_url }))} />;
}
