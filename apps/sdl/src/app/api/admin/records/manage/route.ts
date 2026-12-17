import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { getSupabaseAdmin } from '@arab-gd/shared';
import { requirePermission } from '@/lib/admin-auth';
import { logAdminAction } from '@/lib/admin-audit';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const action = body.action;
    const auth = await requirePermission(action === 'add' ? 'add_record' : 'remove_record');
    if ('response' in auth) return auth.response;
    const admin = getSupabaseAdmin();

    if (action === 'edit') {
      const id = typeof body.id === 'string' ? body.id : '';
      const progress = Number(body.progress);
      const platform = body.platform;
      const videoUrl = typeof body.videoUrl === 'string' ? body.videoUrl.trim() : '';
      const url = URL.canParse(videoUrl) ? new URL(videoUrl) : null;
      if (!id || !Number.isInteger(progress) || progress < 1 || progress > 100
        || (platform !== 'pc' && platform !== 'mobile') || !url || !['https:', 'http:'].includes(url.protocol)) {
        return NextResponse.json({ error: 'Enter a valid percentage, platform, and video URL.' }, { status: 400 });
      }
      const scope = () => admin.from('gd_records').select('id, demon_id, player_id, progress, platform, video_url')
        .eq('id', id).eq('list_id', 'syrian').eq('status', 'approved');
      const { data: current, error: readError } = await scope().maybeSingle();
      if (readError) throw readError;
      if (!current) return NextResponse.json({ error: 'Approved record not found.' }, { status: 404 });
      if (progress !== current.progress) {
        const { data: duplicates, error: duplicateError } = await admin.from('gd_records').select('id')
          .eq('list_id', 'syrian').eq('demon_id', current.demon_id).eq('player_id', current.player_id)
          .eq('progress', progress).neq('id', id).limit(1);
        if (duplicateError) throw duplicateError;
        if (duplicates?.length) return NextResponse.json({ error: 'This player already has a record at that percentage.' }, { status: 409 });
      }
      const { data: updated, error } = await admin.from('gd_records')
        .update({ progress, platform, video_url: videoUrl }).eq('id', id).eq('list_id', 'syrian')
        .eq('status', 'approved').eq('progress', current.progress).select('id').maybeSingle();
      if (error) throw error;
      if (!updated) return NextResponse.json({ error: 'The record changed. Reload and try again.' }, { status: 409 });
      const auditLogged = await logAdminAction(auth.player, 'Approved record edited', id);
      revalidatePath('/', 'layout');
      return NextResponse.json({ success: true, auditLogged });
    }

    if (action === 'add') {
      const demonId = Number(body.demonId);
      const percent = Number(body.percent);
      const platform = String(body.platform || 'pc').toLowerCase();
      if (!demonId || !Number.isFinite(percent) || percent < 1 || percent > 100) {
        return NextResponse.json({ error: 'A demon, percent between 1 and 100, and video URL are required.' }, { status: 400 });
      }
      if (platform !== 'pc' && platform !== 'mobile') return NextResponse.json({ error: 'platform must be pc or mobile.' }, { status: 400 });
      if (!body.videoUrl) return NextResponse.json({ error: 'videoUrl is required.' }, { status: 400 });

      const username = String(body.username || '').trim();
      if (!username) return NextResponse.json({ error: 'username is required.' }, { status: 400 });
      let playerId = body.playerId ? String(body.playerId) : null;
      if (!playerId) {
        const { data: existing } = await admin.from('players').select('id').ilike('username', username).maybeSingle();
        playerId = existing?.id || null;
      }
      if (!playerId) {
        const { data: created, error: createError } = await admin.from('players').insert({ username }).select('id').single();
        if (createError) throw createError;
        playerId = created.id;
      }

      const { data: existingRecord, error: existingError } = await admin
        .from('gd_records')
        .select('id, status')
        .eq('player_id', playerId)
        .eq('demon_id', demonId)
        .eq('list_id', 'syrian')
        .eq('progress', percent)
        .maybeSingle();
      if (existingError) throw existingError;
      if (existingRecord?.status === 'approved') {
        return NextResponse.json({ error: 'This player already has an approved record at this percentage.' }, { status: 400 });
      }
      if (existingRecord) {
        const { data: record, error } = await admin
          .from('gd_records')
          .update({
            status: 'approved',
            video_url: String(body.videoUrl),
            platform,
            reviewed_by: auth.player.id,
            reviewed_at: new Date().toISOString(),
            reject_reason: null,
          })
          .eq('id', existingRecord.id)
          .select()
          .single();
        if (error) throw error;
        revalidatePath('/', 'layout');
        return NextResponse.json({ success: true, record, auditLogged: await logAdminAction(auth.player, 'Record approved by staff', record.id) });
      }
      const { data: record, error } = await admin.from('gd_records').insert({
        list_id: 'syrian',
        player_id: playerId,
        demon_id: demonId,
        progress: percent,
        video_url: String(body.videoUrl),
        raw_footage: body.rawFootage || null,
        platform,
        notes: body.notes || (platform === 'mobile' ? 'Device: mobile' : 'Device: pc'),
        status: 'approved',
        submitted_by: auth.player.id,
        reviewed_by: auth.player.id,
        reviewed_at: new Date().toISOString(),
        is_private: Boolean(body.isPrivate),
      }).select().single();
      if (error) throw error;
      revalidatePath('/', 'layout');
      return NextResponse.json({ success: true, record, auditLogged: await logAdminAction(auth.player, 'Record added', record.id) });
    }

    if (action === 'remove') {
      const id = String(body.id || '');
      if (!id) return NextResponse.json({ error: 'id is required.' }, { status: 400 });
      const { data, error } = await admin.from('gd_records').delete().eq('id', id).eq('list_id', 'syrian').eq('status', 'approved').select('id').maybeSingle();
      if (error) throw error;
      revalidatePath('/', 'layout');
      if (!data) return NextResponse.json({ error: 'Approved record not found.' }, { status: 404 });
      return NextResponse.json({ success: true, auditLogged: await logAdminAction(auth.player, 'Record removed', id) });
    }

    return NextResponse.json({ error: 'Invalid action.' }, { status: 400 });
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Internal Server Error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
