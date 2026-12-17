import { getSupabaseAdmin } from '@arab-gd/shared';
import { revalidatePath } from 'next/cache';
import { requirePermission } from '@/lib/admin-auth';
import { logAdminAction } from '@/lib/admin-audit';

export async function POST(request: Request) {
  const auth = await requirePermission('manage_staff');
  if ('response' in auth) return auth.response;

  const body = await request.json().catch(() => null);
  if (!body || typeof body.playerId !== 'string' || typeof body.username !== 'string' || typeof body.bio !== 'string'
    || typeof body.avatarUrl !== 'string' || typeof body.disablePattern !== 'boolean'
    || body.bio.length > 300 || body.avatarUrl.length > 500) {
    return Response.json({ error: 'Invalid profile fields.' }, { status: 400 });
  }
  const avatar = body.avatarUrl.trim();
  const username = body.username.trim();
  if (avatar && (!URL.canParse(avatar) || new URL(avatar).protocol !== 'https:')) {
    return Response.json({ error: 'Use an HTTPS URL for the profile image.' }, { status: 400 });
  }
  const admin = getSupabaseAdmin();
  const { data: player, error: playerError } = await admin.from('players').select('username')
    .eq('id', body.playerId).maybeSingle();
  if (playerError) return Response.json({ error: 'Could not load the profile.' }, { status: 500 });
  if (!player) return Response.json({ error: 'Player not found.' }, { status: 404 });
  const renamed = username !== player.username;
  if (renamed) {
    if (!/^[a-zA-Z0-9_\- ]{2,32}$/.test(username)) {
      return Response.json({ error: 'Use 2–32 letters, digits, spaces, underscores, or hyphens for the username.' }, { status: 400 });
    }
    const { data: existing, error: lookupError } = await admin.from('players').select('id')
      .ilike('username', username.replaceAll('_', '\\_')).neq('id', body.playerId).limit(1);
    if (lookupError) return Response.json({ error: 'Could not verify the username.' }, { status: 500 });
    if (existing?.length) return Response.json({ error: 'That username is already in use.' }, { status: 409 });
  }
  const { data, error } = await admin.from('players').update({
    ...(renamed ? { username } : {}),
    bio: body.bio.trim() || null,
    avatar_url: avatar || null,
    disable_bg_pattern: body.disablePattern,
  }).eq('id', body.playerId).select('id').maybeSingle();
  if (error) return Response.json({ error: 'Could not save the profile.' }, { status: 500 });
  if (!data) return Response.json({ error: 'Player not found.' }, { status: 404 });
  const auditLogged = await logAdminAction(auth.player, 'Player profile edited', `${username} (${data.id})`);
  revalidatePath('/', 'layout');
  return Response.json({ success: true, auditLogged });
}
