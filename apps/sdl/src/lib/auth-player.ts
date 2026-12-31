import { getSupabaseAdmin } from '@arab-gd/shared';
import type { User } from '@supabase/supabase-js';
import { getPlayerPermissions } from './permissions';

export interface ResolvedPlayer {
  id: string;
  auth_uid: string;
  discord_id?: string;
  username: string;
  avatar_url: string | null;
  governorate: string | null;
  is_admin: boolean;
  is_editor: boolean;
  staff_roles: string[];
  isEditor: boolean;
  isAdmin: boolean;
  bio?: string | null;
  socials?: Record<string, string | null>;
  disable_bg_pattern?: boolean;
  permissions: string[];
}

export function findPlayer(conditions: string[]) {
  const admin = getSupabaseAdmin();
  return admin
    .from('players')
    .select('*')
    .or(conditions.join(','))
    .maybeSingle();
}

// Only use the Discord identity verified by Supabase, never editable profile metadata.
export async function verifiedMember(user: User) {
  const id = user.identities?.find(identity => identity.provider === 'discord')?.id;
  const guild = process.env.GD_SYRIA_GUILD_ID;
  const token = process.env.DISCORD_BOT_TOKEN?.replace(/^Bot\s+/i, '');
  if (!id || !/^\d{16,22}$/.test(id)) return null;
  if (!guild || !token) {
    console.error('verifiedMember: missing env', { hasGuild: Boolean(guild), hasToken: Boolean(token) });
    throw new Error('Discord membership verification is unavailable.');
  }
  const response = await fetch(`https://discord.com/api/v10/guilds/${guild}/members/${id}`, {
    headers: { Authorization: 'Bot ' + token }, cache: 'no-store', signal: AbortSignal.timeout(6000),
  });
  if (response.status === 404) return null;
  if (!response.ok) {
    console.error('verifiedMember: Discord API failed', response.status, await response.text().catch(() => ''));
    throw new Error('Discord membership verification is unavailable.');
  }
  const member = await response.json();
  return member.user?.id === id && !member.pending ? { id, roles: member.roles as string[] } : null;
}

export async function resolvePlayerFromAuthUser(user: User | null): Promise<ResolvedPlayer | null> {
  if (!user) return null;
  try {
    const discordId = (await verifiedMember(user))?.id;
    if (!discordId) return null;
    const conditions = [`auth_uid.eq.${user.id}`, `id.eq.${user.id}`];
    if (discordId) conditions.push(`discord_id.eq.${discordId}`);

    const { data: player, error } = await findPlayer(conditions);
    if (error || !player || (player.discord_id && player.discord_id !== discordId)
      || (player.auth_uid && player.auth_uid !== user.id)) return null;

    const { staffRoles, permissions } = await getPlayerPermissions(player);
    const isEditor = Boolean(player.is_admin || player.is_editor || staffRoles.length > 0);
    const isAdmin = Boolean(player.is_admin);
    const resolved: ResolvedPlayer = {
      id: player.id,
      auth_uid: player.auth_uid || user.id,
      discord_id: player.discord_id || discordId || undefined,
      username: player.username,
      avatar_url: player.avatar_url,
      governorate: player.governorate,
      is_admin: Boolean(player.is_admin),
      is_editor: Boolean(player.is_editor),
      staff_roles: staffRoles,
      isEditor,
      isAdmin,
      permissions,
      bio: player.bio ?? null,
      socials: player.socials ?? {},
      disable_bg_pattern: player.disable_bg_pattern ?? false,
    };
    return resolved;
  } catch (e) {
    console.error('Error resolving auth player:', e);
    return null;
  }
}

export async function resolveAuthPlayer(user: User | null): Promise<ResolvedPlayer | null> {
  return resolvePlayerFromAuthUser(user);
}
