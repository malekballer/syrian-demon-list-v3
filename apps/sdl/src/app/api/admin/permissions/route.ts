import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { getSupabaseAdmin } from '@arab-gd/shared';
import { requirePermission } from '@/lib/admin-auth';
import { logAdminAction } from '@/lib/admin-audit';
import { PERMISSION_KEYS } from '@/lib/permissions';

async function listStaff() {
  const admin = getSupabaseAdmin();
  const { data, error } = await admin
    .from('player_lists')
    .select('player_id, list_id, staff_roles, staff_link, custom_permissions, players!player_lists_player_id_fkey(id, username, avatar_url, is_editor, is_admin)')
    .eq('list_id', 'syrian');
  if (error) throw error;
  return data || [];
}

export async function GET() {
  const auth = await requirePermission('manage_permissions');
  if ('response' in auth) return auth.response;
  try {
    const admin = getSupabaseAdmin();
    const [{ data: list, error: listError }, staff] = await Promise.all([
      admin.from('lists').select('id, role_permissions').eq('id', 'syrian').single(),
      listStaff(),
    ]);
    if (listError) throw listError;
    return NextResponse.json({ rolePermissions: list.role_permissions || {}, permissionKeys: PERMISSION_KEYS, staff });
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Internal Server Error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const auth = await requirePermission('manage_permissions');
  if ('response' in auth) return auth.response;
  try {
    const body = await request.json();
    const rolePermissions = body.rolePermissions;
    if (!rolePermissions || typeof rolePermissions !== 'object' || Array.isArray(rolePermissions)) {
      return NextResponse.json({ error: 'rolePermissions must be an object.' }, { status: 400 });
    }
    for (const value of Object.values(rolePermissions)) {
      if (!Array.isArray(value) || value.some((permission) => typeof permission !== 'string')) {
        return NextResponse.json({ error: 'Each role must have an array of permission strings.' }, { status: 400 });
      }
    }
    const admin = getSupabaseAdmin();
    const { data, error } = await admin.from('lists').update({ role_permissions: rolePermissions }).eq('id', 'syrian').select('role_permissions').single();
    if (error) throw error;
    revalidatePath('/', 'layout');
    return NextResponse.json({ success: true, rolePermissions: data.role_permissions, auditLogged: await logAdminAction(auth.player, 'Role permissions edited', 'SDL') });
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Internal Server Error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
