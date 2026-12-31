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
      : ['merge','preview_merge','deny_merge'].includes(action) ? 'merge_players' : 'manage_staff';
    const auth = await requirePermission(permission);
    if ('response' in auth) return auth.response;
    const admin = getSupabaseAdmin();

    if (action === 'placeholder') {
      const username = typeof body.username === 'string' ? body.username.trim() : '';
      if (!username || username.length > 48) return NextResponse.json({error:'Enter a username of up to 48 characters.'}, {status:400});
      const matches = await admin.from('players').select('id').ilike('username',username.replace(/[\\%_]/g, '\\$&')).limit(1);
      if (matches.error) throw matches.error;
      if (matches.data?.length) return NextResponse.json({error:'That username already exists.'}, {status:409});
      const {data,error} = await admin.from('players').insert({username,country_code:'SY'}).select('id').single();
      if (error) throw error;
      return NextResponse.json({success:true,auditLogged:await logAdminAction(auth.player,'Placeholder created',data.id)});
    }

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

    if (action === 'deny_merge') {
      const reason = String(body.reason || '').trim();
      if (!reason || reason.length > 500) return NextResponse.json({ error: 'Enter a reason up to 500 characters.' }, { status: 400 });
      const { data, error } = await admin.from('merges').update({
        status: 'rejected', processed_at: new Date().toISOString(), reviewer: auth.player.username,
        result: { list_id: 'syrian', reason },
      }).eq('id', body.requestId).eq('status', 'pending').or('result->>list_id.is.null,result->>list_id.eq.syrian').select('id').maybeSingle();
      if (error) throw error;
      if (!data) return NextResponse.json({ error: 'Request already handled.' }, { status: 409 });
      revalidatePath('/', 'layout');
      return NextResponse.json({ success: true, auditLogged: await logAdminAction(auth.player, 'Merge denied', data.id) });
    }

    if (action === 'merge' || action === 'preview_merge') {
      const sourceId = String(body.sourcePlayerId || '');
      const targetId = String(body.targetPlayerId || '');
      const preview = action === 'preview_merge';
      if (!sourceId || !targetId || sourceId === targetId || (!preview && !body.version)) {
        return NextResponse.json({ error: 'Select two players and preview this transfer first.' }, { status: 400 });
      }
      const { data, error } = await admin.rpc('sdl_merge_records', {
        source_id: sourceId, target_id: targetId, actor_id: auth.player.id,
        request_id: body.requestId || null, expected_version: preview ? null : body.version,
      });
      if (error) return NextResponse.json({ error: error.code === 'PGRST202'
        ? 'Safe merges require the sdl-merge-records migration. No records were moved.'
        : error.message }, { status: 409 });
      if (preview) return NextResponse.json(data);
      revalidatePath('/', 'layout');
      return NextResponse.json({ ...data, auditLogged: await logAdminAction(auth.player, 'SDL records merged', `${sourceId} → ${targetId}`) });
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
