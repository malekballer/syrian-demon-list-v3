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

export async function resolvePlayerFromAuthUser(user: User | null): Promise<ResolvedPlayer | null> {
  if (!user) return null;
  try {
    const meta = user.user_metadata || {};
    const discordId = meta.provider_id || meta.sub || null;

    const conditions = [`auth_uid.eq.${user.id}`, `id.eq.${user.id}`];
    if (discordId) conditions.push(`discord_id.eq.${discordId}`);

    const { data: player } = await findPlayer(conditions);

    if (!player) {
      const fallbackName = meta.full_name || meta.name || meta.preferred_username || meta.user_name || `Player_${user.id.slice(0, 5)}`;
      const fallbackAvatar = meta.avatar_url || meta.picture || null;
      return {
        id: user.id,
        auth_uid: user.id,
        discord_id: discordId || undefined,
        username: fallbackName,
        avatar_url: fallbackAvatar,
        governorate: null,
        is_admin: false,
        is_editor: false,
        staff_roles: [],
        isEditor: false,
        isAdmin: false,
        permissions: [],
      };
    }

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
    const meta = user.user_metadata || {};
    return {
      id: user.id,
      auth_uid: user.id,
      username: meta.full_name || meta.name || `Player_${user.id.slice(0, 5)}`,
      avatar_url: meta.avatar_url || null,
      governorate: null,
      is_admin: false,
      is_editor: false,
      staff_roles: [],
      isEditor: false,
      isAdmin: false,
      permissions: [],
    };
  }
}

export async function resolveAuthPlayer(user: User | null): Promise<ResolvedPlayer | null> {
  return resolvePlayerFromAuthUser(user);
}
