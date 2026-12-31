import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Renderer } from 'takumi-js/node';
import { ImageResponse } from 'takumi-js/response';
import { getLeaderboardData } from '@/lib/sdl-data';
import { completions, findLevel, points } from '@/lib/share';
import { ShareCard } from '@/components/ShareCard';

export const runtime = 'nodejs';

async function createRenderer() {
  const renderer = new Renderer();
  const root = join(process.cwd(), 'node_modules', '@fontsource');
  await Promise.all([
    readFile(join(root, 'lexend-deca/files/lexend-deca-latin-700-normal.woff2')),
    readFile(join(root, 'noto-sans-arabic/files/noto-sans-arabic-arabic-700-normal.woff2')),
  ].map(async file => renderer.registerFont(await file)));
  const wordmarkFont = await fetchWordmarkFont();
  if (wordmarkFont) {
    await renderer.registerFont({ name: 'Hayyakum Allah', data: wordmarkFont, weight: 400 });
  }
  return renderer;
}

async function fetchWordmarkFont() {
  // Use the same font source as the website navbar.
  try {
    const response = await fetch('https://syrian.zone/syid-assets/fonts/HayyakumAllah/WOFF/HayyakumAllah-Regular.woff', {
      signal: AbortSignal.timeout(2500),
      next: { revalidate: 86400 },
    });
    if (response.ok) return Buffer.from(await response.arrayBuffer());
  } catch {
    // The card can still render with its locally installed fonts.
  }
}

let renderer: Promise<Renderer> | undefined;
let logo: Promise<string> | undefined;

// Only request known artwork and Discord CDN avatars. Never forward a user-supplied URL.
async function artwork(url: string) {
  try {
    const response = await fetch(url, {
      redirect: 'error', signal: AbortSignal.timeout(1800), next: { revalidate: 3600 },
    });
    const mime = response.headers.get('content-type')?.split(';')[0];
    if (!response.ok || !mime || !/^image\/(png|jpeg|webp|gif)$/.test(mime)) return;
    const bytes = Buffer.from(await response.arrayBuffer());
    return 'data:' + mime + ';base64,' + bytes.toString('base64');
  } catch {
    return undefined;
  }
}

function thumbnail(id: number | null) {
  if (id) return artwork('https://raw.githubusercontent.com/All-Rated-Extreme-Demon-List/Thumbnails/main/levels/full/' + id + '.webp');
}

function avatar(src: string | null) {
  const match = src?.match(/^https:\/\/(?:cdn\.discordapp\.com|media\.discordapp\.net)\/avatars\/(\d+)\/([a-zA-Z0-9_]+)\./);
  if (match) return artwork('https://cdn.discordapp.com/avatars/' + match[1] + '/' + match[2] + '.png?size=256');
}

async function getCard(kind: string, id: string, logo: Promise<string>) {
  if (kind === 'player') {
    const { leaderboard, unrankedPlayers } = await getLeaderboardData();
    const matches = (item: { user: string }) => item.user.toLowerCase() === id.toLowerCase();
    const index = leaderboard.findIndex(matches);
    const player = leaderboard[index] ?? unrankedPlayers.find(matches);
    if (!player) return;
    const wins = completions(player);
    const best = wins.slice(0, 4);
    const [portrait, ...images] = await Promise.all([avatar(player.pfp_url), ...best.map(win => thumbnail(win.levelId))]);
    return <ShareCard logo={await logo} title={player.user} portrait={portrait} rank={index < 0 ? 'Unranked' : '#' + (index + 1)}
      subtitle={player.governorate || 'Syria'} section="Hardest completions"
      stats={[[points(player.total), 'Points'], [String(wins.length), 'Completed'], [String(player.verified.length), 'Verified']]}
      rows={best.map((win, i) => ({ label: win.level, value: '#' + win.rank, image: images[i] }))} />;
  }
  if (kind === 'level' && /^\d+$/.test(id)) {
    const level = await findLevel(id);
    if (!level) return;
    const best = level.records.slice(0, 4);
    const [cover, ...faces] = await Promise.all([thumbnail(level.gd_level_id), ...best.map(record => avatar(record.pfp))]);
    return <ShareCard logo={await logo} level title={level.name} portrait={cover} rank={'#' + level.rank}
      subtitle={(level.publisher || level.creator) ? 'Published by ' + (level.publisher || level.creator) : 'Syrian Demon List'}
      section={'Records  ·  ' + level.records.length}
      stats={[[String(level.gd_level_id ?? '—'), 'Level ID'], [String(level.records.length), 'Records'], [points(level.points_100), 'Points']]}
      rows={best.map((record, i) => ({ label: record.user, value: 'Completed', image: faces[i] }))} />;
  }
}

export async function GET(_request: Request, { params }: { params: Promise<{ kind: string; id: string }> }) {
  const { kind, id } = await params;
  logo ??= readFile(join(process.cwd(), 'public', 'list_icon.png'))
    .then(buffer => 'data:image/png;base64,' + buffer.toString('base64'));
  const card = await getCard(kind, id, logo);
  if (!card) return new Response('Not found', { status: 404 });
  renderer ??= createRenderer();
  const image = new ImageResponse(card, {
    renderer: await renderer, width: 1200, height: 630, format: 'png', emoji: 'from-font',
    headers: { 'Cache-Control': 'public, max-age=60, s-maxage=300, stale-while-revalidate=600' },
  });
  await image.ready;
  return image;
}
