export class CommandContext {
  constructor({ interaction = null, message = null, commandName, args = [] }) {
    this.interaction = interaction;
    this.message = message;
    this.isSlash = Boolean(interaction);
    this.commandName = commandName;
    this.args = args;
    this._replyMessage = null;
  }

  get client() {
    return this.isSlash ? this.interaction.client : this.message.client;
  }

  get guild() {
    return this.isSlash ? this.interaction.guild : this.message.guild;
  }

  get channel() {
    return this.isSlash ? this.interaction.channel : this.message.channel;
  }

  get user() {
    return this.isSlash ? this.interaction.user : this.message.author;
  }

  get member() {
    return this.isSlash ? this.interaction.member : this.message.member;
  }

  get createdTimestamp() {
    return this.isSlash ? this.interaction.createdTimestamp : this.message.createdTimestamp;
  }

  async reply(payload) {
    if (this.isSlash) {
      if (this.interaction.deferred || this.interaction.replied) {
        return this.interaction.editReply(payload);
      }
      return this.interaction.reply(payload);
    }
    const clean = { ...payload };
    delete clean.ephemeral;
    if (!clean.allowedMentions) {
      clean.allowedMentions = { repliedUser: false };
    }
    this._replyMessage = await this.message.reply(clean).catch(() => this.channel.send(clean));
    return this._replyMessage;
  }

  async deferReply(options = {}) {
    if (this.isSlash) {
      return this.interaction.deferReply(options);
    }
    await this.channel.sendTyping().catch(() => {});
  }

  async editReply(payload) {
    if (this.isSlash) {
      return this.interaction.editReply(payload);
    }
    const clean = { ...payload };
    delete clean.ephemeral;
    if (!clean.allowedMentions) {
      clean.allowedMentions = { repliedUser: false };
    }
    if (this._replyMessage) {
      return this._replyMessage.edit(clean);
    }
    this._replyMessage = await this.message.reply(clean).catch(() => this.channel.send(clean));
    return this._replyMessage;
  }

  getSubcommand() {
    if (this.isSlash) {
      return this.interaction.options.getSubcommand(false);
    }
    return this.args[0]?.toLowerCase() || null;
  }

  getString(name, argIndex = 0, joinRest = false) {
    if (this.isSlash) {
      return this.interaction.options.getString(name);
    }
    if (joinRest) {
      const joined = this.args.slice(argIndex).join(' ').trim();
      return joined || null;
    }
    return this.args[argIndex] ?? null;
  }

  getInteger(name, argIndex = 0) {
    if (this.isSlash) {
      return this.interaction.options.getInteger(name);
    }
    const raw = this.args[argIndex];
    if (raw === undefined || !/^-?\d+$/.test(raw.trim())) return null;
    const num = Number(raw.trim());
    return Number.isSafeInteger(num) ? num : null;
  }

  async getUser(name, argIndex = 0, { fallbackToSelf = false } = {}) {
    if (this.isSlash) {
      return this.interaction.options.getUser(name) || (fallbackToSelf ? this.user : null);
    }
    const raw = this.args[argIndex];
    if (raw) {
      const mentionMatch = raw.match(/^(?:<@!?)?(\d{17,20})>?$/);
      if (mentionMatch) {
        const fetched = await this.client.users.fetch(mentionMatch[1]).catch(() => null);
        if (fetched) return fetched;
      }
      if (this.guild) {
        const q = raw.toLowerCase();
        const cached = this.guild.members.cache.find(
          m => m.user.username.toLowerCase() === q || m.displayName.toLowerCase() === q
        );
        if (cached) return cached.user;
        const queried = await this.guild.members.fetch({ query: raw, limit: 5 }).catch(() => null);
        const exact = queried?.find(
          m => m.user.username.toLowerCase() === q || m.displayName.toLowerCase() === q
        );
        if (exact) return exact.user;
      }
    }
    if (this.message?.reference?.messageId) {
      const refMsg = await this.channel.messages.fetch(this.message.reference.messageId).catch(() => null);
      if (refMsg?.author) return refMsg.author;
    }
    return fallbackToSelf ? this.user : null;
  }

  async getRole(name, argIndex = 0) {
    if (this.isSlash) {
      return this.interaction.options.getRole(name);
    }
    if (!this.guild) return null;
    const raw = this.args[argIndex];
    if (!raw) return null;
    const roleMatch = raw.match(/^(?:<@&)?(\d{17,20})>?$/);
    if (roleMatch) {
      return this.guild.roles.fetch(roleMatch[1]).catch(() => null);
    }
    const q = this.args.slice(argIndex).join(' ').toLowerCase();
    return this.guild.roles.cache.find(r => r.name.toLowerCase() === q) || null;
  }

  async getChannel(name, argIndex = 0) {
    if (this.isSlash) {
      return this.interaction.options.getChannel(name);
    }
    if (!this.guild) return null;
    const raw = this.args[argIndex];
    if (!raw) return null;
    const chMatch = raw.match(/^(?:<#)?(\d{17,20})>?$/);
    if (chMatch) {
      return this.guild.channels.fetch(chMatch[1]).catch(() => null);
    }
    const q = raw.replace(/^#/, '').toLowerCase();
    return this.guild.channels.cache.find(c => c.name.toLowerCase() === q) || null;
  }
}
