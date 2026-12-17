import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { getSupabaseAdmin } from '@arab-gd/shared';
import { requirePermission } from '@/lib/admin-auth';
import { logAdminAction } from '@/lib/admin-audit';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const action = body.action;
    const permission = action === 'set_governorate' ? 'set_governorate'
      : action === 'ban' || action === 'unban' ? 'ban_user'
      : action === 'merge' ? 'merge_players' : 'manage_staff';
    const auth = await requirePermission(permission);
    if ('response' in auth) return auth.response;
    const admin = getSupabaseAdmin();

    if (action === 'set_governorate') {
      const playerId = String(body.playerId || '');
      const governorate = String(body.governorate || '').trim();
      if (!playerId || !governorate) return NextResponse.json({ error: 'playerId and governorate are required.' }, { status: 400 });
      const { data, error } = await admin.from('players').update({ governorate }).eq('id', playerId).select().single();
      if (error) throw error;
      revalidatePath('/', 'layout');
      return NextResponse.json({ success: true, player: data, auditLogged: await logAdminAction(auth.player, 'Governorate updated', playerId) });
    }

    if (action === 'ban' || action === 'unban') {
      const username = String(body.username || '').trim();
      if (!username) return NextResponse.json({ error: 'username is required.' }, { status: 400 });
      if (action === 'ban') {
        const { error } = await admin.from('banned_players').upsert({ username, reason: body.reason || null }, { onConflict: 'username' });
        if (error) throw error;
      } else {
        const { error } = await admin.from('banned_players').delete().eq('username', username);
        if (error) throw error;
      }
      revalidatePath('/', 'layout');
      return NextResponse.json({ success: true, auditLogged: await logAdminAction(auth.player, action === 'ban' ? 'Player banned' : 'Player unbanned', username) });
    }

    if (action === 'merge') {
      const sourceId = String(body.sourcePlayerId || '');
      const targetId = String(body.targetPlayerId || '');
      if (!sourceId || !targetId || sourceId === targetId) return NextResponse.json({ error: 'Different source and target player IDs are required.' }, { status: 400 });
      const { data: players, error: playersError } = await admin.from('players').select('id, username').in('id', [sourceId, targetId]);
      if (playersError) throw playersError;
      const source = players?.find((player) => player.id === sourceId);
      const target = players?.find((player) => player.id === targetId);
      if (!source || !target) return NextResponse.json({ error: 'One or both players were not found.' }, { status: 404 });

      const { data: sourceRecords } = await admin.from('gd_records').select('*').eq('player_id', sourceId);
      for (const record of sourceRecords || []) {
        const { data: duplicate } = await admin.from('gd_records').select('id').eq('player_id', targetId).eq('demon_id', record.demon_id).eq('list_id', record.list_id).eq('progress', record.progress).maybeSingle();
        if (duplicate) {
          await admin.from('gd_records').delete().eq('id', record.id);
        } else {
          const { error } = await admin.from('gd_records').update({ player_id: targetId }).eq('id', record.id);
          if (error) throw error;
        }
      }
      const { data: sourceLists } = await admin.from('player_lists').select('*').eq('player_id', sourceId);
      for (const list of sourceLists || []) {
        const { data: targetList } = await admin.from('player_lists').select('player_id').eq('player_id', targetId).eq('list_id', list.list_id).maybeSingle();
        if (targetList) {
          await admin.from('player_lists').delete().eq('player_id', sourceId).eq('list_id', list.list_id);
        } else {
          const { error } = await admin.from('player_lists').update({ player_id: targetId }).eq('player_id', sourceId).eq('list_id', list.list_id);
          if (error) throw error;
        }
      }
      const { data: merge, error: mergeError } = await admin.from('merges').insert({
        id: crypto.randomUUID(),
        player_id: targetId,
        from_username: source.username,
        to_username: target.username,
        status: 'completed',
        processed_at: new Date().toISOString(),
        reviewer: auth.player.username,
        result: { source_player_id: sourceId, target_player_id: targetId },
      }).select().single();
      if (mergeError) throw mergeError;
      revalidatePath('/', 'layout');
      return NextResponse.json({ success: true, merge, auditLogged: await logAdminAction(auth.player, 'Players merged', `${source.username} → ${target.username}`) });
    }

    if (action === 'set_staff_roles') {
      const playerId = String(body.playerId || '');
      const staffRoles = Array.isArray(body.staffRoles) ? body.staffRoles.filter((role: unknown): role is string => typeof role === 'string') : [];
      const customPermissions = body.customPermissions === null
        ? null
        : Array.isArray(body.customPermissions) ? body.customPermissions.filter((permission: unknown): permission is string => typeof permission === 'string') : null;
      if (!playerId) return NextResponse.json({ error: 'playerId is required.' }, { status: 400 });
      const { error: listError } = await admin.from('player_lists').upsert({
        player_id: playerId,
        list_id: 'syrian',
        staff_roles: staffRoles,
        staff_link: body.staffLink || null,
        custom_permissions: customPermissions,
      }, { onConflict: 'player_id,list_id' });
      if (listError) throw listError;
      const { error: playerError } = await admin.from('players').update({
        is_editor: Boolean(body.isEditor),
        is_admin: Boolean(body.isAdmin),
      }).eq('id', playerId);
      if (playerError) throw playerError;
      revalidatePath('/', 'layout');
      return NextResponse.json({ success: true, auditLogged: await logAdminAction(auth.player, 'Staff settings updated', playerId) });
    }

    return NextResponse.json({ error: 'Invalid action.' }, { status: 400 });
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Internal Server Error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
