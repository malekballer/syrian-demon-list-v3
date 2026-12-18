import { getAllSyrianPlayers, getApprovedRecords, getBannedUsernames, getRankedList, getSupabaseAdmin, type Player } from '@arab-gd/shared';
import { type Guild, type GuildMember } from 'discord.js';
import { getAredlLevels } from '../../sdl/src/lib/aredl';
import { inGroups } from '../../sdl/src/lib/admin-levels';
import { findPlayer } from '../../sdl/src/lib/auth-player';
import { updatePlayer, updateRank } from '../../../scripts/sync-updates.mjs';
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
    getRankedList('syrian'), getApprovedRecords('syrian'), getBannedUsernames(),
  ]);
  const approved = records.filter(r => r.players?.username && !banned.has(r.players.username.trim().toLowerCase()));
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
}

export async function syncMember(member: GuildMember, player: Player, data: Snapshot, check = false, savedConfig?: BotConfig | null, savedRoles?: string[]) {
  const roles = member.roles.cache;
  const regions = new Set(roles.map(role => governorates[role.name.trim().toLowerCase()]).filter(Boolean));
  const patch: Partial<Pick<Player, 'avatar_url' | 'governorate'>> = {};
  const avatar = member.user.displayAvatarURL({ size: 256, extension: 'png' });
  if (avatar !== player.avatar_url) patch.avatar_url = avatar;
  const [region] = regions;
  if (regions.size === 1 && region !== player.governorate) patch.governorate = region;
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
  let members = 0;
  let failures = 0;
  for (const player of linkedPlayers) {
    try {
      const member = await guild.members.fetch({ user: player.discord_id!, force: true });
      await syncMember(member, player, data, check, config, staff.get(player.id) || []);
      members++;
    } catch (error) {
      if ((error as {code?:number}).code !== 10007) failures++;
    }
  }
  console.log('SDL linked players', linkedPlayers.length, 'guild members', members, 'failures', failures);
  if (failures) throw new Error('Member sync incomplete');
}
