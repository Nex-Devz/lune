import dotenv from 'dotenv';
dotenv.config();
// test
import {
  Client,
  GatewayIntentBits,
  Events,
  Collection,
  REST,
  Routes,
  SlashCommandBuilder,
  PermissionFlagsBits,
  ContainerBuilder,
  TextDisplayBuilder,
  SeparatorBuilder,
  SectionBuilder,
  ThumbnailBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ComponentType,
  StringSelectMenuBuilder
} from 'discord.js';

import Database from './database/Database.js';
import GuildCache from './cache/GuildCache.js';
import { IncidentEngine } from './security/IncidentEngine.js';
import { PunishmentEngine } from './security/PunishmentEngine.js';
import { SnapshotManager } from './security/SnapshotManager.js';
import { AuditCorrelator } from './security/AuditCorrelator.js';
import { WhitelistManager } from './security/WhitelistManager.js';
import { OwnerManager } from './security/OwnerManager.js';
import { AutoModManager } from './automod/AutoModManager.js';
import { automodCommand, handleAutoModCommand, handleAutoModButton, handleAutoModModal, handleAutoModSelect } from './automod/handler.js';

import { registerEvents } from './events/index.js';
import { commandDefinitions, handleCommand, handleModalSubmit, buildStatusContainer, buildAntinukeSetupModal } from './commands/index.js';
import { moderationCommands, MODERATION_COMMAND_NAMES, handleModerationCommand, handleModerationButton } from './commands/moderation.js';
import { utilityCommands, UTILITY_COMMAND_NAMES, handleUtilityCommand, handleHelpSelect } from './commands/utility.js';
import { communityCommands, COMMUNITY_COMMAND_NAMES, handleCommunityCommand, handleCommunityInteraction } from './commands/community.js';
import { giveawayCommands, GIVEAWAY_COMMAND_NAMES, handleGiveawayCommand, handleGiveawayButton } from './commands/giveaway.js';
import { extraCommands, EXTRA_COMMAND_NAMES, handleExtraCommand } from './commands/extra.js';
import { CommandContext } from './utils/commandAdapter.js';
import { dispatchMessageCommand } from './utils/prefixDispatcher.js';
import { startBackgroundTasks, stopBackgroundTasks } from './features/backgroundTasks.js';
import { onReady } from './events/ready.js';
import { getEmoji } from './utils/emoji.js';

console.log('[Luna] Starting up...');

const database = new Database();
await database.init();

const guildCache = new GuildCache();

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildBans,
    GatewayIntentBits.GuildInvites,
    GatewayIntentBits.GuildWebhooks,
    GatewayIntentBits.GuildEmojisAndStickers,
    GatewayIntentBits.GuildScheduledEvents,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.AutoModerationConfiguration,
    GatewayIntentBits.AutoModerationExecution
  ],
  rest: { timeout: 15000 }
});

const incidentEngine = new IncidentEngine(database);
const punishmentEngine = new PunishmentEngine(client, guildCache);
const snapshotManager = new SnapshotManager(client, guildCache, database);
const auditCorrelator = new AuditCorrelator(client, guildCache);
const whitelistManager = new WhitelistManager(guildCache, database, client);
const ownerManager = new OwnerManager(guildCache, database, client);
const automodManager = new AutoModManager(client, database, guildCache);

const context = {
  client,
  database,
  cache: guildCache,
  incidentEngine,
  punishmentEngine,
  snapshotManager,
  auditCorrelator,
  whitelistManager,
  ownerManager,
  automodManager
};

registerEvents(client, context);

const PREFIX = process.env.PREFIX || '&';

function cmdMention(name, subcommand) {
  const id = commandMap.get(name);
  if (!id) return `/${name}${subcommand ? ` ${subcommand}` : ''}`;
  return subcommand ? `</${name} ${subcommand}:${id}>` : `</${name}:${id}>`;
}

client.on(Events.InteractionCreate, async (interaction) => {
  try {
    if (interaction.isChatInputCommand()) {
      if (MODERATION_COMMAND_NAMES.has(interaction.commandName)) {
        return await handleModerationCommand(new CommandContext({ interaction, commandName: interaction.commandName }), context);
      }
      if (UTILITY_COMMAND_NAMES.has(interaction.commandName)) {
        return await handleUtilityCommand(new CommandContext({ interaction, commandName: interaction.commandName }), context);
      }
      if (COMMUNITY_COMMAND_NAMES.has(interaction.commandName)) {
        return await handleCommunityCommand(new CommandContext({ interaction, commandName: interaction.commandName }), context);
      }
      if (GIVEAWAY_COMMAND_NAMES.has(interaction.commandName)) {
        return await handleGiveawayCommand(new CommandContext({ interaction, commandName: interaction.commandName }), context);
      }
      if (EXTRA_COMMAND_NAMES.has(interaction.commandName)) {
        return await handleExtraCommand(new CommandContext({ interaction, commandName: interaction.commandName }), context);
      }
      if (!(await handleAutoModCommand(interaction, context))) {
        await handleCommand(interaction, context);
      }
    }

    if (interaction.isModalSubmit()) {
      if (await handleCommunityInteraction(interaction, context)) {
        return;
      }
      if (!(await handleAutoModModal(interaction, context))) {
        await handleModalSubmit(interaction, context);
      }
    }

    if (interaction.isChannelSelectMenu() || interaction.isRoleSelectMenu()) {
      if (await handleCommunityInteraction(interaction, context)) {
        return;
      }
    }

    if (interaction.isStringSelectMenu() && interaction.customId === 'lune_help_select') {
      if (await handleHelpSelect(interaction)) {
        return;
      }
    }

    if (interaction.isButton()) {
      if (await handleCommunityInteraction(interaction, context)) {
        return;
      }
      if (await handleGiveawayButton(interaction, context)) {
        return;
      }
      if (await handleModerationButton(interaction, context)) {
        return;
      }
      if (await handleAutoModButton(interaction, context)) {
        return;
      }
      const { database, cache } = context;
      const guildId = interaction.guildId;

      if (interaction.customId === 'antinuke_enable') {
        if (!interaction.member.permissions.has(PermissionFlagsBits.Administrator)) {
          return interaction.reply({ content: 'Administrator permission required.', ephemeral: true });
        }

        const loadingContainer = new ContainerBuilder()
          .addTextDisplayComponents(
            new TextDisplayBuilder().setContent('# Luna\n**Enabling all modules...**')
          )
          .addSeparatorComponents(new SeparatorBuilder())
          .addTextDisplayComponents(
            new TextDisplayBuilder().setContent('Please wait a moment')
          );
        await interaction.update({ components: [loadingContainer], flags: 32768 });

        await new Promise(r => setTimeout(r, 800));

        let config = database.getGuildConfig(guildId);
        if (!config) await database.initGuildConfig(guildId);
        config = database.getGuildConfig(guildId);
        Object.keys(config).forEach(k => {
          if (typeof config[k] === 'object' && config[k] !== null && 'enabled' in config[k]) {
            config[k].enabled = true;
          }
        });
        if (config.modules && typeof config.modules === 'object') {
          Object.keys(config.modules).forEach(k => {
            if (typeof config.modules[k] === 'object' && config.modules[k] !== null && 'enabled' in config.modules[k]) {
              config.modules[k].enabled = true;
            }
          });
        }
        database.upsertSecurityConfig(guildId, config, new Date().toISOString());

        const guild = interaction.guild;
        const now = new Date().toISOString();
        if (guild) {
          guild.roles.cache.forEach(role => {
            if (role.id !== guild.id) {
              database.setProtectedRoles(guildId, role.id, interaction.user.id, now);
              cache.get(guildId).protectedRoles.add(role.id);
            }
          });
          guild.channels.cache.forEach(channel => {
            database.setProtectedChannels(guildId, channel.id, interaction.user.id, now);
            cache.get(guildId).protectedChannels.add(channel.id);
          });
          guild.fetchWebhooks().then(webhooks => {
            webhooks.forEach(webhook => {
              database.setProtectedWebhooks(guildId, webhook.id, webhook.url || '', interaction.user.id, now);
              cache.get(guildId).protectedWebhooks.add(webhook.id);
            });
          }).catch(() => null);
        }

        cache.get(guildId).config = config;
        const state = cache.get(guildId);
        state.client = interaction.client;
        const container = buildStatusContainer(config, state, true);
        return interaction.editReply({ components: [container] });
      }

      if (interaction.customId === 'antinuke_disable') {
        if (!interaction.member.permissions.has(PermissionFlagsBits.Administrator)) {
          return interaction.reply({ content: 'Administrator permission required.', ephemeral: true });
        }

        const loadingContainer = new ContainerBuilder()
          .addTextDisplayComponents(
            new TextDisplayBuilder().setContent('# Luna\n**Disabling all modules...**')
          )
          .addSeparatorComponents(new SeparatorBuilder())
          .addTextDisplayComponents(
            new TextDisplayBuilder().setContent('Please wait a moment')
          );
        await interaction.update({ components: [loadingContainer], flags: 32768 });

        await new Promise(r => setTimeout(r, 800));

        let config = database.getGuildConfig(guildId);
        if (!config) await database.initGuildConfig(guildId);
        config = database.getGuildConfig(guildId);
        Object.keys(config).forEach(k => {
          if (typeof config[k] === 'object' && config[k] !== null && 'enabled' in config[k]) {
            config[k].enabled = false;
          }
        });
        if (config.modules && typeof config.modules === 'object') {
          Object.keys(config.modules).forEach(k => {
            if (typeof config.modules[k] === 'object' && config.modules[k] !== null && 'enabled' in config.modules[k]) {
              config.modules[k].enabled = false;
            }
          });
        }
        database.upsertSecurityConfig(guildId, config, new Date().toISOString());
        cache.get(guildId).config = config;
        const state = cache.get(guildId);
        state.client = interaction.client;
        const container = buildStatusContainer(config, state, false);
        return interaction.editReply({ components: [container] });
      }

      if (interaction.customId === 'antinuke_setup') {
        if (!interaction.member.permissions.has(PermissionFlagsBits.Administrator)) {
          return interaction.reply({ content: 'Administrator permission required.', ephemeral: true });
        }
        return interaction.showModal(buildAntinukeSetupModal());
      }

      if (interaction.customId === 'antinuke_status') {
        const config = database.getGuildConfig(guildId);
        const state = cache.get(guildId);
        state.client = interaction.client;
        const cfgModules = config?.modules || config || {};
        const enabled = Object.values(cfgModules).some(v => typeof v === 'object' && v !== null && v.enabled === true);
        const container = buildStatusContainer(config, state, enabled);
        return interaction.update({ components: [container], flags: 32768 });
      }
    }

    if (interaction.isStringSelectMenu() && interaction.customId.startsWith('am_')) {
      if (await handleAutoModSelect(interaction, context)) {
        return;
      }
    }

    if (interaction.isStringSelectMenu() && interaction.customId === 'help_cat_select') {
      const value = interaction.values[0];

      const cats = {
        security: `**Security**\n\n${cmdMention('antinuke')} — Open the security panel\n${cmdMention('whitelist', 'add')} / ${cmdMention('whitelist', 'remove')} / ${cmdMention('whitelist', 'list')} — Whitelist management\n${cmdMention('coowner', 'add')} / ${cmdMention('coowner', 'remove')} / ${cmdMention('coowner', 'list')} — Extra owners\n${cmdMention('lockdown')} — Activate lockdown\n${cmdMention('unlock')} — Deactivate lockdown\n\nAnti-nuke and protection modules that stop channel deletes, role wipes, mass bans, webhook spam and more.`,
        automod: `**AutoMod**\n\n${cmdMention('automod', 'overview')} — Dashboard overview\n${cmdMention('automod', 'modules')} — Manage protection modules\n${cmdMention('automod', 'rules')} — List created rules\n${cmdMention('automod', 'stats')} — Enforcement statistics\n${cmdMention('automod', 'logs')} — Recent enforcement logs\n\nNative Discord AutoMod rules for keyword, spam, mention and profanity filtering — configured entirely from the dashboard.`,
        general: `**General**\n\n&ping — Check bot latency\n\nUtility and info commands.`
      };

      const container = new ContainerBuilder()
        .addTextDisplayComponents(
          new TextDisplayBuilder().setContent(`# Luna\n${cats[value] || cats.security}`)
        )
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(
          new TextDisplayBuilder().setContent('[Zynrax Development](https://discord.gg/zynrax)')
        );

      return interaction.reply({ components: [container], flags: 32768, ephemeral: true });
    }

    if (interaction.isStringSelectMenu() && interaction.customId === 'module_toggle') {
      if (!interaction.member.permissions.has(PermissionFlagsBits.Administrator)) {
        return interaction.reply({ content: 'Administrator permission required.', ephemeral: true });
      }

      const { database, cache } = context;
      const guildId = interaction.guildId;
      const moduleId = interaction.values[0];

      let config = database.getGuildConfig(guildId);
      if (!config) await database.initGuildConfig(guildId);
      config = database.getGuildConfig(guildId);

      if (config[moduleId] && typeof config[moduleId] === 'object') {
        config[moduleId].enabled = !config[moduleId].enabled;
        database.upsertSecurityConfig(guildId, config, new Date().toISOString());
        cache.get(guildId).config = config;

        const state = cache.get(guildId);
        state.client = interaction.client;
        const enabled = config && Object.values(config).some(v => typeof v === 'object' && v !== null && v.enabled === true);
        const container = buildStatusContainer(config, state, enabled);
        return interaction.update({ components: [container], flags: 32768 });
      }
    }
  } catch (error) {
    console.error('[Luna] Error:', error);
    const container = new ContainerBuilder()
      .addTextDisplayComponents(
        new TextDisplayBuilder().setContent('# Luna\nAn error occurred.')
      );
    if (interaction.replied || interaction.deferred) {
      return interaction.followUp({ components: [container], flags: 32768, ephemeral: true }).catch(() => {});
    }
    return interaction.reply({ components: [container], flags: 32768, ephemeral: true }).catch(() => {});
  }
});

client.on(Events.MessageCreate, async (message) => {
  try {
    await dispatchMessageCommand(message, context, {
      moderationNames: MODERATION_COMMAND_NAMES,
      handleModeration: handleModerationCommand,
      utilityNames: UTILITY_COMMAND_NAMES,
      handleUtility: handleUtilityCommand,
      communityNames: COMMUNITY_COMMAND_NAMES,
      handleCommunity: handleCommunityCommand,
      giveawayNames: GIVEAWAY_COMMAND_NAMES,
      handleGiveaway: handleGiveawayCommand,
      extraNames: EXTRA_COMMAND_NAMES,
      handleExtra: handleExtraCommand,
      buildStatusContainer,
    });
  } catch (error) {
    console.error('[Luna] Message command error:', error);
  }
});

client.on(Events.ClientReady, async () => {
  await onReady(client, context);
  startBackgroundTasks(client, database);
});

const commandMap = new Map();

if (!process.env.TOKEN) {
  console.warn('[Luna] ⚠️  WARNING: No TOKEN found in process.env. Please create a .env file with TOKEN and CLIENT_ID to connect to Discord.');
} else {
  const rest = new REST({ version: '10' }).setToken(process.env.TOKEN);

  if (process.env.CLIENT_ID) {
    try {
      console.log('[Luna] Registering slash commands...');
      await rest.put(Routes.applicationCommands(process.env.CLIENT_ID), {
        body: [
          ...commandDefinitions,
          automodCommand.toJSON(),
          ...moderationCommands.map(c => c.toJSON()),
          ...utilityCommands.map(c => c.toJSON()),
          ...communityCommands.map(c => c.toJSON()),
          ...giveawayCommands.map(c => c.toJSON()),
          ...extraCommands.map(c => c.toJSON()),
        ]
      });
      console.log('[Luna] Slash commands registered');

      const registered = await rest.get(Routes.applicationCommands(process.env.CLIENT_ID));
      for (const cmd of registered) {
        commandMap.set(cmd.name, cmd.id);
      }
      console.log(`[Luna] Command IDs mapped: ${[...commandMap.entries()].map(([n, id]) => `${n}:${id}`).join(', ')}`);
    } catch (error) {
      console.error('[Luna] Failed to register slash commands:', error);
    }
  }

  console.log('[Luna] Logging in...');
  await client.login(process.env.TOKEN);
}

process.on('unhandledRejection', (error) => {
  console.error('[Luna] Unhandled rejection:', error);
});

process.on('uncaughtException', (error) => {
  console.error('[Luna] Uncaught exception:', error);
});

const shutdown = async (signal) => {
  console.log(`[Luna] Received ${signal}, shutting down...`);
  stopBackgroundTasks();
  client.destroy();
  process.exit(0);
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));