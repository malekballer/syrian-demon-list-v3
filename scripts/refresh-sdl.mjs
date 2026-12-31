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
    await page.addInitScript(()=>{ localStorage.setItem('sdl-language','en'); localStorage.setItem('sdl-liquid-glass-alpha-v1','off'); });
    const navigation = await page.goto(new URL(route, origin).href, { waitUntil: 'domcontentloaded' });
    if (!navigation?.ok() || new URL(page.url()).origin !== origin.origin) throw new Error(`Could not load ${route}.`);
    await prepare();
    await page.evaluate(async () => {
      await document.fonts.ready;
      // Level art is a CSS background, so document.images alone misses it.
      const visible = node => {
        const r = node.getBoundingClientRect();
        return r.width && r.height && r.top < innerHeight && r.bottom > 0 && r.right > 0 && r.left < innerWidth;
      };
      const urls = new Set();
      for (const el of document.querySelectorAll('main [style*="background-image"]')) {
        if (!visible(el)) continue;
        for (const match of el.style.backgroundImage.matchAll(/url\("([^"]+)"\)/g)) urls.add(match[1]);
      }
      const art = [...urls].map(src => {
        const image = new Image();
        image.src = src;
        return image.decode();
      });
      const avatars = [...document.images].filter(visible).map(image => image.decode().catch(() => {}));
      await Promise.race([
        Promise.all([...art, ...avatars]),
        new Promise((_, reject) => setTimeout(() => reject(new Error('Preview images timed out')), 20000)),
      ]);
    });
    const video = page.locator('#videoframe:visible');
    if (await video.count()) {
      await video.evaluate(frame => { frame.loading = 'eager'; });
      await page.frameLocator('#videoframe').locator('body').waitFor({ timeout: 12000 });
    }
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
