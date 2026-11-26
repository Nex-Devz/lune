const snipeMap = new Map();

export function recordDeletedMessage(message) {
  if (!message?.guild || !message.channel || message.author?.bot) return;
  const content = message.content?.trim() || '';
  const attachments = Array.from(message.attachments?.values?.() || []).map(a => a.url);
  if (!content && attachments.length === 0) return;

  snipeMap.set(message.channel.id, {
    authorTag: message.author?.tag || 'Unknown',
    authorAvatar: message.author?.displayAvatarURL({ size: 128 }) || null,
    content,
    attachments,
    deletedAt: Date.now(),
  });
}

export function getSnipedMessage(channelId) {
  return snipeMap.get(channelId) || null;
}
