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
