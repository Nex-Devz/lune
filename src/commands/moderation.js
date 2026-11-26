import {
  SlashCommandBuilder,
  PermissionFlagsBits,
  ChannelType,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
} from 'discord.js';
import {
  successEmbed,
  errorEmbed,
  infoEmbed,
  checkModHierarchy,
  parseDuration,
  formatDuration,
  sendModLog,
} from '../utils/commandHelpers.js';

const MAX_TIMEOUT_MS = 28 * 24 * 60 * 60 * 1000;

export const moderationCommands = [
  new SlashCommandBuilder()
    .setName('ban')
    .setDescription('Ban a member from the server')
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
    .addUserOption(o => o.setName('user').setDescription('User to ban').setRequired(true))
    .addStringOption(o => o.setName('reason').setDescription('Reason for the ban'))
    .addIntegerOption(o => o.setName('delete_days').setDescription('Delete message history (0-7 days)').setMinValue(0).setMaxValue(7)),

  new SlashCommandBuilder()
    .setName('unban')
    .setDescription('Unban a user by their ID')
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
    .addStringOption(o => o.setName('user_id').setDescription('Discord User ID to unban').setRequired(true))
    .addStringOption(o => o.setName('reason').setDescription('Reason for unbanning')),

  new SlashCommandBuilder()
    .setName('kick')
    .setDescription('Kick a member from the server')
    .setDefaultMemberPermissions(PermissionFlagsBits.KickMembers)
    .addUserOption(o => o.setName('user').setDescription('Member to kick').setRequired(true))
    .addStringOption(o => o.setName('reason').setDescription('Reason for the kick')),

  new SlashCommandBuilder()
    .setName('timeout')
    .setDescription('Timeout (mute) a member for a duration')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption(o => o.setName('user').setDescription('Member to timeout').setRequired(true))
    .addStringOption(o => o.setName('duration').setDescription('Duration (e.g. 10m, 1h, 1d, max 28d)').setRequired(true))
    .addStringOption(o => o.setName('reason').setDescription('Reason for the timeout')),

  new SlashCommandBuilder()
    .setName('untimeout')
    .setDescription('Remove timeout from a member')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption(o => o.setName('user').setDescription('Member to untimeout').setRequired(true))
    .addStringOption(o => o.setName('reason').setDescription('Reason for removing timeout')),

  new SlashCommandBuilder()
    .setName('warn')
    .setDescription('Warn a member')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption(o => o.setName('user').setDescription('Member to warn').setRequired(true))
    .addStringOption(o => o.setName('reason').setDescription('Reason for the warning').setRequired(true)),

  new SlashCommandBuilder()
    .setName('warnings')
    .setDescription('View warnings for a member')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption(o => o.setName('user').setDescription('Member to check').setRequired(true)),

  new SlashCommandBuilder()
    .setName('clearwarnings')
    .setDescription('Clear all warnings for a member')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption(o => o.setName('user').setDescription('Member whose warnings to clear').setRequired(true)),

  new SlashCommandBuilder()
    .setName('purge')
    .setDescription('Bulk delete messages in this channel')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addIntegerOption(o => o.setName('amount').setDescription('Number of messages to delete (1-100)').setMinValue(1).setMaxValue(100).setRequired(true))
    .addUserOption(o => o.setName('user').setDescription('Only delete messages from this user')),

  new SlashCommandBuilder()
    .setName('channellock')
    .setDescription('Lock a channel so @everyone cannot send messages')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
    .addChannelOption(o => o.setName('channel').setDescription('Channel to lock (defaults to current)').addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement))
    .addStringOption(o => o.setName('reason').setDescription('Reason for locking')),

  new SlashCommandBuilder()
    .setName('channelunlock')
    .setDescription('Unlock a channel so @everyone can send messages again')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
    .addChannelOption(o => o.setName('channel').setDescription('Channel to unlock (defaults to current)').addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement))
    .addStringOption(o => o.setName('reason').setDescription('Reason for unlocking')),

  new SlashCommandBuilder()
    .setName('slowmode')
    .setDescription('Set or disable slowmode in a channel')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
    .addIntegerOption(o => o.setName('seconds').setDescription('Slowmode delay in seconds (0 to disable, max 21600)').setMinValue(0).setMaxValue(21600).setRequired(true))
    .addChannelOption(o => o.setName('channel').setDescription('Channel to update (defaults to current)').addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)),

  new SlashCommandBuilder()
    .setName('nickname')
    .setDescription('Change or reset a member\'s nickname')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageNicknames)
    .addUserOption(o => o.setName('user').setDescription('Member to update').setRequired(true))
    .addStringOption(o => o.setName('nick').setDescription('New nickname (leave empty to reset)').setMaxLength(32)),

  new SlashCommandBuilder()
    .setName('nuke')
    .setDescription('Clone and recreate this channel to clear all messages')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels),
];

export const MODERATION_COMMAND_NAMES = new Set(moderationCommands.map(c => c.name));

export async function handleModerationCommand(ctx, context) {
  const { commandName, guild, member } = ctx;
  const { database } = context;

  if (!guild) {
    return ctx.reply({ embeds: [errorEmbed('This command can only be used inside a server.')], ephemeral: true });
  }

  switch (commandName) {
    case 'ban': {
      if (!member.permissions.has(PermissionFlagsBits.BanMembers)) {
        return ctx.reply({ embeds: [errorEmbed('You need the **Ban Members** permission.')], ephemeral: true });
      }
      if (!guild.members.me.permissions.has(PermissionFlagsBits.BanMembers)) {
        return ctx.reply({ embeds: [errorEmbed('I am missing the **Ban Members** permission.')], ephemeral: true });
      }
      const targetUser = await ctx.getUser('user', 0);
      if (!targetUser) {
        return ctx.reply({ embeds: [errorEmbed('Usage: `ban <@user|id> [reason]`')], ephemeral: true });
      }
      const reason = ctx.getString('reason', 1, true) || 'No reason provided';
      const deleteDays = ctx.isSlash ? (ctx.getInteger('delete_days') ?? 0) : 0;

      const targetMember = await guild.members.fetch(targetUser.id).catch(() => null);
      if (targetMember) {
        const err = checkModHierarchy(ctx, targetMember, 'ban');
        if (err) return ctx.reply({ embeds: [errorEmbed(err)], ephemeral: true });
      } else if (targetUser.id === ctx.user.id || targetUser.id === ctx.client.user.id) {
        return ctx.reply({ embeds: [errorEmbed('You cannot ban yourself or the bot.')], ephemeral: true });
      }

      await guild.members.ban(targetUser.id, {
        deleteMessageSeconds: deleteDays * 86400,
        reason: `${reason} (by ${ctx.user.tag})`,
      });

      await sendModLog(guild, database, {
        action: 'Ban',
        target: targetUser,
        moderator: ctx.user,
        reason,
        extra: deleteDays > 0 ? `Deleted ${deleteDays}d of messages` : null,
      });

      return ctx.reply({
        embeds: [successEmbed('Member Banned', `**${targetUser.tag}** (\`${targetUser.id}\`) has been banned.\n**Reason:** ${reason}`)],
      });
    }

    case 'unban': {
      if (!member.permissions.has(PermissionFlagsBits.BanMembers)) {
        return ctx.reply({ embeds: [errorEmbed('You need the **Ban Members** permission.')], ephemeral: true });
      }
      if (!guild.members.me.permissions.has(PermissionFlagsBits.BanMembers)) {
        return ctx.reply({ embeds: [errorEmbed('I am missing the **Ban Members** permission.')], ephemeral: true });
      }
      const rawId = ctx.getString('user_id', 0);
      const userId = rawId?.replace(/[<@!>]/g, '').trim();
      if (!userId || !/^\d{17,20}$/.test(userId)) {
        return ctx.reply({ embeds: [errorEmbed('Please provide a valid Discord User ID. Usage: `unban <user_id> [reason]`')], ephemeral: true });
      }
      const reason = ctx.getString('reason', 1, true) || 'No reason provided';

      const ban = await guild.bans.fetch(userId).catch(() => null);
      if (!ban) {
        return ctx.reply({ embeds: [errorEmbed(`User \`${userId}\` is not banned in this server.`)], ephemeral: true });
      }

      await guild.members.unban(userId, `${reason} (by ${ctx.user.tag})`);
      await sendModLog(guild, database, {
        action: 'Unban',
        target: ban.user,
        moderator: ctx.user,
        reason,
      });

      return ctx.reply({
        embeds: [successEmbed('User Unbanned', `**${ban.user.tag}** (\`${userId}\`) has been unbanned.\n**Reason:** ${reason}`)],
      });
    }

    case 'kick': {
      if (!member.permissions.has(PermissionFlagsBits.KickMembers)) {
        return ctx.reply({ embeds: [errorEmbed('You need the **Kick Members** permission.')], ephemeral: true });
      }
      if (!guild.members.me.permissions.has(PermissionFlagsBits.KickMembers)) {
        return ctx.reply({ embeds: [errorEmbed('I am missing the **Kick Members** permission.')], ephemeral: true });
      }
      const targetUser = await ctx.getUser('user', 0);
      if (!targetUser) {
        return ctx.reply({ embeds: [errorEmbed('Usage: `kick <@user|id> [reason]`')], ephemeral: true });
      }
      const reason = ctx.getString('reason', 1, true) || 'No reason provided';
      const targetMember = await guild.members.fetch(targetUser.id).catch(() => null);

      const err = checkModHierarchy(ctx, targetMember, 'kick');
      if (err) return ctx.reply({ embeds: [errorEmbed(err)], ephemeral: true });

      await targetMember.kick(`${reason} (by ${ctx.user.tag})`);
      await sendModLog(guild, database, {
        action: 'Kick',
        target: targetUser,
        moderator: ctx.user,
        reason,
      });

      return ctx.reply({
        embeds: [successEmbed('Member Kicked', `**${targetUser.tag}** has been kicked.\n**Reason:** ${reason}`)],
      });
    }

    case 'timeout': {
      if (!member.permissions.has(PermissionFlagsBits.ModerateMembers)) {
        return ctx.reply({ embeds: [errorEmbed('You need the **Moderate Members** permission.')], ephemeral: true });
      }
      if (!guild.members.me.permissions.has(PermissionFlagsBits.ModerateMembers)) {
        return ctx.reply({ embeds: [errorEmbed('I am missing the **Moderate Members** permission.')], ephemeral: true });
      }
      const targetUser = await ctx.getUser('user', 0);
      const durationStr = ctx.getString('duration', 1);
      if (!targetUser || !durationStr) {
        return ctx.reply({ embeds: [errorEmbed('Usage: `timeout <@user|id> <duration> [reason]` (e.g. `10m`, `1h`, `7d`)')], ephemeral: true });
      }
      const reason = ctx.getString('reason', 2, true) || 'No reason provided';

      const ms = parseDuration(durationStr);
      if (!ms || ms > MAX_TIMEOUT_MS) {
        return ctx.reply({
          embeds: [errorEmbed('Invalid duration. Use formats like `30s`, `10m`, `2h`, `7d` (max `28d`).')],
          ephemeral: true,
        });
      }

      const targetMember = await guild.members.fetch(targetUser.id).catch(() => null);
      const err = checkModHierarchy(ctx, targetMember, 'timeout');
      if (err) return ctx.reply({ embeds: [errorEmbed(err)], ephemeral: true });
      if (targetMember.permissions.has(PermissionFlagsBits.Administrator)) {
        return ctx.reply({ embeds: [errorEmbed(`Cannot timeout **${targetUser.tag}** because they have **Administrator** permission.`)], ephemeral: true });
      }

      await targetMember.timeout(ms, `${reason} (by ${ctx.user.tag})`);
      await sendModLog(guild, database, {
        action: 'Timeout',
        target: targetUser,
        moderator: ctx.user,
        reason,
        extra: `Duration: ${formatDuration(ms)}`,
      });

      return ctx.reply({
        embeds: [successEmbed('Member Timed Out', `**${targetUser.tag}** has been timed out for **${formatDuration(ms)}**.\n**Reason:** ${reason}`)],
      });
    }

    case 'untimeout': {
      if (!member.permissions.has(PermissionFlagsBits.ModerateMembers)) {
        return ctx.reply({ embeds: [errorEmbed('You need the **Moderate Members** permission.')], ephemeral: true });
      }
      if (!guild.members.me.permissions.has(PermissionFlagsBits.ModerateMembers)) {
        return ctx.reply({ embeds: [errorEmbed('I am missing the **Moderate Members** permission.')], ephemeral: true });
      }
      const targetUser = await ctx.getUser('user', 0);
      if (!targetUser) {
        return ctx.reply({ embeds: [errorEmbed('Usage: `untimeout <@user|id> [reason]`')], ephemeral: true });
      }
      const reason = ctx.getString('reason', 1, true) || 'No reason provided';
      const targetMember = await guild.members.fetch(targetUser.id).catch(() => null);

      const err = checkModHierarchy(ctx, targetMember, 'untimeout');
      if (err) return ctx.reply({ embeds: [errorEmbed(err)], ephemeral: true });

      if (!targetMember.isCommunicationDisabled()) {
        return ctx.reply({ embeds: [errorEmbed(`**${targetUser.tag}** is not currently timed out.`)], ephemeral: true });
      }

      await targetMember.timeout(null, `${reason} (by ${ctx.user.tag})`);
      await sendModLog(guild, database, {
        action: 'Untimeout',
        target: targetUser,
        moderator: ctx.user,
        reason,
      });

      return ctx.reply({
        embeds: [successEmbed('Timeout Removed', `Timeout removed for **${targetUser.tag}**.\n**Reason:** ${reason}`)],
      });
    }

    case 'warn': {
      if (!member.permissions.has(PermissionFlagsBits.ModerateMembers)) {
        return ctx.reply({ embeds: [errorEmbed('You need the **Moderate Members** permission.')], ephemeral: true });
      }
      const targetUser = await ctx.getUser('user', 0);
      const reason = ctx.getString('reason', 1, true);
      if (!targetUser || !reason) {
        return ctx.reply({ embeds: [errorEmbed('Usage: `warn <@user|id> <reason>`')], ephemeral: true });
      }
      const targetMember = await guild.members.fetch(targetUser.id).catch(() => null);

      const err = checkModHierarchy(ctx, targetMember, 'warn');
      if (err) return ctx.reply({ embeds: [errorEmbed(err)], ephemeral: true });

      const warning = database.addWarning(guild.id, targetUser.id, ctx.user.id, reason);
      const allWarnings = database.getWarnings(guild.id, targetUser.id);

      await targetUser.send({
        embeds: [infoEmbed(`Warning in ${guild.name}`, `You received a warning.\n**Reason:** ${reason}\n**Total Warnings:** ${allWarnings.length}`)],
      }).catch(() => {});

      await sendModLog(guild, database, {
        action: 'Warn',
        target: targetUser,
        moderator: ctx.user,
        reason,
        extra: `Warning #${warning.id} • Total: ${allWarnings.length}`,
      });

      return ctx.reply({
        embeds: [successEmbed('Member Warned', `**${targetUser.tag}** has been warned (Total: **${allWarnings.length}**).\n**Reason:** ${reason}`)],
      });
    }

    case 'warnings': {
      if (!member.permissions.has(PermissionFlagsBits.ModerateMembers)) {
        return ctx.reply({ embeds: [errorEmbed('You need the **Moderate Members** permission.')], ephemeral: true });
      }
      const targetUser = await ctx.getUser('user', 0, { fallbackToSelf: true });
      const list = database.getWarnings(guild.id, targetUser.id);

      if (!list.length) {
        return ctx.reply({
          embeds: [infoEmbed(`Warnings for ${targetUser.tag}`, 'No warnings on record.')],
          ephemeral: true,
        });
      }

      const lines = list.slice(0, 15).map((w) => {
        const ts = Math.floor(new Date(w.createdAt).getTime() / 1000);
        return `**#${w.id}** • <t:${ts}:R> by <@${w.moderatorId}>\n> ${w.reason}`;
      });

      return ctx.reply({
        embeds: [infoEmbed(`Warnings for ${targetUser.tag} (${list.length})`, lines.join('\n\n'))],
        ephemeral: true,
      });
    }

    case 'clearwarnings': {
      if (!member.permissions.has(PermissionFlagsBits.ModerateMembers)) {
        return ctx.reply({ embeds: [errorEmbed('You need the **Moderate Members** permission.')], ephemeral: true });
      }
      const targetUser = await ctx.getUser('user', 0);
      if (!targetUser) {
        return ctx.reply({ embeds: [errorEmbed('Usage: `clearwarnings <@user|id>`')], ephemeral: true });
      }
      if (targetUser.id === ctx.user.id && ctx.user.id !== guild.ownerId) {
        return ctx.reply({ embeds: [errorEmbed('You cannot clear your own warnings.')], ephemeral: true });
      }
      const targetMember = await guild.members.fetch(targetUser.id).catch(() => null);
      if (targetMember && targetUser.id !== ctx.user.id) {
        const err = checkModHierarchy(ctx, targetMember, 'clear warnings for');
        if (err) return ctx.reply({ embeds: [errorEmbed(err)], ephemeral: true });
      }
      const cleared = database.clearWarnings(guild.id, targetUser.id);

      if (cleared > 0) {
        await sendModLog(guild, database, {
          action: 'Clear Warnings',
          target: targetUser,
          moderator: ctx.user,
          reason: `Cleared ${cleared} warning(s)`,
        });
      }

      return ctx.reply({
        embeds: [successEmbed('Warnings Cleared', `Cleared **${cleared}** warning(s) for **${targetUser.tag}**.`)],
      });
    }

    case 'purge': {
      if (!ctx.channel.permissionsFor(member)?.has(PermissionFlagsBits.ManageMessages)) {
        return ctx.reply({ embeds: [errorEmbed('You need the **Manage Messages** permission.')], ephemeral: true });
      }
      if (!ctx.channel.permissionsFor(guild.members.me)?.has([PermissionFlagsBits.ManageMessages, PermissionFlagsBits.ReadMessageHistory])) {
        return ctx.reply({ embeds: [errorEmbed('I am missing **Manage Messages** or **Read Message History** permission in this channel.')], ephemeral: true });
      }
      const amount = ctx.getInteger('amount', 0);
      if (!amount || amount < 1 || amount > 100) {
        return ctx.reply({ embeds: [errorEmbed('Provide a number between `1` and `100`. Usage: `purge <amount> [@user]`')], ephemeral: true });
      }
      const filterUser = await ctx.getUser('user', 1);

      await ctx.deferReply({ ephemeral: true });
      const fetchLimit = !ctx.isSlash && amount < 100 ? amount + 1 : amount;
      const fetched = await ctx.channel.messages.fetch({ limit: fetchLimit });
      const twoWeeksAgo = Date.now() - 14 * 24 * 60 * 60 * 1000;

      const eligible = fetched.filter((m) => {
        if (!ctx.isSlash && m.id === ctx.message?.id) return false;
        if (m.createdTimestamp <= twoWeeksAgo) return false;
        if (filterUser && m.author.id !== filterUser.id) return false;
        return true;
      });
      const toDelete = Array.from(eligible.values()).slice(0, amount);

      if (!toDelete.length) {
        return ctx.editReply({
          embeds: [errorEmbed('No eligible messages found to delete (Discord only allows bulk deleting messages under 14 days old).')],
        });
      }

      if (!ctx.isSlash) {
        await ctx.message.delete().catch(() => {});
      }
      const deleted = await ctx.channel.bulkDelete(toDelete, true);
      await sendModLog(guild, database, {
        action: 'Purge Messages',
        moderator: ctx.user,
        reason: `Deleted ${deleted.size} message(s) in #${ctx.channel.name}${filterUser ? ` from ${filterUser.tag}` : ''}`,
      });

      return ctx.editReply({
        embeds: [successEmbed('Messages Purged', `Deleted **${deleted.size}** message(s) in ${ctx.channel}.`)],
      });
    }

    case 'channellock': {
      if (!member.permissions.has(PermissionFlagsBits.ManageChannels)) {
        return ctx.reply({ embeds: [errorEmbed('You need the **Manage Channels** permission.')], ephemeral: true });
      }
      const explicitChannel = await ctx.getChannel('channel', 0);
      const channel = explicitChannel || ctx.channel;
      if (channel.isThread() || !channel.permissionOverwrites) {
        return ctx.reply({ embeds: [errorEmbed('Cannot lock a thread or unsupported channel type.')], ephemeral: true });
      }
      if (!channel.permissionsFor(guild.members.me)?.has(PermissionFlagsBits.ManageChannels)) {
        return ctx.reply({ embeds: [errorEmbed(`I am missing the **Manage Channels** permission in ${channel}.`)], ephemeral: true });
      }
      const reason = ctx.getString('reason', ctx.isSlash ? 0 : (explicitChannel ? 1 : 0), true) || 'Channel locked by moderator';

      await channel.permissionOverwrites.edit(guild.roles.everyone, {
        SendMessages: false,
        SendMessagesInThreads: false,
      }, { reason: `${reason} (by ${ctx.user.tag})` });

      await sendModLog(guild, database, {
        action: 'Channel Lock',
        moderator: ctx.user,
        reason,
        extra: `Channel: ${channel}`,
      });

      return ctx.reply({
        embeds: [successEmbed('Channel Locked', `${channel} has been locked for \`@everyone\`.\n**Reason:** ${reason}`)],
      });
    }

    case 'channelunlock': {
      if (!member.permissions.has(PermissionFlagsBits.ManageChannels)) {
        return ctx.reply({ embeds: [errorEmbed('You need the **Manage Channels** permission.')], ephemeral: true });
      }
      const explicitChannel = await ctx.getChannel('channel', 0);
      const channel = explicitChannel || ctx.channel;
      if (channel.isThread() || !channel.permissionOverwrites) {
        return ctx.reply({ embeds: [errorEmbed('Cannot unlock a thread or unsupported channel type.')], ephemeral: true });
      }
      if (!channel.permissionsFor(guild.members.me)?.has(PermissionFlagsBits.ManageChannels)) {
        return ctx.reply({ embeds: [errorEmbed(`I am missing the **Manage Channels** permission in ${channel}.`)], ephemeral: true });
      }
      const reason = ctx.getString('reason', ctx.isSlash ? 0 : (explicitChannel ? 1 : 0), true) || 'Channel unlocked by moderator';

      await channel.permissionOverwrites.edit(guild.roles.everyone, {
        SendMessages: null,
        SendMessagesInThreads: null,
      }, { reason: `${reason} (by ${ctx.user.tag})` });

      await sendModLog(guild, database, {
        action: 'Channel Unlock',
        moderator: ctx.user,
        reason,
        extra: `Channel: ${channel}`,
      });

      return ctx.reply({
        embeds: [successEmbed('Channel Unlocked', `${channel} has been unlocked.\n**Reason:** ${reason}`)],
      });
    }

    case 'slowmode': {
      if (!member.permissions.has(PermissionFlagsBits.ManageChannels)) {
        return ctx.reply({ embeds: [errorEmbed('You need the **Manage Channels** permission.')], ephemeral: true });
      }
      const seconds = ctx.getInteger('seconds', 0);
      if (seconds === null || seconds < 0 || seconds > 21600) {
        return ctx.reply({ embeds: [errorEmbed('Provide seconds between `0` and `21600`. Usage: `slowmode <seconds> [#channel]`')], ephemeral: true });
      }
      const channel = (await ctx.getChannel('channel', 1)) || ctx.channel;
      if (typeof channel.setRateLimitPerUser !== 'function') {
        return ctx.reply({ embeds: [errorEmbed('Slowmode is not supported on that channel type.')], ephemeral: true });
      }
      if (!channel.permissionsFor(guild.members.me)?.has(PermissionFlagsBits.ManageChannels)) {
        return ctx.reply({ embeds: [errorEmbed(`I am missing the **Manage Channels** permission in ${channel}.`)], ephemeral: true });
      }

      await channel.setRateLimitPerUser(seconds, `Slowmode updated by ${ctx.user.tag}`);
      await sendModLog(guild, database, {
        action: 'Slowmode',
        moderator: ctx.user,
        reason: seconds === 0 ? `Disabled slowmode in #${channel.name}` : `Set slowmode to ${seconds}s in #${channel.name}`,
      });

      return ctx.reply({
        embeds: [successEmbed('Slowmode Updated', seconds === 0
          ? `Slowmode has been **disabled** in ${channel}.`
          : `Slowmode in ${channel} set to **${seconds}s**.`)],
      });
    }

    case 'nickname': {
      if (!member.permissions.has(PermissionFlagsBits.ManageNicknames)) {
        return ctx.reply({ embeds: [errorEmbed('You need the **Manage Nicknames** permission.')], ephemeral: true });
      }
      if (!guild.members.me.permissions.has(PermissionFlagsBits.ManageNicknames)) {
        return ctx.reply({ embeds: [errorEmbed('I am missing the **Manage Nicknames** permission.')], ephemeral: true });
      }
      const targetUser = await ctx.getUser('user', 0);
      if (!targetUser) {
        return ctx.reply({ embeds: [errorEmbed('Usage: `nickname <@user|id> [new_nickname]`')], ephemeral: true });
      }
      const nick = ctx.getString('nick', 1, true)?.slice(0, 32) || null;
      const targetMember = await guild.members.fetch(targetUser.id).catch(() => null);

      const err = checkModHierarchy(ctx, targetMember, 'change nickname for');
      if (err) return ctx.reply({ embeds: [errorEmbed(err)], ephemeral: true });

      await targetMember.setNickname(nick, `Nickname updated by ${ctx.user.tag}`);
      await sendModLog(guild, database, {
        action: 'Nickname',
        target: targetUser,
        moderator: ctx.user,
        reason: nick ? `Changed nickname to "${nick}"` : 'Reset nickname',
      });

      return ctx.reply({
        embeds: [successEmbed('Nickname Updated', nick
          ? `**${targetUser.tag}**'s nickname is now **${nick}**.`
          : `**${targetUser.tag}**'s nickname has been reset.`)],
      });
    }

    case 'nuke': {
      if (!member.permissions.has(PermissionFlagsBits.ManageChannels)) {
        return ctx.reply({ embeds: [errorEmbed('You need the **Manage Channels** permission.')], ephemeral: true });
      }
      if (!guild.members.me.permissions.has(PermissionFlagsBits.ManageChannels)) {
        return ctx.reply({ embeds: [errorEmbed('I am missing the **Manage Channels** permission.')], ephemeral: true });
      }
      if (ctx.channel.isThread() || typeof ctx.channel.clone !== 'function') {
        return ctx.reply({ embeds: [errorEmbed('Cannot nuke a thread or unsupported channel type.')], ephemeral: true });
      }
      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(`lune_nuke_confirm:${ctx.user.id}`).setLabel('Confirm Nuke').setStyle(ButtonStyle.Danger),
        new ButtonBuilder().setCustomId(`lune_nuke_cancel:${ctx.user.id}`).setLabel('Cancel').setStyle(ButtonStyle.Secondary),
      );
      return ctx.reply({
        embeds: [infoEmbed('Confirm Channel Nuke', `Are you sure you want to clone and recreate ${ctx.channel}? All message history will be wiped.`)],
        components: [row],
      });
    }

    default:
      return false;
  }
}

export async function handleModerationButton(interaction, context) {
  if (!interaction.isButton()) return false;
  const { customId, channel, guild, user } = interaction;
  if (!customId.startsWith('lune_nuke_')) return false;

  const [action, ownerId] = customId.split(':');
  if (user.id !== ownerId) {
    await interaction.reply({ embeds: [errorEmbed('Only the moderator who ran this command can confirm.')], ephemeral: true });
    return true;
  }

  if (action === 'lune_nuke_cancel') {
    await interaction.update({ embeds: [infoEmbed('Cancelled', 'Channel nuke cancelled.')], components: [] });
    return true;
  }

  if (action === 'lune_nuke_confirm') {
    if (!interaction.member.permissions.has(PermissionFlagsBits.ManageChannels)) {
      await interaction.reply({ embeds: [errorEmbed('Missing **Manage Channels** permission.')], ephemeral: true });
      return true;
    }
    if (!guild.members.me.permissions.has(PermissionFlagsBits.ManageChannels)) {
      await interaction.reply({ embeds: [errorEmbed('I am missing the **Manage Channels** permission.')], ephemeral: true });
      return true;
    }
    const pos = channel.position;
    const cloned = await channel.clone({ reason: `Channel nuked by ${user.tag}` });
    await cloned.setPosition(pos).catch(() => {});
    await channel.delete(`Channel nuked by ${user.tag}`).catch(() => {});

    await cloned.send({
      embeds: [successEmbed('Channel Nuked', `This channel was recreated by ${user}.`)],
    }).catch(() => {});

    await sendModLog(guild, context.database, {
      action: 'Channel Nuke',
      moderator: user,
      reason: `Nuked and recreated #${cloned.name}`,
    });
    return true;
  }

  return false;
}
