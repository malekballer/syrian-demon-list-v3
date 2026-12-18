export const BOT_FIELDS = ['queue', 'records', 'changelog', 'statistics', 'links', 'websiteUpdates', 'xDrafts', 'slayerRole', 'championRole', 'ownerRole', 'adminRole', 'helperRole', 'trialRole', 'devRole', 'xUrl'] as const;
export type BotField = typeof BOT_FIELDS[number];
export type BotConfig = Record<BotField, string>;
export const emptyBotConfig = () => Object.fromEntries(BOT_FIELDS.map(key => [key, ''])) as BotConfig;
