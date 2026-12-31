import { getSupabaseAdmin } from '@arab-gd/shared';

export async function requestMerge(resolved: { id: string; username: string }, fromUsername: string) {
  if (!fromUsername || fromUsername.length > 32) {
    return Response.json({ error: 'A valid source username is required' }, { status: 400 });
  }

  const admin = getSupabaseAdmin();
  const { data: candidates, error: lookupError } = await admin.from('players').select('id, username')
    .ilike('username', fromUsername.replace(/[\\%_]/g, '\\$&')).maybeSingle();
  if (lookupError) throw lookupError;
  if (!candidates || candidates.id === resolved.id) {
    return Response.json({ error: 'Select your previous SDL username, different from your current one.' }, { status: 400 });
  }
  const { data: pending, error: pendingError } = await admin.from('merges').select('id')
    .eq('player_id', resolved.id).eq('status', 'pending').ilike('from_username', candidates.username.replace(/[\\%_]/g, '\\$&')).limit(1);
  if (pendingError) throw pendingError;
  if (pending?.length) return Response.json({ error: 'This transfer is already awaiting review.' }, { status: 409 });
  const { error } = await admin.from('merges').insert({
    id: crypto.randomUUID(),
    player_id: resolved.id,
    from_username: candidates.username,
    to_username: resolved.username,
    status: 'pending',
    result: { list_id: 'syrian', source_player_id: candidates.id },
  });

  if (error) {
    if (error.code === '23505') return Response.json({ error: 'Already awaiting review.' }, { status: 409 });
    return Response.json({ error: 'Could not submit the transfer request.' }, { status: 500 });
  }

  return Response.json({ success: true });
}

export async function mergeHistory(playerId: string) {
  const { data, error } = await getSupabaseAdmin().from('merges')
    .select('id,from_username,status,result,requested_at').eq('player_id', playerId)
    .order('requested_at', { ascending: false }).limit(20);
  if (error) throw error;
  return (data || []).filter(r => !r.result?.list_id || r.result.list_id === 'syrian')
    .map(r => ({ id: r.id, from: r.from_username, status: r.status, reason: r.result?.reason || '' }));
}
