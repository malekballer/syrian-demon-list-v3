import { hasPermission } from './permissions';
import { getSupabaseAdmin } from '@arab-gd/shared';
import { logAdminAction } from './admin-audit';
import { getSyrianEntries, placeLevel } from './admin-levels';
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
  progress?: number;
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
    progress = 100,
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

  if ((!demonId && !isUnlisted) || !videoUrl) {
    return Response.json({ error: 'Missing required fields' }, { status: 400 });
  }

  if (Number(progress) !== 100)
    return Response.json({error:'Only completed levels can be submitted.'},{status:400});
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
      .select('id, history, status')
      .eq('id', submissionId)
      .eq('progress',100)
      .neq('status', 'merged')
      .eq('player_id', player.id)
      .eq('list_id', 'syrian')
      .maybeSingle();
    if (existingError) throw existingError;
    if (!existing || existing.status === 'merged') {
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
      .eq('progress',100)
      .neq('status', 'merged')
      .eq('player_id', player.id)
      .eq('list_id', 'syrian')
      .select()
      .single();
    if (updateError) throw updateError;

    return Response.json({ success: true, record: updated });
  }

  const demonIdNumber = isUnlisted ? null : Number(demonId);
  const progressNumber = 100;
  if (!isUnlisted && !Number.isFinite(demonIdNumber)) {
    return Response.json({ error: 'Invalid level.' }, { status: 400 });
  }

  let duplicate: { history: unknown; id: string; status: string | null } | null = null;
  if (demonIdNumber !== null) {
    const { data, error: duplicateError } = await admin
      .from('gd_records')
      .select('id, status, history')
      .eq('player_id', player.id)
      .eq('demon_id', demonIdNumber)
      .eq('list_id', 'syrian')
      .eq('progress', progressNumber)
      .maybeSingle();
    if (duplicateError) throw duplicateError;
    duplicate = data;
  }

  if (duplicate?.status === 'approved') {
    return Response.json({ error: 'You already have an approved record for this level.' }, { status: 400 });
  }
  if (duplicate && (duplicate.status === 'pending' || duplicate.status === null)) {
    return Response.json({ error: 'You already have a pending submission for this level waiting in the review queue.' }, { status: 400 });
  }

  const history: HistoryEvent[] = [...getHistory(duplicate?.history), {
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
      .eq('status', 'rejected')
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

async function addLevelById(gdLevelId: number, author: string) {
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
  await placeLevel(entries, demon, gdLevelId, aredlRank, author);
  return demon;
}

// Keep feedback private. The saved review remains available through /status if DMs are closed.
async function notifyReviewerDecision(discordId: string | undefined, content: string) {
  const token = process.env.DISCORD_BOT_TOKEN?.replace(/^Bot\s+/i, '');
  if (!token || !discordId || !/^\d{16,22}$/.test(discordId)) return false;
  const nonce = crypto.randomUUID().replaceAll('-', '').slice(0, 24);
  async function post(path: string, body: object) {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const response = await fetch('https://discord.com/api/v10/' + path, {
          method: 'POST', headers: { Authorization: 'Bot ' + token, 'Content-Type': 'application/json' },
          body: JSON.stringify(body), signal: AbortSignal.timeout(4000),
        });
        if (response.ok) return await response.json();
        if (response.status !== 429 && response.status < 500) return null;
        if (attempt === 2) break;
        const delay = response.status === 429 ? Number((await response.json()).retry_after) * 1000 : 500;
        if (!Number.isFinite(delay) || delay > 5000) return null;
        await new Promise(resolve => setTimeout(resolve, delay + 100));
      } catch {
        if (attempt < 2) await new Promise(resolve => setTimeout(resolve, 500));
      }
    }
    return null;
  }
  const channel = await post('users/@me/channels', { recipient_id: discordId });
  if (!channel?.id) return false;
  const message = await post(`channels/${channel.id}/messages`, {
    content, allowed_mentions: { parse: [] }, nonce, enforce_nonce: true,
  });
  return Boolean(message?.id);
}

export async function reviewRecord(
  resolved: { id: string; username: string; permissions: string[] },
  body: { id: string; status: 'approved' | 'rejected'; reject_reason?: string; review_note?: string; gdLevelId?: number; expectedCreated?: string | null },
) {
  const admin = getSupabaseAdmin();
  const { id, status, reject_reason, review_note, gdLevelId } = body;
  if (!hasPermission(resolved.permissions, 'review_queue')) return Response.json({ error: 'Review permission required.' }, { status: 403 });
  if (reject_reason !== undefined && (typeof reject_reason !== 'string' || reject_reason.length > 500)) return Response.json({ error: 'Rejection reason must be at most 500 characters.' }, { status: 400 });
  if (review_note !== undefined && (typeof review_note !== 'string' || review_note.length > 500)) return Response.json({ error: 'Review note must be at most 500 characters.' }, { status: 400 });

  if (!id || !['approved', 'rejected'].includes(status)) {
    return Response.json({ error: 'Invalid parameters' }, { status: 400 });
  }

  const now = new Date().toISOString();
  const { data: currentRecord, error: currentRecordError } = await admin
    .from('gd_records')
    .select('*, players:players!player_id(*), demons(id, gd_level_id, name)')
    .eq('id', id)
    .or('status.eq.pending,status.is.null')
    .eq('list_id', 'syrian')
    .maybeSingle();
  if (currentRecordError) throw currentRecordError;
  if (!currentRecord) {
    return Response.json({ error: 'Submission not found.' }, { status: 404 });
  }

  if (status === 'approved' && currentRecord.progress !== 100)
    return Response.json({error:'Only completed levels can be approved.'},{status:400});
  if (body.expectedCreated !== undefined && currentRecord.created_at !== body.expectedCreated)
    return Response.json({error:'The submitter updated this record. Refresh and review again.'}, {status:409});
  if (currentRecord.player_id === resolved.id || currentRecord.submitted_by === resolved.id) {
    return Response.json({ error: 'Another reviewer must handle your submission.' }, { status: 403 });
  }
  if (currentRecord.reviewed_by && currentRecord.reviewed_by !== resolved.id) {
    return Response.json({ error: 'Claimed by another reviewer.' }, { status: 409 });
  }
  const history = Array.isArray(currentRecord.history) ? currentRecord.history : [];
  let demonId: number | null = currentRecord.demon_id;
  if (status === 'approved' && (currentRecord.demon_id === null || currentRecord.unlisted_level_name)) {
    if (!hasPermission(resolved.permissions, 'add_level')) {
      return Response.json({ error: 'Adding an unlisted level requires add_level permission.' }, { status: 403 });
    }
    const numericGdLevelId = Number(gdLevelId);
    if (!Number.isSafeInteger(numericGdLevelId) || numericGdLevelId <= 0 || (currentRecord.unlisted_gd_id && Number(currentRecord.unlisted_gd_id) !== numericGdLevelId)) {
      return Response.json({ error: 'A valid GD Level ID is required for unlisted levels.' }, { status: 400 });
    }
    // Reserve the submission before placement, which can change public rankings.
    if (!currentRecord.reviewed_by) {
      const reservation = await manageReview(resolved, {id,action:'claim',expectedCreated:currentRecord.created_at});
      if (!reservation.ok) return reservation;
      currentRecord.reviewed_by = resolved.id;
    }
    const demon = await addLevelById(numericGdLevelId, resolved.username);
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
        note: (status === 'approved' ? review_note : reject_reason)?.trim() || (status === 'approved' ? 'GG!' : 'No reason provided'),
        author: 'reviewer',
        publicNote: (status === 'approved' ? review_note : reject_reason)?.trim() || null,
        reviewerName: resolved.username,
        date: now,
      },
    ],
  };

  const write = admin.from('gd_records').update(updatePayload)
    .eq('list_id', 'syrian').eq('id', id).or('status.eq.pending,status.is.null');
  const owned = currentRecord.reviewed_by ? write.eq('reviewed_by', resolved.id) : write.is('reviewed_by', null);
  if (currentRecord.created_at) owned.eq('created_at', currentRecord.created_at);
  const { data: updatedRecord, error: updateError } = await owned.select('*').maybeSingle();
  if (updateError) throw updateError;
  if (!updatedRecord) return Response.json({ error: 'Submission changed. Refresh before reviewing.' }, { status: 409 });

  const auditLogged = await logAdminAction(resolved, `Submission ${status}`, id);
  const level = currentRecord.demons?.name || currentRecord.unlisted_level_name || 'your submission';
  const note = status === 'approved' ? review_note?.trim() : reject_reason?.trim();
  const delivered = await notifyReviewerDecision(currentRecord.players?.discord_id,
    `SDL • Your record on **${level}** was ${status}.` +
    (note ? `\n${status === 'approved' ? 'Note' : 'Reason'}: ${note}` : ''));
  return Response.json({ success: true, record: updatedRecord, auditLogged, delivered });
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
    .eq('progress',100)
    .eq('list_id', 'syrian')
    .eq('player_id', player.id)
    .neq('status', 'merged')
    .order('created_at', { ascending: false });
}

// Pending records use reviewed_by as the current assignee until a decision is made.
export async function manageReview(actor: { id: string; username: string; permissions: string[] },
  body: { id: string; action: string; note?: string; expectedCreated?: string | null }) {
  if (!hasPermission(actor.permissions, 'review_queue')) return Response.json({error:'Forbidden'}, {status:403});
  if (typeof body.id !== 'string' || !['claim','release','note'].includes(body.action))
    return Response.json({error:'Invalid review action'}, {status:400});
  const db = getSupabaseAdmin();
  const {data: row, error} = await db.from('gd_records').select('id,player_id,submitted_by,reviewed_by,status')
    .eq('list_id','syrian').eq('id',body.id).maybeSingle();
  if (error) throw error;
  if (!row || row.status && row.status !== 'pending') return Response.json({error:'No longer pending'}, {status:409});
  if ([row.player_id,row.submitted_by].includes(actor.id)) return Response.json({error:'Another reviewer must handle your submission.'}, {status:403});
  const manager = hasPermission(actor.permissions,'manage_staff');
  if (row.reviewed_by && row.reviewed_by !== actor.id && !(manager && body.action === 'release'))
    return Response.json({error:'Already claimed by another reviewer'}, {status:409});
  if (body.action === 'note') {
    if (typeof body.note !== 'string' || !body.note.trim() || body.note.length > 1000)
      return Response.json({error:'Write a staff note of up to 1000 characters.'}, {status:400});
    // Approved record history is public. Only restricted audit entries may hold staff notes.
    const result = await db.from('gd_activity').insert({list_id:'syrian',kind:'admin_audit',
      payload:{review_id:row.id, reviewer:actor.username, staff_note:body.note.trim()}});
    if (result.error) throw result.error;
  } else {
    const release = body.action === 'release';
    if (release !== !!row.reviewed_by) return Response.json({error:'Assignment changed. Refresh the queue.'}, {status:409});
    const update = db.from('gd_records').update({reviewed_by:release ? null : actor.id})
      .eq('id',row.id).eq('list_id','syrian').or('status.eq.pending,status.is.null');
    if (body.expectedCreated) update.eq('created_at',body.expectedCreated);
    const result = await (release ? update.eq('reviewed_by',row.reviewed_by) : update.is('reviewed_by',null)).select('id').maybeSingle();
    if (result.error) throw result.error;
    if (!result.data) return Response.json({error:'Assignment changed. Refresh the queue.'}, {status:409});
  }
  return Response.json({success:true});
}
