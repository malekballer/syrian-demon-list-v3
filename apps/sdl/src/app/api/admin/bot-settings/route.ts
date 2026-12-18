import { getSupabaseAdmin } from '@arab-gd/shared';
import { requirePermission } from '@/lib/admin-auth';
import { logAdminAction } from '@/lib/admin-audit';
import { TEST_CHANNELS, BOT_FIELDS, emptyBotConfig } from '@/lib/bot-config-fields';
import { testState, loadBotConfig } from '@/lib/bot-config';

async function authorize() {
  const auth = await requirePermission('manage_bot_settings');
  if ('response' in auth) return auth;
  if (auth.player.staff_roles.includes('owner')) return auth;
  const admin = getSupabaseAdmin();
  const [{ data: membership, error: membershipError }, { data: list, error: listError }] = await Promise.all([
    admin.from('player_lists').select('staff_roles, custom_permissions').eq('list_id', 'syrian').eq('player_id', auth.player.id).maybeSingle(),
    admin.from('lists').select('role_permissions').eq('id', 'syrian').single(),
  ]);
  if (membershipError || listError) return { response: Response.json({ error: 'Unable to verify permissions.' }, { status: 500 }) };
  const matrix = list.role_permissions as Record<string, unknown>;
  const custom = membership?.custom_permissions;
  const allowed = Array.isArray(custom) ? custom.includes('manage_bot_settings') : (membership?.staff_roles || []).some((role: string) => Array.isArray(matrix?.[role]) && (matrix[role] as string[]).includes('manage_bot_settings'));
  return allowed ? auth : { response: Response.json({ error: 'Owner or bot settings permission required.' }, { status: 403 }) };
}

export async function GET() {
  const auth = await authorize();
  if ('response' in auth) return auth.response;
  const { data, error } = await getSupabaseAdmin().from('guild_configs').select('guild_id').eq('list_id', 'syrian').limit(2);
  if (error) return Response.json({ error: 'Could not load bot settings.' }, { status: 500 });
  if (data.length > 1) return Response.json({ error: 'More than one server is linked; select one in the database first.' }, { status: 409 });
  const guildId = data[0]?.guild_id || process.env.GD_SYRIA_GUILD_ID || '1505524489897902120';
  try {
    const defaults = { ...emptyBotConfig(), queue: '1582465474598412389', slayerRole: '1582464672957731078', championRole: '1582464675000623124', xUrl: 'https://x.com/SyrianDemonList' };
    const settings = (guildId ? await loadBotConfig(guildId) : null) || defaults;
    return Response.json({ guildId, settings: { ...settings, xUrl: settings.xUrl || defaults.xUrl } });
  }
  catch { return Response.json({ error: 'Could not load bot settings.' }, { status: 500 }); }
}

export async function POST(request: Request) {
  const auth = await authorize();
  if ('response' in auth) return auth.response;
  try {
    const body = await request.json();
    const guildId = String(body.guildId || '').trim();
    if (!/^\d{16,22}$/.test(guildId)) return Response.json({ error: 'Enter a valid Discord server ID.' }, { status: 400 });
    const settings = emptyBotConfig();
    for (const field of BOT_FIELDS) {
      const value = body.settings?.[field];
      if (typeof value !== 'string' || value.length > 300) return Response.json({ error: `Invalid ${field}.` }, { status: 400 });
      settings[field] = value.trim();
      if (field !== 'xUrl' && settings[field] && !/^\d{16,22}$/.test(settings[field])) return Response.json({ error: `Invalid Discord ID for ${field}.` }, { status: 400 });
    }
    if (settings.xUrl && !/^https:\/\/(?:www\.)?(?:x\.com|twitter\.com)\/[A-Za-z0-9_]{1,15}\/?$/i.test(settings.xUrl)) return Response.json({ error: 'Enter a valid X profile URL.' }, { status: 400 });
    const roleIds = [settings.slayerRole, settings.championRole, settings.ownerRole, settings.adminRole, settings.helperRole, settings.trialRole, settings.devRole].filter(Boolean);
    if (new Set(roleIds).size !== roleIds.length) return Response.json({ error: 'Each role mapping must use a different Discord role.' }, { status: 400 });
    const admin = getSupabaseAdmin();
    const { data: current, error: readError } = await admin.from('guild_configs').select('guild_id, list_id, roles').eq('guild_id', guildId).maybeSingle();
    if (readError) throw readError;
    if (current && current.list_id !== 'syrian') return Response.json({ error: 'This server belongs to another list.' }, { status: 409 });
    const roles = current?.roles && typeof current.roles === 'object' && !Array.isArray(current.roles) ? current.roles : {};
    const { error } = await admin.from('guild_configs').upsert({ guild_id: guildId, list_id: 'syrian', roles: { ...roles, sdl_bot: settings } }, { onConflict: 'guild_id' });
    if (error) throw error;
    const auditLogged = await logAdminAction(auth.player, 'Bot settings edited', guildId);
    return Response.json({ success: true, auditLogged });
  } catch (error) {
    console.error('Bot settings save failed', error);
    return Response.json({ error: 'Could not save bot settings.' }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const auth = await authorize();
  if ('response' in auth) return auth.response;
  const { guildId, poll } = await request.json();
  if (typeof guildId !== 'string' || !/^\d{16,22}$/.test(guildId)) return Response.json({ error: 'Invalid server.' }, { status: 400 });
  const state = await testState(guildId);
  if (poll) return Response.json(state.test ?? null);
  if (!TEST_CHANNELS.some(key => state.settings?.[key])) return Response.json({ error: 'Save at least one channel first.' }, { status: 400 });
  const test = { started: Date.now(), done: false, status: 'Queued' };
  if ((state.test && test.started - state.test.started < 90000) || !await state.update(test)) {
    return Response.json({ error: 'Wait 90 seconds between tests, then try again.' }, { status: 409 });
  }
  await logAdminAction(auth.player, 'Bot channel test requested', guildId);
  return Response.json(test);
}
