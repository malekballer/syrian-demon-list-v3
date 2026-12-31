import { getTimeline } from './position-data';
import { createHash } from 'node:crypto';
import { getSdlData, getLeaderboardData, fetchEditors, fetchActivity } from './sdl-data';

export type Scope = 'list' | 'leaderboard' | 'home';

// Use the same request-memoized data as the rendered page, including on initial navigation.
export async function publicVersion(scope: Scope) {
  const values = await Promise.all([
    scope !== 'leaderboard' ? getSdlData().then(data => data.levels) : null,
    scope !== 'list' ? getLeaderboardData() : null,
    scope !== 'list' ? fetchEditors() : null,
    scope === 'list' ? getTimeline().then(t => [t.deleted, t.frames.at(-1), t.frames.filter(f => f.edits)]) : null,
    scope !== 'leaderboard' ? fetchActivity() : null,
  ]);
  return createHash('sha256').update(JSON.stringify(values)).digest('hex').slice(0, 24);
}
