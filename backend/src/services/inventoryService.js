import crypto from 'node:crypto';
import { db } from '../db/client.js';
import { env } from '../config/env.js';
import { createNotification } from './notificationService.js';
import {
  createHttpError,
  requireNonEmptyString,
  requireNonNegativeInt
} from '../utils/validators.js';

export async function listClaims(volunteerId = null, user = null) {
  const effectiveVolunteerId = user?.role === 'Volunteer' ? user.userId : volunteerId;
  const res = effectiveVolunteerId
    ? await db.query({
        TableName: env.tables.volunteerClaims,
        IndexName: 'VolunteerIndex',
        KeyConditionExpression: 'volunteerId = :vid',
        ExpressionAttributeValues: { ':vid': effectiveVolunteerId }
      })
    : await db.scan({ TableName: env.tables.volunteerClaims });

  return (res.Items || []).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

export async function getDeliveryOpportunities() {
  const [cpRes, reqRes] = await Promise.all([
    db.scan({ TableName: env.tables.collectionPoints }),
    db.scan({ TableName: env.tables.shelterRequests })
  ]);

  const collectionPoints = cpRes.Items || [];
  const openRequests = (reqRes.Items || []).filter(
    (r) => r.remainingBlankets > 0 || r.remainingJackets > 0
  );

  const priorityWeight = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3 };
  openRequests.sort(
    (a, b) => (priorityWeight[a.priority] ?? 9) - (priorityWeight[b.priority] ?? 9)
  );

  return {
    collectionPoints,
    openRequests
  };
}

/**
 * Atomic Volunteer Claim using DynamoDB TransactWriteCommand & ConditionExpressions.
 * Prevents:
 *  - Race conditions when two volunteers claim simultaneously
 *  - Negative inventory on CollectionPoints
 *  - Over-claiming past ShelterRequest remaining needs
 *  - Duplicate submissions via idempotencyKey
 */
export async function claimDonationBundle(payload, volunteer) {
  const collectionPointId = requireNonEmptyString(payload.collectionPointId, 'Collection Point ID');
  const requestId = requireNonEmptyString(payload.requestId, 'Shelter Request ID');
  const blankets = requireNonNegativeInt(payload.blankets ?? 0, 'Blankets');
  const jackets = requireNonNegativeInt(payload.jackets ?? 0, 'Jackets');

  if (blankets === 0 && jackets === 0) {
    throw createHttpError(400, 'Claim must include at least 1 blanket or 1 jacket');
  }

  const hasCallerIdempotency = Boolean(payload.idempotencyKey);
  const idempotencyKey = String(
    payload.idempotencyKey || `${volunteer.userId}-${collectionPointId}-${requestId}-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`
  ).trim();

  // Deterministic claimId when caller supplies an idempotencyKey makes attribute_not_exists(claimId) atomic in DynamoDB
  const claimId = hasCallerIdempotency
    ? `CLM-${crypto.createHash('sha256').update(idempotencyKey).digest('hex').slice(0, 12).toUpperCase()}`
    : `CLM-${Date.now().toString().slice(-4)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

  // Duplicate claim guard via GSI (plus atomic ConditionExpression inside transactWrite)
  const dupRes = await db.query({
    TableName: env.tables.volunteerClaims,
    IndexName: 'IdempotencyIndex',
    KeyConditionExpression: 'idempotencyKey = :ik',
    ExpressionAttributeValues: { ':ik': idempotencyKey }
  });
  if ((dupRes.Items || []).length > 0) {
    throw createHttpError(409, 'Duplicate claim detected and prevented by idempotency guard.');
  }

  const [cpRes, reqRes] = await Promise.all([
    db.get({ TableName: env.tables.collectionPoints, Key: { collectionPointId } }),
    db.get({ TableName: env.tables.shelterRequests, Key: { requestId } })
  ]);

  const cp = cpRes.Item;
  if (!cp) {
    throw createHttpError(404, `Collection point ${collectionPointId} not found`);
  }

  const reqItem = reqRes.Item;
  if (!reqItem) {
    throw createHttpError(404, `Shelter request ${requestId} not found`);
  }

  const now = new Date().toISOString();
  const deliveryId = `DEL-${Date.now().toString().slice(-4)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  const txnId = `TXN-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

  const claimItem = {
    claimId,
    idempotencyKey,
    collectionPointId,
    requestId,
    shelterId: reqItem.shelterId,
    volunteerId: volunteer.userId,
    volunteerName: volunteer.name,
    blankets,
    jackets,
    status: 'ACTIVE',
    deliveryId,
    createdAt: now
  };

  const deliveryItem = {
    deliveryId,
    claimId,
    requestId,
    collectionPointId,
    collectionPointName: cp.name,
    shelterId: reqItem.shelterId,
    shelterName: reqItem.shelterName,
    volunteerId: volunteer.userId,
    volunteerName: volunteer.name,
    blankets,
    jackets,
    status: 'CLAIMED',
    statusHistory: [
      {
        status: 'PENDING',
        timestamp: reqItem.createdAt || now,
        note: `Shelter request ${requestId} open for pickup`
      },
      {
        status: 'CLAIMED',
        timestamp: now,
        note: `Atomically claimed by ${volunteer.name}`
      }
    ],
    createdAt: now,
    updatedAt: now
  };

  const expectedAfterB = cp.availableBlankets - blankets;
  const expectedAfterJ = cp.availableJackets - jackets;

  const inventoryTxn = {
    collectionPointId,
    transactionId: txnId,
    type: 'CLAIM_COMMITTED',
    blanketsDelta: -blankets,
    jacketsDelta: -jackets,
    availableBlanketsAfter: expectedAfterB >= 0 ? expectedAfterB : 0,
    availableJacketsAfter: expectedAfterJ >= 0 ? expectedAfterJ : 0,
    actorId: volunteer.userId,
    actorName: volunteer.name,
    referenceId: claimId,
    note: `Claimed for ${reqItem.shelterName} (${requestId})`,
    createdAt: now
  };

  const notificationItem = {
    recipientScope: 'ALL',
    notificationId: `NOTIF-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
    type: 'CLAIM_SUCCESS',
    severity: 'success',
    title: `Volunteer Claim Confirmed: ${claimId}`,
    message: `${volunteer.name} claimed ${blankets} blankets & ${jackets} jackets from ${cp.name} for ${reqItem.shelterName}.`,
    relatedId: deliveryId,
    read: false,
    createdAt: now
  };

  const clientRequestToken = crypto
    .createHash('sha256')
    .update(idempotencyKey)
    .digest('hex')
    .slice(0, 36);

  try {
    await db.transactWrite({
      ClientRequestToken: env.appMode === 'aws' ? clientRequestToken : undefined,
      TransactItems: [
        {
          Update: {
            TableName: env.tables.collectionPoints,
            Key: { collectionPointId },
            ConditionExpression: 'availableBlankets >= :b AND availableJackets >= :j',
            UpdateExpression:
              'SET availableBlankets = availableBlankets - :b, availableJackets = availableJackets - :j, claimedBlankets = claimedBlankets + :b, claimedJackets = claimedJackets + :j, updatedAt = :now',
            ExpressionAttributeValues: {
              ':b': blankets,
              ':j': jackets,
              ':now': now
            }
          }
        },
        {
          Update: {
            TableName: env.tables.shelterRequests,
            Key: { requestId },
            ConditionExpression:
              'attribute_exists(requestId) AND remainingBlankets >= :b AND remainingJackets >= :j',
            UpdateExpression:
              'SET committedBlankets = committedBlankets + :b, committedJackets = committedJackets + :j, remainingBlankets = remainingBlankets - :b, remainingJackets = remainingJackets - :j, updatedAt = :now',
            ExpressionAttributeValues: {
              ':b': blankets,
              ':j': jackets,
              ':now': now
            }
          }
        },
        {
          Put: {
            TableName: env.tables.volunteerClaims,
            Item: claimItem,
            ConditionExpression: 'attribute_not_exists(claimId)'
          }
        },
        {
          Put: {
            TableName: env.tables.deliveries,
            Item: deliveryItem,
            ConditionExpression: 'attribute_not_exists(deliveryId)'
          }
        },
        {
          Put: {
            TableName: env.tables.inventory,
            Item: inventoryTxn
          }
        },
        {
          Put: {
            TableName: env.tables.notifications,
            Item: notificationItem
          }
        }
      ]
    });

    // Refresh ShelterRequest status & CollectionPoint post-transaction counts
    const [updatedCpRes, updatedReqRes] = await Promise.all([
      db.get({ TableName: env.tables.collectionPoints, Key: { collectionPointId } }),
      db.get({ TableName: env.tables.shelterRequests, Key: { requestId } })
    ]);

    const updatedReq = updatedReqRes.Item;
    if (updatedReq) {
      const nextStatus =
        updatedReq.remainingBlankets === 0 && updatedReq.remainingJackets === 0
          ? 'FULFILLED'
          : 'PARTIALLY_CLAIMED';
      if (updatedReq.status !== nextStatus) {
        await db.update({
          TableName: env.tables.shelterRequests,
          Key: { requestId },
          ConditionExpression: 'remainingBlankets = :rb AND remainingJackets = :rj',
          UpdateExpression: 'SET #status = :st',
          ExpressionAttributeNames: { '#status': 'status' },
          ExpressionAttributeValues: {
            ':st': nextStatus,
            ':rb': updatedReq.remainingBlankets,
            ':rj': updatedReq.remainingJackets
          }
        }).catch(() => {});
        updatedReq.status = nextStatus;
      }
    }

    return {
      claim: claimItem,
      delivery: deliveryItem,
      collectionPoint: updatedCpRes.Item,
      shelterRequest: updatedReq
    };
  } catch (err) {
    if (
      err.name === 'TransactionCanceledException' ||
      err.name === 'ConditionalCheckFailedException'
    ) {
      // Re-fetch latest quantities to provide accurate diagnostic feedback
      const [latestCpRes, latestReqRes] = await Promise.all([
        db.get({ TableName: env.tables.collectionPoints, Key: { collectionPointId } }),
        db.get({ TableName: env.tables.shelterRequests, Key: { requestId } })
      ]);
      const latestCp = latestCpRes.Item || cp;
      const latestReq = latestReqRes.Item || reqItem;

      const stockInsufficient =
        latestCp.availableBlankets < blankets || latestCp.availableJackets < jackets;
      const reason = stockInsufficient
        ? `Insufficient stock at ${latestCp.name}: requested ${blankets} blankets / ${jackets} jackets, but only ${latestCp.availableBlankets} blankets / ${latestCp.availableJackets} jackets available.`
        : `Request ${requestId} only needs ${latestReq.remainingBlankets} blankets / ${latestReq.remainingJackets} jackets remaining.`;

      await createNotification({
        type: 'CLAIM_FAILED',
        severity: 'error',
        title: `Claim Rejected (Atomic Guard): ${volunteer.name}`,
        message: reason,
        relatedId: collectionPointId
      });

      throw createHttpError(409, reason, {
        code: 'CONCURRENT_STOCK_CONFLICT',
        availableBlankets: latestCp.availableBlankets,
        availableJackets: latestCp.availableJackets,
        remainingBlankets: latestReq.remainingBlankets,
        remainingJackets: latestReq.remainingJackets
      });
    }
    throw err;
  }
}
