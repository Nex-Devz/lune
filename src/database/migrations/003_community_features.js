export default {
  name: "003_community_features",
  up(db) {
    db.exec(`
      CREATE TABLE IF NOT EXISTS guild_settings (
        guildId TEXT PRIMARY KEY,
        welcomeEnabled INTEGER DEFAULT 0,
        welcomeChannelId TEXT,
        welcomeMessage TEXT DEFAULT 'Welcome {user} to **{server}**! You are member #{memberCount}.',
        goodbyeEnabled INTEGER DEFAULT 0,
        goodbyeChannelId TEXT,
        goodbyeMessage TEXT DEFAULT '**{username}** has left **{server}**. We now have {memberCount} members.',
        modLogChannelId TEXT,
        joinLeaveLogChannelId TEXT,
        autoRoleId TEXT,
        basicAutomodEnabled INTEGER DEFAULT 0,
        spamEnabled INTEGER DEFAULT 1,
        spamThreshold INTEGER DEFAULT 5,
        spamWindowMs INTEGER DEFAULT 5000,
        badWordsEnabled INTEGER DEFAULT 1,
        badWords TEXT DEFAULT '[]',
        linksEnabled INTEGER DEFAULT 0,
        allowedLinks TEXT DEFAULT '[]',
        ticketCategoryId TEXT,
        ticketLogChannelId TEXT,
        ticketSupportRoleId TEXT,
        updatedAt TEXT
      );

      CREATE TABLE IF NOT EXISTS warnings (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        guildId TEXT NOT NULL,
        userId TEXT NOT NULL,
        moderatorId TEXT NOT NULL,
        reason TEXT NOT NULL,
        createdAt TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS tickets (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        guildId TEXT NOT NULL,
        channelId TEXT NOT NULL,
        userId TEXT NOT NULL,
        subject TEXT DEFAULT 'Support Ticket',
        status TEXT DEFAULT 'open',
        createdAt TEXT NOT NULL,
        closedAt TEXT,
        closedBy TEXT
      );

      CREATE INDEX IF NOT EXISTS idx_warnings_guild_user ON warnings (guildId, userId);
      CREATE INDEX IF NOT EXISTS idx_tickets_guild_user ON tickets (guildId, userId, status);
      CREATE INDEX IF NOT EXISTS idx_tickets_channel ON tickets (channelId);
    `);
  }
};
