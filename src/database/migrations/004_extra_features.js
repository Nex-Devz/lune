export default {
  name: "004_extra_features",
  up(db) {
    const cols = db.prepare("PRAGMA table_info(guild_settings)").all().map(c => c.name);
    if (!cols.includes("prefix")) {
      db.exec("ALTER TABLE guild_settings ADD COLUMN prefix TEXT DEFAULT '&'");
    }
    if (!cols.includes("noPrefixGuild")) {
      db.exec("ALTER TABLE guild_settings ADD COLUMN noPrefixGuild INTEGER DEFAULT 0");
    }

    db.exec(`
      CREATE TABLE IF NOT EXISTS no_prefix_users (
        guildId TEXT NOT NULL,
        userId TEXT NOT NULL,
        addedBy TEXT,
        createdAt TEXT NOT NULL,
        PRIMARY KEY (guildId, userId)
      );

      CREATE TABLE IF NOT EXISTS afk_users (
        guildId TEXT NOT NULL,
        userId TEXT NOT NULL,
        reason TEXT,
        since TEXT NOT NULL,
        PRIMARY KEY (guildId, userId)
      );

      CREATE TABLE IF NOT EXISTS giveaways (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        guildId TEXT NOT NULL,
        channelId TEXT NOT NULL,
        messageId TEXT,
        hostId TEXT NOT NULL,
        prize TEXT NOT NULL,
        winnersCount INTEGER DEFAULT 1,
        participants TEXT DEFAULT '[]',
        endsAt TEXT NOT NULL,
        ended INTEGER DEFAULT 0,
        createdAt TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS reminders (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        guildId TEXT,
        channelId TEXT NOT NULL,
        userId TEXT NOT NULL,
        message TEXT NOT NULL,
        remindAt TEXT NOT NULL,
        sent INTEGER DEFAULT 0,
        createdAt TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_giveaways_active ON giveaways (ended, endsAt);
      CREATE INDEX IF NOT EXISTS idx_reminders_due ON reminders (sent, remindAt);
    `);
  }
};
