import { getSupabaseAdmin } from '@arab-gd/shared';
import { logAdminAction } from './admin-audit';
import { getSyrianEntries, insertEntry } from './admin-levels';
import { getAredlCreators, getAredlLevel, getAredlLevels, getGdbrowserLevel, upsertDemon } from './aredl';

type HistoryEvent = {
  status: 'pending' | 'approved' | 'rejected';
  note: string;
  author: 'user' | 'reviewer';
  reviewerName?: string;
  date: string;
};

function getHistory(value: unknown): HistoryEvent[] {
  return Array.isArray(value) ? (value as HistoryEvent[]) : [];
}

type Submission = {
  demonId?: number | string | null;
  progress: number;
  videoUrl: string;
  platform?: string;
  modCategory?: string;
  rawFootage?: string;
  notes?: string;
  submissionId?: string;
  unlistedLevelName?: string;
  unlistedGdId?: number;
};

export async function submitRecord(player: { id: string }, body: Submission) {
  const {
    demonId,
    progress,
    videoUrl,
    platform,
    modCategory,
    rawFootage,
    notes,
    submissionId,
    unlistedLevelName,
    unlistedGdId,
  } = body;

  const trimmedUnlistedName = typeof unlistedLevelName === 'string' ? unlistedLevelName.trim() : '';
  const numericUnlistedGdId = Number(unlistedGdId) || null;
  const isUnlisted = !demonId && Boolean(trimmedUnlistedName);

  if ((!demonId && !isUnlisted) || progress === undefined || !videoUrl) {
    return Response.json({ error: 'Missing required fields' }, { status: 400 });
  }

  const admin = getSupabaseAdmin();
  const now = new Date().toISOString();
  const recordValues = {
    video_url: videoUrl,
    raw_footage: rawFootage || null,
    mod_category: modCategory || null,
    platform: platform ? String(platform).toLowerCase() : 'pc',
    notes: notes || null,
  };

  if (submissionId) {
    const { data: existing, error: existingError } = await admin
      .from('gd_records')
      .select('id, history')
      .eq('id', submissionId)
      .eq('player_id', player.id)
      .eq('list_id', 'syrian')
      .maybeSingle();
    if (existingError) throw existingError;
    if (!existing) {
      return Response.json({ error: 'Submission not found.' }, { status: 404 });
    }

    const history = [
      ...getHistory(existing.history),
      {
        status: 'pending' as const,
        note: notes || 'Updated submission',
        author: 'user' as const,
        date: now,
      },
    ];

    const { data: updated, error: updateError } = await admin
      .from('gd_records')
      .update({
        ...recordValues,
        status: 'pending',
        reject_reason: null,
        reviewed_by: null,
        reviewed_at: null,
        history,
        created_at: now,
      })
      .eq('id', submissionId)
      .eq('player_id', player.id)
      .eq('list_id', 'syrian')
      .select()
      .single();
    if (updateError) throw updateError;

    return Response.json({ success: true, record: updated });
  }

  const demonIdNumber = isUnlisted ? null : Number(demonId);
  const progressNumber = Number(progress);
  if ((!isUnlisted && !Number.isFinite(demonIdNumber)) || !Number.isFinite(progressNumber)) {
    return Response.json({ error: 'Invalid demon or progress.' }, { status: 400 });
  }

  let duplicate: { id: string; status: string | null } | null = null;
  if (demonIdNumber !== null) {
    const { data, error: duplicateError } = await admin
      .from('gd_records')
      .select('id, status')
      .eq('player_id', player.id)
      .eq('demon_id', demonIdNumber)
      .eq('list_id', 'syrian')
      .eq('progress', progressNumber)
      .maybeSingle();
    if (duplicateError) throw duplicateError;
    duplicate = data;
  }

  if (duplicate?.status === 'approved') {
    return Response.json({ error: 'You already have an approved record at this percentage for this level.' }, { status: 400 });
  }
  if (duplicate && (duplicate.status === 'pending' || duplicate.status === null)) {
    return Response.json({ error: 'You already have a pending submission for this level waiting in the review queue.' }, { status: 400 });
  }

  const history: HistoryEvent[] = [{
    status: 'pending',
    note: notes || 'Initial submission',
    author: 'user',
    date: now,
  }];

  if (duplicate?.status === 'rejected') {
    const { data: updated, error: updateError } = await admin
      .from('gd_records')
      .update({
        ...recordValues,
        status: 'pending',
        reject_reason: null,
        reviewed_by: null,
        reviewed_at: null,
        history,
        created_at: now,
      })
      .eq('id', duplicate.id)
      .eq('player_id', player.id)
      .eq('list_id', 'syrian')
      .select()
      .single();
    if (updateError) throw updateError;
    return Response.json({ success: true, record: updated });
  }

  const { data: inserted, error: insertError } = await admin.from('gd_records').insert([
    {
      list_id: 'syrian',
      player_id: player.id,
      demon_id: demonIdNumber,
      unlisted_level_name: isUnlisted ? trimmedUnlistedName : null,
      unlisted_gd_id: isUnlisted ? numericUnlistedGdId : null,
      progress: progressNumber,
      ...recordValues,
      status: 'pending',
      submitted_by: player.id,
      history,
    },
  ]).select().single();

  if (insertError) {
    return Response.json({ error: insertError.message }, { status: 500 });
  }

  return Response.json({ success: true, record: inserted });
}

async function addLevelById(gdLevelId: number) {
  const levels = await getAredlLevels();
  let summary = levels.find((level) => level.level_id === gdLevelId);
  let creators = [];
  if (summary) {
    const [detailed, creatorRows] = await Promise.all([
      getAredlLevel(summary.id).catch(() => summary),
      getAredlCreators(summary.id).catch(() => []),
    ]);
    creators = creatorRows;
    summary = { ...summary, ...detailed };
  } else {
    const fallback = await getGdbrowserLevel(gdLevelId);
    if (!fallback) throw new Error('Level was not found in AREDL or GDBrowser.');
    const fallbackCreators = Array.isArray(fallback.creators)
      ? fallback.creators.filter((value): value is string => typeof value === 'string')
      : [];
    creators = fallbackCreators.map((name) => ({ id: name, global_name: name }));
    summary = {
      id: `gdbrowser-${gdLevelId}`,
      name: String(fallback.name || `Level ${gdLevelId}`),
      position: 0,
      level_id: gdLevelId,
      tags: Array.isArray(fallback.tags) ? fallback.tags.filter((value): value is string => typeof value === 'string') : [],
      two_player: Boolean(fallback.two_player),
      publisher: typeof fallback.publisher === 'string' ? { global_name: fallback.publisher } : undefined,
    };
  }

  const [demon, entries] = await Promise.all([upsertDemon(summary, creators), getSyrianEntries()]);
  if (entries.some(entry => entry.demon_id === demon.id)) {
    return demon;
  }
  const aredlRank = summary.position || null;
  await insertEntry(entries, demon.id, aredlRank);
  return demon;
}

export async function reviewRecord(
  resolved: { id: string; username: string },
  body: { id: string; status: 'approved' | 'rejected'; reject_reason?: string; review_note?: string; gdLevelId?: number },
) {
  const admin = getSupabaseAdmin();
  const { id, status, reject_reason, review_note, gdLevelId } = body;
  if (review_note !== undefined && (typeof review_note !== 'string' || review_note.length > 500)) return Response.json({ error: 'Review note must be at most 500 characters.' }, { status: 400 });

  if (!id || !['approved', 'rejected'].includes(status)) {
    return Response.json({ error: 'Invalid parameters' }, { status: 400 });
  }

  const now = new Date().toISOString();
  const { data: currentRecord, error: currentRecordError } = await admin
    .from('gd_records')
    .select('history, demon_id, unlisted_level_name')
    .eq('id', id)
    .or('status.eq.pending,status.is.null')
    .eq('list_id', 'syrian')
    .maybeSingle();
  if (currentRecordError) throw currentRecordError;
  if (!currentRecord) {
    return Response.json({ error: 'Submission not found.' }, { status: 404 });
  }

  const history = Array.isArray(currentRecord.history) ? currentRecord.history : [];
  let demonId: number | null = currentRecord.demon_id;
  if (status === 'approved' && (currentRecord.demon_id === null || currentRecord.unlisted_level_name)) {
    const numericGdLevelId = Number(gdLevelId);
    if (!Number.isInteger(numericGdLevelId) || numericGdLevelId <= 0) {
      return Response.json({ error: 'A valid GD Level ID is required for unlisted levels.' }, { status: 400 });
    }
    const demon = await addLevelById(numericGdLevelId);
    demonId = demon.id;
  }
  const updatePayload = {
    status,
    demon_id: demonId,
    reviewed_by: resolved.id,
    reviewed_at: now,
    reject_reason: status === 'rejected' ? (reject_reason ?? null) : null,
    history: [
      ...history,
      {
        status,
        note: (status === 'approved' ? review_note : reject_reason) || (status === 'approved' ? 'GG!' : 'No reason provided'),
        author: 'reviewer',
        reviewerName: resolved.username,
        date: now,
      },
    ],
  };

  const { data: updatedRecord, error: updateError } = await admin
    .from('gd_records')
    .update(updatePayload)
    .eq('list_id', 'syrian')
    .eq('id', id)
    .or('status.eq.pending,status.is.null')
    .select('*')
    .single();

  if (updateError) {
    return Response.json({ error: updateError.message }, { status: 500 });
  }


  const auditLogged = await logAdminAction(resolved, `Submission ${status}`, id);
  return Response.json({ success: true, record: updatedRecord, auditLogged });
}

export async function pendingRecords() {
  const admin = getSupabaseAdmin();
  const { data: rawSubs, error } = await admin
    .from('gd_records')
    .select('*, players:players!player_id(*), demons(id, gd_level_id, name)')
    .eq('list_id', 'syrian')
    .or('status.eq.pending,status.is.null')
    .order('created_at', { ascending: true });

  if (error) throw error;
  return rawSubs || [];
}

export async function personalRecords(player: { id: string }) {
  const admin = getSupabaseAdmin();
  return admin
    .from('gd_records')
    .select('*, demons(name, gd_level_id, thumbnail_url)')
    .eq('list_id', 'syrian')
    .eq('player_id', player.id)
    .order('created_at', { ascending: false });
}
