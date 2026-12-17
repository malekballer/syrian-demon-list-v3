import { mkdir, readFile, writeFile, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';

interface Snapshot {
  version: number;
  records: { approvedAt: string | null; percent: number }[];
  changes: { date: string }[];
}

const dayInSyria = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Damascus', year: 'numeric', month: '2-digit', day: '2-digit',
});

export async function publishDigest() {
  const { SDL_PUBLIC_URL, SDL_X_STATE_DIR, SDL_X_CLIENT_ID, SDL_X_CLIENT_SECRET } = process.env;
  if (!SDL_PUBLIC_URL || !SDL_X_STATE_DIR || !SDL_X_CLIENT_ID) {
    throw new Error('Configure SDL_PUBLIC_URL, SDL_X_STATE_DIR and SDL_X_CLIENT_ID.');
  }
  const origin = new URL(SDL_PUBLIC_URL);
  if (origin.protocol !== 'https:' || origin.username || origin.password) throw new Error('SDL_PUBLIC_URL must be a public HTTPS URL.');
  const now = new Date();
  if (Number(new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Damascus', hour: 'numeric', hourCycle: 'h23',
  }).format(now)) < 10) return;
  const day = dayInSyria.format(new Date(now.getTime() - 86_400_000));
  const dayMatches = (value: string | null) => {
    if (!value) return false;
    const date = new Date(value);
    return Number.isFinite(date.getTime()) && dayInSyria.format(date) === day;
  };
  await mkdir(SDL_X_STATE_DIR, { recursive: true, mode: 0o700 });
  const marker = join(SDL_X_STATE_DIR, `${day}.json`);
  try {
    await readFile(marker);
    return;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
  const snapshotResponse = await fetch(new URL('/api/public/snapshot', origin), { signal: AbortSignal.timeout(20_000) });
  if (!snapshotResponse.ok) throw new Error(`SDL snapshot returned HTTP ${snapshotResponse.status}.`);
  const snapshot = await snapshotResponse.json() as Snapshot;
  if (snapshot.version !== 1 || !Array.isArray(snapshot.records) || !Array.isArray(snapshot.changes)) {
    throw new Error('Unexpected SDL snapshot format.');
  }
  const records = snapshot.records.filter(record => dayMatches(record.approvedAt));
  const completions = records.filter(record => record.percent === 100).length;
  const changes = snapshot.changes.filter(change => dayMatches(change.date)).length;
  if (!records.length && !changes) return;

  // Claim before contacting X. An ambiguous timeout must not create a second post.
  try {
    await writeFile(marker, JSON.stringify({ status: 'sending' }), { flag: 'wx', mode: 0o600 });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EEXIST') return;
    throw error;
  }
  const tokenPath = join(SDL_X_STATE_DIR, 'refresh-token');
  let accessToken: string;
  try {
    const refreshToken = (await readFile(tokenPath, 'utf8')).trim();
    const response = await fetch('https://api.x.com/2/oauth2/token', {
      method: 'POST',
      headers: SDL_X_CLIENT_SECRET ? {
        Authorization: `Basic ${Buffer.from(`${SDL_X_CLIENT_ID}:${SDL_X_CLIENT_SECRET}`).toString('base64')}`,
      } : {},
      body: new URLSearchParams({ grant_type: 'refresh_token', client_id: SDL_X_CLIENT_ID, refresh_token: refreshToken }),
      signal: AbortSignal.timeout(20_000),
    });
    if (!response.ok) throw new Error(`X token refresh returned HTTP ${response.status}.`);
    const tokens = await response.json() as { access_token?: string; refresh_token?: string };
    if (!tokens.access_token) throw new Error('X did not return a user access token.');
    if (tokens.refresh_token) {
      await writeFile(`${tokenPath}.next`, tokens.refresh_token, { mode: 0o600 });
      await rename(`${tokenPath}.next`, tokenPath);
    }
    accessToken = tokens.access_token;
  } catch (error) {
    await rm(marker);
    throw error;
  }
  const line = (count: number, name: string) => `${count} ${name}${count === 1 ? '' : 's'}`;
  const highlights = [
    records.length ? `${line(records.length, 'approved record')} (${line(completions, 'full clear')})` : '',
    changes ? line(changes, 'list change') : '',
  ].filter(Boolean);
  const response = await fetch('https://api.x.com/2/tweets', {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: `Syrian Demon List · ${day}\n${highlights.join('\n')}\n${new URL('/list', origin)}` }),
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) {
    if ([400, 401, 402, 403, 429].includes(response.status)) await rm(marker);
    throw new Error(`X post returned HTTP ${response.status}.`);
  }
  const post = await response.json() as { data?: { id?: string } };
  await writeFile(marker, JSON.stringify({ status: 'posted', id: post.data?.id }), { mode: 0o600 });
}
