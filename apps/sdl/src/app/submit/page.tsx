import { Metadata } from 'next';
import '@/styles/pages/submit.css';
import { getSdlData } from '@/lib/sdl-data';
import SubmitClient from './submit-client';

export const metadata: Metadata = {
  title: 'Submit Record - Syrian Demon List',
  description: 'Submit your completed records and progress to the Syrian Demon List.',
  openGraph: {
    siteName: 'Syrian Demon List',
    type: 'website',
    title: 'Submit Record - Syrian Demon List',
    description: 'Submit your completed records and progress to the Syrian Demon List.',
    url: 'https://syrian-demon-list.vercel.app/submit',
    images: [{ url: '/list_icon.png', width: 192, height: 192, alt: 'Syrian Demon List' }],
  },
  other: { 'theme-color': '#b9a779' },
};

export const dynamic = 'force-dynamic';

export default async function SubmitPage() {
  const data = await getSdlData();
  return <SubmitClient initialLevels={data.levels.map(({ id, gd_level_id, rank, name }) => ({ id, gd_level_id, rank, name }))} />;
}
