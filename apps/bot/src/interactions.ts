import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, MessageFlags,
  ModalBuilder, TextInputBuilder, TextInputStyle, escapeMarkdown,
  type ButtonInteraction, type ChatInputCommandInteraction, type Interaction, type ModalSubmitInteraction,
} from 'discord.js';
import { getAllSyrianPlayers, getRankedList, type Player } from '@arab-gd/shared';
import { getPlayerPermissions, hasPermission } from '../../sdl/src/lib/permissions';
import { pendingRecords, personalRecords, reviewRecord, submitRecord } from '../../sdl/src/lib/records';
import { getAredlLevels } from '../../sdl/src/lib/aredl';
import { linked, snapshot, syncMember, wins } from './sync';
import { closeTicket, openTicket, tickets } from './requests';

const site = (process.env.NEXT_PUBLIC_SITE_URL || 'https://sdl.clowdertech.com').replace(/\/$/, '');
const clean = (value: string) => escapeMarkdown(value).slice(0, 250);
const embed = (title: string) => new EmbedBuilder().setColor(0xb9a779).setTitle(title.slice(0, 256));
const privateReply = { flags: MessageFlags.Ephemeral } as const;
const link = 'Sign in with Discord at ' + site + '/account to link your SDL profile.';
const busy = new Set<string>();
type Action = ChatInputCommandInteraction | ButtonInteraction | ModalSubmitInteraction;

function url(text: string | null) {
  if (!text || !URL.canParse(text)) return;
  const address = new URL(text);
  if (address.protocol === 'https:' && !address.username && !address.password) return address.href;
}

async function reviewer(i: Action) {
  const user = await linked(i.user.id);
  if (user && hasPermission((await getPlayerPermissions(user)).permissions, 'review_queue')) return user;
}

function button(id: string, label: string, style: ButtonStyle) {
  return new ButtonBuilder().setCustomId(id).setLabel(label).setStyle(style);
}

async function queue(i: ChatInputCommandInteraction | ButtonInteraction) {
  if (!await reviewer(i)) return i.editReply('SDL review permission required.');
  const [, type, id, stamp] = i.isButton() ? i.customId.split(':') : [];
  const index = i.isButton() ? 0 : (i.options.getInteger('number') ?? 1) - 1;
  const actions = new ActionRowBuilder<ButtonBuilder>();
  if (i.isButton() ? type === 'ticket' : i.options.getString('type') === 'Requests') {
    const open = tickets().filter(t => !t.resolution);
    const item = id ? open.find(ticket => ticket.id === id) : open[index];
    if (!item) return i.editReply('Open requests: ' + open.length);
    const card = embed(item.type + ' · ' + (open.indexOf(item) + 1) + '/' + open.length)
      .setDescription('From <@' + item.user + '>\n' + escapeMarkdown(item.details))
      .setURL(site + '/queue').setTimestamp(new Date(item.created))
      .setFooter({ text: 'Apply changes in SDL first. Resolving sends your response to /status.' });
    actions.addComponents(button('resolve:' + item.id, 'Resolve request', ButtonStyle.Primary));
    return i.editReply({ embeds: [card], components: [actions] });
  }
  const items = await pendingRecords();
  const item = id ? items.find(record => String(record.id) === id && Date.parse(record.created_at) === Number(stamp)) : items[index];
  if (!item) return i.editReply('Pending records: ' + items.length);
  const title = item.demons?.name || item.unlisted_level_name || 'Unlisted';
  const card = embed(title + ' · ' + item.progress + '% · ' + (items.indexOf(item) + 1) + '/' + items.length)
    .setDescription([clean(item.players?.username || 'Unknown'), item.platform, item.mod_category,
      'GD ID ' + (item.demons?.gd_level_id || item.unlisted_gd_id || 'unknown'),
      url(item.video_url), url(item.raw_footage), clean(item.notes || '')].filter(Boolean).join('\n'))
    .setURL(site + '/queue').setTimestamp(new Date(item.created_at));
  const key = item.id + ':' + Date.parse(item.created_at);
  if (item.demon_id && !item.unlisted_level_name) actions.addComponents(button('approve:' + key, 'Approve', ButtonStyle.Success));
  else actions.addComponents(button('place:' + key, 'Confirm GD ID and approve', ButtonStyle.Success));
  actions.addComponents(button('deny:' + key, 'Reject', ButtonStyle.Danger));
  return i.editReply({ embeds: [card], components: [actions] });
}

async function decision(i: ButtonInteraction | ModalSubmitInteraction) {
  const [action, id, stamp] = i.customId.split(':');
  if (i.isButton()) {
    const place = action === 'place';
    const input = new TextInputBuilder().setCustomId('reason').setLabel(place ? 'Verified Geometry Dash level ID' : action === 'approve' ? 'Approval note (optional)' : 'Response to requester')
      .setStyle(place ? TextInputStyle.Short : TextInputStyle.Paragraph).setRequired(action !== 'approve').setMaxLength(place ? 12 : 400);
    return i.showModal(new ModalBuilder().setCustomId(i.customId)
      .setTitle(place ? 'Add level and approve' : action === 'resolve' ? 'Resolve request' : action === 'approve' ? 'Approve record' : 'Reject record')
      .addComponents(new ActionRowBuilder<TextInputBuilder>().addComponents(input)));
  }
  await i.deferReply(privateReply);
  const staff = await reviewer(i);
  if (!staff) return i.editReply('SDL review permission required.');
  const reason = i.isModalSubmit() ? i.fields.getTextInputValue('reason').trim() : undefined;
  if (action === 'resolve' && reason) {
    return i.editReply(closeTicket(id, i.user.id, reason) ? 'Response saved to /status.' : 'Already resolved or your own request.');
  }
  if (action !== 'approve' && !(action === 'deny' && reason) && action !== 'place') return i.editReply('Invalid review.');
  const item = (await pendingRecords()).find(r => String(r.id) === id && Date.parse(r.created_at) === Number(stamp));
  if (!item) return i.editReply('This record changed or was already reviewed. Refresh /queue.');
  if (item.player_id === staff.id && action !== 'deny') return i.editReply('You cannot approve your own record. Another reviewer must approve it.');
  const status = action === 'deny' ? 'rejected' : 'approved';
  const gdLevelId = action === 'place' ? Number(reason) : undefined;
  if (action === 'place') {
    if (!gdLevelId || !Number.isSafeInteger(gdLevelId) || gdLevelId < 1 || item.demon_id) return i.editReply('Invalid level ID.');
    if (item.unlisted_gd_id && Number(item.unlisted_gd_id) !== gdLevelId) return i.editReply('ID differs from the submission. Check the website queue.');
  }
  const result = await reviewRecord(staff, { id, status, gdLevelId, reject_reason: status === 'rejected' ? reason : undefined, review_note: action === 'approve' ? reason : undefined });
  if (!result.ok) return i.editReply('Could not review. Refresh /queue.');
  if (i.isButton() || i.isFromMessage()) await i.webhook.editMessage(i.message.id, { components: [] }).catch(() => {});
  if (status === 'approved' && item.players?.discord_id) {
    const member = await i.guild!.members.fetch({ user: item.players.discord_id, force: true }).catch(() => null);
    if (member) await syncMember(member, item.players, await snapshot()).catch(() => console.warn('Retrying roles on next sync'));
  }
  return i.editReply('Record ' + status + '.');
}

async function submit(i: ChatInputCommandInteraction, player: Player) {
  const opts = i.options;
  const level = opts.getString('level', true).trim();
  const videoUrl = url(opts.getString('video'));
  const rawFootage = url(opts.getString('raw'));
  if (!videoUrl || (opts.getString('raw') && !rawFootage)) return i.editReply('Use HTTPS video and footage links.');
  const progress = opts.getInteger('progress') ?? 100;
  const data = await snapshot();
  if (data.banned.has(player.username.trim().toLowerCase())) return i.editReply('Submissions unavailable for this account.');
  const match = data.levels.find(l => String(l.gd_level_id ?? l.id) === level || l.name.toLowerCase() === level.toLowerCase());
  if (progress < (match?.percent_to_qualify ?? 100)) return i.editReply('Minimum progress is ' + (match?.percent_to_qualify ?? 100) + '%.');
  const unlisted = !match && /^\d+$/.test(level) ? (await getAredlLevels()).find(l => l.level_id === Number(level)) : undefined;
  if (!match && !unlisted) return i.editReply('Choose an SDL level or an AREDL ID. For other unlisted levels use ' + site + '/submit');
  if (unlisted) {
    const { data: previous, error } = await personalRecords(player);
    if (error) throw error;
    if (previous.some(r => Number(r.unlisted_gd_id) === unlisted.level_id && r.status !== 'rejected')) return i.editReply('Already submitted. Check /status.');
  }
  const response = await submitRecord(player, {
    demonId: match?.id, progress, videoUrl, rawFootage,
    unlistedLevelName: unlisted?.name, unlistedGdId: unlisted?.level_id,
    platform: opts.getString('platform', true), modCategory: opts.getString('mod', true),
    notes: opts.getString('notes') ?? undefined,
  });
  if (response.status === 400) return i.editReply((await response.json()).error);
  return i.editReply(response.ok ? 'Submitted for review. Track it with /status.' : 'Submission failed. Check /status before retrying.');
}

async function command(i: ChatInputCommandInteraction) {
  const name = i.commandName;
  await i.deferReply(['records','account','level'].includes(name) ? {} : privateReply);
  if (name === 'queue') return queue(i);
  if (name === 'sdl') return i.editReply('**Syrian Demon List**\n/level · /account · /records · /link · /sync\n/submit · /request · /status\nStaff: /queue\n' + site);
  if (name === 'level') {
    const data = await snapshot();
    const key = i.options.getString('level', true).trim().toLowerCase();
    const level = data.ranked.find(l => String(l.gd_level_id ?? l.id) === key || l.name.toLowerCase() === key);
    if (!level) return i.editReply('Level not found on the SDL list.');
    const records = data.approved.filter(r => r.demon_id === level.id && r.is_private === false);
    const details = [level.creator && `Creator: ${clean(level.creator)}`, level.verifier && `Verifier: ${clean(level.verifier)}`, level.publisher && `Publisher: ${clean(level.publisher)}`, `GD ID: ${level.gd_level_id ?? 'Unknown'}`, `Points: ${level.points_100}`, `AREDL: ${level.aredl_rank ? '#' + level.aredl_rank : 'Unranked'}`].filter(Boolean).join('\n');
    const card = embed(`#${level.rank} — ${level.name}`).setURL(`${site}/list/${level.gd_level_id ?? level.id}`)
      .setDescription(details).addFields({ name: `Public records (${records.length})`, value: records.slice(0, 10).map(r => `${clean(r.players.username)} · ${r.progress}%`).join('\n') || 'No public records.' });
    return i.editReply({ embeds: [card] });
  }
  if (name === 'request') {
    const ok = openTicket(i.user.id, i.id, i.options.getString('type', true), i.options.getString('details', true));
    return i.editReply(ok ? 'Request opened. Check /status for the response.' : 'You have an open request of that type.');
  }
  if (name === 'records') {
    const data = await snapshot();
    const key = i.options.getString('level', true).trim().toLowerCase();
    const level = data.ranked.find(l => String(l.gd_level_id ?? l.id) === key || l.name.toLowerCase() === key);
    if (!level) return i.editReply('No approved SDL records found.');
    const rows = data.approved.filter(r => r.demon_id === level.id && !r.is_private);
    const card = embed('#' + level.rank + ' — ' + level.name).setURL(site + '/list/' + (level.gd_level_id ?? level.id))
      .setDescription(rows.slice(0, 10).map(r => clean(r.players.username) + ' · ' + r.progress + '%').join('\n') || 'No public records.')
      .setFooter({ text: rows.length + ' public records · AREDL ' + (level.aredl_rank ? '#' + level.aredl_rank : 'unranked') });
    return i.editReply({ embeds: [card] });
  }
  const player = await linked(i.user.id);
  if (name === 'account') {
    const search = i.options.getString('player')?.trim().toLowerCase();
    const target = search ? (await getAllSyrianPlayers()).find(p => p.username.toLowerCase() === search) : player;
    if (!target) return i.editReply(search ? 'No player found.' : link);
    const card = embed(target.username).setURL(site + '/leaderboard/' + encodeURIComponent(target.username))
      .setImage(site + '/api/og/player/' + encodeURIComponent(target.username) + '?v=' + Date.now());
    const completed = wins(await snapshot(), target.id);
    card.setDescription([target.governorate, completed.length + ' completions', ...completed.slice(0, 4).map(l => '#' + l.rank + ' ' + clean(l.name))].filter(Boolean).join('\n'));
    return i.editReply({ embeds: [card] });
  }
  if (name === 'status') {
    const lines = tickets().filter(t => t.user === i.user.id).slice(-5).reverse().map(t => t.type + ' · ' + (t.resolution ? clean(t.resolution) : 'Open'));
    if (player) {
      const { data, error } = await personalRecords(player);
      if (error) throw error;
      for (const r of data.slice(0, 10)) lines.push(clean(r.demons?.name || r.unlisted_level_name || 'Level') + ' · ' + r.progress + '% · ' + (r.status || 'pending') + (r.reject_reason ? ' — ' + clean(r.reject_reason) : ''));
    }
    return i.editReply(lines.join('\n').slice(0, 1950) || 'No recent submissions or requests.');
  }
  if (!player) return i.editReply(link);
  if (name === 'link') return i.editReply('Linked to ' + clean(player.username) + '. Use /request for account merges.');
  if (name === 'sync') {
    const member = await i.guild!.members.fetch({ user: i.user.id, force: true });
    const count = await syncMember(member, player, await snapshot());
    return i.editReply('Profile synced. Approved completions: ' + count);
  }
  if (name === 'submit') {
    if (busy.has(player.id)) return i.editReply('A submission is already processing.');
    busy.add(player.id);
    try { return await submit(i, player); } finally { busy.delete(player.id); }
  }
}

export async function handle(i: Interaction) {
  if (i.isAutocomplete()) {
    const query = i.options.getFocused().toLowerCase();
    const choices = i.commandName === 'account'
      ? (await getAllSyrianPlayers()).map(p => ({ name: p.username, value: p.username }))
      : (await getRankedList('syrian')).map(l => ({ name: l.name, value: String(l.gd_level_id ?? l.id) }));
    return i.respond(choices.filter(c => c.name.toLowerCase().includes(query) || c.value.startsWith(query)).slice(0, 25));
  }
  if (i.isChatInputCommand()) return command(i);
  if (i.isButton() && i.customId.startsWith('open:')) {
    await i.deferReply(privateReply);
    return queue(i);
  }
  if (i.isButton() || i.isModalSubmit()) return decision(i);
}
