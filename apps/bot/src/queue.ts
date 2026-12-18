import { getSupabaseAdmin } from '@arab-gd/shared';
import { ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, PermissionFlagsBits, type Guild } from 'discord.js';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pendingRecords } from '../../sdl/src/lib/records';
import { tickets, folder } from './requests';
import { loadBotConfig } from '../../sdl/src/lib/bot-config';

export async function publishQueue(guild: Guild) {
  const config = await loadBotConfig(guild.id);
  const channelId = config ? config.queue : (process.env.SDL_QUEUE_CHANNEL_ID || '1582465474598412389');
  if (!channelId) return;
  const file = join(folder, 'queue-' + channelId + '.json');
  const channel = await guild.channels.fetch(channelId, { force: true });
  if (!channel || channel.type !== ChannelType.GuildText || channel.guildId !== guild.id) throw new Error('Queue must be a GD Syria text channel');
  const permissions = channel.permissionsFor(guild.members.me!);
  const { ViewChannel, SendMessages, ReadMessageHistory } = PermissionFlagsBits;
  if (!permissions.has([ViewChannel, SendMessages, ReadMessageHistory])) throw new Error('Missing queue channel permissions');

  // Only the reviewer who clicks gets the evidence, notes and controls.
  const current = new Map<string, string>();
  for (const item of await pendingRecords()) {
    current.set('record:' + item.id + ':' + Date.parse(item.created_at), 'SDL record awaiting review');
  }
  for (const item of tickets()) {
    if (!item.resolution) current.set('ticket:' + item.id, 'SDL staff request awaiting review');
  }
  const sent: Record<string, string> = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
  function save() {
    mkdirSync(folder, { recursive: true, mode: 0o700 });
    writeFileSync(file + '.tmp', JSON.stringify(sent), { mode: 0o600 });
    renameSync(file + '.tmp', file);
  }
  for (const [key, messageId] of Object.entries(sent)) {
    if (current.has(key)) continue;
    try {
      let content = 'SDL review closed';
      if (key.startsWith('record:')) {
        const [, id, created] = key.split(':');
        const { data, error } = await getSupabaseAdmin().from('gd_records')
          .select('status, created_at').eq('list_id', 'syrian').eq('id', id).maybeSingle();
        if (error) throw error;
        if (data && Date.parse(data.created_at) === Number(created)) {
          if (data.status === 'approved') content = '✅ SDL record approved';
          if (data.status === 'rejected') content = '❌ SDL record rejected';
        }
      }
      await channel.messages.edit(messageId, { content, components: [] });
    } catch (error) {
      if ((error as {code?: number}).code !== 10008) throw error;
    }
    delete sent[key];
    save();
  }
  for (const [key, content] of current) {
    if (sent[key]) continue;
    const button = new ButtonBuilder().setStyle(ButtonStyle.Primary).setLabel('Review privately').setCustomId('open:' + key);
    const message = await channel.send({ content, components: [new ActionRowBuilder<ButtonBuilder>().addComponents(button)] });
    sent[key] = message.id;
    save();
  }
}
