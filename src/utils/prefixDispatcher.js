import {
  ContainerBuilder,
  TextDisplayBuilder,
  SeparatorBuilder,
  SectionBuilder,
  ThumbnailBuilder,
  PermissionFlagsBits,
} from 'discord.js';
import { CommandContext } from './commandAdapter.js';
import { getEmoji } from './emoji.js';
import { formatDuration } from './commandHelpers.js';

export const COMMAND_ALIASES = {
  av: 'avatar',
  pfp: 'avatar',
  ui: 'userinfo',
  whois: 'userinfo',
  si: 'serverinfo',
  bi: 'botinfo',
  mc: 'membercount',
  ri: 'roleinfo',
  ci: 'channelinfo',
  clear: 'purge',
  clean: 'purge',
  lock: 'channellock',
  unlockch: 'channelunlock',
  sm: 'slowmode',
  nick: 'nickname',
  warns: 'warnings',
  delwarn: 'clearwarnings',
  mute: 'timeout',
  unmute: 'untimeout',
  h: 'help',
  p: 'ping',
  np: 'noprefix',
  ticketpanel: 'ticket-panel',
  rem: 'remind',
  reminder: 'remind',
  cf: 'coinflip',
  dice: 'roll',
  calc: 'math',
};

const SUBCOMMAND_ALIASES = {
  gstart: ['giveaway', 'start'],
  gend: ['giveaway', 'end'],
  greroll: ['giveaway', 'reroll'],
};

function resolveCommand(raw, args) {
  const lower = raw.toLowerCase();
  if (SUBCOMMAND_ALIASES[lower]) {
    const [cmd, sub] = SUBCOMMAND_ALIASES[lower];
    return { commandName: cmd, args: [sub, ...args] };
  }
  return { commandName: COMMAND_ALIASES[lower] || lower, args };
}

async function handleAfkChecks(message, database, isSettingAfk = false) {
  if (!message.guild || !database) return;

  // Clear AFK if user speaks (and isn't invoking afk)
  if (!isSettingAfk) {
    const existing = database.getAfk(message.guild.id, message.author.id);
    if (existing) {
      database.clearAfk(message.guild.id, message.author.id);
      const elapsed = formatDuration(Date.now() - new Date(existing.since).getTime());
      await message.reply({
        content: `Welcome back ${message.author}! I removed your AFK status (you were AFK for **${elapsed}**).`,
        allowedMentions: { repliedUser: false },
      }).then(m => setTimeout(() => m.delete().catch(() => {}), 8000)).catch(() => {});
    }
  }

  // Notify if mentioning an AFK user
  if (message.mentions.users.size > 0) {
    const notices = [];
    for (const [, user] of message.mentions.users) {
      if (user.bot || user.id === message.author.id) continue;
      const afk = database.getAfk(message.guild.id, user.id);
      if (afk) {
        const ts = Math.floor(new Date(afk.since).getTime() / 1000);
        notices.push(`**${user.username}** is AFK: ${afk.reason} (<t:${ts}:R>)`);
      }
    }
    if (notices.length > 0) {
      await message.reply({
        content: notices.slice(0, 3).join('\n'),
        allowedMentions: { parse: [], repliedUser: false },
      }).then(m => setTimeout(() => m.delete().catch(() => {}), 10000)).catch(() => {});
    }
  }
}

async function sendMentionIntro(message, client, prefix) {
  const avatarUrl = client.user.displayAvatarURL({ size: 256 });
  const container = new ContainerBuilder();
  try {
    const section = new SectionBuilder()
      .addTextDisplayComponents(
        new TextDisplayBuilder().setContent(`# ${getEmoji('lune_cyan')} Lune\nModeration, Utility, AutoMod & Anti-Nuke`)
      )
      .setThumbnailAccessory(new ThumbnailBuilder().setURL(avatarUrl));
    container.addSectionComponents(section);
  } catch {
    container.addTextDisplayComponents(
      new TextDisplayBuilder().setContent(`# ${getEmoji('lune_cyan')} Lune\nModeration, Utility, AutoMod & Anti-Nuke`)
    );
  }

  container
    .addSeparatorComponents(new SeparatorBuilder())
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent(
        `**Server Prefix:** \`${prefix}\`\n` +
        `**Modes:** Slash (\`/\`), Prefix (\`${prefix}help\`), Mention (\`@${client.user.username} help\`), and No-Prefix\n` +
        `**Quick Start:** \`/setup\` or \`${prefix}setup\``
      )
    )
    .addSeparatorComponents(new SeparatorBuilder())
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent('Powered by VexaNode • Website: https://vexanode.gg')
    );

  return message.reply({ components: [container], flags: 32768, allowedMentions: { repliedUser: false } });
}

export async function dispatchMessageCommand(message, context, handlers) {
  if (!message || message.author.bot) return;

  const { client, database, cache } = context;
  const settings = message.guild ? database.getGuildSettings(message.guild.id) : { prefix: '&', noPrefixGuild: 0 };
  const prefix = settings.prefix || '&';

  const content = message.content.trim();
  if (!content) return;

  const mentionOnlyRegex = new RegExp(`^<@!?${client.user.id}>\\s*$`);
  if (mentionOnlyRegex.test(content)) {
    await handleAfkChecks(message, database, false);
    return sendMentionIntro(message, client, prefix);
  }

  let body = null;
  let isNoPrefix = false;

  const mentionPrefixRegex = new RegExp(`^<@!?${client.user.id}>\\s+([\\s\\S]+)$`);
  const mentionMatch = content.match(mentionPrefixRegex);

  if (mentionMatch) {
    body = mentionMatch[1].trim();
  } else if (content.startsWith(prefix)) {
    body = content.slice(prefix.length).trim();
  } else if (message.guild) {
    const userNoPrefix = settings.noPrefixGuild === 1 || database.isNoPrefixUser(message.guild.id, message.author.id);
    if (userNoPrefix) {
      body = content;
      isNoPrefix = true;
    }
  }

  if (!body) {
    await handleAfkChecks(message, database, false);
    return;
  }

  const parts = body.split(/\s+/);
  const rawCmd = parts.shift();
  if (!rawCmd) {
    await handleAfkChecks(message, database, false);
    return;
  }

  const { commandName, args } = resolveCommand(rawCmd, parts);
  await handleAfkChecks(message, database, commandName === 'afk');

  const ctx = new CommandContext({ message, commandName, args });

  if (handlers.moderationNames.has(commandName)) {
    return handlers.handleModeration(ctx, context);
  }
  if (handlers.utilityNames.has(commandName)) {
    return handlers.handleUtility(ctx, context);
  }
  if (handlers.communityNames.has(commandName)) {
    return handlers.handleCommunity(ctx, context);
  }
  if (handlers.giveawayNames.has(commandName)) {
    return handlers.handleGiveaway(ctx, context);
  }
  if (handlers.extraNames?.has(commandName)) {
    return handlers.handleExtra(ctx, context);
  }

  // Legacy antinuke/automod text shortcuts
  if (!isNoPrefix || commandName === 'antinuke' || commandName === 'automod') {
    if (commandName === 'antinuke') {
      if (!message.guild || !message.member.permissions.has(PermissionFlagsBits.Administrator)) {
        return message.reply({ content: 'Administrator permission required.', allowedMentions: { repliedUser: false } });
      }
      const guildId = message.guild.id;
      let config = database.getGuildConfig(guildId);
      if (!config) await database.initGuildConfig(guildId);
      config = database.getGuildConfig(guildId);
      const state = cache.get(guildId);
      state.client = client;
      const enabled = config && Object.values(config).some(v => typeof v === 'object' && v !== null && v.enabled === true);
      const container = handlers.buildStatusContainer(config, state, enabled);
      return message.reply({ components: [container], flags: 32768, allowedMentions: { repliedUser: false } });
    }

    if (commandName === 'automod') {
      const container = new ContainerBuilder()
        .addTextDisplayComponents(new TextDisplayBuilder().setContent('# AutoMod\nPolicy-based content filtering'))
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(new TextDisplayBuilder().setContent('Use `/automod` for native Discord AutoMod or `/filter` for basic AutoMod (spam, bad words, links).'))
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(new TextDisplayBuilder().setContent('Powered by VexaNode • Website: https://vexanode.gg'));
      return message.reply({ components: [container], flags: 32768, allowedMentions: { repliedUser: false } });
    }
  }
}
