import crypto from 'node:crypto';
import { db } from '../db/client.js';
import { env } from '../config/env.js';
import { createNotification } from './notificationService.js';
import {
  VALID_PRIORITIES,
  createHttpError,
  requireNonEmptyString,
  requireNonNegativeInt
} from '../utils/validators.js';

export async function listShelters(user = null) {
  const res = await db.scan({ TableName: env.tables.shelters });
  let items = res.Items || [];
  if (user?.role === 'Shelter') {
    items = user.shelterId ? items.filter((s) => s.shelterId === user.shelterId) : [];
  }
  const priorityWeight = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3 };
  return items.sort(
    (a, b) => (priorityWeight[a.priority] ?? 9) - (priorityWeight[b.priority] ?? 9)
  );
}

export async function listShelterRequests(user = null) {
  const res = await db.scan({ TableName: env.tables.shelterRequests });
  let items = res.Items || [];
  if (user?.role === 'Shelter') {
    items = user.shelterId ? items.filter((r) => r.shelterId === user.shelterId) : [];
  }
  return items.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
}

export async function createShelter(payload, actor) {
  const shelterName = requireNonEmptyString(payload.shelterName, 'Shelter name');
  const location = requireNonEmptyString(payload.location, 'Location');
  const address = String(payload.address || location).trim();
  const requiredBlankets = requireNonNegativeInt(payload.requiredBlankets ?? 0, 'Required blankets');
  const requiredJackets = requireNonNegativeInt(payload.requiredJackets ?? 0, 'Required jackets');
  const priority = String(payload.priority || 'MEDIUM').toUpperCase();
  if (!VALID_PRIORITIES.includes(priority)) {
    throw createHttpError(400, `Priority must be one of: ${VALID_PRIORITIES.join(', ')}`);
  }
  const contactName = requireNonEmptyString(payload.contactName || actor.name, 'Contact name');
  const contactPhone = requireNonEmptyString(payload.contactPhone, 'Contact phone');
  const contactEmail = String(payload.contactEmail || actor.email || '').trim();

  const now = new Date().toISOString();
  const shelterId = `SH-${crypto.randomInt(300, 999)}-${crypto.randomBytes(1).toString('hex').toUpperCase()}`;

  const shelter = {
    shelterId,
    shelterName,
    location,
    address,
    requiredBlankets,
    requiredJackets,
    priority,
    contactName,
    contactPhone,
    contactEmail,
    status: 'ACTIVE',
    createdAt: now,
    updatedAt: now
  };

  await db.put({
    TableName: env.tables.shelters,
    Item: shelter,
    ConditionExpression: 'attribute_not_exists(shelterId)'
  });

  // Also create an initial ShelterRequest if quantities > 0
  let initialRequest = null;
  if (requiredBlankets > 0 || requiredJackets > 0) {
    initialRequest = await createShelterRequest(
      {
        shelterId,
        requiredBlankets,
        requiredJackets,
        priority,
        notes: payload.notes || 'Initial shelter winter requirement'
      },
      actor
    );
  }

  return { shelter, initialRequest };
}

export async function createShelterRequest(payload, actor) {
  let shelterId;
  if (actor?.role === 'Shelter') {
    if (!actor.shelterId) {
      throw createHttpError(403, 'No shelter is assigned to your account.');
    }
    if (payload.shelterId && payload.shelterId !== actor.shelterId) {
      throw createHttpError(
        403,
        'Access denied: you can only create requests for your assigned shelter.'
      );
    }
    shelterId = actor.shelterId;
  } else {
    shelterId = requireNonEmptyString(payload.shelterId, 'Shelter ID');
  }
  const requiredBlankets = requireNonNegativeInt(payload.requiredBlankets ?? 0, 'Required blankets');
  const requiredJackets = requireNonNegativeInt(payload.requiredJackets ?? 0, 'Required jackets');
  if (requiredBlankets === 0 && requiredJackets === 0) {
    throw createHttpError(400, 'Please request at least 1 blanket or 1 jacket');
  }

  const shelterRes = await db.get({
    TableName: env.tables.shelters,
    Key: { shelterId }
  });
  const shelter = shelterRes.Item;
  if (!shelter) {
    throw createHttpError(404, `Shelter ${shelterId} not found`);
  }

  const priority = String(payload.priority || shelter.priority || 'MEDIUM').toUpperCase();
  if (!VALID_PRIORITIES.includes(priority)) {
    throw createHttpError(400, `Priority must be one of: ${VALID_PRIORITIES.join(', ')}`);
  }

  const now = new Date().toISOString();
  const requestId = `REQ-${Date.now().toString().slice(-4)}-${crypto.randomBytes(1).toString('hex').toUpperCase()}`;

  const requestItem = {
    requestId,
    shelterId: shelter.shelterId,
    shelterName: shelter.shelterName,
    location: shelter.location,
    requiredBlankets,
    requiredJackets,
    committedBlankets: 0,
    committedJackets: 0,
    remainingBlankets: requiredBlankets,
    remainingJackets: requiredJackets,
    priority,
    status: 'OPEN',
    notes: String(payload.notes || '').trim(),
    createdBy: actor.userId,
    createdAt: now,
    updatedAt: now
  };

  await db.transactWrite({
    TransactItems: [
      {
        Put: {
          TableName: env.tables.shelterRequests,
          Item: requestItem,
          ConditionExpression: 'attribute_not_exists(requestId)'
        }
      },
      {
        Update: {
          TableName: env.tables.shelters,
          Key: { shelterId: shelter.shelterId },
          UpdateExpression:
            'SET requiredBlankets = :rb, requiredJackets = :rj, priority = :p, updatedAt = :now',
          ExpressionAttributeValues: {
            ':rb': requiredBlankets,
            ':rj': requiredJackets,
            ':p': priority,
            ':now': now
          }
        }
      }
    ]
  });

  await createNotification({
    type: 'SHELTER_REQUEST',
    severity: priority === 'CRITICAL' ? 'warning' : 'info',
    title: `New Shelter Request: ${shelter.shelterName}`,
    message: `${shelter.shelterName} requested ${requiredBlankets} blankets & ${requiredJackets} jackets (Priority: ${priority}).`,
    relatedId: requestId
  });

  return requestItem;
}

/**
 * Dynamic Shelter Requirements Update:
 * - Recalculates uncommitted allocation quantities (remaining = max(0, newRequired - committed))
 * - Never silently cancels an already claimed delivery
 * - Requires explicit confirmation if newRequired < committed (active claimed deliveries exceed new target)
 * - Notifies responsible volunteers when active deliveries are impacted
 */
export async function updateShelterRequestRequirements(requestId, payload, actor) {
  const newRequiredBlankets = requireNonNegativeInt(payload.requiredBlankets, 'Required blankets');
  const newRequiredJackets = requireNonNegativeInt(payload.requiredJackets, 'Required jackets');
  const confirmActiveImpact = Boolean(payload.confirmActiveImpact);

  const reqRes = await db.get({
    TableName: env.tables.shelterRequests,
    Key: { requestId }
  });
  const reqItem = reqRes.Item;
  if (!reqItem) {
    throw createHttpError(404, `Shelter request ${requestId} not found`);
  }

  if (actor?.role === 'Shelter') {
    if (!actor.shelterId || reqItem.shelterId !== actor.shelterId) {
      throw createHttpError(
        403,
        'Access denied: you can only modify requests for your assigned shelter.'
      );
    }
  }

  const deliveriesRes = await db.query({
    TableName: env.tables.deliveries,
    IndexName: 'ShelterDeliveryIndex',
    KeyConditionExpression: 'shelterId = :sid',
    FilterExpression: 'requestId = :reqId',
    ExpressionAttributeValues: {
      ':sid': reqItem.shelterId,
      ':reqId': requestId
    }
  });
  const allDeliveries = deliveriesRes.Items || [];
  const activeDeliveries = allDeliveries.filter((d) => d.status !== 'DELIVERED');

  const exceedsCommittedBlankets = newRequiredBlankets < reqItem.committedBlankets;
  const exceedsCommittedJackets = newRequiredJackets < reqItem.committedJackets;
  const affectsActiveDeliveries =
    activeDeliveries.length > 0 && (exceedsCommittedBlankets || exceedsCommittedJackets);

  if (affectsActiveDeliveries && !confirmActiveImpact) {
    const err = createHttpError(
      409,
      'Updated requirement is lower than quantities already claimed by active volunteers. Confirmation required so active deliveries are not silently cancelled.',
      {
        requiresConfirmation: true,
        currentRequired: {
          blankets: reqItem.requiredBlankets,
          jackets: reqItem.requiredJackets
        },
        committed: {
          blankets: reqItem.committedBlankets,
          jackets: reqItem.committedJackets
        },
        proposedRequired: {
          blankets: newRequiredBlankets,
          jackets: newRequiredJackets
        },
        affectedDeliveries: activeDeliveries.map((d) => ({
          deliveryId: d.deliveryId,
          volunteerId: d.volunteerId,
          volunteerName: d.volunteerName,
          blankets: d.blankets,
          jackets: d.jackets,
          status: d.status
        }))
      }
    );
    throw err;
  }

  const remainingBlankets = Math.max(0, newRequiredBlankets - reqItem.committedBlankets);
  const remainingJackets = Math.max(0, newRequiredJackets - reqItem.committedJackets);
  const nextPriority = payload.priority
    ? String(payload.priority).toUpperCase()
    : reqItem.priority;
  if (!VALID_PRIORITIES.includes(nextPriority)) {
    throw createHttpError(400, `Priority must be one of: ${VALID_PRIORITIES.join(', ')}`);
  }

  let nextStatus = 'OPEN';
  if (remainingBlankets === 0 && remainingJackets === 0) {
    nextStatus = 'FULFILLED';
  } else if (reqItem.committedBlankets > 0 || reqItem.committedJackets > 0) {
    nextStatus = 'PARTIALLY_CLAIMED';
  }

  const now = new Date().toISOString();
  await db.transactWrite({
    TransactItems: [
      {
        Update: {
          TableName: env.tables.shelterRequests,
          Key: { requestId },
          UpdateExpression:
            'SET requiredBlankets = :rb, requiredJackets = :rj, remainingBlankets = :remB, remainingJackets = :remJ, priority = :p, #status = :st, updatedAt = :now',
          ExpressionAttributeNames: { '#status': 'status' },
          ExpressionAttributeValues: {
            ':rb': newRequiredBlankets,
            ':rj': newRequiredJackets,
            ':remB': remainingBlankets,
            ':remJ': remainingJackets,
            ':p': nextPriority,
            ':st': nextStatus,
            ':now': now
          }
        }
      },
      {
        Update: {
          TableName: env.tables.shelters,
          Key: { shelterId: reqItem.shelterId },
          UpdateExpression:
            'SET requiredBlankets = :rb, requiredJackets = :rj, priority = :p, updatedAt = :now',
          ExpressionAttributeValues: {
            ':rb': newRequiredBlankets,
            ':rj': newRequiredJackets,
            ':p': nextPriority,
            ':now': now
          }
        }
      }
    ]
  });

  // Notify responsible volunteers if active deliveries exist
  const notifiedVolunteers = new Set();
  for (const delivery of activeDeliveries) {
    if (!notifiedVolunteers.has(delivery.volunteerId)) {
      notifiedVolunteers.add(delivery.volunteerId);
      await createNotification({
        recipientScope: delivery.volunteerId,
        type: 'REQUIREMENT_CHANGED',
        severity: affectsActiveDeliveries ? 'warning' : 'info',
        title: `Shelter Requirement Updated (${reqItem.shelterName})`,
        message: `${reqItem.shelterName} updated needs from ${reqItem.requiredBlankets}B/${reqItem.requiredJackets}J to ${newRequiredBlankets}B/${newRequiredJackets}J. Your active delivery ${delivery.deliveryId} remains active — please review drop-off instructions.`,
        relatedId: delivery.deliveryId
      });
    }
  }

  await createNotification({
    type: 'REQUIREMENT_CHANGED',
    severity: affectsActiveDeliveries ? 'warning' : 'info',
    title: `Requirement Adjusted: ${reqItem.shelterName}`,
    message: `${actor.name} updated ${requestId} to ${newRequiredBlankets} blankets & ${newRequiredJackets} jackets. Uncommitted remaining: ${remainingBlankets}B / ${remainingJackets}J.`,
    relatedId: requestId
  });

  const updatedRes = await db.get({
    TableName: env.tables.shelterRequests,
    Key: { requestId }
  });

  return {
    request: updatedRes.Item,
    recalculatedUncommitted: {
      remainingBlankets,
      remainingJackets
    },
    notifiedVolunteerCount: notifiedVolunteers.size
  };
}
