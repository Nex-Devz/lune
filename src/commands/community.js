import {
  SlashCommandBuilder,
  PermissionFlagsBits,
  ChannelType,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelSelectMenuBuilder,
  RoleSelectMenuBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
} from 'discord.js';
import {
  COLORS,
  createVexaEmbed,
  successEmbed,
  errorEmbed,
  infoEmbed,
} from '../utils/commandHelpers.js';

export const communityCommands = [
  new SlashCommandBuilder()
    .setName('setup')
    .setDescription('Interactive setup wizard for Welcome, Logs, Auto-Role, AutoMod & Tickets')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),

  new SlashCommandBuilder()
    .setName('prefix')
    .setDescription('View, set, or reset the server prefix')
    .addSubcommand(sub => sub
      .setName('view')
      .setDescription('View the current server prefix'))
    .addSubcommand(sub => sub
      .setName('set')
      .setDescription('Set a new custom server prefix')
      .addStringOption(o => o.setName('prefix').setDescription('New prefix (1-5 chars)').setMaxLength(5).setRequired(true)))
    .addSubcommand(sub => sub
      .setName('reset')
      .setDescription('Reset prefix back to &')),

  new SlashCommandBuilder()
    .setName('noprefix')
    .setDescription('Manage who can run commands without a prefix')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand(sub => sub
      .setName('add')
      .setDescription('Allow a user to run commands without a prefix')
      .addUserOption(o => o.setName('user').setDescription('User to allow').setRequired(true)))
    .addSubcommand(sub => sub
      .setName('remove')
      .setDescription('Revoke no-prefix access from a user')
      .addUserOption(o => o.setName('user').setDescription('User to remove').setRequired(true)))
    .addSubcommand(sub => sub
      .setName('list')
      .setDescription('List users with no-prefix access'))
    .addSubcommand(sub => sub
      .setName('server')
      .setDescription('Toggle no-prefix mode for the entire server')
      .addStringOption(o => o
        .setName('state')
        .setDescription('Enable or disable server-wide no-prefix')
        .setRequired(true)
        .addChoices({ name: 'On', value: 'on' }, { name: 'Off', value: 'off' }))),

  new SlashCommandBuilder()
    .setName('filter')
    .setDescription('Configure basic AutoMod (spam, bad words, suspicious links)')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand(sub => sub
      .setName('status')
      .setDescription('View current basic AutoMod settings'))
    .addSubcommand(sub => sub
      .setName('toggle')
      .setDescription('Enable or disable basic AutoMod features')
      .addStringOption(o => o
        .setName('feature')
        .setDescription('Feature to toggle')
        .setRequired(true)
        .addChoices(
          { name: 'Master Switch (All)', value: 'master' },
          { name: 'Anti-Spam', value: 'spam' },
          { name: 'Bad Words Filter', value: 'badwords' },
          { name: 'Suspicious Links Filter', value: 'links' },
        )))
    .addSubcommand(sub => sub
      .setName('addword')
      .setDescription('Add a blocked word or phrase')
      .addStringOption(o => o.setName('word').setDescription('Word or phrase to block').setRequired(true)))
    .addSubcommand(sub => sub
      .setName('removeword')
      .setDescription('Remove a blocked word or phrase')
      .addStringOption(o => o.setName('word').setDescription('Word or phrase to remove').setRequired(true)))
    .addSubcommand(sub => sub
      .setName('allowdomain')
      .setDescription('Allow or remove a whitelisted link domain')
      .addStringOption(o => o.setName('domain').setDescription('Domain (e.g. youtube.com)').setRequired(true))),

  new SlashCommandBuilder()
    .setName('ticket-panel')
    .setDescription('Post a clean Support Ticket panel in this channel')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addStringOption(o => o.setName('title').setDescription('Panel title'))
    .addStringOption(o => o.setName('description').setDescription('Panel description')),

  new SlashCommandBuilder()
    .setName('ticket')
    .setDescription('Create or manage a support ticket')
    .addSubcommand(sub => sub
      .setName('open')
      .setDescription('Open a new support ticket')
      .addStringOption(o => o.setName('subject').setDescription('Short reason for the ticket')))
    .addSubcommand(sub => sub
      .setName('close')
      .setDescription('Close the current ticket channel'))
    .addSubcommand(sub => sub
      .setName('add')
      .setDescription('Add a user to this ticket')
      .addUserOption(o => o.setName('user').setDescription('User to add').setRequired(true))),
];

export const COMMUNITY_COMMAND_NAMES = new Set(communityCommands.map(c => c.name));

function buildSetupPayload(guild, database) {
  const s = database.getGuildSettings(guild.id);
  const statusIcon = (on) => (on ? '✅ Enabled' : '❌ Disabled');
  const chText = (id) => (id ? `<#${id}>` : '*Not set*');
  const roleText = (id) => (id ? `<@&${id}>` : '*Not set*');

  const embed = createVexaEmbed({
    title: `Lune Setup Wizard • ${guild.name}`,
    description: `Current Prefix: \`${s.prefix || '&'}\` • Server No-Prefix: **${statusIcon(s.noPrefixGuild)}**\nUse the buttons and menus below to configure your server in seconds.`,
    color: COLORS.PRIMARY,
    fields: [
      {
        name: '👋 Welcome & Goodbye',
        value: `Welcome: **${statusIcon(s.welcomeEnabled)}** (${chText(s.welcomeChannelId)})\nGoodbye: **${statusIcon(s.goodbyeEnabled)}** (${chText(s.goodbyeChannelId)})`,
        inline: true,
      },
      {
        name: '📋 Logs & Auto-Role',
        value: `Mod Logs: ${chText(s.modLogChannelId)}\nJoin/Leave Logs: ${chText(s.joinLeaveLogChannelId)}\nAuto-Role: ${roleText(s.autoRoleId)}`,
        inline: true,
      },
      {
        name: '🛡️ Basic AutoMod & Tickets',
        value: `Basic AutoMod: **${statusIcon(s.basicAutomodEnabled)}**\nTicket Category: ${chText(s.ticketCategoryId)}\nSupport Role: ${roleText(s.ticketSupportRoleId)}`,
        inline: false,
      },
    ],
  });

  const row1 = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('setup_toggle_welcome').setLabel(s.welcomeEnabled ? 'Disable Welcome' : 'Enable Welcome').setStyle(s.welcomeEnabled ? ButtonStyle.Danger : ButtonStyle.Success),
    new ButtonBuilder().setCustomId('setup_toggle_goodbye').setLabel(s.goodbyeEnabled ? 'Disable Goodbye' : 'Enable Goodbye').setStyle(s.goodbyeEnabled ? ButtonStyle.Danger : ButtonStyle.Success),
    new ButtonBuilder().setCustomId('setup_toggle_automod').setLabel(s.basicAutomodEnabled ? 'Disable AutoMod' : 'Enable AutoMod').setStyle(s.basicAutomodEnabled ? ButtonStyle.Danger : ButtonStyle.Success),
    new ButtonBuilder().setCustomId('setup_edit_messages').setLabel('Edit Messages').setStyle(ButtonStyle.Secondary),
  );

  const row2 = new ActionRowBuilder().addComponents(
    new ChannelSelectMenuBuilder()
      .setCustomId('setup_welcome_channel')
      .setPlaceholder('Set Welcome & Goodbye Channel...')
      .setChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement),
  );

  const row3 = new ActionRowBuilder().addComponents(
    new ChannelSelectMenuBuilder()
      .setCustomId('setup_modlog_channel')
      .setPlaceholder('Set Moderation Log Channel...')
      .setChannelTypes(ChannelType.GuildText),
  );

  const row4 = new ActionRowBuilder().addComponents(
    new ChannelSelectMenuBuilder()
      .setCustomId('setup_joinlog_channel')
      .setPlaceholder('Set Join / Leave Log Channel...')
      .setChannelTypes(ChannelType.GuildText),
  );

  const row5 = new ActionRowBuilder().addComponents(
    new RoleSelectMenuBuilder()
      .setCustomId('setup_autorole')
      .setPlaceholder('Set Auto-Role for new members...'),
  );

  return { embeds: [embed], components: [row1, row2, row3, row4, row5] };
}

async function openTicketForUser(ctx, database, subject) {
  const { guild, user } = ctx;
  const existing = database.getOpenTicketByUser(guild.id, user.id);
  if (existing) {
    const ch = await guild.channels.fetch(existing.channelId).catch(() => null);
    if (ch) {
      return ctx.reply({ embeds: [errorEmbed(`You already have an open ticket: ${ch}`)], ephemeral: true });
    }
    database.closeTicket(existing.channelId, 'system');
  }

  if (!guild.members.me.permissions.has(PermissionFlagsBits.ManageChannels)) {
    return ctx.reply({ embeds: [errorEmbed('I need the **Manage Channels** permission to create tickets.')], ephemeral: true });
  }

  const settings = database.getGuildSettings(guild.id);
  const safeName = user.username.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12) || 'user';
  const category = settings.ticketCategoryId
    ? await guild.channels.fetch(settings.ticketCategoryId).catch(() => null)
    : null;
  const supportRole = settings.ticketSupportRoleId
    ? await guild.roles.fetch(settings.ticketSupportRoleId).catch(() => null)
    : null;

  const overwrites = [
    { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
    {
      id: user.id,
      allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.AttachFiles],
    },
    {
      id: guild.members.me.id,
      allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ManageChannels, PermissionFlagsBits.ReadMessageHistory],
    },
  ];
  if (supportRole) {
    overwrites.push({
      id: supportRole.id,
      allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory],
    });
  }

  const channel = await guild.channels.create({
    name: `ticket-${safeName}`,
    type: ChannelType.GuildText,
    parent: category?.type === ChannelType.GuildCategory ? category.id : undefined,
    permissionOverwrites: overwrites,
    reason: `Ticket opened by ${user.tag}`,
  });

  const ticket = database.createTicket(guild.id, channel.id, user.id, subject);
  const embed = createVexaEmbed({
    title: `Support Ticket #${ticket.id}`,
    description: `Hello ${user}, thanks for reaching out!\n**Subject:** ${subject}\n\nA staff member will assist you shortly. Click **Close Ticket** when your issue is resolved.`,
    color: COLORS.PRIMARY,
  });

  const closeRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('lune_ticket_close').setLabel('Close Ticket').setStyle(ButtonStyle.Danger),
  );

  await channel.send({
    content: supportRole ? `${user} ${supportRole}` : `${user}`,
    embeds: [embed],
    components: [closeRow],
    allowedMentions: supportRole
      ? { users: [user.id], roles: [supportRole.id] }
      : { users: [user.id] },
  });

  return ctx.reply({ embeds: [successEmbed('Ticket Created', `Your ticket is ready: ${channel}`)], ephemeral: true });
}

async function closeTicketChannel(ctx, database) {
  const { guild, channel, user } = ctx;
  const ticket = database.getTicketByChannel(channel.id);
  if (!ticket || ticket.status !== 'open') {
    return ctx.reply({ embeds: [errorEmbed('This channel is not an active ticket.')], ephemeral: true });
  }

  const settings = database.getGuildSettings(guild.id);
  const isStaff =
    ctx.member.permissions.has(PermissionFlagsBits.ManageChannels) ||
    (settings.ticketSupportRoleId && ctx.member.roles.cache.has(settings.ticketSupportRoleId));

  if (ticket.userId !== user.id && !isStaff) {
    return ctx.reply({ embeds: [errorEmbed('Only the ticket creator or staff can close this ticket.')], ephemeral: true });
  }

  database.closeTicket(channel.id, user.id);
  await ctx.reply({
    embeds: [infoEmbed('Ticket Closing', `Ticket #${ticket.id} closed by ${user}. Deleting channel in 5 seconds...`)],
  });

  const logChannelId = settings.ticketLogChannelId || settings.modLogChannelId;
  if (logChannelId) {
    const logCh = await guild.channels.fetch(logChannelId).catch(() => null);
    if (logCh?.isTextBased()) {
      await logCh.send({
        embeds: [createVexaEmbed({
          title: `Ticket #${ticket.id} Closed`,
          color: COLORS.WARNING,
          fields: [
            { name: 'Opened By', value: `<@${ticket.userId}>`, inline: true },
            { name: 'Closed By', value: `${user.tag}`, inline: true },
            { name: 'Subject', value: ticket.subject || 'Support Ticket', inline: false },
          ],
        })],
      }).catch(() => {});
    }
  }

  setTimeout(() => channel.delete(`Ticket #${ticket.id} closed by ${user.tag}`).catch(() => {}), 5000);
}

export async function handleCommunityCommand(ctx, context) {
  const { commandName, guild, member } = ctx;
  const { database } = context;

  if (!guild) {
    return ctx.reply({ embeds: [errorEmbed('This command can only be used inside a server.')], ephemeral: true });
  }

  if (commandName === 'setup') {
    if (!member.permissions.has(PermissionFlagsBits.ManageGuild)) {
      return ctx.reply({ embeds: [errorEmbed('You need the **Manage Server** permission.')], ephemeral: true });
    }
    return ctx.reply({ ...buildSetupPayload(guild, database), ephemeral: true });
  }

  if (commandName === 'prefix') {
    const sub = ctx.getSubcommand() || 'view';
    const s = database.getGuildSettings(guild.id);

    if (sub === 'view') {
      return ctx.reply({
        embeds: [infoEmbed('Server Prefix', `Current prefix is \`${s.prefix || '&'}\`.\nYou can also use Slash (\`/\`) or mention me (${ctx.client.user}).`)],
      });
    }

    if (!member.permissions.has(PermissionFlagsBits.ManageGuild)) {
      return ctx.reply({ embeds: [errorEmbed('You need the **Manage Server** permission to change the prefix.')], ephemeral: true });
    }

    if (sub === 'reset') {
      database.upsertGuildSettings(guild.id, { prefix: '&' });
      return ctx.reply({ embeds: [successEmbed('Prefix Reset', 'Server prefix reset to `&`.')] });
    }

    const newPrefix = (sub === 'set' ? ctx.getString('prefix', 1) : sub)?.trim();
    if (!newPrefix || newPrefix.length > 5) {
      return ctx.reply({ embeds: [errorEmbed('Prefix must be 1–5 characters long.')], ephemeral: true });
    }
    database.upsertGuildSettings(guild.id, { prefix: newPrefix });
    return ctx.reply({ embeds: [successEmbed('Prefix Updated', `Server prefix is now \`${newPrefix}\`.`)] });
  }

  if (commandName === 'noprefix') {
    if (!member.permissions.has(PermissionFlagsBits.ManageGuild)) {
      return ctx.reply({ embeds: [errorEmbed('You need the **Manage Server** permission.')], ephemeral: true });
    }
    const sub = ctx.getSubcommand();

    if (sub === 'add') {
      const target = await ctx.getUser('user', 1);
      if (!target) return ctx.reply({ embeds: [errorEmbed('Usage: `noprefix add <@user|id>`')], ephemeral: true });
      if (target.bot) return ctx.reply({ embeds: [errorEmbed('Bots cannot be added to no-prefix.')], ephemeral: true });
      database.addNoPrefixUser(guild.id, target.id, ctx.user.id);
      return ctx.reply({ embeds: [successEmbed('No-Prefix Granted', `${target} can now run commands without a prefix in this server.`)] });
    }

    if (sub === 'remove') {
      const target = await ctx.getUser('user', 1);
      if (!target) return ctx.reply({ embeds: [errorEmbed('Usage: `noprefix remove <@user|id>`')], ephemeral: true });
      database.removeNoPrefixUser(guild.id, target.id);
      return ctx.reply({ embeds: [successEmbed('No-Prefix Revoked', `Removed no-prefix access from ${target}.`)] });
    }

    if (sub === 'list') {
      const s = database.getGuildSettings(guild.id);
      const rows = database.getNoPrefixUsers(guild.id);
      const list = rows.length ? rows.map(r => `• <@${r.userId}> (\`${r.userId}\`)`).join('\n') : '*No individual users added*';
      return ctx.reply({
        embeds: [infoEmbed('No-Prefix Access', `**Server-Wide No-Prefix:** ${s.noPrefixGuild ? '✅ Enabled' : '❌ Disabled'}\n\n${list}`)],
        ephemeral: true,
      });
    }

    if (sub === 'server') {
      const state = ctx.getString('state', 1)?.toLowerCase();
      if (state !== 'on' && state !== 'off') {
        return ctx.reply({ embeds: [errorEmbed('Usage: `noprefix server <on|off>`')], ephemeral: true });
      }
      database.upsertGuildSettings(guild.id, { noPrefixGuild: state === 'on' ? 1 : 0 });
      return ctx.reply({
        embeds: [successEmbed('Server No-Prefix Updated', `Server-wide no-prefix is now **${state === 'on' ? 'Enabled' : 'Disabled'}**.`)],
      });
    }

    return ctx.reply({ embeds: [errorEmbed('Usage: `noprefix add|remove|list|server ...`')], ephemeral: true });
  }

  if (commandName === 'filter') {
    if (!member.permissions.has(PermissionFlagsBits.ManageGuild)) {
      return ctx.reply({ embeds: [errorEmbed('You need the **Manage Server** permission.')], ephemeral: true });
    }
    const sub = ctx.getSubcommand() || 'status';
    const s = database.getGuildSettings(guild.id);

    if (sub === 'status') {
      const words = s.badWords.length ? s.badWords.map(w => `\`${w}\``).join(', ') : '*None*';
      const domains = s.allowedLinks.length ? s.allowedLinks.map(d => `\`${d}\``).join(', ') : '*None*';
      return ctx.reply({
        embeds: [infoEmbed('Basic AutoMod Settings', null, [
          { name: 'Master Switch', value: s.basicAutomodEnabled ? '✅ Enabled' : '❌ Disabled', inline: true },
          { name: 'Anti-Spam', value: s.spamEnabled ? `✅ ${s.spamThreshold} msgs / ${Math.round(s.spamWindowMs / 1000)}s` : '❌ Disabled', inline: true },
          { name: 'Bad Words', value: s.badWordsEnabled ? '✅ Enabled' : '❌ Disabled', inline: true },
          { name: 'Links Filter', value: s.linksEnabled ? '✅ Enabled' : '❌ Disabled', inline: true },
          { name: 'Blocked Words', value: words.slice(0, 1000), inline: false },
          { name: 'Allowed Link Domains', value: domains.slice(0, 1000), inline: false },
        ])],
        ephemeral: true,
      });
    }

    if (sub === 'toggle') {
      const feature = ctx.getString('feature', 1)?.toLowerCase();
      if (!['master', 'spam', 'badwords', 'links'].includes(feature)) {
        return ctx.reply({ embeds: [errorEmbed('Choose one of: `master`, `spam`, `badwords`, `links`.')], ephemeral: true });
      }
      const patch = {};
      if (feature === 'master') patch.basicAutomodEnabled = !s.basicAutomodEnabled;
      if (feature === 'spam') patch.spamEnabled = !s.spamEnabled;
      if (feature === 'badwords') patch.badWordsEnabled = !s.badWordsEnabled;
      if (feature === 'links') patch.linksEnabled = !s.linksEnabled;
      const updated = database.upsertGuildSettings(guild.id, patch);
      const stateVal = feature === 'master' ? updated.basicAutomodEnabled
        : feature === 'spam' ? updated.spamEnabled
          : feature === 'badwords' ? updated.badWordsEnabled
            : updated.linksEnabled;
      return ctx.reply({
        embeds: [successEmbed('AutoMod Updated', `**${feature}** is now **${stateVal ? 'Enabled' : 'Disabled'}**.`)],
        ephemeral: true,
      });
    }

    if (sub === 'addword') {
      const word = ctx.getString('word', 1, true)?.trim().toLowerCase();
      if (!word) return ctx.reply({ embeds: [errorEmbed('Please enter a valid word.')], ephemeral: true });
      const list = Array.from(new Set([...s.badWords, word]));
      database.upsertGuildSettings(guild.id, { badWords: list });
      return ctx.reply({ embeds: [successEmbed('Word Added', `Added \`${word}\` to blocked words.`)], ephemeral: true });
    }

    if (sub === 'removeword') {
      const word = ctx.getString('word', 1, true)?.trim().toLowerCase();
      if (!word) return ctx.reply({ embeds: [errorEmbed('Please enter a valid word.')], ephemeral: true });
      const list = s.badWords.filter(w => w.toLowerCase() !== word);
      database.upsertGuildSettings(guild.id, { badWords: list });
      return ctx.reply({ embeds: [successEmbed('Word Removed', `Removed \`${word}\` from blocked words.`)], ephemeral: true });
    }

    if (sub === 'allowdomain') {
      const rawDomain = ctx.getString('domain', 1)?.trim().toLowerCase();
      const domain = rawDomain?.replace(/^https?:\/\//, '').split('/')[0];
      if (!domain || !domain.includes('.')) return ctx.reply({ embeds: [errorEmbed('Please enter a valid domain (e.g. `youtube.com`).')], ephemeral: true });
      const exists = s.allowedLinks.some(d => d.toLowerCase() === domain);
      const list = exists
        ? s.allowedLinks.filter(d => d.toLowerCase() !== domain)
        : [...s.allowedLinks, domain];
      database.upsertGuildSettings(guild.id, { allowedLinks: list });
      return ctx.reply({
        embeds: [successEmbed('Domain Updated', exists ? `Removed \`${domain}\` from allowed links.` : `Added \`${domain}\` to allowed links.`)],
        ephemeral: true,
      });
    }

    return ctx.reply({
      embeds: [errorEmbed('Usage: `filter status | toggle <master|spam|badwords|links> | addword <word> | removeword <word> | allowdomain <domain>`')],
      ephemeral: true,
    });
  }

  if (commandName === 'ticket-panel') {
    if (!member.permissions.has(PermissionFlagsBits.ManageGuild)) {
      return ctx.reply({ embeds: [errorEmbed('You need the **Manage Server** permission.')], ephemeral: true });
    }
    if (!ctx.channel.permissionsFor(guild.members.me)?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.EmbedLinks])) {
      return ctx.reply({ embeds: [errorEmbed('I am missing **Send Messages** or **Embed Links** permission in this channel.')], ephemeral: true });
    }
    const title = (ctx.isSlash ? ctx.getString('title') : null) || '🎫 Support Center';
    const description = (ctx.isSlash ? ctx.getString('description') : ctx.getString('description', 0, true))
      || 'Need help from our team? Click the button below to open a private support ticket.';

    const embed = createVexaEmbed({ title, description, color: COLORS.PRIMARY });
    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('lune_ticket_open').setLabel('Create Ticket').setStyle(ButtonStyle.Primary),
    );
    await ctx.channel.send({ embeds: [embed], components: [row] });
    return ctx.reply({ embeds: [successEmbed('Ticket Panel Posted', 'Members can now open tickets using the panel.')], ephemeral: true });
  }

  if (commandName === 'ticket') {
    const sub = ctx.getSubcommand() || 'open';
    if (sub === 'open') {
      const subject = ctx.getString('subject', 1, true) || 'Support Ticket';
      return openTicketForUser(ctx, database, subject);
    }
    if (sub === 'close') {
      return closeTicketChannel(ctx, database);
    }
    if (sub === 'add') {
      const ticket = database.getTicketByChannel(ctx.channel.id);
      if (!ticket || ticket.status !== 'open') {
        return ctx.reply({ embeds: [errorEmbed('This command can only be used inside an open ticket channel.')], ephemeral: true });
      }
      const settings = database.getGuildSettings(guild.id);
      const isStaff =
        member.permissions.has(PermissionFlagsBits.ManageChannels) ||
        (settings.ticketSupportRoleId && member.roles.cache.has(settings.ticketSupportRoleId));
      if (ticket.userId !== ctx.user.id && !isStaff) {
        return ctx.reply({ embeds: [errorEmbed('Only the ticket creator or staff can add users to this ticket.')], ephemeral: true });
      }
      if (!ctx.channel.permissionsFor(guild.members.me)?.has(PermissionFlagsBits.ManageChannels)) {
        return ctx.reply({ embeds: [errorEmbed('I need **Manage Channels** permission in this channel to add users.')], ephemeral: true });
      }
      const targetUser = await ctx.getUser('user', 1);
      if (!targetUser) return ctx.reply({ embeds: [errorEmbed('Usage: `ticket add <@user>`')], ephemeral: true });
      await ctx.channel.permissionOverwrites.edit(targetUser.id, {
        ViewChannel: true,
        SendMessages: true,
        ReadMessageHistory: true,
      });
      return ctx.reply({ embeds: [successEmbed('User Added', `Added ${targetUser} to this ticket.`)] });
    }

    return ctx.reply({ embeds: [errorEmbed('Usage: `ticket open [subject] | ticket close | ticket add <@user>`')], ephemeral: true });
  }

  return false;
}

export async function handleCommunityInteraction(interaction, context) {
  const { database } = context;
  const guild = interaction.guild;
  if (!guild) return false;

  if (interaction.isButton()) {
    if (interaction.customId === 'lune_ticket_open') {
      await openTicketForUser(interaction, database, 'Support Ticket');
      return true;
    }
    if (interaction.customId === 'lune_ticket_close') {
      await closeTicketChannel(interaction, database);
      return true;
    }
    if (interaction.customId.startsWith('setup_')) {
      if (!interaction.member.permissions.has(PermissionFlagsBits.ManageGuild)) {
        await interaction.reply({ embeds: [errorEmbed('You need the **Manage Server** permission.')], ephemeral: true });
        return true;
      }
      const s = database.getGuildSettings(guild.id);
      if (interaction.customId === 'setup_toggle_welcome') {
        database.upsertGuildSettings(guild.id, { welcomeEnabled: !s.welcomeEnabled });
        await interaction.update(buildSetupPayload(guild, database));
        return true;
      }
      if (interaction.customId === 'setup_toggle_goodbye') {
        database.upsertGuildSettings(guild.id, { goodbyeEnabled: !s.goodbyeEnabled });
        await interaction.update(buildSetupPayload(guild, database));
        return true;
      }
      if (interaction.customId === 'setup_toggle_automod') {
        database.upsertGuildSettings(guild.id, { basicAutomodEnabled: !s.basicAutomodEnabled });
        await interaction.update(buildSetupPayload(guild, database));
        return true;
      }
      if (interaction.customId === 'setup_edit_messages') {
        const modal = new ModalBuilder()
          .setCustomId('setup_messages_modal')
          .setTitle('Welcome & Goodbye Messages')
          .addComponents(
            new ActionRowBuilder().addComponents(
              new TextInputBuilder()
                .setCustomId('welcome_msg')
                .setLabel('Welcome Message ({user}, {server}, {memberCount})')
                .setStyle(TextInputStyle.Paragraph)
                .setValue(s.welcomeMessage || '')
                .setRequired(true)
            ),
            new ActionRowBuilder().addComponents(
              new TextInputBuilder()
                .setCustomId('goodbye_msg')
                .setLabel('Goodbye Message ({username}, {server}, {memberCount})')
                .setStyle(TextInputStyle.Paragraph)
                .setValue(s.goodbyeMessage || '')
                .setRequired(true)
            ),
          );
        await interaction.showModal(modal);
        return true;
      }
    }
  }

  if (interaction.isChannelSelectMenu() && interaction.customId.startsWith('setup_')) {
    if (!interaction.member.permissions.has(PermissionFlagsBits.ManageGuild)) {
      await interaction.reply({ embeds: [errorEmbed('You need the **Manage Server** permission.')], ephemeral: true });
      return true;
    }
    const channelId = interaction.values[0];
    if (interaction.customId === 'setup_welcome_channel') {
      database.upsertGuildSettings(guild.id, { welcomeChannelId: channelId, goodbyeChannelId: channelId });
    } else if (interaction.customId === 'setup_modlog_channel') {
      database.upsertGuildSettings(guild.id, { modLogChannelId: channelId });
    } else if (interaction.customId === 'setup_joinlog_channel') {
      database.upsertGuildSettings(guild.id, { joinLeaveLogChannelId: channelId });
    }
    await interaction.update(buildSetupPayload(guild, database));
    return true;
  }

  if (interaction.isRoleSelectMenu() && interaction.customId === 'setup_autorole') {
    if (!interaction.member.permissions.has(PermissionFlagsBits.ManageGuild)) {
      await interaction.reply({ embeds: [errorEmbed('You need the **Manage Server** permission.')], ephemeral: true });
      return true;
    }
    database.upsertGuildSettings(guild.id, { autoRoleId: interaction.values[0] });
    await interaction.update(buildSetupPayload(guild, database));
    return true;
  }

  if (interaction.isModalSubmit() && interaction.customId === 'setup_messages_modal') {
    if (!interaction.member.permissions.has(PermissionFlagsBits.ManageGuild)) {
      await interaction.reply({ embeds: [errorEmbed('You need the **Manage Server** permission.')], ephemeral: true });
      return true;
    }
    const welcomeMessage = interaction.fields.getTextInputValue('welcome_msg');
    const goodbyeMessage = interaction.fields.getTextInputValue('goodbye_msg');
    database.upsertGuildSettings(guild.id, { welcomeMessage, goodbyeMessage });
    await interaction.reply({ embeds: [successEmbed('Messages Saved', 'Welcome and goodbye messages updated.')], ephemeral: true });
    return true;
  }

  return false;
}
