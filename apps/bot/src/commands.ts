import { SlashCommandBuilder } from 'discord.js';

function command(name: string, description: string) {
  return new SlashCommandBuilder().setName(name).setDescription(description);
}

const choices = (...names: string[]) => names.map(name => ({ name, value: name }));

export const commands = [
  command('link', 'Connect Discord to SDL or check your current link'),
  command('account', 'Show your SDL profile or look up a player')
    .addStringOption(o => o.setName('player').setDescription('SDL username').setAutocomplete(true)),
  command('records', 'Show approved SDL records for a level')
    .addStringOption(o => o.setName('level').setDescription('Level name or Geometry Dash ID').setRequired(true).setAutocomplete(true)),
  command('level', 'Show SDL level details and public records')
    .addStringOption(o => o.setName('level').setDescription('Level name or Geometry Dash ID').setRequired(true).setAutocomplete(true)),
  command('submit', 'Submit a completion or progress video for SDL review')
    .addStringOption(o => o.setName('level').setDescription('Pick a level or enter an unlisted GD ID').setRequired(true).setAutocomplete(true))
    .addStringOption(o => o.setName('video').setDescription('Completion video URL').setRequired(true).setMaxLength(500))
    .addStringOption(o => o.setName('platform').setDescription('Device').setRequired(true).addChoices(...choices('PC','Mobile','Other')))
    .addStringOption(o => o.setName('mod').setDescription('Mod menu').setRequired(true).addChoices(...choices('Mega Hack v8/v9','Eclipse / Geode','QOLMod','Vanilla / None','Other')))
    .addIntegerOption(o => o.setName('progress').setDescription('Percentage, defaults to 100').setMinValue(1).setMaxValue(100))
    .addStringOption(o => o.setName('raw').setDescription('Raw footage URL').setMaxLength(500))
    .addStringOption(o => o.setName('notes').setDescription('Private notes for reviewers').setMaxLength(500)),
  command('request', 'Send a private request to SDL staff')
    .addStringOption(o => o.setName('type').setDescription('Request type').setRequired(true).addChoices(...choices('Account merge','Appeal','Level correction','Record correction','Role correction','Other')))
    .addStringOption(o => o.setName('details').setDescription('Include names, IDs and relevant evidence').setRequired(true).setMinLength(5).setMaxLength(1200)),
  command('status', 'Check your submissions and staff requests privately'),
  command('queue', 'Review pending SDL records and requests privately')
    .addStringOption(o => o.setName('type').setDescription('Queue').addChoices(...choices('Records','Requests')))
    .addIntegerOption(o => o.setName('number').setDescription('Queue position, starting at 1').setMinValue(1)),
  command('sync', 'Refresh your avatar, governorate and Extreme Demon roles'),
  command('sdl', 'Show SDL bot commands and links'),
].map(c => c.toJSON());
