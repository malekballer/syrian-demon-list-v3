import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { getSupabaseAdmin } from '@arab-gd/shared';
import { requirePermission } from '@/lib/admin-auth';
import { logAdminAction } from '@/lib/admin-audit';
import { extractTagNames, getAredlCreators, getAredlLevel, getAredlLevels, verifierName, logActivity } from '@/lib/aredl';
import { getSyrianEntries, inGroups, saveOrder } from '@/lib/admin-levels';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const action = body.action;
    const permission = action === 'update_meta' ? 'edit_level' : action === 'sync_aredl' ? 'sync_aredl' : 'move_remove_level';
    const auth = await requirePermission(permission);
    if ('response' in auth) return auth.response;
    const admin = getSupabaseAdmin();

    if (action === 'update_meta') {
      const demonId = Number(body.demonId);
      if (!demonId) return NextResponse.json({ error: 'demonId is required.' }, { status: 400 });
      const updates: Record<string, unknown> = {};
      for (const key of ['name', 'creator', 'creators', 'verifier', 'publisher', 'video_url', 'tags', 'thumbnail_url', 'is_platformer', 'password']) {
        if (body[key] !== undefined) updates[key] = body[key];
      }
      const { data, error } = await admin.from('demons').update(updates).eq('id', demonId).select().single();
      if (error) throw error;
      revalidatePath('/', 'layout');
      return NextResponse.json({ success: true, demon: data, auditLogged: await logAdminAction(auth.player, 'Level metadata edited', String(demonId)) });
    }

    if (action === 'move') {
      const demonId = Number(body.demonId);
      const position = Number(body.position);
      if (!demonId || !Number.isInteger(position) || position < 1) return NextResponse.json({ error: 'demonId and a positive position are required.' }, { status: 400 });
      const entries = await getSyrianEntries();
      const current = entries.find((entry) => entry.demon_id === demonId);
      if (!current) return NextResponse.json({ error: 'Level is not on the Syrian list.' }, { status: 404 });
      const target = Math.min(position, entries.length);
      if (current.position !== target) {
        const ordered = entries.filter(entry => entry.demon_id !== demonId);
        ordered.splice(target - 1, 0, current);
        const easier = ordered[target]?.demon_id;
        const harder = ordered[target - 2]?.demon_id;
        const ids = [demonId, easier, harder].filter((id): id is number => id !== undefined);
        const [, { data: neighbors }] = await Promise.all([
          saveOrder(entries, ordered),
          admin.from('demons').select('id, name').in('id', ids),
        ]);
        const levelName = neighbors?.find(item => item.id === demonId)?.name || `Level ${demonId}`;
        const above = neighbors?.find(item => item.id === easier)?.name || 'none';
        const below = neighbors?.find(item => item.id === harder)?.name || 'none';
        const direction = current.position! > target ? 'raised' : 'lowered';
        await logActivity(direction, {
          level_id: demonId,
          level_name: levelName,
          message: `${levelName} has been ${direction} from #${current.position} to #${target}, above ${above} and below ${below}`,
          position: target,
          old_position: current.position,
          author: auth.player.username,
        });
      }
      revalidatePath('/', 'layout');
      return NextResponse.json({ success: true, demonId, position: target, auditLogged: await logAdminAction(auth.player, 'Level moved', `${demonId} → #${target}`) });
    }

    if (action === 'remove') {
      const demonId = Number(body.demonId);
      if (!demonId) return NextResponse.json({ error: 'demonId is required.' }, { status: 400 });
      const entries = await getSyrianEntries();
      const current = entries.find((entry) => entry.demon_id === demonId);
      if (!current) return NextResponse.json({ error: 'Level is not on the Syrian list.' }, { status: 404 });
      const { error } = await admin.from('list_entries').delete().eq('list_id', 'syrian').eq('demon_id', demonId);
      if (error) throw error;
      const { data: removedLevel } = await admin.from('demons').select('name').eq('id', demonId).maybeSingle();
      const levelName = removedLevel?.name || `Level ${demonId}`;
      try {
        await logActivity('removed', {
          level_id: demonId,
          level_name: levelName,
          message: `${levelName} has been removed from the list`,
          position: current?.position,
          author: auth.player.username,
        });
      } finally {
        await saveOrder(entries, entries.filter(entry => entry.demon_id !== demonId));
        revalidatePath('/', 'layout');
      }
      return NextResponse.json({ success: true, auditLogged: await logAdminAction(auth.player, 'Level removed', String(demonId)) });
    }

    if (action === 'sync_aredl') {
      const gdLevelId = Number(body.gdLevelId);
      const demonId = Number(body.demonId);
      if (!gdLevelId && !demonId) return NextResponse.json({ error: 'gdLevelId or demonId is required.' }, { status: 400 });
      let demon: { id: number; gd_level_id: number | null; name: string } | null = null;
      if (demonId) {
        const { data, error } = await admin.from('demons').select('id, gd_level_id, name').eq('id', demonId).maybeSingle();
        if (error) throw error;
        demon = data;
      }
      if (!demon?.gd_level_id && !gdLevelId) return NextResponse.json({ error: 'The level has no GD level ID.' }, { status: 400 });
      const levels = await getAredlLevels();
      const summary = levels.find((level) => level.level_id === (gdLevelId || demon?.gd_level_id));
      if (!summary) return NextResponse.json({ error: 'Level was not found in AREDL.' }, { status: 404 });
      const [detailed, creators, entries] = await Promise.all([
        getAredlLevel(summary.id).catch(() => summary),
        getAredlCreators(summary.id).catch(() => []),
        getSyrianEntries(),
      ]);
      const creatorNames = creators.map((creator) => creator.global_name || creator.username || creator.id);
      const publisher = detailed.publisher?.global_name || detailed.publisher?.username || null;
      if (demon) {
        const { error: updateError } = await admin.from('demons').update({
          name: detailed.name,
          ...(verifierName(detailed) ? { verifier: verifierName(detailed) } : {}),
          creator: creatorNames[0] || publisher,
          creators: creatorNames,
          publisher,
          tags: extractTagNames(detailed.tags),
          thumbnail_url: `https://raw.githubusercontent.com/All-Rated-Extreme-Demon-List/Thumbnails/main/levels/full/${detailed.level_id}.webp`,
        }).eq('id', demon.id);
        if (updateError) throw updateError;
      }
      const aredlByGdLevelId = new Map(levels.map((level) => [level.level_id, level.position]));
      const demonIds = new Set(entries.map((entry) => entry.demon_id));
      const { data: demons, error: demonsError } = await admin
        .from('demons')
        .select('id, gd_level_id, name')
        .in('id', [...demonIds]);
      if (demonsError) throw demonsError;
      const gdLevelIdByDemonId = new Map((demons || []).map((item) => [item.id, item.gd_level_id]));
      const nameByDemonId = new Map((demons || []).map((item) => [item.id, item.name]));
      const updatedRanks = entries.map((entry) => {
        const gdId = gdLevelIdByDemonId.get(entry.demon_id);
        return { ...entry, aredl_rank: gdId != null ? (aredlByGdLevelId.get(gdId) ?? null) : null };
      });
      const oldPositionByDemonId = new Map(entries.map((entry) => [entry.demon_id, entry.position]));
      const ordered = [...updatedRanks].sort((a, b) => {
        const rankA = a.aredl_rank ?? Number.POSITIVE_INFINITY;
        const rankB = b.aredl_rank ?? Number.POSITIVE_INFINITY;
        if (rankA !== rankB) return rankA - rankB;
        return (a.position ?? Number.POSITIVE_INFINITY) - (b.position ?? Number.POSITIVE_INFINITY);
      });
      await saveOrder(entries, ordered);
      const changes = ordered.map((entry, index) => ({ entry, position: index + 1 }));
      await inGroups(changes, async ({ entry, position }) => {
        const oldPosition = oldPositionByDemonId.get(entry.demon_id);
        if (oldPosition !== undefined && Math.abs(position - oldPosition) > 1) {
          const direction = oldPosition > position ? 'level_raised' : 'level_lowered';
          await logActivity(direction, {
            level_id: entry.demon_id,
            level_name: nameByDemonId.get(entry.demon_id) || `Level ${entry.demon_id}`,
            message: `${nameByDemonId.get(entry.demon_id) || `Level ${entry.demon_id}`} has been ${direction === 'level_raised' ? 'raised' : 'lowered'} from #${oldPosition} to #${position}${ordered[position] ? `, above ${nameByDemonId.get(ordered[position].demon_id) || 'unknown'}` : ''}${ordered[position - 2] ? `${ordered[position] ? ' and' : ','} below ${nameByDemonId.get(ordered[position - 2].demon_id) || 'unknown'}` : ''}`,
            position,
            old_position: oldPosition,
            aredl_rank: entry.aredl_rank,
            author: auth.player.username,
          });
        }
      });
      revalidatePath('/', 'layout');
      return NextResponse.json({ success: true, auditLogged: await logAdminAction(auth.player, 'AREDL sync run', String(gdLevelId || demonId)) });
    }

    return NextResponse.json({ error: 'Invalid action.' }, { status: 400 });
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Internal Server Error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
