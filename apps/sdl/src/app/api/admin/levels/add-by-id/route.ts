import { getSyrianEntries, placeLevel } from '@/lib/admin-levels';
import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { requirePermission } from '@/lib/admin-auth';
import { logAdminAction } from '@/lib/admin-audit';
import { extractTagNames, getAredlCreators, getAredlLevel, getAredlLevels, getGdbrowserLevel, upsertDemon } from '@/lib/aredl';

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
    const position = await placeLevel(entries, demon, numericId, aredlRank, auth.player.username);
    revalidatePath('/', 'layout');
    return NextResponse.json({ success: true, demon, position, auditLogged: await logAdminAction(auth.player, 'Level added', String(numericId)) });
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Internal Server Error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
