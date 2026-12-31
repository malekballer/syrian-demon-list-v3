import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { getSupabaseAdmin } from '@arab-gd/shared';
import { requirePermission } from '@/lib/admin-auth';
import { ADMIN_AUDIT_KIND, logAdminAction } from '@/lib/admin-audit';

export async function POST(request: Request) {
  const auth = await requirePermission('manage_changelog');
  if ('response' in auth) return auth.response;
  try {
    const body = await request.json();
    const admin = getSupabaseAdmin();
    if (body.action === 'add') {
      if (typeof body.kind !== 'string' || !body.kind.trim() || [ADMIN_AUDIT_KIND, 'rank_snapshot', 'position_edit','record_date','video_date','level_translation','sdl_members'].includes(body.kind.trim()) || !body.payload) {
        return NextResponse.json({ error: 'Invalid activity.' }, { status: 400 });
      }
      const inputPayload = body.payload && typeof body.payload === 'object' && !Array.isArray(body.payload)
        ? body.payload as Record<string, unknown>
        : {};
      const suppliedMessage = typeof inputPayload.message === 'string' ? inputPayload.message.trim() : '';
      const suppliedNote = typeof inputPayload.note === 'string' ? inputPayload.note.trim() : '';
      const message = suppliedMessage || suppliedNote || `${String(body.kind).replace(/[_-]+/g, ' ')} update.`;
      const { data, error } = await admin.from('gd_activity').insert({
        list_id: 'syrian',
        kind: String(body.kind),
        payload: { ...inputPayload, message },
        dedupe_key: body.dedupeKey || null,
      }).select().single();
      if (error) throw error;
      const auditLogged = await logAdminAction(auth.player, 'Changelog entry added', String(data.id));
      revalidatePath('/', 'layout');
      return NextResponse.json({ success: true, activity: data, auditLogged });
    }
    if (body.action === 'delete') {
      const id = Number(body.id);
      if (!id) return NextResponse.json({ error: 'id is required.' }, { status: 400 });
      const { data, error } = await admin.from('gd_activity').delete().eq('id', id).eq('list_id', 'syrian').neq('kind', ADMIN_AUDIT_KIND).neq('kind', 'rank_snapshot').neq('kind','position_edit').neq('kind','record_date').neq('kind','video_date').neq('kind','level_translation').neq('kind','sdl_members').select('id').maybeSingle();
      if (error) throw error;
      if (!data) return NextResponse.json({ error: 'Changelog entry not found.' }, { status: 404 });
      const auditLogged = await logAdminAction(auth.player, 'Changelog entry deleted', String(id));
      revalidatePath('/', 'layout');
      return NextResponse.json({ success: true, auditLogged });
    }
    return NextResponse.json({ error: 'Invalid action.' }, { status: 400 });
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Internal Server Error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
