import { infoEmbed } from '../utils/commandHelpers.js';
import { finishGiveaway } from '../commands/giveaway.js';

let intervalHandle = null;

export function startBackgroundTasks(client, database) {
  if (intervalHandle) return;

  intervalHandle = setInterval(async () => {
    const nowIso = new Date().toISOString();

    // 1. Due Giveaways
    try {
      const dueGiveaways = database.getDueGiveaways(nowIso);
      for (const gw of dueGiveaways) {
        await finishGiveaway(client, database, gw).catch(() => {});
      }
    } catch (err) {
      console.error('[Luna] Giveaway poller error:', err.message);
    }

    // 2. Due Reminders
    try {
      const dueReminders = database.getDueReminders(nowIso);
      for (const rem of dueReminders) {
        database.markReminderSent(rem.id);
        const channel = await client.channels.fetch(rem.channelId).catch(() => null);
        if (channel?.isTextBased()) {
          await channel.send({
            content: `<@${rem.userId}>`,
            embeds: [infoEmbed('⏰ Reminder', rem.message)],
            allowedMentions: { users: [rem.userId] },
          }).catch(() => {});
        } else {
          const user = await client.users.fetch(rem.userId).catch(() => null);
          if (user) {
            await user.send({ embeds: [infoEmbed('⏰ Reminder', rem.message)] }).catch(() => {});
          }
        }
      }
    } catch (err) {
      console.error('[Luna] Reminder poller error:', err.message);
    }
  }, 10_000);
}

export function stopBackgroundTasks() {
  if (intervalHandle) {
    clearInterval(intervalHandle);
    intervalHandle = null;
  }
}
