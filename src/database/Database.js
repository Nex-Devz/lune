import Database from "better-sqlite3";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { runMigrations } from "./migrations/index.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const DATA_DIR = join(__dirname, "..", "..", "data");
const DB_PATH = join(DATA_DIR, "antin8.sqlite");

export class LunaDatabase {
  #db;
  #statements;

  constructor() {
    mkdirSync(DATA_DIR, { recursive: true });
    this.#db = new Database(DB_PATH);
    this.#db.pragma("journal_mode = WAL");
    this.#db.pragma("foreign_keys = ON");
    this.#statements = {};
  }

  async init() {
    await runMigrations(this.#db);
    this.#prepareStatements();
    return this;
  }

  run(fn) {
    return this.#db.transaction(fn)();
  }

  close() {
    this.#db.close();
  }

  #prepareStatements() {
    this.#statements = {
      getGuild: this.#db.prepare("SELECT * FROM guilds WHERE guildId = ?"),
      upsertGuild: this.#db.prepare(`
        INSERT INTO guilds (guildId, ownerId, name, createdAt, updatedAt)
        VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(guildId) DO UPDATE SET
          ownerId = excluded.ownerId,
          name = excluded.name,
          updatedAt = excluded.updatedAt
      `),
      deleteGuild: this.#db.prepare("DELETE FROM guilds WHERE guildId = ?"),

      getSecurityConfig: this.#db.prepare(
        "SELECT * FROM security_config WHERE guildId = ?"
      ),
      upsertSecurityConfig: this.#db.prepare(`
        INSERT INTO security_config (guildId, config, updatedAt)
        VALUES (?, ?, ?)
        ON CONFLICT(guildId) DO UPDATE SET
          config = excluded.config,
          updatedAt = excluded.updatedAt
      `),

      getWhitelist: this.#db.prepare(
        "SELECT * FROM whitelist WHERE guildId = ?"
      ),
      addWhitelist: this.#db.prepare(
        "INSERT INTO whitelist (guildId, targetId, targetType, actions, addedBy, createdAt) VALUES (?, ?, ?, ?, ?, ?)"
      ),
      removeWhitelist: this.#db.prepare(
        "DELETE FROM whitelist WHERE guildId = ? AND targetId = ? AND targetType = ?"
      ),

      getExtraOwners: this.#db.prepare(
        "SELECT * FROM extra_owners WHERE guildId = ?"
      ),
      addExtraOwner: this.#db.prepare(
        "INSERT OR IGNORE INTO extra_owners (guildId, userId, addedBy, createdAt) VALUES (?, ?, ?, ?)"
      ),
      removeExtraOwner: this.#db.prepare(
        "DELETE FROM extra_owners WHERE guildId = ? AND userId = ?"
      ),

      getProtectedRoles: this.#db.prepare(
        "SELECT * FROM protected_roles WHERE guildId = ?"
      ),
      setProtectedRoles: this.#db.prepare(
        "INSERT OR REPLACE INTO protected_roles (guildId, roleId, addedBy, createdAt) VALUES (?, ?, ?, ?)"
      ),

      getProtectedChannels: this.#db.prepare(
        "SELECT * FROM protected_channels WHERE guildId = ?"
      ),
      setProtectedChannels: this.#db.prepare(
        "INSERT OR REPLACE INTO protected_channels (guildId, channelId, addedBy, createdAt) VALUES (?, ?, ?, ?)"
      ),

      getProtectedWebhooks: this.#db.prepare(
        "SELECT * FROM protected_webhooks WHERE guildId = ?"
      ),
      setProtectedWebhooks: this.#db.prepare(
        "INSERT OR REPLACE INTO protected_webhooks (guildId, webhookId, webhookUrl, addedBy, createdAt) VALUES (?, ?, ?, ?, ?)"
      ),

      getTrustedBots: this.#db.prepare(
        "SELECT * FROM trusted_bots WHERE guildId = ?"
      ),
      addTrustedBot: this.#db.prepare(
        "INSERT OR IGNORE INTO trusted_bots (guildId, botId, addedBy, createdAt) VALUES (?, ?, ?, ?)"
      ),
      removeTrustedBot: this.#db.prepare(
        "DELETE FROM trusted_bots WHERE guildId = ? AND botId = ?"
      ),

      addIncident: this.#db.prepare(
        "INSERT INTO security_incidents (guildId, module, action, executorId, targetId, severity, risk, evidence, actionTaken, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
      ),
      getIncidents: this.#db.prepare(
        "SELECT * FROM security_incidents WHERE guildId = ? ORDER BY createdAt DESC LIMIT ?"
      ),

      addPunishmentHistory: this.#db.prepare(
        "INSERT INTO punishment_history (guildId, executorId, action, reason, moderator, createdAt) VALUES (?, ?, ?, ?, ?, ?)"
      ),
      getPunishmentHistory: this.#db.prepare(
        "SELECT * FROM punishment_history WHERE guildId = ? ORDER BY createdAt DESC LIMIT ?"
      ),

      addSecuritySnapshot: this.#db.prepare(
        "INSERT INTO security_snapshots (guildId, resourceType, resourceId, snapshot, createdAt) VALUES (?, ?, ?, ?, ?)"
      ),
      getSecuritySnapshots: this.#db.prepare(
        "SELECT * FROM security_snapshots WHERE guildId = ? AND resourceType = ? AND resourceId = ? ORDER BY createdAt DESC LIMIT ?"
      ),

      addInviteHistory: this.#db.prepare(
        "INSERT INTO invite_history (guildId, code, inviterId, channelId, uses, maxUses, maxAge, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
      ),
      getInviteHistory: this.#db.prepare(
        "SELECT * FROM invite_history WHERE guildId = ? ORDER BY createdAt DESC LIMIT ?"
      ),

      getAutoModConfig: this.#db.prepare(
        "SELECT * FROM guild_automod WHERE guildId = ?"
      ),
      upsertAutoModConfig: this.#db.prepare(`
        INSERT INTO guild_automod (
          guildId, enabled, logChannelId, notificationsEnabled,
          notificationDuration, dmEnabled, escalationEnabled, updatedAt
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(guildId) DO UPDATE SET
          enabled = excluded.enabled,
          logChannelId = excluded.logChannelId,
          notificationsEnabled = excluded.notificationsEnabled,
          notificationDuration = excluded.notificationDuration,
          dmEnabled = excluded.dmEnabled,
          escalationEnabled = excluded.escalationEnabled,
          updatedAt = excluded.updatedAt
      `),

      getAutoModRules: this.#db.prepare(
        "SELECT * FROM automod_rules WHERE guildId = ? ORDER BY id ASC"
      ),
      getAutoModRuleByDiscordId: this.#db.prepare(
        "SELECT * FROM automod_rules WHERE guildId = ? AND discordRuleId = ?"
      ),
      getAutoModRuleByType: this.#db.prepare(
        "SELECT * FROM automod_rules WHERE guildId = ? AND type = ?"
      ),
      upsertAutoModRule: this.#db.prepare(`
        INSERT INTO automod_rules (
          guildId, discordRuleId, type, name, enabled, state,
          actionConfig, exemptRoles, exemptChannels, createdAt, updatedAt
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          discordRuleId = excluded.discordRuleId,
          name = excluded.name,
          enabled = excluded.enabled,
          state = excluded.state,
          actionConfig = excluded.actionConfig,
          exemptRoles = excluded.exemptRoles,
          exemptChannels = excluded.exemptChannels,
          updatedAt = excluded.updatedAt
      `),
      deleteAutoModRule: this.#db.prepare(
        "DELETE FROM automod_rules WHERE guildId = ? AND type = ?"
      ),
      setAutoModRuleState: this.#db.prepare(
        "UPDATE automod_rules SET state = ?, updatedAt = ? WHERE guildId = ? AND type = ?"
      ),

      addAutoModViolation: this.#db.prepare(
        "INSERT INTO automod_violations (guildId, userId, ruleId, ruleName, channelId, action, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?)"
      ),
      getAutoModViolations: this.#db.prepare(
        "SELECT * FROM automod_violations WHERE guildId = ? ORDER BY createdAt DESC LIMIT ?"
      ),
      countAutoModViolations: this.#db.prepare(
        "SELECT COUNT(*) as count FROM automod_violations WHERE guildId = ? AND userId = ? AND createdAt >= ?"
      ),

      upsertAutoModStat: this.#db.prepare(`
        INSERT INTO automod_stats (guildId, date, blocked, warnings, timeouts, alerts)
        VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(guildId, date) DO UPDATE SET
          blocked = excluded.blocked,
          warnings = excluded.warnings,
          timeouts = excluded.timeouts,
          alerts = excluded.alerts
      `),
      getAutoModStat: this.#db.prepare(
        "SELECT * FROM automod_stats WHERE guildId = ? AND date = ?"
      ),
      sumAutoModStatRange: this.#db.prepare(
        "SELECT COALESCE(SUM(blocked),0) as blocked, COALESCE(SUM(warnings),0) as warnings, COALESCE(SUM(timeouts),0) as timeouts, COALESCE(SUM(alerts),0) as alerts FROM automod_stats WHERE guildId = ? AND date >= ?"
      ),
    };
  }

  getGuild(guildId) {
    return this.#statements.getGuild.get(guildId);
  }

  upsertGuild(guildId, ownerId, name, createdAt, updatedAt) {
    return this.#statements.upsertGuild.run(
      guildId,
      ownerId,
      name,
      createdAt,
      updatedAt
    );
  }

  deleteGuild(guildId) {
    return this.#statements.deleteGuild.run(guildId);
  }

  getSecurityConfig(guildId) {
    return this.#statements.getSecurityConfig.get(guildId);
  }

  upsertSecurityConfig(guildId, config, updatedAt) {
    return this.#statements.upsertSecurityConfig.run(
      guildId,
      JSON.stringify(config),
      updatedAt
    );
  }

  getWhitelist(guildId) {
    return this.#statements.getWhitelist.all(guildId);
  }

  addWhitelist(guildId, targetId, targetType, actions, addedBy, createdAt) {
    return this.#statements.addWhitelist.run(
      guildId,
      targetId,
      targetType,
      actions,
      addedBy,
      createdAt
    );
  }

  removeWhitelist(guildId, targetId, targetType) {
    return this.#statements.removeWhitelist.run(guildId, targetId, targetType);
  }

  getExtraOwners(guildId) {
    return this.#statements.getExtraOwners.all(guildId);
  }

  addExtraOwner(guildId, userId, addedBy, createdAt) {
    return this.#statements.addExtraOwner.run(guildId, userId, addedBy, createdAt);
  }

  removeExtraOwner(guildId, userId) {
    return this.#statements.removeExtraOwner.run(guildId, userId);
  }

  getProtectedRoles(guildId) {
    return this.#statements.getProtectedRoles.all(guildId);
  }

  setProtectedRoles(guildId, roleId, addedBy, createdAt) {
    return this.#statements.setProtectedRoles.run(
      guildId,
      roleId,
      addedBy,
      createdAt
    );
  }

  getProtectedChannels(guildId) {
    return this.#statements.getProtectedChannels.all(guildId);
  }

  setProtectedChannels(guildId, channelId, addedBy, createdAt) {
    return this.#statements.setProtectedChannels.run(
      guildId,
      channelId,
      addedBy,
      createdAt
    );
  }

  getProtectedWebhooks(guildId) {
    return this.#statements.getProtectedWebhooks.all(guildId);
  }

  setProtectedWebhooks(
    guildId,
    webhookId,
    webhookUrl,
    addedBy,
    createdAt
  ) {
    return this.#statements.setProtectedWebhooks.run(
      guildId,
      webhookId,
      webhookUrl,
      addedBy,
      createdAt
    );
  }

  getTrustedBots(guildId) {
    return this.#statements.getTrustedBots.all(guildId);
  }

  addTrustedBot(guildId, botId, addedBy, createdAt) {
    return this.#statements.addTrustedBot.run(
      guildId,
      botId,
      addedBy,
      createdAt
    );
  }

  removeTrustedBot(guildId, botId) {
    return this.#statements.removeTrustedBot.run(guildId, botId);
  }

  addIncident(
    guildId,
    module,
    action,
    executorId,
    targetId,
    severity,
    risk,
    evidence,
    actionTaken,
    createdAt
  ) {
    return this.#statements.addIncident.run(
      guildId,
      module,
      action,
      executorId,
      targetId,
      severity,
      risk,
      JSON.stringify(evidence),
      actionTaken,
      createdAt
    );
  }

  getIncidents(guildId, limit = 50) {
    return this.#statements.getIncidents.all(guildId, limit);
  }

  addPunishmentHistory(
    guildId,
    executorId,
    action,
    reason,
    moderator,
    createdAt
  ) {
    return this.#statements.addPunishmentHistory.run(
      guildId,
      executorId,
      action,
      reason,
      moderator,
      createdAt
    );
  }

  getPunishmentHistory(guildId, limit = 50) {
    return this.#statements.getPunishmentHistory.all(guildId, limit);
  }

  addSecuritySnapshot(
    guildId,
    resourceType,
    resourceId,
    snapshot,
    createdAt
  ) {
    return this.#statements.addSecuritySnapshot.run(
      guildId,
      resourceType,
      resourceId,
      JSON.stringify(snapshot),
      createdAt
    );
  }

  getSecuritySnapshots(guildId, resourceType, resourceId, limit = 10) {
    return this.#statements.getSecuritySnapshots.all(
      guildId,
      resourceType,
      resourceId,
      limit
    );
  }

  addInviteHistory(
    guildId,
    code,
    inviterId,
    channelId,
    uses,
    maxUses,
    maxAge,
    createdAt
  ) {
    return this.#statements.addInviteHistory.run(
      guildId,
      code,
      inviterId,
      channelId,
      uses,
      maxUses,
      maxAge,
      createdAt
    );
  }

  getInviteHistory(guildId, limit = 50) {
    return this.#statements.getInviteHistory.all(guildId, limit);
  }

  getAutoModConfig(guildId) {
    return this.#statements.getAutoModConfig.get(guildId);
  }

  upsertAutoModConfig(guildId, cfg) {
    const now = new Date().toISOString();
    return this.#statements.upsertAutoModConfig.run(
      guildId,
      cfg.enabled ? 1 : 0,
      cfg.logChannelId || null,
      cfg.notificationsEnabled ? 1 : 0,
      cfg.notificationDuration || 5000,
      cfg.dmEnabled ? 1 : 0,
      cfg.escalationEnabled ? 1 : 0,
      now
    );
  }

  getAutoModRules(guildId) {
    return this.#statements.getAutoModRules.all(guildId);
  }

  getAutoModRuleByDiscordId(guildId, discordRuleId) {
    return this.#statements.getAutoModRuleByDiscordId.get(guildId, discordRuleId);
  }

  getAutoModRuleByType(guildId, type) {
    return this.#statements.getAutoModRuleByType.get(guildId, type);
  }

  upsertAutoModRule(guildId, rule) {
    const now = new Date().toISOString();
    return this.#statements.upsertAutoModRule.run(
      guildId,
      rule.discordRuleId || null,
      rule.type,
      rule.name,
      rule.enabled ? 1 : 0,
      rule.state || 'PENDING',
      rule.actionConfig ? JSON.stringify(rule.actionConfig) : null,
      rule.exemptRoles ? JSON.stringify(rule.exemptRoles) : null,
      rule.exemptChannels ? JSON.stringify(rule.exemptChannels) : null,
      now,
      now
    );
  }

  setAutoModRuleState(guildId, type, state) {
    return this.#statements.setAutoModRuleState.run(
      state,
      new Date().toISOString(),
      guildId,
      type
    );
  }

  deleteAutoModRule(guildId, type) {
    return this.#statements.deleteAutoModRule.run(guildId, type);
  }

  addAutoModViolation(guildId, userId, ruleId, ruleName, channelId, action, createdAt) {
    return this.#statements.addAutoModViolation.run(
      guildId,
      userId,
      ruleId,
      ruleName,
      channelId,
      action,
      createdAt
    );
  }

  getAutoModViolations(guildId, limit = 50) {
    return this.#statements.getAutoModViolations.all(guildId, limit);
  }

  countAutoModViolations(guildId, userId, sinceIso) {
    const row = this.#statements.countAutoModViolations.get(guildId, userId, sinceIso);
    return row ? row.count : 0;
  }

  upsertAutoModStat(guildId, date, counts) {
    return this.#statements.upsertAutoModStat.run(
      guildId,
      date,
      counts.blocked || 0,
      counts.warnings || 0,
      counts.timeouts || 0,
      counts.alerts || 0
    );
  }

  getAutoModStat(guildId, date) {
    return this.#statements.getAutoModStat.get(guildId, date);
  }

  sumAutoModStatRange(guildId, sinceIso) {
    const res = this.#statements.sumAutoModStatRange.get(guildId, sinceIso);
    return {
      blocked: res?.blocked ?? 0,
      warnings: res?.warnings ?? 0,
      timeouts: res?.timeouts ?? 0,
      alerts: res?.alerts ?? 0
    };
  }

  getGuildConfig(guildId) {
    const row = this.#statements.getSecurityConfig.get(guildId);
    if (!row) return null;
    try {
      return JSON.parse(row.config);
    } catch {
      return null;
    }
  }

  getConfig(guildId) {
    const flat = this.getGuildConfig(guildId);
    if (!flat) return null;
    const modules = {};
    for (const [key, value] of Object.entries(flat)) {
      if (typeof value === 'object' && value !== null && 'enabled' in value) {
        modules[key] = value;
        const lower = key.toLowerCase();
        modules[lower] = value;
        if (lower === 'antirole') {
          modules['antirôle'] = value;
          modules['antiRole'] = value;
        }
        if (lower === 'antiinviterole') {
          modules['antiinviteRole'] = value;
          modules['antiinvite-role'] = value;
        }
        if (lower === 'antilinkedrole') {
          modules['antiLinkedRole'] = value;
          modules['antilinked-role'] = value;
        }
        if (lower === 'antiemoji') {
          modules['antiEmoji'] = value;
        }
        if (lower === 'antiadminescalation') {
          modules['antiadministrator'] = value;
          modules['antiadmin'] = value;
        }
      }
    }
    return { guildId, modules };
  }

  async initGuildConfig(guildId) {
    const { createDefaultConfig } = await import("../config/defaults.js");
    const config = createDefaultConfig(guildId);
    this.upsertSecurityConfig(guildId, config, new Date().toISOString());
    return config;
  }

  setModule(guildId, module, enabled) {
    const config = this.getGuildConfig(guildId) || {};
    if (!config.modules) config.modules = {};
    config.modules[module] = enabled;
    this.upsertSecurityConfig(guildId, config, new Date().toISOString());
  }

  setThreshold(guildId, type, threshold) {
    const config = this.getGuildConfig(guildId) || {};
    if (!config.thresholds) config.thresholds = {};
    config.thresholds[type] = threshold;
    this.upsertSecurityConfig(guildId, config, new Date().toISOString());
  }

  setPunishment(guildId, severity, action) {
    const config = this.getGuildConfig(guildId) || {};
    if (!config.punishments) config.punishments = {};
    config.punishments[severity] = action;
    this.upsertSecurityConfig(guildId, config, new Date().toISOString());
  }

  setLockdown(guildId, enabled) {
    const config = this.getGuildConfig(guildId) || {};
    config.lockdown = enabled;
    this.upsertSecurityConfig(guildId, config, new Date().toISOString());
  }

  addProtected(guildId, type, resourceId) {
    const now = new Date().toISOString();
    if (type === 'roles') {
      this.setProtectedRoles(guildId, resourceId, 'system', now);
    } else if (type === 'channels') {
      this.setProtectedChannels(guildId, resourceId, 'system', now);
    } else if (type === 'webhooks') {
      this.setProtectedWebhooks(guildId, resourceId, '', 'system', now);
    }
  }

  removeProtected(guildId, type, resourceId) {
    if (type === 'roles') {
      this.#db.prepare("DELETE FROM protected_roles WHERE guildId = ? AND roleId = ?").run(guildId, resourceId);
    } else if (type === 'channels') {
      this.#db.prepare("DELETE FROM protected_channels WHERE guildId = ? AND channelId = ?").run(guildId, resourceId);
    } else if (type === 'webhooks') {
      this.#db.prepare("DELETE FROM protected_webhooks WHERE guildId = ? AND webhookId = ?").run(guildId, resourceId);
    }
  }

  getProtected(guildId, type) {
    if (type === 'roles') {
      return this.getProtectedRoles(guildId).map(r => r.roleId);
    } else if (type === 'channels') {
      return this.getProtectedChannels(guildId).map(c => c.channelId);
    } else if (type === 'webhooks') {
      return this.getProtectedWebhooks(guildId).map(w => w.webhookId);
    }
    return [];
  }

  getOwners(guildId) {
    return this.getExtraOwners(guildId).map(o => o.userId);
  }

  getLogs(guildId, limit = 50) {
    return this.getIncidents(guildId, limit);
  }

  getSnapshot(guildId, snapshotKey) {
    const row = this.#db.prepare("SELECT * FROM security_snapshots WHERE guildId = ? AND resourceId = ? ORDER BY createdAt DESC LIMIT 1").get(guildId, snapshotKey);
    return row ? { ...row, data: row.snapshot } : null;
  }

  upsertSnapshot(guildId, snapshotKey, data) {
    const now = new Date().toISOString();
    return this.addSecuritySnapshot(guildId, 'generic', snapshotKey, data, now);
  }

  // --- Guild Settings (Welcome/Goodbye, Logs, AutoRole, Basic AutoMod, Tickets) ---

  getGuildSettings(guildId) {
    const row = this.#db.prepare("SELECT * FROM guild_settings WHERE guildId = ?").get(guildId);
    if (!row) {
      return {
        guildId,
        prefix: "&",
        noPrefixGuild: 0,
        welcomeEnabled: 0,
        welcomeChannelId: null,
        welcomeMessage: "Welcome {user} to **{server}**! You are member #{memberCount}.",
        goodbyeEnabled: 0,
        goodbyeChannelId: null,
        goodbyeMessage: "**{username}** has left **{server}**. We now have {memberCount} members.",
        modLogChannelId: null,
        joinLeaveLogChannelId: null,
        autoRoleId: null,
        basicAutomodEnabled: 0,
        spamEnabled: 1,
        spamThreshold: 5,
        spamWindowMs: 5000,
        badWordsEnabled: 1,
        badWords: [],
        linksEnabled: 0,
        allowedLinks: [],
        ticketCategoryId: null,
        ticketLogChannelId: null,
        ticketSupportRoleId: null,
        updatedAt: null
      };
    }
    return {
      ...row,
      prefix: row.prefix || "&",
      noPrefixGuild: row.noPrefixGuild ? 1 : 0,
      badWords: safeJsonParse(row.badWords, []),
      allowedLinks: safeJsonParse(row.allowedLinks, [])
    };
  }

  upsertGuildSettings(guildId, patch) {
    const current = this.getGuildSettings(guildId);
    const merged = {
      ...current,
      ...patch,
      guildId,
      updatedAt: new Date().toISOString()
    };
    this.#db.prepare(`
      INSERT INTO guild_settings (
        guildId, prefix, noPrefixGuild,
        welcomeEnabled, welcomeChannelId, welcomeMessage,
        goodbyeEnabled, goodbyeChannelId, goodbyeMessage,
        modLogChannelId, joinLeaveLogChannelId, autoRoleId,
        basicAutomodEnabled, spamEnabled, spamThreshold, spamWindowMs,
        badWordsEnabled, badWords, linksEnabled, allowedLinks,
        ticketCategoryId, ticketLogChannelId, ticketSupportRoleId, updatedAt
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(guildId) DO UPDATE SET
        prefix = excluded.prefix,
        noPrefixGuild = excluded.noPrefixGuild,
        welcomeEnabled = excluded.welcomeEnabled,
        welcomeChannelId = excluded.welcomeChannelId,
        welcomeMessage = excluded.welcomeMessage,
        goodbyeEnabled = excluded.goodbyeEnabled,
        goodbyeChannelId = excluded.goodbyeChannelId,
        goodbyeMessage = excluded.goodbyeMessage,
        modLogChannelId = excluded.modLogChannelId,
        joinLeaveLogChannelId = excluded.joinLeaveLogChannelId,
        autoRoleId = excluded.autoRoleId,
        basicAutomodEnabled = excluded.basicAutomodEnabled,
        spamEnabled = excluded.spamEnabled,
        spamThreshold = excluded.spamThreshold,
        spamWindowMs = excluded.spamWindowMs,
        badWordsEnabled = excluded.badWordsEnabled,
        badWords = excluded.badWords,
        linksEnabled = excluded.linksEnabled,
        allowedLinks = excluded.allowedLinks,
        ticketCategoryId = excluded.ticketCategoryId,
        ticketLogChannelId = excluded.ticketLogChannelId,
        ticketSupportRoleId = excluded.ticketSupportRoleId,
        updatedAt = excluded.updatedAt
    `).run(
      guildId,
      merged.prefix || "&",
      merged.noPrefixGuild ? 1 : 0,
      merged.welcomeEnabled ? 1 : 0,
      merged.welcomeChannelId || null,
      merged.welcomeMessage,
      merged.goodbyeEnabled ? 1 : 0,
      merged.goodbyeChannelId || null,
      merged.goodbyeMessage,
      merged.modLogChannelId || null,
      merged.joinLeaveLogChannelId || null,
      merged.autoRoleId || null,
      merged.basicAutomodEnabled ? 1 : 0,
      merged.spamEnabled ? 1 : 0,
      Number(merged.spamThreshold) || 5,
      Number(merged.spamWindowMs) || 5000,
      merged.badWordsEnabled ? 1 : 0,
      JSON.stringify(Array.isArray(merged.badWords) ? merged.badWords : []),
      merged.linksEnabled ? 1 : 0,
      JSON.stringify(Array.isArray(merged.allowedLinks) ? merged.allowedLinks : []),
      merged.ticketCategoryId || null,
      merged.ticketLogChannelId || null,
      merged.ticketSupportRoleId || null,
      merged.updatedAt
    );
    return this.getGuildSettings(guildId);
  }

  // --- Warnings ---

  addWarning(guildId, userId, moderatorId, reason) {
    const now = new Date().toISOString();
    const info = this.#db
      .prepare("INSERT INTO warnings (guildId, userId, moderatorId, reason, createdAt) VALUES (?, ?, ?, ?, ?)")
      .run(guildId, userId, moderatorId, reason, now);
    return { id: info.lastInsertRowid, guildId, userId, moderatorId, reason, createdAt: now };
  }

  getWarnings(guildId, userId) {
    return this.#db
      .prepare("SELECT * FROM warnings WHERE guildId = ? AND userId = ? ORDER BY id DESC")
      .all(guildId, userId);
  }

  clearWarnings(guildId, userId) {
    const info = this.#db
      .prepare("DELETE FROM warnings WHERE guildId = ? AND userId = ?")
      .run(guildId, userId);
    return info.changes;
  }

  // --- Tickets ---

  createTicket(guildId, channelId, userId, subject = "Support Ticket") {
    const now = new Date().toISOString();
    const info = this.#db
      .prepare("INSERT INTO tickets (guildId, channelId, userId, subject, status, createdAt) VALUES (?, ?, ?, ?, 'open', ?)")
      .run(guildId, channelId, userId, subject, now);
    return { id: info.lastInsertRowid, guildId, channelId, userId, subject, status: "open", createdAt: now };
  }

  getOpenTicketByUser(guildId, userId) {
    return this.#db
      .prepare("SELECT * FROM tickets WHERE guildId = ? AND userId = ? AND status = 'open' ORDER BY id DESC LIMIT 1")
      .get(guildId, userId);
  }

  getTicketByChannel(channelId) {
    return this.#db
      .prepare("SELECT * FROM tickets WHERE channelId = ? ORDER BY id DESC LIMIT 1")
      .get(channelId);
  }

  closeTicket(channelId, closedBy) {
    const now = new Date().toISOString();
    return this.#db
      .prepare("UPDATE tickets SET status = 'closed', closedAt = ?, closedBy = ? WHERE channelId = ? AND status = 'open'")
      .run(now, closedBy, channelId);
  }

  // --- No-Prefix Users ---

  isNoPrefixUser(guildId, userId) {
    return Boolean(
      this.#db.prepare("SELECT 1 FROM no_prefix_users WHERE guildId = ? AND userId = ?").get(guildId, userId)
    );
  }

  addNoPrefixUser(guildId, userId, addedBy) {
    this.#db
      .prepare("INSERT OR IGNORE INTO no_prefix_users (guildId, userId, addedBy, createdAt) VALUES (?, ?, ?, ?)")
      .run(guildId, userId, addedBy, new Date().toISOString());
  }

  removeNoPrefixUser(guildId, userId) {
    return this.#db
      .prepare("DELETE FROM no_prefix_users WHERE guildId = ? AND userId = ?")
      .run(guildId, userId).changes;
  }

  getNoPrefixUsers(guildId) {
    return this.#db
      .prepare("SELECT * FROM no_prefix_users WHERE guildId = ? ORDER BY createdAt DESC")
      .all(guildId);
  }

  // --- AFK ---

  setAfk(guildId, userId, reason) {
    const since = new Date().toISOString();
    this.#db
      .prepare(`
        INSERT INTO afk_users (guildId, userId, reason, since) VALUES (?, ?, ?, ?)
        ON CONFLICT(guildId, userId) DO UPDATE SET reason = excluded.reason, since = excluded.since
      `)
      .run(guildId, userId, reason || "AFK", since);
    return { guildId, userId, reason: reason || "AFK", since };
  }

  getAfk(guildId, userId) {
    return this.#db.prepare("SELECT * FROM afk_users WHERE guildId = ? AND userId = ?").get(guildId, userId);
  }

  clearAfk(guildId, userId) {
    return this.#db.prepare("DELETE FROM afk_users WHERE guildId = ? AND userId = ?").run(guildId, userId).changes;
  }

  // --- Giveaways ---

  createGiveaway({ guildId, channelId, messageId, hostId, prize, winnersCount, endsAt }) {
    const now = new Date().toISOString();
    const info = this.#db
      .prepare(`
        INSERT INTO giveaways (guildId, channelId, messageId, hostId, prize, winnersCount, participants, endsAt, ended, createdAt)
        VALUES (?, ?, ?, ?, ?, ?, '[]', ?, 0, ?)
      `)
      .run(guildId, channelId, messageId || null, hostId, prize, winnersCount || 1, endsAt, now);
    return this.getGiveawayById(info.lastInsertRowid);
  }

  setGiveawayMessageId(id, messageId) {
    this.#db.prepare("UPDATE giveaways SET messageId = ? WHERE id = ?").run(messageId, id);
  }

  getGiveawayById(id) {
    const row = this.#db.prepare("SELECT * FROM giveaways WHERE id = ?").get(id);
    return row ? { ...row, participants: safeJsonParse(row.participants, []) } : null;
  }

  getGiveawayByMessageId(messageId) {
    const row = this.#db.prepare("SELECT * FROM giveaways WHERE messageId = ?").get(messageId);
    return row ? { ...row, participants: safeJsonParse(row.participants, []) } : null;
  }

  updateGiveawayParticipants(id, participants) {
    this.#db.prepare("UPDATE giveaways SET participants = ? WHERE id = ?").run(JSON.stringify(participants), id);
  }

  markGiveawayEnded(id) {
    this.#db.prepare("UPDATE giveaways SET ended = 1 WHERE id = ?").run(id);
  }

  getDueGiveaways(nowIso) {
    return this.#db
      .prepare("SELECT * FROM giveaways WHERE ended = 0 AND endsAt <= ?")
      .all(nowIso)
      .map(r => ({ ...r, participants: safeJsonParse(r.participants, []) }));
  }

  // --- Reminders ---

  createReminder({ guildId, channelId, userId, message, remindAt }) {
    const now = new Date().toISOString();
    const info = this.#db
      .prepare("INSERT INTO reminders (guildId, channelId, userId, message, remindAt, sent, createdAt) VALUES (?, ?, ?, ?, ?, 0, ?)")
      .run(guildId || null, channelId, userId, message, remindAt, now);
    return { id: info.lastInsertRowid, guildId, channelId, userId, message, remindAt, sent: 0, createdAt: now };
  }

  getDueReminders(nowIso) {
    return this.#db
      .prepare("SELECT * FROM reminders WHERE sent = 0 AND remindAt <= ?")
      .all(nowIso);
  }

  markReminderSent(id) {
    this.#db.prepare("UPDATE reminders SET sent = 1 WHERE id = ?").run(id);
  }
}

function safeJsonParse(str, fallback) {
  try {
    return str ? JSON.parse(str) : fallback;
  } catch {
    return fallback;
  }
}

export default LunaDatabase;
