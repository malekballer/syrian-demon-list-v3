import {saveMedia,dateKey} from '@/lib/media-data';
import { fetchSdlDataUncached } from '@/lib/sdl-data';
import { logActivity } from '@/lib/aredl';
import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { getSupabaseAdmin } from '@arab-gd/shared';
import { requirePermission } from '@/lib/admin-auth';
import { logAdminAction } from '@/lib/admin-audit';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const action = body.action;
    const auth = await requirePermission(action === 'add' || action === 'create_pending' ? 'add_record' : 'remove_record');
    if ('response' in auth) return auth.response;
    const admin = getSupabaseAdmin();

    if (action === 'edit') {
      const id = typeof body.id === 'string' ? body.id : '';
      const progress = Number(body.progress ?? 100);
      const platform = body.platform;
      const videoUrl = typeof body.videoUrl === 'string' ? body.videoUrl.trim() : '';
      const url = URL.canParse(videoUrl) ? new URL(videoUrl) : null;
      if (!id || !Number.isInteger(progress) || progress !== 100
        || (platform !== 'pc' && platform !== 'mobile') || !url || !['https:', 'http:'].includes(url.protocol)) {
        return NextResponse.json({ error: 'Enter a valid platform, and video URL.' }, { status: 400 });
      }
      const sortDate = body.sortDate ? new Date(String(body.sortDate) + 'Z') : null;
      if (sortDate && !Number.isFinite(sortDate.getTime())) return NextResponse.json({ error: 'Invalid ordering date.' }, { status: 400 });
      const scope = () => admin.from('gd_records').select('id, demon_id, player_id, progress, platform, video_url')
        .eq('id', id).eq('list_id', 'syrian').eq('status', 'approved');
      const { data: current, error: readError } = await scope().maybeSingle();
      if (readError) throw readError;
      if (!current) return NextResponse.json({ error: 'Approved record not found.' }, { status: 404 });
      if (current.progress !== 100) return NextResponse.json({error:'Only completions can be edited.'},{status:400});
      const { data: updated, error } = await admin.from('gd_records')
        .update({ progress, platform, video_url: videoUrl,
        }).eq('id', id).eq('list_id', 'syrian')
        .eq('status', 'approved').eq('progress', current.progress).select('id').maybeSingle();
      if (error) throw error;
      if (!updated) return NextResponse.json({ error: 'The record changed. Reload and try again.' }, { status: 409 });
      if(body.sortDate!==undefined)await saveMedia('record_date',dateKey('record_date',id,videoUrl),sortDate?.toISOString()||'');
      const auditLogged = await logAdminAction(auth.player, 'Approved record edited', id);
      revalidatePath('/', 'layout');
      return NextResponse.json({ success: true, auditLogged });
    }

    if (action === 'create_pending') {
      const player_id = String(body.playerId || '');
      const demon_id = Number(body.demonId);
      const progress = Number(body.progress ?? 100);
      const video_url = String(body.videoUrl || '').trim();
      const platform = String(body.platform || '');
      if (!player_id || !Number.isInteger(progress) || progress !== 100 || !Number.isInteger(demon_id)
        || !['pc','mobile','other'].includes(platform) || !URL.canParse(video_url) || !/^https?:\/\//i.test(video_url)) {
        return NextResponse.json({error:'Check the player, level, device and completion URL.'},{status:400});
      }
      const level = await admin.from('list_entries').select('demon_id').eq('list_id','syrian').eq('demon_id',demon_id).maybeSingle();
      if (level.error) throw level.error;
      if (!level.data) return NextResponse.json({error:'Select an SDL level.'},{status:400});
      const existing = await admin.from('gd_records').select('id').eq('list_id','syrian').eq('demon_id',demon_id)
        .eq('player_id',player_id).eq('progress',progress).limit(1);
      if (existing.error) throw existing.error;
      if (existing.data?.length) return NextResponse.json({error:'A submission already exists.'},{status:409});
      const {data,error} = await admin.from('gd_records').insert({list_id:'syrian',player_id,demon_id,progress,video_url,platform,
        status:'pending',submitted_by:auth.player.id,history:[{status:'pending',author:'reviewer',reviewerName:auth.player.username,
          note:'Submitted by staff',date:new Date().toISOString()}]}).select('id').single();
      if (error) throw error;
      return NextResponse.json({success:true,auditLogged:await logAdminAction(auth.player,'Submission created',data.id)});
    }

    if (action === 'add') {
      const demonId = Number(body.demonId);
      const percent = Number(body.percent ?? 100);
      const platform = String(body.platform || 'pc').toLowerCase();
      if (!demonId || !Number.isFinite(percent) || percent !== 100) {
        return NextResponse.json({ error: 'A demon and video URL are required.' }, { status: 400 });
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

      if (playerId === auth.player.id) return NextResponse.json({error:'Another staff member must add your record.'}, {status:403});
      const { data: existingRecord, error: existingError } = await admin
        .from('gd_records')
        .select('id, status, submitted_by')
        .eq('player_id', playerId)
        .eq('demon_id', demonId)
        .eq('list_id', 'syrian')
        .eq('progress', percent)
        .maybeSingle();
      if (existingError) throw existingError;
      if (existingRecord?.status === 'approved') {
        return NextResponse.json({ error: 'This player already has an approved record.' }, { status: 400 });
      }
      if (existingRecord && (existingRecord.status !== 'rejected' || existingRecord.submitted_by === auth.player.id)) {
        return NextResponse.json({error:'An existing submission must be handled through the review queue by another reviewer.'}, {status:409});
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
          .eq('id', existingRecord.id).eq('list_id','syrian').eq('status','rejected')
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
      const { levels } = await fetchSdlDataUncached();
      const last = levels.find(level => level.records.length === 1 && level.records[0].id === id);
      const { data, error } = await admin.from('gd_records').delete().eq('id', id).eq('list_id', 'syrian').eq('status', 'approved').select('id').maybeSingle();
      if (error) throw error;
      if (!data) return NextResponse.json({ error: 'Approved record not found.' }, { status: 404 });
      if (last) {
        await logActivity('removed', {
          level_id: last.id, gd_level_id: last.gd_level_id, level_name: last.name,
          message: `${last.name} has been removed from the list`,
          position: last.rank, author: auth.player.username,
        });
      }
      revalidatePath('/', 'layout');
      return NextResponse.json({ success: true, auditLogged: await logAdminAction(auth.player, 'Record removed', id) });
    }

    return NextResponse.json({ error: 'Invalid action.' }, { status: 400 });
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Internal Server Error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
