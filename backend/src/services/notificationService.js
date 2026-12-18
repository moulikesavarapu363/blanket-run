import crypto from 'node:crypto';
import { db } from '../db/client.js';
import { env } from '../config/env.js';

export async function createNotification({
  recipientScope = 'ALL',
  type,
  severity = 'info',
  title,
  message,
  relatedId = null
}) {
  const item = {
    recipientScope,
    notificationId: `NOTIF-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
    type,
    severity,
    title,
    message,
    relatedId,
    read: false,
    createdAt: new Date().toISOString()
  };

  await db.put({
    TableName: env.tables.notifications,
    Item: item
  });

  return item;
}

export async function listNotifications(user = null) {
  const scopes = user ? ['ALL', user.userId, `ROLE:${user.role}`] : ['ALL'];
  const results = await Promise.all(
    scopes.map((scope) =>
      db.query({
        TableName: env.tables.notifications,
        KeyConditionExpression: 'recipientScope = :scope',
        ExpressionAttributeValues: { ':scope': scope }
      })
    )
  );

  const items = results.flatMap((r) => r.Items || []);
  return items.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

export async function markNotificationRead(recipientScope, notificationId) {
  const res = await db.update({
    TableName: env.tables.notifications,
    Key: { recipientScope, notificationId },
    UpdateExpression: 'SET #read = :r',
    ExpressionAttributeNames: { '#read': 'read' },
    ExpressionAttributeValues: { ':r': true }
  });
  return res.Attributes;
}

export async function markAllNotificationsRead(user) {
  const items = await listNotifications(user);
  const unread = items.filter((item) => !item.read);
  await Promise.all(
    unread.map((item) =>
      db.update({
        TableName: env.tables.notifications,
        Key: { recipientScope: item.recipientScope, notificationId: item.notificationId },
        UpdateExpression: 'SET #read = :r',
        ExpressionAttributeNames: { '#read': 'read' },
        ExpressionAttributeValues: { ':r': true }
      })
    )
  );
  return { updatedCount: unread.length };
}
