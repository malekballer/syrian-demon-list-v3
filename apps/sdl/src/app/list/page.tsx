import { levelMetadata } from '@/lib/share';
import { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import Client from '@/app/list-client';
import { getSdlData, fetchEditors, fetchActivity } from '@/lib/sdl-data';

export async function generateMetadata(): Promise<Metadata> {
  const { levels } = await getSdlData();
  return levelMetadata(levels[0], '/list');
}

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