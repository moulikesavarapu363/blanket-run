import crypto from 'node:crypto';
import { db } from '../db/client.js';
import { env } from '../config/env.js';
import { hashPassword, verifyPassword } from '../db/seedData.js';
import { signMockToken } from '../utils/authMiddleware.js';
import {
  VALID_ROLES,
  PUBLIC_REGISTER_ROLES,
  createHttpError,
  requireNonEmptyString,
  validateEmail
} from '../utils/validators.js';

function sanitizeUser(user) {
  const { passwordHash, ...safe } = user;
  return safe;
}

export async function registerUser(
  {
    name,
    email,
    password,
    role = 'Volunteer',
    organization = '',
    phone = '',
    collectionPointId = null,
    shelterId = null
  },
  actor = null
) {
  const cleanName = requireNonEmptyString(name, 'Full name');
  const cleanEmail = validateEmail(email);
  const cleanPassword = requireNonEmptyString(password, 'Password');
  if (cleanPassword.length < 6) {
    throw createHttpError(400, 'Password must be at least 6 characters long');
  }
  const requestedRole = role || 'Volunteer';
  if (!VALID_ROLES.includes(requestedRole)) {
    throw createHttpError(400, `Role must be one of: ${VALID_ROLES.join(', ')}`);
  }
  if (!PUBLIC_REGISTER_ROLES.includes(requestedRole) && actor?.role !== 'Admin') {
    throw createHttpError(
      403,
      `Self-registration for role '${requestedRole}' is not permitted. Public registration is limited to Volunteer accounts; privileged roles require Admin authorization.`
    );
  }

  const existingRes = await db.query({
    TableName: env.tables.users,
    IndexName: 'EmailIndex',
    KeyConditionExpression: '#email = :email',
    ExpressionAttributeNames: { '#email': 'email' },
    ExpressionAttributeValues: { ':email': cleanEmail }
  });

  if ((existingRes.Items || []).length > 0) {
    throw createHttpError(409, 'An account with this email already exists');
  }

  let assignedCpId = null;
  let assignedShelterId = null;
  if (actor?.role === 'Admin') {
    if (collectionPointId) {
      const cpRes = await db.get({
        TableName: env.tables.collectionPoints,
        Key: { collectionPointId: String(collectionPointId).trim() }
      });
      if (!cpRes.Item) {
        throw createHttpError(404, `Collection point ${collectionPointId} not found`);
      }
      assignedCpId = cpRes.Item.collectionPointId;
    }
    if (shelterId) {
      const shRes = await db.get({
        TableName: env.tables.shelters,
        Key: { shelterId: String(shelterId).trim() }
      });
      if (!shRes.Item) {
        throw createHttpError(404, `Shelter ${shelterId} not found`);
      }
      assignedShelterId = shRes.Item.shelterId;
    }
  }

  const user = {
    userId: `USR-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
    email: cleanEmail,
    name: cleanName,
    role: requestedRole,
    organization: String(organization || '').trim(),
    phone: String(phone || '').trim(),
    ...(assignedCpId ? { collectionPointId: assignedCpId } : {}),
    ...(assignedShelterId ? { shelterId: assignedShelterId } : {}),
    passwordHash: hashPassword(cleanPassword),
    status: 'ACTIVE',
    createdAt: new Date().toISOString()
  };

  await db.put({
    TableName: env.tables.users,
    Item: user,
    ConditionExpression: 'attribute_not_exists(userId)'
  });

  const safeUser = sanitizeUser(user);
  const token = signMockToken({
    userId: safeUser.userId,
    email: safeUser.email,
    name: safeUser.name,
    role: safeUser.role
  });

  return { user: safeUser, token, mode: env.appMode };
}

export async function loginUser({ email, password }) {
  const cleanEmail = validateEmail(email);
  const cleanPassword = requireNonEmptyString(password, 'Password');

  const res = await db.query({
    TableName: env.tables.users,
    IndexName: 'EmailIndex',
    KeyConditionExpression: '#email = :email',
    ExpressionAttributeNames: { '#email': 'email' },
    ExpressionAttributeValues: { ':email': cleanEmail }
  });

  const user = (res.Items || [])[0];
  if (!user || !verifyPassword(cleanPassword, user.passwordHash)) {
    throw createHttpError(401, 'Invalid email or password');
  }
  if (user.status === 'DISABLED') {
    throw createHttpError(403, 'Account has been disabled. Contact an administrator.');
  }

  const safeUser = sanitizeUser(user);
  const token = signMockToken({
    userId: safeUser.userId,
    email: safeUser.email,
    name: safeUser.name,
    role: safeUser.role
  });

  return { user: safeUser, token, mode: env.appMode };
}

export async function getCurrentUserProfile(authUser) {
  const res = await db.get({
    TableName: env.tables.users,
    Key: { userId: authUser.userId }
  });
  if (res.Item) {
    return sanitizeUser(res.Item);
  }
  // If authenticated via Cognito without pre-seeded Users row, sync profile as Volunteer only.
  // Never trust custom:role from Cognito token claims; privileged roles require Admin assignment.
  const synced = {
    userId: authUser.userId,
    email: authUser.email,
    name: authUser.name || authUser.email,
    role: 'Volunteer',
    organization: '',
    phone: '',
    status: 'ACTIVE',
    createdAt: new Date().toISOString()
  };
  await db.put({ TableName: env.tables.users, Item: synced });
  return synced;
}

export async function listUsers() {
  const res = await db.scan({ TableName: env.tables.users });
  return (res.Items || [])
    .map(sanitizeUser)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

export async function adminUpdateUser(targetUserId, payload, adminActor) {
  const cleanUserId = requireNonEmptyString(targetUserId, 'User ID');
  const existingRes = await db.get({
    TableName: env.tables.users,
    Key: { userId: cleanUserId }
  });
  const existing = existingRes.Item;
  if (!existing) {
    throw createHttpError(404, `User ${cleanUserId} not found`);
  }

  const nextRole = payload.role !== undefined ? payload.role : existing.role;
  if (!VALID_ROLES.includes(nextRole)) {
    throw createHttpError(400, `Role must be one of: ${VALID_ROLES.join(', ')}`);
  }

  const nextStatus =
    payload.status !== undefined ? String(payload.status).toUpperCase() : existing.status || 'ACTIVE';
  if (!['ACTIVE', 'DISABLED'].includes(nextStatus)) {
    throw createHttpError(400, 'Status must be ACTIVE or DISABLED');
  }
  if (cleanUserId === adminActor.userId && nextStatus === 'DISABLED') {
    throw createHttpError(400, 'Administrators cannot disable their own account');
  }

  let nextCpId = existing.collectionPointId || null;
  if (payload.collectionPointId !== undefined) {
    const rawCp = String(payload.collectionPointId || '').trim();
    if (!rawCp) {
      nextCpId = null;
    } else {
      const cpRes = await db.get({
        TableName: env.tables.collectionPoints,
        Key: { collectionPointId: rawCp }
      });
      if (!cpRes.Item) {
        throw createHttpError(404, `Collection point ${rawCp} not found`);
      }
      nextCpId = rawCp;
    }
  }

  let nextShelterId = existing.shelterId || null;
  if (payload.shelterId !== undefined) {
    const rawSh = String(payload.shelterId || '').trim();
    if (!rawSh) {
      nextShelterId = null;
    } else {
      const shRes = await db.get({
        TableName: env.tables.shelters,
        Key: { shelterId: rawSh }
      });
      if (!shRes.Item) {
        throw createHttpError(404, `Shelter ${rawSh} not found`);
      }
      nextShelterId = rawSh;
    }
  }

  const updated = {
    ...existing,
    role: nextRole,
    status: nextStatus,
    collectionPointId: nextCpId,
    shelterId: nextShelterId,
    updatedAt: new Date().toISOString()
  };

  await db.put({
    TableName: env.tables.users,
    Item: updated
  });

  return sanitizeUser(updated);
}
