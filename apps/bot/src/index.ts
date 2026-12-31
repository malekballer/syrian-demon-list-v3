import { syncVideoDates } from './video-dates';
import { runChannelTest } from './channel-test';
import { publishQueue } from './queue';
import { ActivityType, InteractionContextType, Client, Events, GatewayIntentBits, MessageFlags } from 'discord.js';
import { commands } from './commands';
import { handle } from './interactions';
import { syncGuild, syncRanks, saveRanking } from './sync';
import { publishDigest } from './digest';
import { publishAnnouncements } from './announcements';
import { publishXDraft } from './x-drafts';

const token = process.env.DISCORD_BOT_TOKEN?.replace(/^Bot\s+/i, '');
const guildId = process.env.GD_SYRIA_GUILD_ID;
if (!token || !guildId || !process.env.SUPABASE_SERVICE_ROLE_KEY) throw new Error('Missing SDL server environment');
const client = new Client({ intents: [GatewayIntentBits.Guilds], allowedMentions: { parse: [] } });
const check = process.argv.includes('--check');
const register = process.argv.includes('--register');

function report(task: string, error: unknown) {
  console.error(task, error instanceof Error ? error.message : 'Request failed');
}

function repeat(name: string, minutes: number, work: () => Promise<void>) {
  async function run() {
    try {
      await work();
    } catch (error) {
      report(name, error);
    } finally {
      setTimeout(run, minutes * 60000);
    }
  }
  void run();
}

client.once(Events.ClientReady, async ready => {
  try {
    const guild = await ready.guilds.fetch(guildId);
    console.log('Connected to', guild.name, 'as', ready.user.username);
    if (register) {
      for (const command of commands) {
        await guild.commands.create(command);
        if (command.name !== 'queue') {
          await ready.application.commands.create({ ...command, contexts: [InteractionContextType.BotDM] });
        }
      }
      const live = await guild.commands.fetch();
      console.log('Registered', live.map(c => c.name));
    } else if (check) {
      await Promise.all([syncRanks(true), syncGuild(guild, true)]);
    } else {
      ready.user.setActivity('/submit for new records', { type: ActivityType.Playing });
      repeat('Queue', 0.5, () => publishQueue(guild));
      repeat('Video upload dates', 2, syncVideoDates);
      repeat('Ranking history', 1, saveRanking);
      repeat('AREDL', 15, () => syncRanks());
      repeat('Discord profiles', 5, () => syncGuild(guild));
      repeat('Channel test', 0.25, () => runChannelTest(guild));
      repeat('Public announcements', 1, () => publishAnnouncements(guild));
      repeat('X draft', 30, () => publishXDraft(guild));
      if (process.env.SDL_X_ENABLED === 'true') repeat('X daily digest', 30, publishDigest);
    }
  } catch (error) {
    report('Startup', error);
    process.exitCode = 1;
    await client.destroy();
  } finally {
    if (check || register) await client.destroy();
  }
});

if (!check && !register) client.on(Events.InteractionCreate, async interaction => {
  if (interaction.guildId && interaction.guildId !== guildId) return;
  if (!interaction.guildId && (!(interaction.isChatInputCommand() || interaction.isAutocomplete()) || interaction.commandName === 'queue')) return;
  try {
    await handle(interaction);
  } catch (error) {
    report('Interaction', error);
    if (interaction.isRepliable()) {
      const content = 'Could not complete that action. Check /status or refresh /queue before retrying.';
      if (interaction.deferred) await interaction.editReply(content).catch(() => {});
      else if (!interaction.replied) await interaction.reply({ content, flags: MessageFlags.Ephemeral }).catch(() => {});
    }
  }
});

client.on(Events.Error, error => report('Gateway', error));
process.once('SIGTERM', () => void client.destroy());
process.once('SIGINT', () => void client.destroy());
await client.login(token);
