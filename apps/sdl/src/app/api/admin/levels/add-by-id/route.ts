import { getSyrianEntries, insertEntry } from '@/lib/admin-levels';
import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { getSupabaseAdmin } from '@arab-gd/shared';
import { requirePermission } from '@/lib/admin-auth';
import { logAdminAction } from '@/lib/admin-audit';
import { extractTagNames, getAredlCreators, getAredlLevel, getAredlLevels, getGdbrowserLevel, logActivity, upsertDemon } from '@/lib/aredl';

export async function POST(request: Request) {
  const auth = await requirePermission('add_level');
  if ('response' in auth) return auth.response;
  try {
    const { gdLevelId } = await request.json();
    const numericId = Number(gdLevelId);
    if (!Number.isInteger(numericId) || numericId <= 0) {
      return NextResponse.json({ error: 'A valid gdLevelId is required.' }, { status: 400 });
    }

    const levels = await getAredlLevels();
    let summary = levels.find((level) => level.level_id === numericId);
    let creators = [];
    if (summary) {
      const [detailed, creatorRows] = await Promise.all([
        getAredlLevel(summary.id).catch(() => summary),
        getAredlCreators(summary.id).catch(() => []),
      ]);
      creators = creatorRows;
      summary = { ...summary, ...detailed };
    } else {
      const fallback = await getGdbrowserLevel(numericId);
      if (!fallback) return NextResponse.json({ error: 'Level was not found in AREDL or GDBrowser.' }, { status: 404 });
      const fallbackCreators = Array.isArray(fallback.creators)
        ? fallback.creators.filter((value): value is string => typeof value === 'string')
        : [];
      creators = fallbackCreators.map((name) => ({ id: name, global_name: name }));
      summary = {
        id: `gdbrowser-${numericId}`,
        name: String(fallback.name || `Level ${numericId}`),
        position: 0,
        level_id: numericId,
        tags: extractTagNames(fallback.tags),
        two_player: Boolean(fallback.two_player),
        publisher: typeof fallback.publisher === 'string' ? { global_name: fallback.publisher } : undefined,
      };
    }

    const [demon, entries] = await Promise.all([upsertDemon(summary, creators), getSyrianEntries()]);
    if (entries.some(entry => entry.demon_id === demon.id)) {
      return NextResponse.json({ error: 'Level is already on the Syrian list.' }, { status: 409 });
    }
    const aredlRank = summary.position || null;
    const position = await insertEntry(entries, demon.id, aredlRank);
    const admin = getSupabaseAdmin();

    const orderedEntries = [...(entries || [])].sort((a, b) => (a.position || 0) - (b.position || 0));
    const neighborIds = [
      orderedEntries[position - 2]?.demon_id,
      orderedEntries[position - 1]?.demon_id,
    ].filter((id): id is number => id !== undefined);
    const { data: neighbors } = neighborIds.length
      ? await admin.from('demons').select('id, name').in('id', neighborIds)
      : { data: [] as Array<{ id: number; name: string }> };
    const above = neighbors?.find((neighbor) => neighbor.id === neighborIds[0])?.name || 'none';
    const below = neighbors?.find((neighbor) => neighbor.id === neighborIds[1])?.name || 'none';

    await logActivity('level_placed', {
      level_id: demon.id,
      gd_level_id: numericId,
      level_name: demon.name,
      message: `${demon.name} has been placed at #${position}, above ${above} and below ${below}`,
      position,
      aredl_rank: aredlRank,
      author: auth.player.username,
    }, `level_placed:${demon.id}:${position}`);
    revalidatePath('/', 'layout');
    return NextResponse.json({ success: true, demon, position, auditLogged: await logAdminAction(auth.player, 'Level added', String(numericId)) });
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Internal Server Error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
