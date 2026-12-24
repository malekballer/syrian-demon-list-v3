import { site } from '@/lib/share';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import Client from '@/app/list-client';
import { getSdlData, fetchEditors, fetchActivity } from '@/lib/sdl-data';

const listUrl = new URL('/list', site).href;

export const metadata: Metadata = {
  title: 'Demon List - Syrian Demon List',
  description:
    'Explore the ranked Extreme Demons on the official Syrian Demon List, complete with records, creators, and verifiers.',
  alternates: {
    canonical: listUrl,
  },
  openGraph: {
    siteName: 'Syrian Demon List',
    type: 'website',
    title: 'Demon List - Syrian Demon List',
    description:
      'Explore the ranked Extreme Demons on the official Syrian Demon List, complete with records, creators, and verifiers.',
    url: listUrl,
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

export const revalidate = 60;

export default async function ListRootPage() {
  const [{ levels }, editors, activity] = await Promise.all([getSdlData(), fetchEditors(), fetchActivity()]);
  if (!levels.length) notFound();
  return (
    <Suspense fallback={null}>
      <Client initialLevels={levels} initialSelectedIndex={0} initialEditors={editors} initialActivity={activity} />
    </Suspense>
  );
}
