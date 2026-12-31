import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { getSupabaseAdmin, type RankedDemon } from '@arab-gd/shared';
import { getAredlLevel, verifierName, publicVerification, extractTagNames, type AredlLevel } from '../../sdl/src/lib/aredl';
import { folder } from './requests';

type Metadata = Partial<Pick<RankedDemon, 'name' | 'creator' | 'creators' | 'publisher' | 'verifier' | 'tags' | 'thumbnail_url' | 'video_url'>>;
type State = Record<string, { checked: number; source: Metadata }>;
const file = join(folder, 'aredl-metadata.json');
const missing = (value: unknown) => value == null || (Array.isArray(value) && !value.length)
  || (typeof value === 'string' && /^(unknown)?$/i.test(value.trim()));
const equal = (a:unknown,b:unknown) => JSON.stringify(a) === JSON.stringify(b);

export function metadataFor(detail: AredlLevel): Metadata {
  const names = (detail.creators || []).map(c => c.global_name?.trim() || c.username?.trim()).filter((n): n is string => !!n);
  const tags = extractTagNames(detail.tags).filter(t => !/^[a-f0-9-]{36}$/i.test(t));
  const source: Metadata = {
    name: detail.name?.trim(), creator: names[0], creators: names, tags,
    publisher: detail.publisher?.global_name?.trim() || detail.publisher?.username?.trim(),
    verifier: verifierName(detail), video_url: publicVerification(detail),
    thumbnail_url: 'https://raw.githubusercontent.com/All-Rated-Extreme-Demon-List/Thumbnails/main/levels/full/' + detail.level_id + '.webp',
  };
  return Object.fromEntries(Object.entries(source).filter(([,value]) => !missing(value)));
}

// Only replace data that still matches the previous AREDL response. Preserve local corrections.
export function metadataPatch(level: RankedDemon, source: Metadata, prior: Metadata = {}): Metadata {
  const patch: Metadata = {};
  for (const key of Object.keys(source) as (keyof Metadata)[]) {
    if (!equal(level[key], source[key]) && (missing(level[key]) || equal(level[key], prior[key]))) {
      Object.assign(patch, { [key]: source[key] });
    }
  }
  return patch;
}

async function save(state: State) {
  await writeFile(file + '.tmp', JSON.stringify(state), {mode:0o600});
  await rename(file + '.tmp', file);
}

export async function refreshMetadata(levels: RankedDemon[], remote: AredlLevel[]) {
  await mkdir(folder, {recursive:true});
  let state: State = {};
  try { state = JSON.parse(await readFile(file,'utf8')); }
  catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
  const byId = new Map(remote.map(item => [Number(item.level_id), item]));
  const due = levels.filter(level => {
    const previous = state[level.id];
    return level.gd_level_id && byId.has(Number(level.gd_level_id))
      && (!previous || Date.now() - previous.checked >= 6 * 3600000);
  }).sort((a,b) => Number(missing(b.verifier)) - Number(missing(a.verifier)));
  let failures = 0, changes = 0, consecutiveFailures = 0;
  for (const level of due) {
    const id = Number(level.gd_level_id);
    const summary = byId.get(id)!;
    try {
      const detail = await getAredlLevel(summary.id);
      if (Number(detail.level_id) !== id || detail.id !== summary.id) throw new Error('AREDL level mismatch');
      const source = metadataFor(detail);
      const prior = state[level.id]?.source;
      const patch = metadataPatch(level, source, prior);
      const keys = Object.keys(patch) as (keyof Metadata)[];
      if (keys.length) {
        const update = getSupabaseAdmin().from('demons').update(patch).eq('id',level.id).eq('gd_level_id',id);
        for (const field of keys) {
          const old = level[field];
          if (old == null) update.is(field,null);
          else if (Array.isArray(old)) update.eq(field, '{' + old.map(v => JSON.stringify(v)).join(',') + '}');
          else update.eq(field,old);
        }
        const result = await update.select('id').maybeSingle();
        if (result.error) throw result.error;
        if (!result.data) continue;
        changes++;
      }
      consecutiveFailures = 0;
      state[level.id] = {checked: Date.now(), source: {...prior,...source}};
    } catch (error) {
      failures++;
      consecutiveFailures++;
      const message = error instanceof Error ? error.message : 'Metadata update failed';
      console.warn('AREDL metadata', id, message);
      if (message.includes('(429)') || consecutiveFailures >= 5) break;
    } finally {
      await delay(400);
    }
  }
  if (due.length) await save(state);
  console.log('AREDL metadata due',due.length,'updated',changes,'errors',failures);
}
