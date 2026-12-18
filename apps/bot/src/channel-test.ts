import type { Guild } from 'discord.js';
import { setTimeout as wait } from 'node:timers/promises';
import { mkdir, readdir, writeFile, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { testState } from '../../sdl/src/lib/bot-config';
import { TEST_CHANNELS } from '../../sdl/src/lib/bot-config-fields';
import { destination } from './announcements';
import { folder } from './requests';

const directory = join(folder, 'channel-tests');

async function removeTest(guild: Guild, file: string) {
  const [channelId, messageId] = file.split('-');
  const channel = await destination(guild, channelId);
  if (!channel) throw new Error('Missing channel');
  try { await channel.messages.delete(messageId); }
  catch (error) { if ((error as { code?: number }).code !== 10008) throw error; }
  await unlink(join(directory, file));
}

export async function runChannelTest(guild: Guild) {
  // Recover pending deletions after a restart. Only IDs returned by our own sends are stored.
  await mkdir(directory, { recursive: true });
  for (const file of await readdir(directory)) {
    if (/^\d+-\d+-\d+$/.test(file) && Number(file.split('-')[2]) <= Date.now()) {
      await removeTest(guild, file).catch(() => console.error('Retrying test cleanup', file));
    }
  }
  const state = await testState(guild.id);
  const { test, settings } = state;
  if (!settings || !test || test.done || test.status !== 'Queued' || Date.now() - test.started > 90000) return;
  if (!await state.update({ ...test, status: 'Sending test messages…' })) return;
  const channels = new Map<string, string[]>();
  for (const key of TEST_CHANNELS) {
    const id = settings[key];
    if (id) channels.set(id, [...(channels.get(id) || []), key]);
  }
  const outcomes = await Promise.all([...channels].map(async ([id, keys]) => {
    const label = keys.join('/');
    try {
      const channel = await destination(guild, id);
      if (!channel) return label + ' unavailable';
      const message = await channel.send({ content: '**SDL channel test** · ' + label + ' · Deletes in 30 seconds.', allowedMentions: { parse: [] } });
      const due = Date.now() + 30000;
      const file = [id, message.id, due].join('-');
      try { await writeFile(join(directory, file), ''); }
      catch { await message.delete(); return label + ' cleanup storage unavailable'; }
      await wait(Math.max(0, due - Date.now()));
      try { await removeTest(guild, file); return label + ' deleted'; }
      catch { return label + ' cleanup pending'; }
    } catch (error) {
      return label + ' failed (' + ((error as { code?: number }).code || 'check ID and permissions') + ')';
    }
  }));
  const latest = await testState(guild.id);
  if (latest.test?.started === test.started) await latest.update({ ...test, done: true, status: outcomes.join(' · ') });
}
