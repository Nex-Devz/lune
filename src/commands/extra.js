import {
  SlashCommandBuilder,
  PermissionFlagsBits,
  ChannelType,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  OAuth2Scopes,
} from 'discord.js';
import {
  COLORS,
  createVexaEmbed,
  successEmbed,
  errorEmbed,
  infoEmbed,
  checkModHierarchy,
  sendModLog,
} from '../utils/commandHelpers.js';

export const extraCommands = [
  new SlashCommandBuilder()
    .setName('emojis')
    .setDescription('List all custom emojis in this server'),

  new SlashCommandBuilder()
    .setName('roles')
    .setDescription('List all roles in this server'),

  new SlashCommandBuilder()
    .setName('boosters')
    .setDescription('List members currently boosting this server'),

  new SlashCommandBuilder()
    .setName('invite')
    .setDescription('Get Lune\'s invite link to add it to your server'),

  new SlashCommandBuilder()
    .setName('firstmessage')
    .setDescription('Jump to the very first message in a channel')
    .addChannelOption(o => o
      .setName('channel')
      .setDescription('Target channel (defaults to current)')
      .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)),

  new SlashCommandBuilder()
    .setName('softban')
    .setDescription('Ban and immediately unban a member to clear their recent messages')
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
    .addUserOption(o => o.setName('user').setDescription('Member to softban').setRequired(true))
    .addStringOption(o => o.setName('reason').setDescription('Reason for softban'))
    .addIntegerOption(o => o
      .setName('days')
      .setDescription('Days of messages to delete (1-7, default 7)')
      .setMinValue(1)
      .setMaxValue(7)),

  new SlashCommandBuilder()
    .setName('choose')
    .setDescription('Pick a random option from a list (separated by | or ,)')
    .addStringOption(o => o.setName('options').setDescription('e.g. Pizza | Burger | Tacos').setRequired(true)),

  new SlashCommandBuilder()
    .setName('rps')
    .setDescription('Play Rock, Paper, Scissors against Lune')
    .addStringOption(o => o
      .setName('choice')
      .setDescription('Your move')
      .setRequired(true)
      .addChoices(
        { name: 'Rock', value: 'rock' },
        { name: 'Paper', value: 'paper' },
        { name: 'Scissors', value: 'scissors' },
      )),

  new SlashCommandBuilder()
    .setName('ship')
    .setDescription('Calculate compatibility between two users')
    .addUserOption(o => o.setName('user1').setDescription('First user').setRequired(true))
    .addUserOption(o => o.setName('user2').setDescription('Second user (defaults to you)')),
];

export const EXTRA_COMMAND_NAMES = new Set(extraCommands.map(c => c.name));

function truncateJoin(items, sep = ' ', maxLen = 3600) {
  let out = '';
  let shown = 0;
  for (const item of items) {
    const next = shown === 0 ? item : `${out}${sep}${item}`;
    if (next.length > maxLen) break;
    out = next;
    shown++;
  }
  const remaining = items.length - shown;
  if (remaining > 0) {
    out += `${out ? '\n' : ''}*...and ${remaining} more*`;
  }
  return out;
}

const RPS_META = {
  rock: { emoji: '🪨', label: 'Rock', beats: 'scissors' },
  paper: { emoji: '📄', label: 'Paper', beats: 'rock' },
  scissors: { emoji: '✂️', label: 'Scissors', beats: 'paper' },
};

const RPS_ALIASES = {
  r: 'rock',
  rock: 'rock',
  p: 'paper',
  paper: 'paper',
  s: 'scissors',
  scissors: 'scissors',
  scissor: 'scissors',
};

function computeShipScore(id1, id2) {
  const [a, b] = [id1, id2].sort();
  const str = `${a}:${b}`;
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 31 + str.charCodeAt(i)) % 1000003;
  }
  return hash % 101;
}

function shipVerdict(score) {
  if (score >= 90) return '💖 Soulmates!';
  if (score >= 70) return '💕 Great match!';
  if (score >= 50) return '💛 Could definitely work!';
  if (score >= 30) return '🤔 Needs some effort...';
  return '💔 Better off as friends.';
}

export async function handleExtraCommand(ctx, context) {
  const { commandName, guild, client } = ctx;
  const { database } = context;

  switch (commandName) {
    case 'emojis': {
      if (!guild) {
        return ctx.reply({ embeds: [errorEmbed('This command can only be used inside a server.')], ephemeral: true });
      }
      const emojis = [...guild.emojis.cache.values()];
      if (emojis.length === 0) {
        return ctx.reply({ embeds: [infoEmbed(`${guild.name} • Emojis`, 'This server has no custom emojis.')] });
      }
      const staticCount = emojis.filter(e => !e.animated).length;
      const animatedCount = emojis.length - staticCount;
      const list = truncateJoin(emojis.map(e => e.toString()), ' ', 3500);

      return ctx.reply({
        embeds: [createVexaEmbed({
          title: `${guild.name} • Emojis (${emojis.length})`,
          description: `**Static:** \`${staticCount}\` • **Animated:** \`${animatedCount}\`\n\n${list}`,
          color: COLORS.PRIMARY,
        })],
      });
    }

    case 'roles': {
      if (!guild) {
        return ctx.reply({ embeds: [errorEmbed('This command can only be used inside a server.')], ephemeral: true });
      }
      const roles = [...guild.roles.cache.values()]
        .filter(r => r.id !== guild.id)
        .sort((a, b) => b.position - a.position);

      if (roles.length === 0) {
        return ctx.reply({ embeds: [infoEmbed(`${guild.name} • Roles`, 'This server has no custom roles.')] });
      }

      const list = truncateJoin(roles.map(r => `${r} (\`${r.members.size}\`)`), ' • ', 3600);
      return ctx.reply({
        embeds: [createVexaEmbed({
          title: `${guild.name} • Roles (${roles.length})`,
          description: list,
          color: COLORS.PRIMARY,
        })],
      });
    }

    case 'boosters': {
      if (!guild) {
        return ctx.reply({ embeds: [errorEmbed('This command can only be used inside a server.')], ephemeral: true });
      }
      const boosters = [...guild.members.cache.values()]
        .filter(m => m.premiumSince)
        .sort((a, b) => a.premiumSinceTimestamp - b.premiumSinceTimestamp);

      const header = `**Boost Tier:** \`Tier ${guild.premiumTier}\` • **Total Boosts:** \`${guild.premiumSubscriptionCount || 0}\``;
      if (boosters.length === 0) {
        return ctx.reply({
          embeds: [infoEmbed(`${guild.name} • Server Boosters`, `${header}\n\nNo cached boosters found.`)],
        });
      }

      const lines = boosters.map((m, i) => {
        const ts = Math.floor(m.premiumSinceTimestamp / 1000);
        return `${i + 1}. ${m} — boosting since <t:${ts}:R>`;
      });
      const body = truncateJoin(lines, '\n', 3400);

      return ctx.reply({
        embeds: [createVexaEmbed({
          title: `${guild.name} • Server Boosters (${boosters.length})`,
          description: `${header}\n\n${body}`,
          color: 0xf47fff,
        })],
      });
    }

    case 'invite': {
      const inviteUrl = client.generateInvite({
        scopes: [OAuth2Scopes.Bot, OAuth2Scopes.ApplicationsCommands],
        permissions: [PermissionFlagsBits.Administrator],
      });

      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setLabel(`Invite ${client.user.username}`)
          .setStyle(ButtonStyle.Link)
          .setURL(inviteUrl),
      );

      return ctx.reply({
        embeds: [createVexaEmbed({
          title: `Invite ${client.user.username}`,
          description: `Add **${client.user.username}** to your server for Moderation, Utility, Giveaways, AutoMod & Anti-Nuke protection.`,
          thumbnail: client.user.displayAvatarURL({ size: 256 }),
          color: COLORS.PRIMARY,
        })],
        components: [row],
      });
    }

    case 'firstmessage': {
      if (!guild) {
        return ctx.reply({ embeds: [errorEmbed('This command can only be used inside a server.')], ephemeral: true });
      }
      const channel = (await ctx.getChannel('channel', 0)) || ctx.channel;
      if (!channel?.isTextBased()) {
        return ctx.reply({ embeds: [errorEmbed('Target channel must be a text channel.')], ephemeral: true });
      }
      const perms = channel.permissionsFor(guild.members.me);
      if (!perms?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory])) {
        return ctx.reply({ embeds: [errorEmbed(`I need **View Channel** and **Read Message History** permissions in ${channel}.`)], ephemeral: true });
      }

      const messages = await channel.messages.fetch({ after: '0', limit: 1 }).catch(() => null);
      const first = messages?.first();
      if (!first) {
        return ctx.reply({ embeds: [infoEmbed('First Message', `No messages found in ${channel}.`)], ephemeral: true });
      }

      const ts = Math.floor(first.createdTimestamp / 1000);
      const preview = first.content
        ? (first.content.length > 500 ? `${first.content.slice(0, 497)}...` : first.content)
        : '*[Embed / Attachment]*';

      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setLabel('Jump to First Message')
          .setStyle(ButtonStyle.Link)
          .setURL(first.url),
      );

      return ctx.reply({
        embeds: [createVexaEmbed({
          title: `First Message in #${channel.name}`,
          description: `**Author:** ${first.author} (\`${first.author.tag}\`)\n**Sent:** <t:${ts}:F> (<t:${ts}:R>)\n\n> ${preview.replace(/\n/g, '\n> ')}`,
          color: COLORS.INFO,
        })],
        components: [row],
      });
    }

    case 'softban': {
      if (!guild) {
        return ctx.reply({ embeds: [errorEmbed('This command can only be used inside a server.')], ephemeral: true });
      }
      if (!ctx.member.permissions.has(PermissionFlagsBits.BanMembers)) {
        return ctx.reply({ embeds: [errorEmbed('You need the **Ban Members** permission.')], ephemeral: true });
      }
      if (!guild.members.me.permissions.has(PermissionFlagsBits.BanMembers)) {
        return ctx.reply({ embeds: [errorEmbed('I am missing the **Ban Members** permission.')], ephemeral: true });
      }

      const targetUser = await ctx.getUser('user', 0);
      if (!targetUser) {
        return ctx.reply({ embeds: [errorEmbed('Usage: `softban <@user|id> [reason]`')], ephemeral: true });
      }
      if (targetUser.id === ctx.user.id) {
        return ctx.reply({ embeds: [errorEmbed('You cannot softban yourself.')], ephemeral: true });
      }
      if (targetUser.id === client.user.id) {
        return ctx.reply({ embeds: [errorEmbed('I cannot softban myself.')], ephemeral: true });
      }
      if (targetUser.id === guild.ownerId) {
        return ctx.reply({ embeds: [errorEmbed('You cannot softban the server owner.')], ephemeral: true });
      }

      const targetMember = await guild.members.fetch(targetUser.id).catch(() => null);
      if (targetMember) {
        const err = checkModHierarchy(ctx, targetMember, 'softban');
        if (err) return ctx.reply({ embeds: [errorEmbed(err)], ephemeral: true });
      }

      const days = ctx.isSlash ? (ctx.getInteger('days') ?? 7) : 7;
      const reason = ctx.getString('reason', 1, true) || 'Softbanned (message cleanup)';

      try {
        await guild.members.ban(targetUser.id, {
          deleteMessageSeconds: days * 86400,
          reason: `Softban by ${ctx.user.tag}: ${reason}`,
        });
        await guild.members.unban(targetUser.id, `Softban auto-unban by ${ctx.user.tag}`);
      } catch (err) {
        return ctx.reply({ embeds: [errorEmbed(`Failed to softban **${targetUser.tag}**: ${err.message}`)], ephemeral: true });
      }

      await sendModLog(guild, database, {
        action: 'Softban',
        target: targetUser,
        moderator: ctx.user,
        reason,
        extra: `Deleted ${days}d of messages`,
      });

      return ctx.reply({
        embeds: [successEmbed('User Softbanned', `Softbanned **${targetUser.tag}** (\`${targetUser.id}\`) and cleared up to **${days}d** of messages.\n**Reason:** ${reason}`)],
      });
    }

    case 'choose': {
      const raw = ctx.getString('options', 0, true);
      if (!raw) {
        return ctx.reply({ embeds: [errorEmbed('Usage: `choose Option 1 | Option 2 | Option 3`')], ephemeral: true });
      }
      const sep = raw.includes('|') ? '|' : ',';
      const options = raw.split(sep).map(s => s.trim()).filter(Boolean);
      if (options.length < 2) {
        return ctx.reply({ embeds: [errorEmbed('Please provide at least **2** options separated by `|` or `,`.')], ephemeral: true });
      }
      const picked = options[Math.floor(Math.random() * options.length)];
      return ctx.reply({
        embeds: [infoEmbed('Random Choice', `🎯 I choose: **${picked}**`)],
      });
    }

    case 'rps': {
      const rawChoice = ctx.getString('choice', 0)?.toLowerCase();
      const playerKey = rawChoice ? RPS_ALIASES[rawChoice] : null;
      if (!playerKey) {
        return ctx.reply({ embeds: [errorEmbed('Usage: `rps <rock|paper|scissors>` (or `r`, `p`, `s`)')], ephemeral: true });
      }

      const keys = Object.keys(RPS_META);
      const botKey = keys[Math.floor(Math.random() * keys.length)];
      const player = RPS_META[playerKey];
      const bot = RPS_META[botKey];

      let outcome;
      let color;
      if (playerKey === botKey) {
        outcome = "It's a **Tie**!";
        color = COLORS.WARNING;
      } else if (player.beats === botKey) {
        outcome = '**You Win!**';
        color = COLORS.SUCCESS;
      } else {
        outcome = '**I Win!**';
        color = COLORS.ERROR;
      }

      return ctx.reply({
        embeds: [createVexaEmbed({
          title: 'Rock, Paper, Scissors',
          description: `**You:** ${player.emoji} ${player.label}\n**Lune:** ${bot.emoji} ${bot.label}\n\n${outcome}`,
          color,
        })],
      });
    }

    case 'ship': {
      const user1 = await ctx.getUser('user1', 0);
      if (!user1) {
        return ctx.reply({ embeds: [errorEmbed('Usage: `ship <@user1> [@user2]`')], ephemeral: true });
      }
      const user2 = (await ctx.getUser('user2', 1)) || ctx.user;
      const score = computeShipScore(user1.id, user2.id);
      const filled = Math.round(score / 10);
      const bar = `${'█'.repeat(filled)}${'░'.repeat(10 - filled)}`;

      return ctx.reply({
        embeds: [createVexaEmbed({
          title: '💘 Compatibility Meter',
          description: `${user1} + ${user2}\n\n\`[${bar}]\` **${score}%**\n${shipVerdict(score)}`,
          color: score >= 50 ? COLORS.SUCCESS : COLORS.PRIMARY,
        })],
      });
    }

    default:
      return false;
  }
}
