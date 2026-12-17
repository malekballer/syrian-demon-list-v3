import { getSupabaseAdmin } from '@arab-gd/shared';

export const ADMIN_AUDIT_KIND = 'admin_audit';

export async function logAdminAction(
  actor: { id: string; username: string },
  action: string,
  target: string,
) {
  const { error } = await getSupabaseAdmin().rpc('sdl_write_admin_audit', {
    actor_id: actor.id,
    actor_name: actor.username,
    action_name: action,
    target_id: target,
  });
  if (error) console.error('Failed to log SDL admin action', action, target, error.code);
  return !error;
}
