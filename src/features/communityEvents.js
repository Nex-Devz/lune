import { PermissionsBitField } from 'discord.js';
import { COLORS, createVexaEmbed, sendModLog } from '../utils/commandHelpers.js';

// In-memory spam tracker: Map<`${guildId}:${userId}`, number[]>
const spamTracker = new Map();

function formatTemplate(template, member) {
  return (template || '')
    .replace(/\{user\}/gi, `<@${member.id}>`)
    .replace(/\{username\}/gi, member.user.username)
    .replace(/\{tag\}/gi, member.user.tag)
    .replace(/\{server\}/gi, member.guild.name)
    .replace(/\{memberCount\}/gi, String(member.guild.memberCount));
}

async function fetchSendableChannel(guild, channelId) {
  if (!channelId) return null;
  const channel = await guild.channels.fetch(channelId).catch(() => null);
  if (!channel || !channel.isTextBased()) return null;
  const perms = channel.permissionsFor(guild.members.me);
  if (!perms?.has([PermissionsBitField.Flags.ViewChannel, PermissionsBitField.Flags.SendMessages, PermissionsBitField.Flags.EmbedLinks])) {
    return null;
  }
  return channel;
}

export async function handleMemberJoin(member, database) {
  if (!member?.guild || !database) return;
  const settings = database.getGuildSettings(member.guild.id);

  // 1. Auto-Role
  if (settings.autoRoleId && !member.user.bot) {
    try {
      const botMember = member.guild.members.me;
      const role = await member.guild.roles.fetch(settings.autoRoleId).catch(() => null);
      if (role && !role.managed && botMember?.permissions.has(PermissionsBitField.Flags.ManageRoles) && botMember.roles.highest.position > role.position) {
        await member.roles.add(role, 'Auto-Role on join').catch(() => {});
      }
    } catch (err) {
      console.error('[Luna] Auto-Role error:', err.message);
    }
  }

  // 2. Welcome Message
  if (settings.welcomeEnabled && settings.welcomeChannelId) {
    const ch = await fetchSendableChannel(member.guild, settings.welcomeChannelId);
    if (ch) {
      const embed = createVexaEmbed({
        title: `Welcome to ${member.guild.name}!`,
        description: formatTemplate(settings.welcomeMessage, member),
        thumbnail: member.user.displayAvatarURL({ size: 256 }),
        color: COLORS.SUCCESS,
      });
      await ch.send({ content: `${member}`, embeds: [embed], allowedMentions: { users: [member.id] } }).catch(() => {});
    }
  }

  // 3. Join Log
  if (settings.joinLeaveLogChannelId) {
    const ch = await fetchSendableChannel(member.guild, settings.joinLeaveLogChannelId);
    if (ch) {
      const createdTs = Math.floor(member.user.createdTimestamp / 1000);
      const embed = createVexaEmbed({
        title: 'Member Joined',
        thumbnail: member.user.displayAvatarURL({ size: 128 }),
        color: COLORS.SUCCESS,
        fields: [
          { name: 'Member', value: `${member} (\`${member.user.tag}\`)`, inline: true },
          { name: 'ID', value: `\`${member.id}\``, inline: true },
          { name: 'Member Count', value: `\`${member.guild.memberCount}\``, inline: true },
          { name: 'Account Created', value: `<t:${createdTs}:R>`, inline: true },
        ],
      });
      await ch.send({ embeds: [embed] }).catch(() => {});
    }
  }
}

export async function handleMemberLeave(member, database) {
  if (!member?.guild || !database) return;
  const settings = database.getGuildSettings(member.guild.id);

  // 1. Goodbye Message
  if (settings.goodbyeEnabled && settings.goodbyeChannelId) {
    const ch = await fetchSendableChannel(member.guild, settings.goodbyeChannelId);
    if (ch) {
      const embed = createVexaEmbed({
        title: 'Member Left',
        description: formatTemplate(settings.goodbyeMessage, member),
        thumbnail: member.user.displayAvatarURL({ size: 256 }),
        color: COLORS.WARNING,
      });
      await ch.send({ embeds: [embed] }).catch(() => {});
    }
  }

  // 2. Leave Log
  if (settings.joinLeaveLogChannelId) {
    const ch = await fetchSendableChannel(member.guild, settings.joinLeaveLogChannelId);
    if (ch) {
      const joinedTs = member.joinedTimestamp ? Math.floor(member.joinedTimestamp / 1000) : null;
      const embed = createVexaEmbed({
        title: 'Member Left',
        thumbnail: member.user.displayAvatarURL({ size: 128 }),
        color: COLORS.ERROR,
        fields: [
          { name: 'Member', value: `${member.user?.tag || 'Unknown'} (\`${member.id}\`)`, inline: true },
          { name: 'Member Count', value: `\`${member.guild.memberCount}\``, inline: true },
          { name: 'Joined', value: joinedTs ? `<t:${joinedTs}:R>` : 'Unknown', inline: true },
        ],
      });
      await ch.send({ embeds: [embed] }).catch(() => {});
    }
  }
}

const URL_REGEX = /(https?:\/\/[^\s]+|discord\.gg\/[^\s]+|discord\.com\/invite\/[^\s]+)/gi;

export async function handleBasicAutoMod(message, database) {
  if (!message?.guild || !message.author || message.author.bot) return false;
  if (message.member?.permissions?.has(PermissionsBitField.Flags.ManageMessages)) return false;
  if (message.member?.permissions?.has(PermissionsBitField.Flags.Administrator)) return false;

  const settings = database.getGuildSettings(message.guild.id);
  if (!settings.basicAutomodEnabled) return false;

  const content = message.content || '';
  const lower = content.toLowerCase();

  // 1. Bad Words Filter
  if (settings.badWordsEnabled && Array.isArray(settings.badWords) && settings.badWords.length > 0) {
    const matched = settings.badWords.find(w => w && lower.includes(w.toLowerCase()));
    if (matched) {
      await message.delete().catch(() => {});
      const warn = await message.channel.send({
        content: `${message.author}, your message was removed for containing a blocked word.`,
        allowedMentions: { users: [message.author.id] },
      }).catch(() => null);
      if (warn) setTimeout(() => warn.delete().catch(() => {}), 5000);

      await sendModLog(message.guild, database, {
        action: 'AutoMod • Blocked Word',
        target: message.author,
        reason: `Matched blocked word in #${message.channel.name}`,
      });
      return true;
    }
  }

  // 2. Suspicious Links Filter
  if (settings.linksEnabled && URL_REGEX.test(content)) {
    const urls = content.match(URL_REGEX) || [];
    const allowed = Array.isArray(settings.allowedLinks) ? settings.allowedLinks.map(d => d.toLowerCase()) : [];
    const hasDisallowed = urls.some(u => !allowed.some(domain => u.toLowerCase().includes(domain)));

    if (hasDisallowed) {
      await message.delete().catch(() => {});
      const warn = await message.channel.send({
        content: `${message.author}, posting links is not allowed here.`,
        allowedMentions: { users: [message.author.id] },
      }).catch(() => null);
      if (warn) setTimeout(() => warn.delete().catch(() => {}), 5000);

      await sendModLog(message.guild, database, {
        action: 'AutoMod • Suspicious Link',
        target: message.author,
        reason: `Posted disallowed link in #${message.channel.name}`,
      });
      return true;
    }
  }

  // 3. Basic Spam Detection
  if (settings.spamEnabled) {
    const key = `${message.guild.id}:${message.author.id}`;
    const now = Date.now();
    const windowMs = Number(settings.spamWindowMs) || 5000;
    const threshold = Number(settings.spamThreshold) || 5;

    const timestamps = (spamTracker.get(key) || []).filter(t => now - t < windowMs);
    timestamps.push(now);
    spamTracker.set(key, timestamps);

    if (timestamps.length >= threshold) {
      spamTracker.delete(key);
      await message.delete().catch(() => {});

      const botMember = message.guild.members.me;
      let timedOut = false;
      if (botMember?.permissions.has(PermissionsBitField.Flags.ModerateMembers) && message.member?.moderatable) {
        await message.member.timeout(60_000, 'AutoMod: Spam detected').then(() => { timedOut = true; }).catch(() => {});
      }

      const warn = await message.channel.send({
        content: `${message.author}, please slow down!${timedOut ? ' (Timed out for 1m)' : ''}`,
        allowedMentions: { users: [message.author.id] },
      }).catch(() => null);
      if (warn) setTimeout(() => warn.delete().catch(() => {}), 5000);

      await sendModLog(message.guild, database, {
        action: 'AutoMod • Spam',
        target: message.author,
        reason: `Sent ${threshold}+ messages within ${Math.round(windowMs / 1000)}s in #${message.channel.name}${timedOut ? ' (1m timeout applied)' : ''}`,
      });
      return true;
    }
  }

  return false;
}
