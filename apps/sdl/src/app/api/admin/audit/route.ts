import { getSupabaseAdmin } from '@arab-gd/shared';
import { requirePermission } from '@/lib/admin-auth';
import { ADMIN_AUDIT_KIND } from '@/lib/admin-audit';

export async function GET() {
  const auth = await requirePermission('manage_staff');
  if ('response' in auth) return auth.response;
  const { data, error } = await getSupabaseAdmin().from('gd_activity')
    .select('id, payload, created_at').eq('list_id', 'syrian').eq('kind', ADMIN_AUDIT_KIND).is('payload->>staff_note', null)
    .order('created_at', { ascending: false }).order('id', { ascending: false }).limit(100);
  if (error) return Response.json({ error: 'Could not load the audit log.' }, { status: 500 });
  return Response.json({ entries: data }, { headers: { 'Cache-Control': 'private, no-store' } });
}
