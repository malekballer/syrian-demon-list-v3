import { ChannelType, type Guild } from 'discord.js';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { loadBotConfig } from '../../sdl/src/lib/bot-config';
import { folder } from './requests';

const formatter = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Damascus', year: 'numeric', month: '2-digit', day: '2-digit' });

export async function publishXDraft(guild: Guild) {
  const config = await loadBotConfig(guild.id);
  if (!config?.xDrafts) return;
  const now = new Date();
  if (Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Damascus', hour: 'numeric', hourCycle: 'h23' }).format(now)) < 10) return;
  const day = formatter.format(new Date(now.getTime() - 86400000));
  const path = join(folder, `x-draft-${day}.json`);
  try { await readFile(path); return; } catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
  const origin = new URL(process.env.SDL_PUBLIC_URL || 'https://sdl.clowdertech.com');
  if (origin.protocol !== 'https:' || origin.username || origin.password) throw new Error('Invalid SDL public URL');
  const response = await fetch(new URL('/api/public/snapshot', origin), { signal: AbortSignal.timeout(20000) });
  if (!response.ok) throw new Error(`Snapshot returned HTTP ${response.status}`);
  const snapshot = await response.json() as { version: number; records: { approvedAt: string | null; percent: number }[]; changes: { date: string }[] };
  if (snapshot.version !== 1 || !Array.isArray(snapshot.records) || !Array.isArray(snapshot.changes)) throw new Error('Invalid SDL snapshot');
  const onDay = (value: string | null) => { const date = value ? new Date(value) : null; return !!date && Number.isFinite(date.getTime()) && formatter.format(date) === day; };
  const records = snapshot.records.filter(item => onDay(item.approvedAt));
  const changes = snapshot.changes.filter(item => onDay(item.date));
  if (!records.length && !changes.length) return;
  const channel = await guild.channels.fetch(config.xDrafts);
  if (!channel || channel.type !== ChannelType.GuildText || channel.guildId !== guild.id) throw new Error('X drafts channel must be a server text channel');
  const text = `Syrian Demon List · ${day}\n${records.length} approved record${records.length === 1 ? '' : 's'} (${records.filter(item => item.percent === 100).length} full clears)\n${changes.length} list change${changes.length === 1 ? '' : 's'}\n${new URL('/list', origin)}`;
  await mkdir(folder, { recursive: true, mode: 0o700 });
  try { await writeFile(path, JSON.stringify({ status: 'sending' }), { flag: 'wx', mode: 0o600 }); }
  catch (error) { if ((error as NodeJS.ErrnoException).code === 'EEXIST') return; throw error; }
  const message = await channel.send({ content: `**X draft — copy and post manually**\n\n${text}`, allowedMentions: { parse: [] } });
  await writeFile(path, JSON.stringify({ status: 'sent', messageId: message.id }), { mode: 0o600 });
}
