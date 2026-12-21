import crypto from 'node:crypto';
import { db } from '../db/client.js';
import { env } from '../config/env.js';
import { createNotification } from './notificationService.js';
import {
  createHttpError,
  requireNonEmptyString,
  requireNonNegativeInt
} from '../utils/validators.js';

export async function listCollectionPoints(user = null) {
  const res = await db.scan({ TableName: env.tables.collectionPoints });
  let items = res.Items || [];
  if (user?.role === 'Donation Centre') {
    items = user.collectionPointId
      ? items.filter((cp) => cp.collectionPointId === user.collectionPointId)
      : [];
  }
  return items.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
}

export async function listInventoryHistory(collectionPointId = null, user = null) {
  let targetCpId = collectionPointId;
  if (user?.role === 'Donation Centre') {
    if (!user.collectionPointId) {
      throw createHttpError(403, 'No collection point is assigned to your account.');
    }
    if (collectionPointId && collectionPointId !== user.collectionPointId) {
      throw createHttpError(
        403,
        'Access denied: you can only view inventory history for your assigned collection point.'
      );
    }
    targetCpId = user.collectionPointId;
  }

  const res = targetCpId
    ? await db.query({
        TableName: env.tables.inventory,
        KeyConditionExpression: 'collectionPointId = :cpId',
        ExpressionAttributeValues: { ':cpId': targetCpId }
      })
    : await db.scan({ TableName: env.tables.inventory });

  return (res.Items || []).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

export async function createCollectionPoint(payload, actor) {
  const name = requireNonEmptyString(payload.name, 'Collection point name');
  const address = requireNonEmptyString(payload.address, 'Address');
  const location = requireNonEmptyString(payload.location, 'Location');
  const availableBlankets = requireNonNegativeInt(payload.availableBlankets ?? 0, 'Available blankets');
  const availableJackets = requireNonNegativeInt(payload.availableJackets ?? 0, 'Available jackets');
  const contactName = requireNonEmptyString(payload.contactName || actor.name, 'Contact name');
  const contactPhone = requireNonEmptyString(payload.contactPhone, 'Contact phone');
  const contactEmail = String(payload.contactEmail || actor.email || '').trim();

  const now = new Date().toISOString();
  const collectionPointId = `CP-${crypto.randomInt(200, 999)}-${crypto.randomBytes(1).toString('hex').toUpperCase()}`;

  const cp = {
    collectionPointId,
    name,
    address,
    location,
    availableBlankets,
    availableJackets,
    claimedBlankets: 0,
    claimedJackets: 0,
    totalDonatedBlankets: availableBlankets,
    totalDonatedJackets: availableJackets,
    contactName,
    contactPhone,
    contactEmail,
    createdAt: now,
    updatedAt: now
  };

  const txItems = [
    {
      Put: {
        TableName: env.tables.collectionPoints,
        Item: cp,
        ConditionExpression: 'attribute_not_exists(collectionPointId)'
      }
    }
  ];

  if (availableBlankets > 0 || availableJackets > 0) {
    txItems.push({
      Put: {
        TableName: env.tables.inventory,
        Item: {
          collectionPointId,
          transactionId: `TXN-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
          type: 'STOCK_ADDED',
          blanketsDelta: availableBlankets,
          jacketsDelta: availableJackets,
          availableBlanketsAfter: availableBlankets,
          availableJacketsAfter: availableJackets,
          actorId: actor.userId,
          actorName: actor.name,
          referenceId: collectionPointId,
          note: `Registered new collection point ${name}`,
          createdAt: now
        }
      }
    });
  }

  await db.transactWrite({ TransactItems: txItems });

  await createNotification({
    type: 'STOCK_UPDATE',
    severity: 'info',
    title: `New Collection Point Registered: ${name}`,
    message: `${name} (${location}) opened with ${availableBlankets} blankets & ${availableJackets} jackets.`,
    relatedId: collectionPointId
  });

  return cp;
}

export async function updateCollectionPointStock(collectionPointId, payload, actor) {
  if (actor?.role === 'Donation Centre') {
    if (!actor.collectionPointId) {
      throw createHttpError(403, 'No collection point is assigned to your account.');
    }
    if (collectionPointId !== actor.collectionPointId) {
      throw createHttpError(
        403,
        'Access denied: you can only manage inventory for your assigned collection point.'
      );
    }
  }

  const blanketsDelta = Number(payload.blanketsDelta ?? 0);
  const jacketsDelta = Number(payload.jacketsDelta ?? 0);
  const mode = payload.mode === 'set' ? 'set' : 'add';

  if (!Number.isInteger(blanketsDelta) || !Number.isInteger(jacketsDelta)) {
    throw createHttpError(400, 'Blanket and jacket quantities must be whole numbers');
  }

  const existingRes = await db.get({
    TableName: env.tables.collectionPoints,
    Key: { collectionPointId }
  });
  const cp = existingRes.Item;
  if (!cp) {
    throw createHttpError(404, `Collection point ${collectionPointId} not found`);
  }

  let deltaB = blanketsDelta;
  let deltaJ = jacketsDelta;

  if (mode === 'set') {
    if (blanketsDelta < 0 || jacketsDelta < 0) {
      throw createHttpError(400, 'Stock quantities cannot be negative');
    }
    deltaB = blanketsDelta - cp.availableBlankets;
    deltaJ = jacketsDelta - cp.availableJackets;
  }

  if (deltaB === 0 && deltaJ === 0) {
    throw createHttpError(400, 'No inventory quantity change specified');
  }

  const newAvailableB = cp.availableBlankets + deltaB;
  const newAvailableJ = cp.availableJackets + deltaJ;

  if (newAvailableB < 0 || newAvailableJ < 0) {
    throw createHttpError(400, 'Stock update would result in negative available inventory');
  }

  const now = new Date().toISOString();
  const donatedIncrementB = deltaB > 0 ? deltaB : 0;
  const donatedIncrementJ = deltaJ > 0 ? deltaJ : 0;
  const txnId = `TXN-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

  try {
    await db.transactWrite({
      TransactItems: [
        {
          Update: {
            TableName: env.tables.collectionPoints,
            Key: { collectionPointId },
            ConditionExpression: 'availableBlankets = :expectedB AND availableJackets = :expectedJ',
            UpdateExpression:
              'SET availableBlankets = availableBlankets + :deltaB, availableJackets = availableJackets + :deltaJ, totalDonatedBlankets = totalDonatedBlankets + :incB, totalDonatedJackets = totalDonatedJackets + :incJ, updatedAt = :now',
            ExpressionAttributeValues: {
              ':expectedB': cp.availableBlankets,
              ':expectedJ': cp.availableJackets,
              ':deltaB': deltaB,
              ':deltaJ': deltaJ,
              ':incB': donatedIncrementB,
              ':incJ': donatedIncrementJ,
              ':now': now
            }
          }
        },
        {
          Put: {
            TableName: env.tables.inventory,
            Item: {
              collectionPointId,
              transactionId: txnId,
              type: deltaB >= 0 && deltaJ >= 0 ? 'STOCK_ADDED' : 'STOCK_ADJUSTED',
              blanketsDelta: deltaB,
              jacketsDelta: deltaJ,
              availableBlanketsAfter: newAvailableB,
              availableJacketsAfter: newAvailableJ,
              actorId: actor.userId,
              actorName: actor.name,
              referenceId: collectionPointId,
              note: String(payload.note || (deltaB >= 0 && deltaJ >= 0 ? 'Donation intake added' : 'Manual stock adjustment')).trim(),
              createdAt: now
            }
          }
        }
      ]
    });
  } catch (err) {
    if (err.name === 'TransactionCanceledException') {
      throw createHttpError(409, 'Inventory changed concurrently. Please refresh and retry.');
    }
    throw err;
  }

  const updatedRes = await db.get({
    TableName: env.tables.collectionPoints,
    Key: { collectionPointId }
  });

  await createNotification({
    type: 'STOCK_UPDATE',
    severity: 'info',
    title: `Inventory Updated at ${cp.name}`,
    message: `${actor.name} updated stock (${deltaB >= 0 ? `+${deltaB}` : deltaB} blankets, ${deltaJ >= 0 ? `+${deltaJ}` : deltaJ} jackets). Available: ${newAvailableB} blankets, ${newAvailableJ} jackets.`,
    relatedId: collectionPointId
  });

  return updatedRes.Item;
}
