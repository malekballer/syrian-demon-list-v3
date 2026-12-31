import { getTimeline } from '@/lib/position-data';
import VersionCheck from '@/components/VersionCheck';
import { publicVersion } from '@/lib/public-version';
import { findLevel, levelMetadata } from '@/lib/share';
import { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { getSdlData, fetchActivity } from '@/lib/sdl-data';
import ListClient from '@/app/list-client';

interface Props {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  return levelMetadata(await findLevel(id));
}

export const revalidate = 0;

export default async function ListPage({ params }: Props) {
  const { id } = await params;
  const [levelsData, activity] = await Promise.all([
    getSdlData(),
    fetchActivity(),
  ]);
  
  const levels = levelsData.levels;
  const selectedIndex = levels.findIndex((l) => 
    (l.gd_level_id?.toString() === id) || l.id.toString() === id
  );
  
  if (selectedIndex === -1) {
    notFound();
  }
  
  return (
    <Suspense fallback={null}>
      <VersionCheck scope="list" version={await publicVersion('list')} />
      <ListClient timeline={await getTimeline()} initialLevels={levels} initialSelectedIndex={selectedIndex} initialActivity={activity} initialDetail />
    </Suspense>
  );
}
