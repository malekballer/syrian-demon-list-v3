import { chromium } from 'playwright';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const origin = new URL(process.env.SDL_PUBLIC_URL);
if (origin.protocol !== 'https:' || origin.username || origin.password) throw new Error('SDL_PUBLIC_URL must use public HTTPS.');
const response = await fetch(new URL('/api/public/snapshot', origin), {
  signal: AbortSignal.timeout(30_000),
  redirect: 'error',
});
if (!response.ok) throw new Error(`SDL snapshot returned HTTP ${response.status}.`);
const data = await response.json();
if (data.version !== 1 || !data.levels?.length || !Array.isArray(data.records) || !Array.isArray(data.changes)) {
  throw new Error('Unexpected or empty SDL snapshot.');
}
const snapshotPath = 'data/snapshot.json';
const snapshot = JSON.stringify(data, null, 2) + '\n';
const previous = await readFile(snapshotPath, 'utf8').catch(error => {
  if (error.code === 'ENOENT') return null;
  throw error;
});
if (previous !== snapshot || process.env.SDL_FORCE_CAPTURE === 'true') {
  const browser = await chromium.launch();
  const context = await browser.newContext({ reducedMotion: 'reduce', deviceScaleFactor: 1 });
  const page = await context.newPage();
  const frame = await context.newPage();
  const captures = new Map();
  async function round(name, bytes, radius) {
    await frame.setContent(`<style>body{margin:0}img{display:block;border-radius:${radius}px;}</style><img alt="" src="data:image/png;base64,${bytes.toString('base64')}">`);
    const size = await frame.locator('img').evaluate(async image => {
      await image.decode();
      return { width: image.naturalWidth, height: image.naturalHeight };
    });
    await frame.setViewportSize(size);
    captures.set(name, await frame.locator('img').screenshot({ omitBackground: true }));
  }
  async function capture(name, route, mobile, prepare) {
    await page.setViewportSize(mobile ? { width: 390, height: 844 } : { width: 1440, height: 840 });
    const navigation = await page.goto(new URL(route, origin).href, { waitUntil: 'domcontentloaded' });
    if (!navigation?.ok() || new URL(page.url()).origin !== origin.origin) throw new Error(`Could not load ${route}.`);
    await prepare();
    await page.evaluate(async () => {
      await document.fonts.ready;
      const visible = [...document.images].filter(image => image.getBoundingClientRect().top < innerHeight);
      await Promise.race([Promise.allSettled(visible.map(image => image.decode())), new Promise(resolve => setTimeout(resolve, 3000))]);
    });
    await round(name, await page.screenshot(), mobile ? 20 : 28);
  }
  try {
    const levelReady = () => page.locator('.page-list .list-container table.list button').first().waitFor();
    const boardReady = () => page.locator('.players-list button').first().waitFor();
    await capture('list.png', '/list', false, levelReady);
    await capture('leaderboard.png', '/leaderboard', false, boardReady);
    await capture('mobile-list.png', '/list', true, levelReady);
    await capture('mobile-leaderboard.png', '/leaderboard', true, async () => {
      await boardReady();
      await page.locator('.players-list button').first().click();
      await page.locator('.player-container.mobile-tab-active .player-profile-card').waitFor();
    });
  } finally {
    await browser.close();
  }
  await mkdir('data', { recursive: true });
  await writeFile(snapshotPath, snapshot);
  for (const [name, bytes] of captures) await writeFile(`previews-v3/${name}`, bytes);
  const players = new Set(data.records.map(record => record.player?.trim().toLowerCase()).filter(Boolean));
  const date = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Damascus', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date());
  const stats = `<!-- SDL-PREVIEW-STATS-START -->\n  <strong>${data.levels.length}</strong> levels &nbsp; · &nbsp; <strong>${data.records.length}</strong> public approved records &nbsp; · &nbsp; <strong>${players.size}</strong> players with public records<br>\n  <sub>Preview updated ${date}</sub>\n  <!-- SDL-PREVIEW-STATS-END -->`;
  const readme = await readFile('README.md', 'utf8');
  const marker = /<!-- SDL-PREVIEW-STATS-START -->[\s\S]*?<!-- SDL-PREVIEW-STATS-END -->/;
  if (!marker.test(readme)) throw new Error('README preview statistics marker is missing.');
  await writeFile('README.md', readme.replace(marker, stats));
}
