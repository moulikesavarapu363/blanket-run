import crypto from 'node:crypto';
import { db } from '../db/client.js';
import { env } from '../config/env.js';
import { DELIVERY_FLOW, createHttpError } from '../utils/validators.js';

export async function listDeliveries(filters = {}, user = null) {
  const effectiveFilters = { ...filters };
  if (user?.role === 'Volunteer') {
    effectiveFilters.volunteerId = user.userId;
    delete effectiveFilters.shelterId;
    delete effectiveFilters.collectionPointId;
  } else if (user?.role === 'Shelter') {
    if (!user.shelterId) return [];
    effectiveFilters.shelterId = user.shelterId;
    delete effectiveFilters.volunteerId;
    delete effectiveFilters.collectionPointId;
  } else if (user?.role === 'Donation Centre') {
    if (!user.collectionPointId) return [];
    effectiveFilters.collectionPointId = user.collectionPointId;
    delete effectiveFilters.volunteerId;
    delete effectiveFilters.shelterId;
  }

  let res;
  if (effectiveFilters.volunteerId) {
    res = await db.query({
      TableName: env.tables.deliveries,
      IndexName: 'VolunteerDeliveryIndex',
      KeyConditionExpression: 'volunteerId = :vid',
      ExpressionAttributeValues: { ':vid': effectiveFilters.volunteerId }
    });
  } else if (effectiveFilters.shelterId) {
    res = await db.query({
      TableName: env.tables.deliveries,
      IndexName: 'ShelterDeliveryIndex',
      KeyConditionExpression: 'shelterId = :sid',
      ExpressionAttributeValues: { ':sid': effectiveFilters.shelterId }
    });
  } else if (effectiveFilters.status) {
    res = await db.query({
      TableName: env.tables.deliveries,
      IndexName: 'DeliveryStatusIndex',
      KeyConditionExpression: '#status = :st',
      ExpressionAttributeNames: { '#status': 'status' },
      ExpressionAttributeValues: { ':st': effectiveFilters.status }
    });
  } else {
    res = await db.scan({ TableName: env.tables.deliveries });
  }

  let items = res.Items || [];
  if (effectiveFilters.volunteerId) {
    items = items.filter((d) => d.volunteerId === effectiveFilters.volunteerId);
  }
  if (effectiveFilters.shelterId) {
    items = items.filter((d) => d.shelterId === effectiveFilters.shelterId);
  }
  if (effectiveFilters.collectionPointId) {
    items = items.filter((d) => d.collectionPointId === effectiveFilters.collectionPointId);
  }
  if (effectiveFilters.status) {
    items = items.filter((d) => d.status === effectiveFilters.status);
  }

  return items.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
}

export async function updateDeliveryStatus(deliveryId, nextStatus, note, actor) {
  const normalizedStatus = String(nextStatus || '').trim().toUpperCase();
  if (!DELIVERY_FLOW.includes(normalizedStatus)) {
    throw createHttpError(400, `Invalid status. Must be one of: ${DELIVERY_FLOW.join(' → ')}`);
  }

  const delRes = await db.get({
    TableName: env.tables.deliveries,
    Key: { deliveryId }
  });
  const delivery = delRes.Item;
  if (!delivery) {
    throw createHttpError(404, `Delivery ${deliveryId} not found`);
  }

  if (actor.role === 'Volunteer' && delivery.volunteerId !== actor.userId) {
    throw createHttpError(403, 'Volunteers can only update deliveries assigned to them');
  }
  if (actor.role === 'Shelter' && (!actor.shelterId || delivery.shelterId !== actor.shelterId)) {
    throw createHttpError(403, 'Shelters can only update deliveries destined for their assigned shelter');
  }

  const currentIdx = DELIVERY_FLOW.indexOf(delivery.status);
  const nextIdx = DELIVERY_FLOW.indexOf(normalizedStatus);

  if (nextIdx <= currentIdx) {
    throw createHttpError(
      400,
      `Cannot transition delivery from '${delivery.status}' to '${normalizedStatus}'. Status must advance forward.`
    );
  }

  const now = new Date().toISOString();
  const updatedHistory = [
    ...(delivery.statusHistory || []),
    {
      status: normalizedStatus,
      timestamp: now,
      note: String(note || `Status updated to ${normalizedStatus} by ${actor.name}`).trim()
    }
  ];

  const txItems = [
    {
      Update: {
        TableName: env.tables.deliveries,
        Key: { deliveryId },
        ConditionExpression: '#status = :currentStatus',
        UpdateExpression: 'SET #status = :nextStatus, statusHistory = :hist, updatedAt = :now',
        ExpressionAttributeNames: { '#status': 'status' },
        ExpressionAttributeValues: {
          ':currentStatus': delivery.status,
          ':nextStatus': normalizedStatus,
          ':hist': updatedHistory,
          ':now': now
        }
      }
    }
  ];

  if (normalizedStatus === 'DELIVERED') {
    const cpRes = await db.get({
      TableName: env.tables.collectionPoints,
      Key: { collectionPointId: delivery.collectionPointId }
    });
    const cp = cpRes.Item;

    txItems.push({
      Update: {
        TableName: env.tables.volunteerClaims,
        Key: { claimId: delivery.claimId },
        UpdateExpression: 'SET #status = :completed',
        ExpressionAttributeNames: { '#status': 'status' },
        ExpressionAttributeValues: { ':completed': 'COMPLETED' }
      }
    });

    txItems.push({
      Put: {
        TableName: env.tables.inventory,
        Item: {
          collectionPointId: delivery.collectionPointId,
          transactionId: `TXN-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
          type: 'DELIVERY_COMPLETED',
          blanketsDelta: 0,
          jacketsDelta: 0,
          availableBlanketsAfter: cp ? cp.availableBlankets : 0,
          availableJacketsAfter: cp ? cp.availableJackets : 0,
          actorId: actor.userId,
          actorName: actor.name,
          referenceId: deliveryId,
          note: `Delivered ${delivery.blankets} blankets & ${delivery.jackets} jackets to ${delivery.shelterName}`,
          createdAt: now
        }
      }
    });

    txItems.push({
      Put: {
        TableName: env.tables.notifications,
        Item: {
          recipientScope: 'ALL',
          notificationId: `NOTIF-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
          type: 'DELIVERY_COMPLETED',
          severity: 'success',
          title: `Delivery Completed: ${deliveryId}`,
          message: `${delivery.volunteerName} delivered ${delivery.blankets} blankets & ${delivery.jackets} jackets to ${delivery.shelterName}.`,
          relatedId: deliveryId,
          read: false,
          createdAt: now
        }
      }
    });
  } else {
    txItems.push({
      Put: {
        TableName: env.tables.notifications,
        Item: {
          recipientScope: 'ALL',
          notificationId: `NOTIF-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
          type: 'DELIVERY_UPDATE',
          severity: 'info',
          title: `Delivery ${deliveryId}: ${normalizedStatus}`,
          message: `${delivery.volunteerName} updated ${delivery.collectionPointName} → ${delivery.shelterName} to ${normalizedStatus}.`,
          relatedId: deliveryId,
          read: false,
          createdAt: now
        }
      }
    });
  }

  try {
    await db.transactWrite({ TransactItems: txItems });
  } catch (err) {
    if (err.name === 'TransactionCanceledException') {
      throw createHttpError(409, 'Delivery status changed concurrently. Please refresh.');
    }
    throw err;
  }

  const updatedRes = await db.get({
    TableName: env.tables.deliveries,
    Key: { deliveryId }
  });
  return updatedRes.Item;
}
