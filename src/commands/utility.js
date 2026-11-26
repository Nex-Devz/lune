import {
  SlashCommandBuilder,
  PermissionFlagsBits,
  ChannelType,
  ActionRowBuilder,
  StringSelectMenuBuilder,
  version as djsVersion,
} from 'discord.js';
import {
  COLORS,
  createVexaEmbed,
  successEmbed,
  errorEmbed,
  infoEmbed,
  formatDuration,
  parseDuration,
} from '../utils/commandHelpers.js';
import { getSnipedMessage } from '../features/snipeCache.js';

const POLL_EMOJIS = ['1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣'];
const EIGHT_BALL_ANSWERS = [
  'It is certain.',
  'Without a doubt.',
  'Yes — definitely.',
  'Most likely.',
  'Outlook good.',
  'Ask again later.',
  'Better not tell you now.',
  'Cannot predict now.',
  'Don\'t count on it.',
  'My sources say no.',
  'Outlook not so good.',
  'Very doubtful.',
];

function safeEvalMath(expr) {
  const cleaned = expr.replace(/\s+/g, '');
  if (!/^[0-9+\-*/().%]+$/.test(cleaned) || /\/\/|\/\*/.test(cleaned) || cleaned.length > 100) {
    return null;
  }
  try {
    const result = Function(`"use strict"; return (${cleaned});`)();
    if (typeof result !== 'number' || !Number.isFinite(result)) return null;
    return result;
  } catch {
    return null;
  }
}

async function resolveLeadingChannel(ctx, args) {
  if (!args.length || !ctx.guild) return { channel: ctx.channel, restArgs: args };
  const match = args[0].match(/^<#(\d{17,20})>$/);
  if (!match) return { channel: ctx.channel, restArgs: args };
  const resolved = await ctx.guild.channels.fetch(match[1]).catch(() => null);
  if (!resolved) return { channel: ctx.channel, restArgs: args };
  return { channel: resolved, restArgs: args.slice(1) };
}

function checkChannelSendPerms(channel, guild, needEmbed = true) {
  if (!channel || !channel.isTextBased()) {
    return 'Target channel must be a text channel.';
  }
  const perms = channel.permissionsFor(guild.members.me);
  const required = [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages];
  if (needEmbed) required.push(PermissionFlagsBits.EmbedLinks);
  if (!perms?.has(required)) {
    return `I am missing permissions to send ${needEmbed ? 'embeds' : 'messages'} in ${channel}.`;
  }
  return null;
}

export const utilityCommands = [
  new SlashCommandBuilder()
    .setName('userinfo')
    .setDescription('View detailed information about a user')
    .addUserOption(o => o.setName('user').setDescription('User to inspect (defaults to you)')),

  new SlashCommandBuilder()
    .setName('serverinfo')
    .setDescription('View information about this server'),

  new SlashCommandBuilder()
    .setName('membercount')
    .setDescription('Show total members, humans, and bots in this server'),

  new SlashCommandBuilder()
    .setName('avatar')
    .setDescription('Get a user\'s profile avatar')
    .addUserOption(o => o.setName('user').setDescription('User to inspect (defaults to you)')),

  new SlashCommandBuilder()
    .setName('banner')
    .setDescription('Get a user\'s profile banner or the server banner')
    .addUserOption(o => o.setName('user').setDescription('User to inspect (leave empty for yours)')),

  new SlashCommandBuilder()
    .setName('roleinfo')
    .setDescription('View information about a role')
    .addRoleOption(o => o.setName('role').setDescription('Role to inspect').setRequired(true)),

  new SlashCommandBuilder()
    .setName('channelinfo')
    .setDescription('View information about a channel')
    .addChannelOption(o => o.setName('channel').setDescription('Channel to inspect (defaults to current)')),

  new SlashCommandBuilder()
    .setName('botinfo')
    .setDescription('View information and stats about Lune'),

  new SlashCommandBuilder()
    .setName('ping')
    .setDescription('Check Lune\'s latency and API response time'),

  new SlashCommandBuilder()
    .setName('uptime')
    .setDescription('Check how long Lune has been online'),

  new SlashCommandBuilder()
    .setName('role')
    .setDescription('Add or remove a role from a member')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
    .addSubcommand(sub => sub
      .setName('add')
      .setDescription('Add a role to a member')
      .addUserOption(o => o.setName('user').setDescription('Target member').setRequired(true))
      .addRoleOption(o => o.setName('role').setDescription('Role to add').setRequired(true)))
    .addSubcommand(sub => sub
      .setName('remove')
      .setDescription('Remove a role from a member')
      .addUserOption(o => o.setName('user').setDescription('Target member').setRequired(true))
      .addRoleOption(o => o.setName('role').setDescription('Role to remove').setRequired(true))),

  new SlashCommandBuilder()
    .setName('poll')
    .setDescription('Create a reaction-based poll')
    .addStringOption(o => o.setName('question').setDescription('Poll question').setRequired(true))
    .addStringOption(o => o.setName('option1').setDescription('First option').setRequired(true))
    .addStringOption(o => o.setName('option2').setDescription('Second option').setRequired(true))
    .addStringOption(o => o.setName('option3').setDescription('Third option'))
    .addStringOption(o => o.setName('option4').setDescription('Fourth option'))
    .addStringOption(o => o.setName('option5').setDescription('Fifth option'))
    .addChannelOption(o => o.setName('channel').setDescription('Channel to post in (defaults to current)').addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)),

  new SlashCommandBuilder()
    .setName('embed')
    .setDescription('Send a custom embed message')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addStringOption(o => o.setName('title').setDescription('Embed title').setRequired(true))
    .addStringOption(o => o.setName('description').setDescription('Embed description').setRequired(true))
    .addStringOption(o => o.setName('color').setDescription('Hex color (e.g. #5865F2)'))
    .addChannelOption(o => o.setName('channel').setDescription('Channel to send to (defaults to current)').addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement))
    .addStringOption(o => o.setName('image_url').setDescription('Optional image URL')),

  new SlashCommandBuilder()
    .setName('announce')
    .setDescription('Post a formatted server announcement')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addStringOption(o => o.setName('title').setDescription('Announcement title').setRequired(true))
    .addStringOption(o => o.setName('message').setDescription('Announcement content').setRequired(true))
    .addChannelOption(o => o.setName('channel').setDescription('Target channel (defaults to current)').addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement))
    .addRoleOption(o => o.setName('ping_role').setDescription('Optional role to mention')),

  new SlashCommandBuilder()
    .setName('say')
    .setDescription('Send a plain message as Lune')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addStringOption(o => o.setName('message').setDescription('Message to send').setRequired(true))
    .addChannelOption(o => o.setName('channel').setDescription('Target channel (defaults to current)').addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)),

  new SlashCommandBuilder()
    .setName('steal')
    .setDescription('Add a custom emoji from another server to this server')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuildExpressions)
    .addStringOption(o => o.setName('emoji').setDescription('Custom emoji to add').setRequired(true))
    .addStringOption(o => o.setName('name').setDescription('Custom name for the emoji')),

  new SlashCommandBuilder()
    .setName('afk')
    .setDescription('Set your AFK status')
    .addStringOption(o => o.setName('reason').setDescription('Reason for going AFK')),

  new SlashCommandBuilder()
    .setName('snipe')
    .setDescription('View the last deleted message in this channel'),

  new SlashCommandBuilder()
    .setName('remind')
    .setDescription('Set a reminder')
    .addStringOption(o => o.setName('duration').setDescription('When to remind (e.g. 10m, 2h, 1d)').setRequired(true))
    .addStringOption(o => o.setName('message').setDescription('What to remind you about').setRequired(true)),

  new SlashCommandBuilder()
    .setName('math')
    .setDescription('Calculate a math expression')
    .addStringOption(o => o.setName('expression').setDescription('e.g. (15 + 5) * 3').setRequired(true)),

  new SlashCommandBuilder()
    .setName('coinflip')
    .setDescription('Flip a coin (Heads or Tails)'),

  new SlashCommandBuilder()
    .setName('roll')
    .setDescription('Roll a dice')
    .addIntegerOption(o => o.setName('sides').setDescription('Number of sides (default 6)').setMinValue(2).setMaxValue(1000)),

  new SlashCommandBuilder()
    .setName('8ball')
    .setDescription('Ask the magic 8-ball a question')
    .addStringOption(o => o.setName('question').setDescription('Your question').setRequired(true)),

  new SlashCommandBuilder()
    .setName('help')
    .setDescription('Browse all Lune commands by category'),
];

export const UTILITY_COMMAND_NAMES = new Set(utilityCommands.map(c => c.name));

export const HELP_CATEGORIES = {
  moderation: {
    label: 'Moderation',
    description: 'Ban, kick, timeout, warn, purge, lock, slowmode, nuke',
    content: [
      '`ban <user> [reason]` — Ban a member',
      '`unban <user_id> [reason]` — Unban a user by ID',
      '`kick <user> [reason]` — Kick a member',
      '`timeout <user> <duration> [reason]` — Timeout (`10m`, `2h`, `7d`)',
      '`untimeout <user> [reason]` — Remove timeout',
      '`warn <user> <reason>` — Warn a member',
      '`warnings <user>` / `clearwarnings <user>` — Manage warnings',
      '`purge <amount> [user]` — Bulk delete up to 100 messages',
      '`channellock` / `channelunlock` — Lock or unlock a channel',
      '`slowmode <seconds> [channel]` — Set channel slowmode',
      '`nickname <user> [nick]` — Change or reset nickname',
      '`nuke` — Recreate channel (with confirmation)',
    ].join('\n'),
  },
  utility: {
    label: 'Utility & Info',
    description: 'Info, roles, polls, embeds, announcements, emoji & math',
    content: [
      '`userinfo [user]` / `serverinfo` / `membercount`',
      '`avatar [user]` / `banner [user]` / `roleinfo <role>` / `channelinfo [channel]`',
      '`botinfo` / `ping` / `uptime`',
      '`role add|remove <user> <role>` — Manage member roles',
      '`poll <question> <opt1> <opt2> ...` — Reaction poll',
      '`embed <title> <desc> [color]` / `announce <title> <msg>` / `say <msg>`',
      '`steal <emoji> [name]` — Add custom emoji to server',
      '`math <expr>` — Safe calculator',
    ].join('\n'),
  },
  community: {
    label: 'Community & Fun',
    description: 'AFK, snipe, reminders, giveaways & mini-games',
    content: [
      '`afk [reason]` — Set AFK status (auto-clears when you speak)',
      '`snipe` — View the last deleted message in channel',
      '`remind <duration> <message>` — Set a persistent reminder',
      '`giveaway start <duration> <winners> <prize>` / `end` / `reroll`',
      '`coinflip` / `roll [sides]` / `8ball <question>`',
    ].join('\n'),
  },
  setup: {
    label: 'Setup, Prefix & Tickets',
    description: 'Setup wizard, custom prefix, no-prefix, AutoMod & tickets',
    content: [
      '`setup` — Interactive setup wizard (Welcome, Logs, Auto-Role, AutoMod)',
      '`prefix set <prefix>` / `prefix reset` — Custom server prefix',
      '`noprefix add|remove|list|server` — Manage no-prefix access',
      '`filter status|toggle|addword|removeword|allowdomain` — Basic AutoMod',
      '`automod` — Native Discord AutoMod dashboard',
      '`ticket-panel` / `ticket open|close|add` — Support tickets',
    ].join('\n'),
  },
  security: {
    label: 'Anti-Nuke Security',
    description: 'Server protection, whitelist, co-owners & lockdown',
    content: [
      '`/antinuke` — Open Lune Anti-Nuke security panel',
      '`/whitelist add|remove|list` — Manage trusted users (`/wl`, `/trust`)',
      '`/coowner add|remove|list` — Manage extra owners',
      '`/lockdown` / `/unlock` — Emergency server-wide lockdown',
    ].join('\n'),
  },
  extra: {
    label: 'Extra & Server Tools',
    description: 'Emojis, roles, boosters, invite, firstmessage, softban & fun',
    content: [
      '`emojis` — View all custom emojis in the server',
      '`roles` — List all server roles',
      '`boosters` — List current server boosters',
      '`invite` — Get Lune\'s invite link',
      '`firstmessage [channel]` — Jump to the first message in a channel',
      '`softban <user> [reason]` — Ban & immediately unban to clear messages',
      '`choose <opt1 | opt2 | ...>` — Pick a random option',
      '`rps <rock|paper|scissors>` — Play Rock, Paper, Scissors',
      '`ship <user1> [user2]` — Check user compatibility',
    ].join('\n'),
  },
};

export async function handleUtilityCommand(ctx, context) {
  const { commandName, guild, client } = ctx;
  const { database } = context;

  switch (commandName) {
    case 'ping': {
      await ctx.reply({ embeds: [infoEmbed('Pinging...', 'Measuring latency...')] });
      const roundtrip = Math.max(1, Date.now() - ctx.createdTimestamp);
      const wsPing = Math.round(client.ws.ping);

      return ctx.editReply({
        embeds: [createVexaEmbed({
          title: 'Pong!',
          color: COLORS.SUCCESS,
          fields: [
            { name: 'Roundtrip Latency', value: `\`${roundtrip}ms\``, inline: true },
            { name: 'WebSocket API', value: `\`${wsPing}ms\``, inline: true },
          ],
        })],
      });
    }

    case 'uptime': {
      const uptimeMs = client.uptime ?? process.uptime() * 1000;
      const startedAt = Math.floor((Date.now() - uptimeMs) / 1000);
      return ctx.reply({
        embeds: [infoEmbed(
          'Bot Uptime',
          `**Online for:** \`${formatDuration(uptimeMs)}\`\n**Started:** <t:${startedAt}:F> (<t:${startedAt}:R>)`
        )],
      });
    }

    case 'botinfo': {
      const uptimeMs = client.uptime ?? process.uptime() * 1000;
      const memMb = (process.memoryUsage().rss / 1024 / 1024).toFixed(1);
      const totalUsers = client.guilds.cache.reduce((acc, g) => acc + (g.memberCount || 0), 0);

      return ctx.reply({
        embeds: [createVexaEmbed({
          title: `${client.user.username} • Bot Info`,
          thumbnail: client.user.displayAvatarURL({ size: 256 }),
          color: COLORS.PRIMARY,
          fields: [
            { name: 'Servers', value: `\`${client.guilds.cache.size}\``, inline: true },
            { name: 'Total Members', value: `\`${totalUsers.toLocaleString()}\``, inline: true },
            { name: 'WebSocket Ping', value: `\`${Math.round(client.ws.ping)}ms\``, inline: true },
            { name: 'Uptime', value: `\`${formatDuration(uptimeMs)}\``, inline: true },
            { name: 'Memory (RSS)', value: `\`${memMb} MB\``, inline: true },
            { name: 'Runtime', value: `Node \`${process.version}\` • djs \`v${djsVersion}\``, inline: true },
          ],
        })],
      });
    }

    case 'avatar': {
      const target = await ctx.getUser('user', 0, { fallbackToSelf: true });
      const url = target.displayAvatarURL({ size: 1024, extension: 'png' });
      const webp = target.displayAvatarURL({ size: 1024, extension: 'webp' });
      return ctx.reply({
        embeds: [createVexaEmbed({
          title: `${target.tag}'s Avatar`,
          description: `[PNG](${url}) • [WEBP](${webp})`,
          image: target.displayAvatarURL({ size: 1024 }),
          color: COLORS.PRIMARY,
        })],
      });
    }

    case 'banner': {
      const target = await ctx.getUser('user', 0, { fallbackToSelf: true });
      const fetched = await client.users.fetch(target.id, { force: true }).catch(() => target);
      const bannerUrl = fetched.bannerURL({ size: 1024 });
      if (!bannerUrl) {
        return ctx.reply({ embeds: [infoEmbed(`${fetched.tag}'s Banner`, 'This user does not have a profile banner.')], ephemeral: true });
      }
      return ctx.reply({
        embeds: [createVexaEmbed({
          title: `${fetched.tag}'s Banner`,
          image: bannerUrl,
          color: COLORS.PRIMARY,
        })],
      });
    }

    case 'userinfo': {
      const targetUser = await ctx.getUser('user', 0, { fallbackToSelf: true });
      const targetMember = guild ? await guild.members.fetch(targetUser.id).catch(() => null) : null;

      const createdTs = Math.floor(targetUser.createdTimestamp / 1000);
      const fields = [
        { name: 'User', value: `${targetUser} (\`${targetUser.tag}\`)`, inline: true },
        { name: 'ID', value: `\`${targetUser.id}\``, inline: true },
        { name: 'Bot', value: targetUser.bot ? 'Yes' : 'No', inline: true },
        { name: 'Account Created', value: `<t:${createdTs}:F> (<t:${createdTs}:R>)`, inline: false },
      ];

      if (targetMember) {
        const joinedTs = Math.floor(targetMember.joinedTimestamp / 1000);
        const roles = targetMember.roles.cache
          .filter(r => r.id !== guild.id)
          .sort((a, b) => b.position - a.position)
          .map(r => r.toString());
        const roleDisplay = roles.length
          ? (roles.slice(0, 15).join(' ') + (roles.length > 15 ? ` +${roles.length - 15} more` : ''))
          : 'None';

        fields.push(
          { name: 'Joined Server', value: `<t:${joinedTs}:F> (<t:${joinedTs}:R>)`, inline: false },
          { name: 'Highest Role', value: `${targetMember.roles.highest}`, inline: true },
          { name: `Roles (${roles.length})`, value: roleDisplay, inline: false },
        );
      }

      return ctx.reply({
        embeds: [createVexaEmbed({
          title: 'User Information',
          thumbnail: targetUser.displayAvatarURL({ size: 256 }),
          color: targetMember?.displayColor || COLORS.PRIMARY,
          fields,
        })],
      });
    }

    case 'serverinfo': {
      if (!guild) {
        return ctx.reply({ embeds: [errorEmbed('This command can only be used inside a server.')], ephemeral: true });
      }
      const owner = await guild.fetchOwner().catch(() => null);
      const createdTs = Math.floor(guild.createdTimestamp / 1000);

      return ctx.reply({
        embeds: [createVexaEmbed({
          title: guild.name,
          thumbnail: guild.iconURL({ size: 256 }) || undefined,
          color: COLORS.PRIMARY,
          fields: [
            { name: 'Server ID', value: `\`${guild.id}\``, inline: true },
            { name: 'Owner', value: owner ? `${owner.user.tag}` : `<@${guild.ownerId}>`, inline: true },
            { name: 'Members', value: `\`${guild.memberCount}\``, inline: true },
            { name: 'Channels', value: `\`${guild.channels.cache.size}\``, inline: true },
            { name: 'Roles', value: `\`${guild.roles.cache.size}\``, inline: true },
            { name: 'Boosts', value: `Tier ${guild.premiumTier} (${guild.premiumSubscriptionCount || 0})`, inline: true },
            { name: 'Created', value: `<t:${createdTs}:F> (<t:${createdTs}:R>)`, inline: false },
          ],
        })],
      });
    }

    case 'membercount': {
      if (!guild) {
        return ctx.reply({ embeds: [errorEmbed('This command can only be used inside a server.')], ephemeral: true });
      }
      const cachedBots = guild.members.cache.filter(m => m.user.bot).size;
      const total = guild.memberCount;
      const humans = Math.max(0, total - cachedBots);
      return ctx.reply({
        embeds: [infoEmbed(`${guild.name} • Member Count`, null, [
          { name: 'Total Members', value: `\`${total.toLocaleString()}\``, inline: true },
          { name: 'Humans (est.)', value: `\`${humans.toLocaleString()}\``, inline: true },
          { name: 'Cached Bots', value: `\`${cachedBots.toLocaleString()}\``, inline: true },
        ])],
      });
    }

    case 'roleinfo': {
      if (!guild) {
        return ctx.reply({ embeds: [errorEmbed('This command can only be used inside a server.')], ephemeral: true });
      }
      const role = await ctx.getRole('role', 0);
      if (!role) {
        return ctx.reply({ embeds: [errorEmbed('Usage: `roleinfo <@role|id|name>`')], ephemeral: true });
      }
      const createdTs = Math.floor(role.createdTimestamp / 1000);
      return ctx.reply({
        embeds: [createVexaEmbed({
          title: `Role Info • ${role.name}`,
          color: role.color || COLORS.PRIMARY,
          fields: [
            { name: 'ID', value: `\`${role.id}\``, inline: true },
            { name: 'Color', value: `\`${role.hexColor}\``, inline: true },
            { name: 'Members (cached)', value: `\`${role.members.size}\``, inline: true },
            { name: 'Position', value: `\`${role.position}\``, inline: true },
            { name: 'Hoisted', value: role.hoist ? 'Yes' : 'No', inline: true },
            { name: 'Mentionable', value: role.mentionable ? 'Yes' : 'No', inline: true },
            { name: 'Created', value: `<t:${createdTs}:R>`, inline: false },
          ],
        })],
      });
    }

    case 'channelinfo': {
      if (!guild) {
        return ctx.reply({ embeds: [errorEmbed('This command can only be used inside a server.')], ephemeral: true });
      }
      const channel = (await ctx.getChannel('channel', 0)) || ctx.channel;
      const createdTs = Math.floor(channel.createdTimestamp / 1000);
      return ctx.reply({
        embeds: [infoEmbed(`Channel Info • #${channel.name}`, channel.topic || '*No topic set*', [
          { name: 'ID', value: `\`${channel.id}\``, inline: true },
          { name: 'Slowmode', value: `\`${channel.rateLimitPerUser || 0}s\``, inline: true },
          { name: 'NSFW', value: channel.nsfw ? 'Yes' : 'No', inline: true },
          { name: 'Created', value: `<t:${createdTs}:R>`, inline: true },
        ])],
      });
    }

    case 'role': {
      if (!guild) {
        return ctx.reply({ embeds: [errorEmbed('This command can only be used inside a server.')], ephemeral: true });
      }
      if (!ctx.member.permissions.has(PermissionFlagsBits.ManageRoles)) {
        return ctx.reply({ embeds: [errorEmbed('You need the **Manage Roles** permission.')], ephemeral: true });
      }
      if (!guild.members.me.permissions.has(PermissionFlagsBits.ManageRoles)) {
        return ctx.reply({ embeds: [errorEmbed('I am missing the **Manage Roles** permission.')], ephemeral: true });
      }

      const sub = ctx.getSubcommand();
      if (sub !== 'add' && sub !== 'remove') {
        return ctx.reply({ embeds: [errorEmbed('Usage: `role add <@user> <@role>` or `role remove <@user> <@role>`')], ephemeral: true });
      }
      const targetUser = await ctx.getUser('user', 1);
      const role = await ctx.getRole('role', 2);
      const targetMember = targetUser ? await guild.members.fetch(targetUser.id).catch(() => null) : null;

      if (!targetMember || !role) {
        return ctx.reply({ embeds: [errorEmbed('Could not find that member or role.')], ephemeral: true });
      }
      if (role.managed || role.id === guild.id) {
        return ctx.reply({ embeds: [errorEmbed('That role cannot be manually assigned.')], ephemeral: true });
      }
      const isOwner = ctx.user.id === guild.ownerId;
      if (!isOwner && ctx.member.roles.highest.position <= role.position) {
        return ctx.reply({ embeds: [errorEmbed('You cannot manage a role equal to or higher than your highest role.')], ephemeral: true });
      }
      if (guild.members.me.roles.highest.position <= role.position) {
        return ctx.reply({ embeds: [errorEmbed('I cannot manage a role equal to or higher than my highest role.')], ephemeral: true });
      }

      try {
        if (sub === 'add') {
          if (targetMember.roles.cache.has(role.id)) {
            return ctx.reply({ embeds: [errorEmbed(`${targetUser} already has ${role}.`)], ephemeral: true });
          }
          await targetMember.roles.add(role, `Added by ${ctx.user.tag}`);
          return ctx.reply({ embeds: [successEmbed('Role Added', `Added ${role} to **${targetUser.tag}**.`)] });
        }

        if (!targetMember.roles.cache.has(role.id)) {
          return ctx.reply({ embeds: [errorEmbed(`${targetUser} does not have ${role}.`)], ephemeral: true });
        }
        await targetMember.roles.remove(role, `Removed by ${ctx.user.tag}`);
        return ctx.reply({ embeds: [successEmbed('Role Removed', `Removed ${role} from **${targetUser.tag}**.`)] });
      } catch (err) {
        return ctx.reply({ embeds: [errorEmbed(`Failed to update role: ${err.message}`)], ephemeral: true });
      }
    }

    case 'poll': {
      if (!guild) {
        return ctx.reply({ embeds: [errorEmbed('This command can only be used inside a server.')], ephemeral: true });
      }
      let question;
      let options;
      let channel = ctx.channel;

      if (ctx.isSlash) {
        question = ctx.getString('question');
        options = [
          ctx.getString('option1'),
          ctx.getString('option2'),
          ctx.getString('option3'),
          ctx.getString('option4'),
          ctx.getString('option5'),
        ].filter(Boolean);
        channel = (await ctx.getChannel('channel')) || ctx.channel;
      } else {
        const resolved = await resolveLeadingChannel(ctx, ctx.args);
        channel = resolved.channel;
        const raw = resolved.restArgs.join(' ').split('|').map(s => s.trim()).filter(Boolean);
        if (raw.length < 3) {
          return ctx.reply({ embeds: [errorEmbed('Prefix usage: `poll [#channel] Question | Option 1 | Option 2 [| Option 3]`')], ephemeral: true });
        }
        question = raw[0];
        options = raw.slice(1, 6);
      }

      if (question.length > 250) {
        return ctx.reply({ embeds: [errorEmbed('Poll question must be 250 characters or fewer.')], ephemeral: true });
      }
      const permErr = checkChannelSendPerms(channel, guild, true);
      if (permErr) {
        return ctx.reply({ embeds: [errorEmbed(permErr)], ephemeral: true });
      }

      const lines = options.map((opt, idx) => `${POLL_EMOJIS[idx]}  ${opt}`);
      const embed = createVexaEmbed({
        title: `📊 ${question}`,
        description: `${lines.join('\n\n')}\n\n*Poll started by ${ctx.user}*`,
        color: COLORS.PRIMARY,
      });

      const msg = await channel.send({ embeds: [embed] });
      for (let i = 0; i < options.length; i++) {
        await msg.react(POLL_EMOJIS[i]).catch(() => {});
      }

      return ctx.reply({ embeds: [successEmbed('Poll Created', `Posted poll in ${channel}.`)], ephemeral: true });
    }

    case 'embed': {
      if (!guild) return ctx.reply({ embeds: [errorEmbed('Server-only command.')], ephemeral: true });
      if (!ctx.member.permissions.has(PermissionFlagsBits.ManageMessages)) {
        return ctx.reply({ embeds: [errorEmbed('You need the **Manage Messages** permission.')], ephemeral: true });
      }

      let title;
      let description;
      let colorInput;
      let channel = ctx.channel;
      let imageUrl = null;

      if (ctx.isSlash) {
        title = ctx.getString('title');
        description = ctx.getString('description')?.replace(/\\n/g, '\n');
        colorInput = ctx.getString('color');
        channel = (await ctx.getChannel('channel')) || ctx.channel;
        imageUrl = ctx.getString('image_url');
      } else {
        const resolved = await resolveLeadingChannel(ctx, ctx.args);
        channel = resolved.channel;
        const parts = resolved.restArgs.join(' ').split('|').map(s => s.trim());
        if (parts.length < 2 || !parts[0] || !parts[1]) {
          return ctx.reply({ embeds: [errorEmbed('Prefix usage: `embed [#channel] Title | Description [| #color] [| image_url]`')], ephemeral: true });
        }
        title = parts[0];
        description = parts[1].replace(/\\n/g, '\n');
        colorInput = parts[2] || null;
        imageUrl = parts[3] || null;
      }

      if (title.length > 256 || description.length > 4096) {
        return ctx.reply({ embeds: [errorEmbed('Embed title (max 256) or description (max 4096) is too long.')], ephemeral: true });
      }
      const permErr = checkChannelSendPerms(channel, guild, true);
      if (permErr) {
        return ctx.reply({ embeds: [errorEmbed(permErr)], ephemeral: true });
      }

      let color = COLORS.PRIMARY;
      if (colorInput) {
        const cleaned = colorInput.replace('#', '').trim();
        if (!/^[0-9a-fA-F]{6}$/.test(cleaned)) {
          return ctx.reply({ embeds: [errorEmbed('Invalid hex color. Use format like `#5865F2`.')], ephemeral: true });
        }
        color = parseInt(cleaned, 16);
      }

      if (imageUrl && !/^https?:\/\//i.test(imageUrl)) {
        return ctx.reply({ embeds: [errorEmbed('Image URL must start with `http://` or `https://`.')], ephemeral: true });
      }

      const embed = createVexaEmbed({ title, description, color, image: imageUrl || undefined });
      await channel.send({ embeds: [embed] });

      return ctx.reply({ embeds: [successEmbed('Embed Sent', `Custom embed posted in ${channel}.`)], ephemeral: true });
    }

    case 'announce': {
      if (!guild) return ctx.reply({ embeds: [errorEmbed('Server-only command.')], ephemeral: true });
      if (!ctx.member.permissions.has(PermissionFlagsBits.ManageGuild)) {
        return ctx.reply({ embeds: [errorEmbed('You need the **Manage Server** permission.')], ephemeral: true });
      }

      let title;
      let message;
      let channel = ctx.channel;
      let pingRole = null;

      if (ctx.isSlash) {
        title = ctx.getString('title');
        message = ctx.getString('message')?.replace(/\\n/g, '\n');
        channel = (await ctx.getChannel('channel')) || ctx.channel;
        pingRole = await ctx.getRole('ping_role');
      } else {
        const resolved = await resolveLeadingChannel(ctx, ctx.args);
        channel = resolved.channel;
        const parts = resolved.restArgs.join(' ').split('|').map(s => s.trim());
        if (parts.length < 2 || !parts[0] || !parts[1]) {
          return ctx.reply({ embeds: [errorEmbed('Prefix usage: `announce [#channel] Title | Message [| @role]`')], ephemeral: true });
        }
        title = parts[0];
        message = parts[1].replace(/\\n/g, '\n');
        if (parts[2]) {
          const roleId = parts[2].replace(/[<@&>]/g, '').trim();
          pingRole = /^\d{17,20}$/.test(roleId)
            ? await guild.roles.fetch(roleId).catch(() => null)
            : guild.roles.cache.find(r => r.name.toLowerCase() === parts[2].toLowerCase()) || null;
        }
      }

      if (title.length > 250 || message.length > 4096) {
        return ctx.reply({ embeds: [errorEmbed('Announcement title (max 250) or message (max 4096) is too long.')], ephemeral: true });
      }
      const permErr = checkChannelSendPerms(channel, guild, true);
      if (permErr) {
        return ctx.reply({ embeds: [errorEmbed(permErr)], ephemeral: true });
      }

      const embed = createVexaEmbed({
        title: `📢 ${title}`,
        description: message,
        color: COLORS.PRIMARY,
      });

      const payload = {
        embeds: [embed],
        allowedMentions: pingRole ? { roles: [pingRole.id] } : { parse: [] },
      };
      if (pingRole) payload.content = `${pingRole}`;

      await channel.send(payload);
      return ctx.reply({ embeds: [successEmbed('Announcement Posted', `Announcement sent to ${channel}.`)], ephemeral: true });
    }

    case 'say': {
      if (!guild) return ctx.reply({ embeds: [errorEmbed('Server-only command.')], ephemeral: true });
      if (!ctx.member.permissions.has(PermissionFlagsBits.ManageMessages)) {
        return ctx.reply({ embeds: [errorEmbed('You need the **Manage Messages** permission.')], ephemeral: true });
      }
      let channel = ctx.channel;
      let text;
      if (ctx.isSlash) {
        text = ctx.getString('message');
        channel = (await ctx.getChannel('channel')) || ctx.channel;
      } else {
        const resolved = await resolveLeadingChannel(ctx, ctx.args);
        channel = resolved.channel;
        text = resolved.restArgs.join(' ').trim();
      }
      if (!text) return ctx.reply({ embeds: [errorEmbed('Usage: `say [#channel] <message>`')], ephemeral: true });
      if (text.length > 2000) return ctx.reply({ embeds: [errorEmbed('Message must be 2000 characters or fewer.')], ephemeral: true });

      const permErr = checkChannelSendPerms(channel, guild, false);
      if (permErr) {
        return ctx.reply({ embeds: [errorEmbed(permErr)], ephemeral: true });
      }

      await channel.send({ content: text, allowedMentions: { parse: [] } });
      if (ctx.isSlash) {
        return ctx.reply({ embeds: [successEmbed('Message Sent', `Sent message to ${channel}.`)], ephemeral: true });
      }
      await ctx.message?.delete().catch(() => {});
      return;
    }

    case 'steal': {
      if (!guild) return ctx.reply({ embeds: [errorEmbed('Server-only command.')], ephemeral: true });
      if (!ctx.member.permissions.has(PermissionFlagsBits.ManageGuildExpressions)) {
        return ctx.reply({ embeds: [errorEmbed('You need the **Manage Expressions** permission.')], ephemeral: true });
      }
      if (!guild.members.me.permissions.has(PermissionFlagsBits.ManageGuildExpressions)) {
        return ctx.reply({ embeds: [errorEmbed('I am missing the **Manage Expressions** permission.')], ephemeral: true });
      }
      const rawEmoji = ctx.getString('emoji', 0);
      const match = rawEmoji?.match(/^<(a?):([a-zA-Z0-9_]+):(\d+)>$/);
      if (!match) {
        return ctx.reply({ embeds: [errorEmbed('Provide a valid custom Discord emoji (e.g. `steal <:name:123456> [new_name]`).')], ephemeral: true });
      }
      const [, animated, origName, emojiId] = match;
      let name = (ctx.getString('name', 1) || origName).replace(/[^a-zA-Z0-9_]/g, '').slice(0, 32);
      if (name.length < 2) name = 'emoji';
      const url = `https://cdn.discordapp.com/emojis/${emojiId}.${animated ? 'gif' : 'png'}?size=128`;

      try {
        const created = await guild.emojis.create({ attachment: url, name, reason: `Added by ${ctx.user.tag}` });
        return ctx.reply({ embeds: [successEmbed('Emoji Added', `Added ${created} (\`:${created.name}:\`) to the server!`)] });
      } catch (err) {
        return ctx.reply({ embeds: [errorEmbed(`Failed to add emoji: ${err.message}`)], ephemeral: true });
      }
    }

    case 'afk': {
      if (!guild) return ctx.reply({ embeds: [errorEmbed('Server-only command.')], ephemeral: true });
      const reason = (ctx.getString('reason', 0, true) || 'AFK').slice(0, 200);
      database.setAfk(guild.id, ctx.user.id, reason);
      return ctx.reply({
        embeds: [infoEmbed('AFK Set', `${ctx.user} is now AFK: **${reason}**`)],
      });
    }

    case 'snipe': {
      if (!guild) return ctx.reply({ embeds: [errorEmbed('Server-only command.')], ephemeral: true });
      const sniped = getSnipedMessage(ctx.channel.id);
      if (!sniped) {
        return ctx.reply({ embeds: [infoEmbed('Nothing to Snipe', 'No recently deleted messages in this channel.')], ephemeral: true });
      }
      const ts = Math.floor(sniped.deletedAt / 1000);
      const desc = [
        sniped.content || '*[No text content]*',
        sniped.attachments.length ? `\n**Attachments:**\n${sniped.attachments.join('\n')}` : '',
        `\n*Deleted <t:${ts}:R>*`,
      ].filter(Boolean).join('\n');

      return ctx.reply({
        embeds: [createVexaEmbed({
          title: `Sniped Message • ${sniped.authorTag}`,
          description: desc,
          thumbnail: sniped.authorAvatar || undefined,
          color: COLORS.INFO,
        })],
      });
    }

    case 'remind': {
      const durationStr = ctx.getString('duration', 0);
      const msg = ctx.getString('message', 1, true);
      const ms = parseDuration(durationStr);
      if (!ms || !msg) {
        return ctx.reply({ embeds: [errorEmbed('Usage: `remind <duration> <message>` (e.g. `remind 15m Check oven`)')], ephemeral: true });
      }
      if (msg.length > 1000) {
        return ctx.reply({ embeds: [errorEmbed('Reminder message must be 1000 characters or fewer.')], ephemeral: true });
      }
      if (ms > 30 * 24 * 60 * 60 * 1000) {
        return ctx.reply({ embeds: [errorEmbed('Reminders can be at most `30d` in the future.')], ephemeral: true });
      }
      const remindAt = new Date(Date.now() + ms).toISOString();
      database.createReminder({
        guildId: guild?.id || null,
        channelId: ctx.channel.id,
        userId: ctx.user.id,
        message: msg,
        remindAt,
      });
      const ts = Math.floor((Date.now() + ms) / 1000);
      return ctx.reply({
        embeds: [successEmbed('Reminder Set', `I will remind you <t:${ts}:R> (<t:${ts}:T>):\n> ${msg}`)],
      });
    }

    case 'math': {
      const expr = ctx.getString('expression', 0, true);
      if (!expr) return ctx.reply({ embeds: [errorEmbed('Usage: `math <expression>` (e.g. `math (10 + 5) * 2`)')], ephemeral: true });
      const result = safeEvalMath(expr);
      if (result === null) {
        return ctx.reply({ embeds: [errorEmbed('Invalid math expression. Only numbers and `+ - * / % ( )` are allowed.')], ephemeral: true });
      }
      return ctx.reply({
        embeds: [infoEmbed('Calculator', `**Expression:** \`${expr}\`\n**Result:** \`${result}\``)],
      });
    }

    case 'coinflip': {
      const result = Math.random() < 0.5 ? 'Heads' : 'Tails';
      return ctx.reply({ embeds: [infoEmbed('Coin Flip', `🪙 The coin landed on **${result}**!`)] });
    }

    case 'roll': {
      const parsedSides = ctx.getInteger('sides', 0);
      if (!ctx.isSlash && ctx.args[0] !== undefined && parsedSides === null) {
        return ctx.reply({ embeds: [errorEmbed('Sides must be a whole number between `2` and `1000`.')], ephemeral: true });
      }
      const sides = parsedSides ?? 6;
      if (sides < 2 || sides > 1000) {
        return ctx.reply({ embeds: [errorEmbed('Sides must be between `2` and `1000`.')], ephemeral: true });
      }
      const rolled = Math.floor(Math.random() * sides) + 1;
      return ctx.reply({ embeds: [infoEmbed('Dice Roll', `🎲 You rolled **${rolled}** (1–${sides})`)] });
    }

    case '8ball': {
      const question = ctx.getString('question', 0, true);
      if (!question) return ctx.reply({ embeds: [errorEmbed('Usage: `8ball <question>`')], ephemeral: true });
      const answer = EIGHT_BALL_ANSWERS[Math.floor(Math.random() * EIGHT_BALL_ANSWERS.length)];
      return ctx.reply({
        embeds: [infoEmbed('Magic 8-Ball', `**Question:** ${question}\n**Answer:** 🎱 ${answer}`)],
      });
    }

    case 'help': {
      const settings = guild ? database.getGuildSettings(guild.id) : { prefix: '&' };
      const prefix = settings.prefix || '&';

      const embed = createVexaEmbed({
        title: 'Lune • Command Guide',
        description: [
          `Works with **Slash** (\`/\`), **Prefix** (\`${prefix}\`), **Mention** (\`@${client.user.username}\`), and **No-Prefix** (when enabled).`,
          'Select a category below to browse commands.',
        ].join('\n'),
        thumbnail: client.user.displayAvatarURL({ size: 256 }),
        color: COLORS.PRIMARY,
        fields: Object.values(HELP_CATEGORIES).map(cat => ({
          name: cat.label,
          value: cat.description,
          inline: true,
        })),
      });

      const select = new StringSelectMenuBuilder()
        .setCustomId('lune_help_select')
        .setPlaceholder('Choose a command category...')
        .addOptions(
          Object.entries(HELP_CATEGORIES).map(([key, cat]) => ({
            label: cat.label,
            description: cat.description.slice(0, 100),
            value: key,
          }))
        );

      return ctx.reply({
        embeds: [embed],
        components: [new ActionRowBuilder().addComponents(select)],
        ephemeral: true,
      });
    }

    default:
      return false;
  }
}

export async function handleHelpSelect(interaction) {
  if (!interaction.isStringSelectMenu() || interaction.customId !== 'lune_help_select') {
    return false;
  }
  const key = interaction.values[0];
  const cat = HELP_CATEGORIES[key];
  if (!cat) return false;

  const embed = createVexaEmbed({
    title: `Lune Help • ${cat.label}`,
    description: cat.content,
    color: COLORS.PRIMARY,
  });

  await interaction.update({ embeds: [embed] });
  return true;
}
