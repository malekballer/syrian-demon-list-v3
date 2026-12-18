import { findLevel, levelMetadata } from '@/lib/share';
import { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { getSdlData, fetchEditors, fetchActivity } from '@/lib/sdl-data';
import ListClient from '@/app/list-client';

interface Props {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  return levelMetadata(await findLevel(id));
}

export const revalidate = 60;

export default async function ListPage({ params }: Props) {
  const { id } = await params;
  const [levelsData, editors, activity] = await Promise.all([
    getSdlData(),
    fetchEditors(),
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
      <ListClient initialLevels={levels} initialSelectedIndex={selectedIndex} initialEditors={editors} initialActivity={activity} initialDetail />
    </Suspense>
  );
}
