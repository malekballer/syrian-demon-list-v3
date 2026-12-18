import { getSupabaseAdmin } from '@arab-gd/shared';

import { BOT_FIELDS, type BotConfig } from './bot-config-fields';

export async function loadBotConfig(guildId: string): Promise<BotConfig | null> {
  const { data, error } = await getSupabaseAdmin().from('guild_configs').select('roles, list_id').eq('guild_id', guildId).maybeSingle();
  if (error) throw error;
  if (data && data.list_id !== 'syrian') throw new Error('This Discord server is not linked to SDL.');
  const roles = data?.roles && typeof data.roles === 'object' && !Array.isArray(data.roles) ? data.roles as Record<string, unknown> : {};
  const saved = roles.sdl_bot && typeof roles.sdl_bot === 'object' && !Array.isArray(roles.sdl_bot) ? roles.sdl_bot as Record<string, unknown> : {};
  if (!roles.sdl_bot) return null;
  return Object.fromEntries(BOT_FIELDS.map(key => [key, typeof saved[key] === 'string' ? saved[key] : ''])) as BotConfig;
}

import type { ChannelTest } from './bot-config-fields';

export async function testState(guildId: string) {
  const { data, error } = await getSupabaseAdmin().from('guild_configs').select('roles')
    .eq('guild_id', guildId).eq('list_id', 'syrian').maybeSingle();
  if (error) throw error;
  const roles = data?.roles as Record<string, unknown> | undefined;
  return {
    test: roles?.sdl_test as ChannelTest | undefined,
    settings: roles?.sdl_bot as BotConfig | undefined,
    async update(test: ChannelTest) {
      if (!roles?.sdl_bot) return false;
      // Compare the entire JSON document so a concurrent settings edit wins.
      const result = await getSupabaseAdmin().from('guild_configs')
        .update({ roles: { ...roles, sdl_test: test } }).eq('guild_id', guildId)
        .eq('list_id', 'syrian').eq('roles', JSON.stringify(roles)).select('guild_id');
      if (result.error) throw result.error;
      return result.data.length === 1;
    },
  };
}
