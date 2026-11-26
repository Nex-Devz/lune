import {
  SlashCommandBuilder,
  PermissionFlagsBits,
  ChannelType,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
} from 'discord.js';
import {
  COLORS,
  createVexaEmbed,
  successEmbed,
  errorEmbed,
  parseDuration,
} from '../utils/commandHelpers.js';

export const giveawayCommands = [
  new SlashCommandBuilder()
    .setName('giveaway')
    .setDescription('Create and manage server giveaways')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand(sub => sub
      .setName('start')
      .setDescription('Start a new giveaway')
      .addStringOption(o => o.setName('duration').setDescription('Duration (e.g. 10m, 2h, 1d)').setRequired(true))
      .addIntegerOption(o => o.setName('winners').setDescription('Number of winners (1-10)').setMinValue(1).setMaxValue(10).setRequired(true))
      .addStringOption(o => o.setName('prize').setDescription('What are you giving away?').setRequired(true))
      .addChannelOption(o => o.setName('channel').setDescription('Channel to host in (defaults to current)').addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)))
    .addSubcommand(sub => sub
      .setName('end')
      .setDescription('End an active giveaway early')
      .addStringOption(o => o.setName('message_id').setDescription('Giveaway message ID').setRequired(true)))
    .addSubcommand(sub => sub
      .setName('reroll')
      .setDescription('Reroll winners for an ended giveaway')
      .addStringOption(o => o.setName('message_id').setDescription('Giveaway message ID').setRequired(true))),
];

export const GIVEAWAY_COMMAND_NAMES = new Set(giveawayCommands.map(c => c.name));

function pickWinners(participants, count) {
  const pool = [...new Set(participants)];
  const winners = [];
  while (pool.length > 0 && winners.length < count) {
    const idx = Math.floor(Math.random() * pool.length);
    winners.push(pool.splice(idx, 1)[0]);
  }
  return winners;
}

export async function finishGiveaway(client, database, giveaway) {
  database.markGiveawayEnded(giveaway.id);
  const guild = await client.guilds.fetch(giveaway.guildId).catch(() => null);
  if (!guild) return;
  const channel = await guild.channels.fetch(giveaway.channelId).catch(() => null);
  if (!channel?.isTextBased()) return;

  const msg = giveaway.messageId ? await channel.messages.fetch(giveaway.messageId).catch(() => null) : null;
  const winners = pickWinners(giveaway.participants, giveaway.winnersCount);
  const winnerText = winners.length ? winners.map(id => `<@${id}>`).join(', ') : 'No valid entries.';

  const endedEmbed = createVexaEmbed({
    title: `🎉 Giveaway Ended • ${giveaway.prize}`,
    description: `**Winners:** ${winnerText}\n**Entries:** ${giveaway.participants.length}\n**Hosted by:** <@${giveaway.hostId}>`,
    color: winners.length ? COLORS.SUCCESS : COLORS.WARNING,
  });

  if (msg) {
    await msg.edit({ embeds: [endedEmbed], components: [] }).catch(() => {});
  }

  if (winners.length) {
    await channel.send({
      content: `🎉 Congratulations ${winnerText}! You won **${giveaway.prize}**!`,
      allowedMentions: { users: winners },
    }).catch(() => {});
  }
}

export async function handleGiveawayCommand(ctx, context) {
  const { guild, member } = ctx;
  const { database } = context;

  if (!guild) {
    return ctx.reply({ embeds: [errorEmbed('This command can only be used inside a server.')], ephemeral: true });
  }
  if (!member.permissions.has(PermissionFlagsBits.ManageGuild)) {
    return ctx.reply({ embeds: [errorEmbed('You need the **Manage Server** permission.')], ephemeral: true });
  }

  const sub = ctx.getSubcommand();
  const isDirectStart = !ctx.isSlash && sub !== 'start' && sub !== 'end' && sub !== 'reroll' && Boolean(parseDuration(ctx.args[0]));

  if (sub === 'start' || isDirectStart) {
    let idx = isDirectStart ? 0 : 1;
    let channel = ctx.channel;

    if (ctx.isSlash) {
      channel = (await ctx.getChannel('channel')) || ctx.channel;
    } else if (ctx.args[idx]?.match(/^<#(\d{17,20})>$/)) {
      const chMatch = ctx.args[idx].match(/^<#(\d{17,20})>$/);
      const resolved = await guild.channels.fetch(chMatch[1]).catch(() => null);
      if (resolved) {
        channel = resolved;
        idx += 1;
      }
    }

    const durationStr = ctx.getString('duration', idx);
    const winnersCount = ctx.getInteger('winners', idx + 1);
    const prize = ctx.getString('prize', idx + 2, true);

    const ms = parseDuration(durationStr);
    if (!ms || !Number.isInteger(winnersCount) || winnersCount < 1 || winnersCount > 10 || !prize) {
      return ctx.reply({
        embeds: [errorEmbed('Usage: `giveaway start [#channel] <duration> <winners 1-10> <prize>` (e.g. `giveaway start 1h 1 Nitro`)')],
        ephemeral: true,
      });
    }
    if (ms > 30 * 24 * 60 * 60 * 1000) {
      return ctx.reply({ embeds: [errorEmbed('Giveaway duration can be at most `30d`.')], ephemeral: true });
    }
    if (prize.length > 200) {
      return ctx.reply({ embeds: [errorEmbed('Prize name must be 200 characters or fewer.')], ephemeral: true });
    }
    if (!channel?.isTextBased()) {
      return ctx.reply({ embeds: [errorEmbed('Target channel must be a text channel.')], ephemeral: true });
    }
    const botPerms = channel.permissionsFor(guild.members.me);
    if (!botPerms?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.EmbedLinks])) {
      return ctx.reply({ embeds: [errorEmbed(`I am missing permissions to post in ${channel}.`)], ephemeral: true });
    }

    const endsAtMs = Date.now() + ms;
    const endsAt = new Date(endsAtMs).toISOString();
    const endsTs = Math.floor(endsAtMs / 1000);

    const giveaway = database.createGiveaway({
      guildId: guild.id,
      channelId: channel.id,
      hostId: ctx.user.id,
      prize,
      winnersCount,
      endsAt,
    });

    const embed = createVexaEmbed({
      title: `🎉 ${prize}`,
      description: `Click **Join Giveaway** below to enter!\n\n**Winners:** ${winnersCount}\n**Ends:** <t:${endsTs}:R> (<t:${endsTs}:F>)\n**Hosted by:** ${ctx.user}`,
      color: COLORS.PRIMARY,
    });

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`lune_gw_join:${giveaway.id}`).setLabel('Join Giveaway (0)').setStyle(ButtonStyle.Primary),
    );

    const sent = await channel.send({ embeds: [embed], components: [row] });
    database.setGiveawayMessageId(giveaway.id, sent.id);

    return ctx.reply({
      embeds: [successEmbed('Giveaway Started', `Giveaway for **${prize}** posted in ${channel}.`)],
      ephemeral: true,
    });
  }

  if (sub === 'end') {
    const msgId = ctx.getString('message_id', 1) || (!ctx.isSlash ? ctx.message?.reference?.messageId : null);
    if (!msgId) return ctx.reply({ embeds: [errorEmbed('Provide the giveaway message ID (or reply to the giveaway message).')], ephemeral: true });
    const gw = database.getGiveawayByMessageId(msgId);
    if (!gw || gw.guildId !== guild.id) {
      return ctx.reply({ embeds: [errorEmbed('Giveaway not found.')], ephemeral: true });
    }
    if (gw.ended) {
      return ctx.reply({ embeds: [errorEmbed('This giveaway has already ended.')], ephemeral: true });
    }
    await finishGiveaway(ctx.client, database, gw);
    return ctx.reply({ embeds: [successEmbed('Giveaway Ended', `Ended giveaway for **${gw.prize}**.`)], ephemeral: true });
  }

  if (sub === 'reroll') {
    const msgId = ctx.getString('message_id', 1) || (!ctx.isSlash ? ctx.message?.reference?.messageId : null);
    if (!msgId) return ctx.reply({ embeds: [errorEmbed('Provide the giveaway message ID (or reply to the giveaway message).')], ephemeral: true });
    const gw = database.getGiveawayByMessageId(msgId);
    if (!gw || gw.guildId !== guild.id) {
      return ctx.reply({ embeds: [errorEmbed('Giveaway not found.')], ephemeral: true });
    }
    const winners = pickWinners(gw.participants, gw.winnersCount);
    if (!winners.length) {
      return ctx.reply({ embeds: [errorEmbed('No participants to reroll.')], ephemeral: true });
    }
    const winnerText = winners.map(id => `<@${id}>`).join(', ');
    await ctx.channel.send({
      content: `🎉 Rerolled **${gw.prize}**! New winner(s): ${winnerText}`,
      allowedMentions: { users: winners },
    }).catch(() => {});
    return ctx.reply({ embeds: [successEmbed('Rerolled', `New winner(s): ${winnerText}`)], ephemeral: true });
  }

  return ctx.reply({ embeds: [errorEmbed('Usage: `giveaway start|end|reroll ...`')], ephemeral: true });
}

export async function handleGiveawayButton(interaction, context) {
  if (!interaction.isButton() || !interaction.customId.startsWith('lune_gw_join:')) {
    return false;
  }
  const gwId = Number(interaction.customId.split(':')[1]);
  const gw = context.database.getGiveawayById(gwId);
  if (!gw || gw.ended) {
    await interaction.reply({ embeds: [errorEmbed('This giveaway has already ended.')], ephemeral: true });
    return true;
  }

  const participants = new Set(gw.participants);
  let joined = false;
  if (participants.has(interaction.user.id)) {
    participants.delete(interaction.user.id);
  } else {
    participants.add(interaction.user.id);
    joined = true;
  }

  const updatedList = [...participants];
  context.database.updateGiveawayParticipants(gw.id, updatedList);

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`lune_gw_join:${gw.id}`)
      .setLabel(`Join Giveaway (${updatedList.length})`)
      .setStyle(ButtonStyle.Primary),
  );

  await interaction.message.edit({ components: [row] }).catch(() => {});
  await interaction.reply({
    embeds: [successEmbed(joined ? 'Entered Giveaway' : 'Left Giveaway', joined
      ? `You entered the giveaway for **${gw.prize}**!`
      : `You left the giveaway for **${gw.prize}**.`)],
    ephemeral: true,
  });
  return true;
}
