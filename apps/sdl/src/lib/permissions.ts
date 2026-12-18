import { getSupabaseAdmin } from '@arab-gd/shared';
import type { ResolvedPlayer } from './auth-player';

export const PERMISSION_KEYS = [
  'review_queue',
  'add_record',
  'remove_record',
  'add_level',
  'edit_level',
  'move_remove_level',
  'sync_aredl',
  'set_governorate',
  'ban_user',
  'merge_players',
  'manage_changelog',
  'manage_staff',
  'manage_permissions',
  'manage_bot_settings',
] as const;

export type Permission = (typeof PERMISSION_KEYS)[number];

export interface PermissionResult {
  permissions: string[];
  staffRoles: string[];
}

export async function getPlayerPermissions(player: Pick<ResolvedPlayer, "id" | "is_admin">): Promise<PermissionResult> {
  const admin = getSupabaseAdmin();
  const [{ data: playerList }, { data: list }] = await Promise.all([
    admin
      .from('player_lists')
      .select('staff_roles, custom_permissions')
      .eq('player_id', player.id)
      .eq('list_id', 'syrian')
      .maybeSingle(),
    admin.from('lists').select('role_permissions').eq('id', 'syrian').maybeSingle(),
  ]);

  const staffRoles = Array.isArray(playerList?.staff_roles) ? playerList.staff_roles : [];
  if (player.is_admin || staffRoles.includes('owner') || staffRoles.includes('dev')) {
    return { permissions: ['*'], staffRoles };
  }

  if (Array.isArray(playerList?.custom_permissions)) {
    return { permissions: playerList.custom_permissions, staffRoles };
  }

  const rolePermissions = list?.role_permissions && typeof list.role_permissions === 'object'
    ? list.role_permissions as Record<string, unknown>
    : {};
  const permissions = new Set<string>();
  for (const role of staffRoles) {
    const granted = rolePermissions[role];
    if (Array.isArray(granted)) {
      for (const permission of granted) {
        if (typeof permission === 'string') permissions.add(permission);
      }
    }
  }
  return { permissions: [...permissions], staffRoles };
}

export function hasPermission(permissions: string[] | undefined, permission: Permission | string): boolean {
  return Array.isArray(permissions) && (permissions.includes('*') || permissions.includes(permission));
}
