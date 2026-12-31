import { getBannedUsernames, getSupabaseAdmin } from '@arab-gd/shared';
import { ChannelType, EmbedBuilder, escapeMarkdown, type Guild, type TextChannel, type NewsChannel } from 'discord.js';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { folder } from './requests';
import { loadBotConfig } from '../../sdl/src/lib/bot-config';

type RecordItem = { id?: string; videoUrl?: string | null; gdLevelId: number; level: string; rank: number; player: string; approvedAt: string | null };
type Change = { id?: string; type: string; level: string; gdLevelId: number | null; position: number | null; previousPosition: number | null; easier?: string | null; harder?: string | null; date: string };
type Snapshot = { version: number; levels: { gdLevelId: number; rank: number }[]; records: RecordItem[]; changes: Change[] };
type State = { decisionsSince?: string; decisions?: string[]; changes?: string[]; commits?: string[]; linksMessage?: string; statsMessage?: string };

export async function destination(guild: Guild, id: string | undefined): Promise<TextChannel | NewsChannel | null> {
  if (!id) return null;
  const channel = await guild.channels.fetch(id);
  if (!channel || channel.guildId !== guild.id || (channel.type !== ChannelType.GuildText && channel.type !== ChannelType.GuildAnnouncement)) throw new Error(`Configured announcement channel ${id} is not a server text channel`);
  return channel;
}

let nextCommitCheck = 0;

export async function publishAnnouncements(guild: Guild) {
  const config = await loadBotConfig(guild.id);
  const channels = await Promise.all([
    destination(guild, config ? config.records : process.env.SDL_RECORDS_CHANNEL_ID),
    destination(guild, config ? config.changelog : process.env.SDL_CHANGELOG_CHANNEL_ID),
    destination(guild, config ? config.statistics : process.env.SDL_STATS_CHANNEL_ID),
    destination(guild, config ? config.links : process.env.SDL_LINKS_CHANNEL_ID),
    destination(guild, config ? config.websiteUpdates : process.env.SDL_WEBSITE_UPDATES_CHANNEL_ID),
  ].map(task => task.catch(error => {
    console.error('Announcement destination', error instanceof Error ? error.message : 'Unavailable');
    return null;
  })));
  if (channels.every(channel => !channel)) return;
  const origin = new URL(process.env.SDL_PUBLIC_URL || 'https://sdl.clowdertech.com');
  if (origin.protocol !== 'https:' || origin.username || origin.password) throw new Error('SDL_PUBLIC_URL must be an HTTPS origin');
  const path = join(folder, 'announcements.json');
  await mkdir(folder, { recursive: true, mode: 0o700 });
  let state: State = {};
  try { state = JSON.parse(await readFile(path, 'utf8')) as State; }
  catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
  async function save() {
    await writeFile(path + '.tmp', JSON.stringify(state), { mode: 0o600 });
    await rename(path + '.tmp', path);
  }
  const normalizeChangeKey = (key: string) => {
    try {
      const parts = JSON.parse(key);
      if (Array.isArray(parts) && typeof parts[4] === 'string') {
        const timestamp = Date.parse(parts[4]);
        if (Number.isFinite(timestamp)) parts[4] = new Date(timestamp).toISOString();
        return JSON.stringify(parts);
      }
    } catch { /* Preserve unknown legacy keys. */ }
    return key;
  };
  if (state.changes) state.changes = state.changes.map(normalizeChangeKey);
  const legacyKey = (item: Change) => normalizeChangeKey(JSON.stringify([item.type, item.gdLevelId, item.position, item.previousPosition, item.date]));
  // A deleted level no longer resolves by name. Its activity ID remains stable.
  const changeKey = (item: Change) => item.id ? 'activity:' + item.id : legacyKey(item);
  let snapshot: Snapshot | undefined;
  try {
    if (channels[0] || channels[1] || channels[2]) {
      const response = await fetch(new URL('/api/public/snapshot', origin), { signal: AbortSignal.timeout(20000) });
      if (!response.ok) throw new Error(`Snapshot returned HTTP ${response.status}`);
      const data = await response.json() as Snapshot;
      if (data.version !== 1 || !Array.isArray(data.records) || !Array.isArray(data.changes) || !Array.isArray(data.levels)) throw new Error('Invalid SDL snapshot');
      snapshot = data;
    }
  } catch (error) {
    console.error('Public snapshot', error instanceof Error ? error.message : 'Unavailable');
  }
  if (snapshot) {
    // Seed each feed on first activation; old records must not flood the server.
    if (channels[1] && !state.changes) { state.changes = snapshot.changes.map(changeKey); await save(); }
  }
  try {
    if (channels[0]) {
      // Only publish decisions made after activation. Old reviewer feedback was private.
      if (!state.decisionsSince) {
        state.decisionsSince = new Date().toISOString();
        state.decisions = [];
        await save();
      }
      const seen = state.decisions ??= [];
      const banned = await getBannedUsernames();
      const cutoff = new Date(Date.now() - 5 * 60000).toISOString();
      for (let offset = 0; ; offset += 200) {
        const { data, error } = await getSupabaseAdmin().from('gd_records')
          .select('id,status,reviewed_at,video_url,platform,unlisted_level_name,unlisted_gd_id,history,players:players!player_id(username,discord_id),demons(name,gd_level_id)')
          .eq('list_id', 'syrian').eq('is_private', false).in('status', ['approved','rejected'])
          .gte('reviewed_at', state.decisionsSince).order('reviewed_at').order('id').range(offset, offset + 199);
        if (error) throw error;
        for (const row of data || []) {
          const key = [row.id, row.status, row.reviewed_at].join('/');
          if (seen.includes(key)) continue;
          const player = row.players as unknown as { username: string; discord_id: string | null } | null;
          const level = row.demons as unknown as { name: string; gd_level_id: number } | null;
          if (!player?.username || banned.has(player.username.trim().toLowerCase())) continue;
          const gdId = level?.gd_level_id || row.unlisted_gd_id;
          const rank = snapshot?.levels.find(l => l.gdLevelId === gdId)?.rank;
          const last = Array.isArray(row.history) ? row.history.at(-1) : null;
          const note = last?.author === 'reviewer' && last.status === row.status && Date.parse(last.date) === Date.parse(row.reviewed_at)
            ? last.publicNote : null;
          const accepted = row.status === 'approved';
          const card = new EmbedBuilder().setColor(accepted ? 0x8ac926 : 0xef2525)
            .setTitle(`${accepted ? '✅' : '❌'} ${rank ? '[#' + rank + '] ' : ''}${level?.name || row.unlisted_level_name || 'Unlisted level'}`.slice(0, 256))
            .setDescription(accepted ? 'Accepted' : 'Denied')
            .addFields({ name: 'Record holder', value: escapeMarkdown(player.username).slice(0, 256), inline: true },
              { name: 'Device', value: row.platform === 'mobile' ? 'Mobile' : row.platform === 'pc' ? 'PC' : 'Unknown', inline: true });
          if (rank && gdId) card.setURL(new URL('/list/' + gdId, origin).href);
          if (typeof note === 'string' && note.trim()) card.addFields({ name: 'Notes', value: note.trim().slice(0, 500) });
          const mention = player.discord_id && /^\d{16,22}$/.test(player.discord_id) ? player.discord_id : null;
          if (!seen.includes(key + '/card')) {
            await channels[0].send({ content: mention ? `<@${mention}>` : undefined, embeds: [card],
              allowedMentions: { parse: [], users: mention ? [mention] : [] } });
            seen.push(key + '/card');
            await save();
          }
          // Send the proof separately so Discord can unfurl the YouTube preview below the card.
          if (row.video_url && URL.canParse(row.video_url)) {
            const url = new URL(row.video_url);
            if (url.protocol === 'https:' && !url.username && !url.password && url.href.length <= 2000) {
              await channels[0].send({ content: url.href, allowedMentions: { parse: [] } });
            }
          }
          seen.push(key);
          await save();
        }
        if (!data || data.length < 200) break;
      }
      if (cutoff > state.decisionsSince) {
        state.decisionsSince = cutoff;
        state.decisions = seen.filter(key => Date.parse(key.split('/')[2]) >= Date.parse(cutoff));
        await save();
      }
    }
  } catch (error) {
    console.error('Records', error instanceof Error ? error.message : 'Unavailable');
  }
  try {
    if (snapshot && channels[1] && state.changes) for (const item of [...snapshot.changes].reverse()) {
      const key = changeKey(item);
      if (state.changes.includes(key)) continue;
      if (item.id && state.changes.includes(legacyKey(item))) {
        state.changes.push(key);
        await save();
        continue;
      }
      const previous = item.previousPosition == null ? '' : ` from #${item.previousPosition}`;
      const current = !item.position ? '' : ` ${item.type === 'placed' ? 'at' : 'to'} #${item.position}`;
      const neighbors = [item.easier ? `above **${item.easier}**` : '', item.harder ? `below **${item.harder}**` : ''].filter(Boolean).join(' and ');
      const description = item.type === 'removed'
        ? `has been removed from the list${!item.position ? '' : ` (previously #${item.position})`}`
        : `has been ${item.type.replaceAll('_', ' ').toLowerCase()}${previous}${current}${neighbors ? `, ${neighbors}` : ''}`;
      await channels[1].send({ content: `• **${item.level}** ${description}.`, allowedMentions: { parse: [] } });
      state.changes.push(key); await save();
    }
  } catch (error) {
    console.error('Changelog', error instanceof Error ? error.message : 'Unavailable');
  }
  try {
    if (channels[2] && snapshot) {
      const { count, error } = await getSupabaseAdmin().from('gd_records')
        .select('id', { count: 'exact', head: true }).eq('list_id', 'syrian').eq('status', 'rejected')
        .gte('reviewed_at', new Date(Date.now() - 30 * 86400000).toISOString());
      if (error) console.error('Review count', error.code);
      const embed = new EmbedBuilder().setColor(0xb4a475).setTitle('Syrian Demon List statistics')
        .addFields({ name: 'Ranked demons', value: String(snapshot.levels.length), inline: true }, { name: 'Public approved records', value: String(snapshot.records.length), inline: true })
        .setURL(new URL('/list', origin).toString()).setTimestamp();
      if (count != null) embed.addFields({ name: 'Rejected · last 30 days', value: String(count), inline: true });
      const old = state.statsMessage ? await channels[2].messages.fetch(state.statsMessage).catch(error => {
        if ((error as { code?: number }).code === 10008) return null;
        throw error;
      }) : null;
      if (old) await old.edit({ embeds: [embed] });
      else { state.statsMessage = (await channels[2].send({ embeds: [embed] })).id; await save(); }
    }
  } catch (error) {
    console.error('Statistics', error instanceof Error ? error.message : 'Unavailable');
  }
  try {
    if (channels[3]) {
      const xLink = config?.xUrl ? `\n[X profile](${config.xUrl})` : '';
      const embed = new EmbedBuilder().setColor(0xb4a475).setTitle('Syrian Demon List').setDescription(`[Visit the list](${new URL('/list', origin)})\n[Join the Discord server](https://discord.gg/KVRCZDwcUx)${xLink}`);
      const old = state.linksMessage ? await channels[3].messages.fetch(state.linksMessage).catch(error => {
        if ((error as { code?: number }).code === 10008) return null;
        throw error;
      }) : null;
      if (old) await old.edit({ embeds: [embed] });
      else { state.linksMessage = (await channels[3].send({ embeds: [embed] })).id; await save(); }
    }
  } catch (error) {
    console.error('Links', error instanceof Error ? error.message : 'Unavailable');
  }
  try {
    if (channels[4] && Date.now() >= nextCommitCheck) {
      nextCommitCheck = Date.now() + 300000;
      const releasesResponse = await fetch('https://api.github.com/repos/malekballer/syrian-demon-list-v3/commits?per_page=30', {
        headers: { 'User-Agent': 'SDL-Discord-Bot', Accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(20000),
      });
      if (!releasesResponse.ok) throw new Error(`GitHub commits returned HTTP ${releasesResponse.status}`);
      const releases = await releasesResponse.json() as { sha: string; html_url: string; commit: { message: string } }[];
      if (!Array.isArray(releases)) throw new Error('Invalid GitHub commits response');
      if (!state.commits) { state.commits = releases.map(release => release.sha); await save(); }
      for (const release of [...releases].reverse()) {
        if (state.commits.includes(release.sha)) continue;
        const subject = release.commit.message.split('\n')[0];
        if (/refresh sdl data and previews|\[skip ci\]/i.test(subject)) { state.commits.push(release.sha); await save(); continue; }
        const embed = new EmbedBuilder().setColor(0xb4a475).setTitle('Website update')
          .setURL(release.html_url).setDescription(subject.slice(0, 1000));
        await channels[4].send({ embeds: [embed], allowedMentions: { parse: [] } });
        state.commits.push(release.sha); await save();
      }
    }
  } catch (error) {
    console.error('Website updates', error instanceof Error ? error.message : 'Unavailable');
  }
}
