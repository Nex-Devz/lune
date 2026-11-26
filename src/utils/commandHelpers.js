import { EmbedBuilder, PermissionsBitField } from 'discord.js';

export const COLORS = {
  PRIMARY: 0x5865f2,
  SUCCESS: 0x2ecc71,
  WARNING: 0xfee75c,
  ERROR: 0xed4245,
  INFO: 0x3498db,
};

export const VEXANODE_FOOTER = {
  text: 'Powered by VexaNode • Website: https://vexanode.gg',
};

export function createVexaEmbed({ title, description, color = COLORS.PRIMARY, fields, thumbnail, image, timestamp = true } = {}) {
  const embed = new EmbedBuilder().setColor(color).setFooter(VEXANODE_FOOTER);
  if (title) embed.setTitle(title);
  if (description) embed.setDescription(description);
  if (fields?.length) embed.addFields(fields);
  if (thumbnail) embed.setThumbnail(thumbnail);
  if (image) embed.setImage(image);
  if (timestamp) embed.setTimestamp();
  return embed;
}

export function successEmbed(title, description) {
  return createVexaEmbed({ title, description, color: COLORS.SUCCESS });
}

export function errorEmbed(description, title = 'Error') {
  return createVexaEmbed({ title, description, color: COLORS.ERROR });
}

export function infoEmbed(title, description, fields) {
  return createVexaEmbed({ title, description, color: COLORS.INFO, fields });
}

/**
 * Validate role hierarchy and safety for moderation actions.
 * Returns null if valid, or a user-facing error message string.
 */
export function checkModHierarchy(interaction, targetMember, action = 'moderate') {
  if (!targetMember) return 'Could not find that member in this server.';
  if (targetMember.id === interaction.user.id) {
    return `You cannot ${action} yourself.`;
  }
  if (targetMember.id === interaction.client.user.id) {
    return `I cannot ${action} myself.`;
  }
  if (targetMember.id === interaction.guild.ownerId) {
    return `You cannot ${action} the server owner.`;
  }

  const executorIsOwner = interaction.user.id === interaction.guild.ownerId;
  if (!executorIsOwner && interaction.member.roles.highest.position <= targetMember.roles.highest.position) {
    return `You cannot ${action} **${targetMember.user.tag}** because their highest role is equal to or higher than yours.`;
  }

  const botMember = interaction.guild.members.me;
  if (botMember && botMember.roles.highest.position <= targetMember.roles.highest.position) {
    return `I cannot ${action} **${targetMember.user.tag}** because their highest role is equal to or higher than mine.`;
  }

  return null;
}

/**
 * Parse duration strings like "30s", "10m", "2h", "7d" into milliseconds.
 * Returns null if invalid.
 */
export function parseDuration(input) {
  if (!input || typeof input !== 'string') return null;
  const match = input.trim().toLowerCase().match(/^(\d+)\s*(s|sec|secs|m|min|mins|h|hr|hrs|d|day|days)$/);
  if (!match) return null;

  const value = Number(match[1]);
  const unit = match[2][0];
  const multipliers = {
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000,
  };
  const ms = value * (multipliers[unit] || 0);
  return ms > 0 ? ms : null;
}

export function formatDuration(ms) {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const parts = [];
  if (days) parts.push(`${days}d`);
  if (hours) parts.push(`${hours}h`);
  if (minutes) parts.push(`${minutes}m`);
  if (seconds || parts.length === 0) parts.push(`${seconds}s`);
  return parts.join(' ');
}

export async function sendModLog(guild, database, { action, target, moderator, reason, extra }) {
  try {
    const settings = database.getGuildSettings(guild.id);
    if (!settings?.modLogChannelId) return;

    const channel = await guild.channels.fetch(settings.modLogChannelId).catch(() => null);
    if (!channel || !channel.isTextBased()) return;

    const botPerms = channel.permissionsFor(guild.members.me);
    if (!botPerms?.has([PermissionsBitField.Flags.ViewChannel, PermissionsBitField.Flags.SendMessages, PermissionsBitField.Flags.EmbedLinks])) {
      return;
    }

    const fields = [
      { name: 'Action', value: action, inline: true },
      { name: 'Moderator', value: moderator ? `${moderator.tag} (\`${moderator.id}\`)` : 'System', inline: true },
    ];
    if (target) {
      fields.push({ name: 'Target', value: `${target.tag || target.user?.tag || target.id} (\`${target.id}\`)`, inline: true });
    }
    if (extra) {
      fields.push({ name: 'Details', value: extra, inline: false });
    }
    fields.push({ name: 'Reason', value: reason || 'No reason provided', inline: false });

    const embed = createVexaEmbed({
      title: `Moderation Log • ${action}`,
      color: COLORS.WARNING,
      fields,
    });

    await channel.send({ embeds: [embed] }).catch(() => {});
  } catch (err) {
    console.error('[Luna] Failed to send mod log:', err.message);
  }
}
