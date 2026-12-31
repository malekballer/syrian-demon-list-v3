import { victorOrder } from '../../sdl/src/lib/victor-order';
import { saveMedia, withDates } from '../../sdl/src/lib/media-data';
import { translateLevels } from './translate-levels';
import { getAllSyrianPlayers, getApprovedRecords, getBannedUsernames, getRankedList, getSupabaseAdmin, type Player } from '@arab-gd/shared';
import { type Guild, type GuildMember } from 'discord.js';
import { getAredlLevels } from '../../sdl/src/lib/aredl';
import { refreshMetadata } from './aredl-sync';
import { inGroups } from '../../sdl/src/lib/admin-levels';
import { findPlayer } from '../../sdl/src/lib/auth-player';
import { firstGovernorate, updatePlayer, updateRank } from '../../../scripts/sync-updates.mjs';
import { governorates } from './governorates';
import { loadBotConfig } from '../../sdl/src/lib/bot-config';
import type { BotConfig } from '../../sdl/src/lib/bot-config-fields';

export const milestones = [
  { count: 1, name: 'Extreme Demon Slayer', id: process.env.SDL_SLAYER_ROLE_ID ?? '1582464672957731078' },
  { count: 15, name: 'Extreme Demon Champion', id: process.env.SDL_CHAMPION_ROLE_ID ?? '1582464675000623124' },
];

export async function linked(id: string): Promise<Player | null> {
  if (!/^\d{16,22}$/.test(id)) return null;
  const { data, error } = await findPlayer(['discord_id.eq.' + id]);
  if (error) throw error;
  return data;
}

export async function snapshot() {
  const [levels, records, banned] = await Promise.all([
    getRankedList('syrian'), getApprovedRecords('syrian').then(withDates), getBannedUsernames(),
  ]);
  const approved = records.filter(r => r.progress === 100 && r.players?.username && !banned.has(r.players.username.trim().toLowerCase()));
  const victor = (r: typeof approved[number]) => ({
    id: r.id, uploadedAt: r.sort_date || r.video_uploaded_at, createdAt: r.created_at,
  });
  approved.sort((a,b) => victorOrder(victor(a), victor(b)));
  const active = new Set(approved.map(r => r.demon_id));
  const ranked = levels.filter(l => active.has(l.id)).map((level, index) => ({ ...level, rank: index + 1 }));
  return { levels, ranked, approved, banned };
}

type Snapshot = Awaited<ReturnType<typeof snapshot>>;
export function wins(data: Snapshot, playerId: string) {
  const completed = new Set(data.approved.filter(r => r.player_id === playerId && r.progress === 100).map(r => r.demon_id));
  return data.ranked.filter(l => completed.has(l.id));
}

export async function syncRanks(check = false) {
  const [levels, remote] = await Promise.all([getRankedList('syrian'), getAredlLevels()]);
  const positions = new Map(remote.filter(l => Number.isSafeInteger(l.position) && l.position > 0)
    .map(l => [l.level_id, l.position]));
  const matches = levels.flatMap(level => {
    const rank = level.gd_level_id && positions.get(level.gd_level_id);
    return rank ? [{ level, rank }] : [];
  });
  if (!matches.length) throw new Error('No matching AREDL IDs');
  const changes = matches.filter(({ level, rank }) => level.aredl_rank !== rank);
  console.log('AREDL matches', matches.length, 'rank changes', changes.length);
  if (!check) await inGroups(changes, async ({ level, rank }) => {
    const { error } = await updateRank(getSupabaseAdmin(), { list_id: 'syrian', demon_id: level.id }, rank);
    if (error) throw error;
  });
  if(!check){
    await refreshMetadata(levels,remote);
    await translateLevels(remote.map(l=>l.name));
  }
}

export async function syncMember(member: GuildMember, player: Player, data: Snapshot, check = false, savedConfig?: BotConfig | null, savedRoles?: string[]) {
  const roles = member.roles.cache;
  const region = firstGovernorate(player.governorate, roles.map(role => governorates[role.name.trim().toLowerCase()]));
  const patch: Partial<Pick<Player, 'avatar_url' | 'governorate' | 'country_code'>> = {};
  const avatar = member.user.displayAvatarURL({ size: 256, extension: 'png' });
  if (avatar !== player.avatar_url) patch.avatar_url = avatar;
  if (!player.country_code) patch.country_code = 'SY';
  if (region && region !== player.governorate) patch.governorate = region;
  if (!check && Object.keys(patch).length) {
    const { error } = await updatePlayer(getSupabaseAdmin(), player, patch);
    if (error) throw error;
  }
  const count = wins(data, player.id).length;
  const config = savedConfig === undefined ? await loadBotConfig(member.guild.id) : savedConfig;
  const configuredMilestones = config ? [
    { count: 1, name: 'Extreme Demon Slayer', id: config.slayerRole },
    { count: 15, name: 'Extreme Demon Champion', id: config.championRole },
  ].filter(item => item.id) : milestones;
  for (const milestone of configuredMilestones) {
    const role = member.guild.roles.cache.get(milestone.id);
    if (!role?.editable || role.permissions.bitfield !== 0n) throw new Error('Check permissions for ' + milestone.name);
    if (check || (count >= milestone.count) === roles.has(role.id)) continue;
    if (count >= milestone.count) await member.roles.add(role, 'Approved SDL completions');
    else await member.roles.remove(role, 'SDL milestone no longer met');
  }
  if (config) {
    let staffRoles = savedRoles;
    if (!staffRoles) {
      const { data: membership, error } = await getSupabaseAdmin().from('player_lists').select('staff_roles').eq('list_id', 'syrian').eq('player_id', player.id).maybeSingle();
      if (error) throw error;
      staffRoles = membership?.staff_roles || [];
    }
    const mappings = [['owner', config.ownerRole], ['admin', config.adminRole], ['helper', config.helperRole], ['trial', config.trialRole], ['dev', config.devRole]];
    for (const [staffRole, roleId] of mappings) {
      if (!roleId) continue;
      const role = member.guild.roles.cache.get(roleId);
      if (!role?.editable || role.permissions.bitfield !== 0n) throw new Error('Check permissions for mapped staff role ' + staffRole);
      const shouldHave = (staffRoles || []).includes(staffRole);
      if (check || shouldHave === roles.has(roleId)) continue;
      if (shouldHave) await member.roles.add(role, 'SDL staff role sync');
      else await member.roles.remove(role, 'SDL staff role sync');
    }
  }
  return count;
}

export async function syncGuild(guild: Guild, check = false) {
  const [players, data, , config, memberships] = await Promise.all([
    getAllSyrianPlayers(), snapshot(), guild.roles.fetch(), loadBotConfig(guild.id),
    getSupabaseAdmin().from('player_lists').select('player_id, staff_roles').eq('list_id', 'syrian'),
  ]);
  if (memberships.error) throw memberships.error;
  const staff = new Map((memberships.data || []).map(row => [row.player_id, row.staff_roles as string[]]));
  if (!data.ranked.length) throw new Error('Empty SDL ranking');
  const linkedPlayers = players.filter(player => /^\d{16,22}$/.test(player.discord_id ?? ''));
  const roster:Record<string,boolean>={};
  let members = 0;
  let failures = 0;
  for (const player of linkedPlayers) {
    try {
      const member = await guild.members.fetch({ user: player.discord_id!, force: true });
      await syncMember(member, player, data, check, config, staff.get(player.id) || []);
      roster[player.id]=true;
      members++;
    } catch (error) {
      if ((error as {code?:number}).code !== 10007) failures++;
      else roster[player.id]=false;
    }
  }
  console.log('SDL linked players', linkedPlayers.length, 'guild members', members, 'failures', failures);
  if (failures) throw new Error('Member sync incomplete');
  if(!check)await saveMedia('sdl_members','syrian:membership',JSON.stringify(roster));
}

// Save only changed public rankings, independent of the editable changelog.
export async function saveRanking() {
  const { approved, levels } = await snapshot();
  const publicIds = new Set(approved.filter(r => r.is_private !== true).map(r => r.demon_id));
  const active = levels.filter(level => publicIds.has(level.id));
  if (!active.length || active.some(l => !l.gd_level_id)) return;
  const order = active.map(l => l.gd_level_id!);
  const admin = getSupabaseAdmin();
  const { data, error } = await admin.from('gd_activity').select('id,payload')
    .eq('list_id','syrian').eq('kind','rank_snapshot').order('created_at',{ascending:false}).limit(1).maybeSingle();
  if (error) throw error;
  if (data?.payload?.order?.join() === order.join()) return;
  const names = Object.fromEntries(active.map(l => [l.gd_level_id,l.name]));
  const result = await admin.from('gd_activity').insert({ list_id:'syrian', kind:'rank_snapshot',
    dedupe_key: 'rank_snapshot:' + (data?.id || 'initial'), payload:{ order, names } });
  if (result.error && result.error.code !== '23505') throw result.error;
}
