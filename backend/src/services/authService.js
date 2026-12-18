import crypto from 'node:crypto';
import { db } from '../db/client.js';
import { env } from '../config/env.js';
import { hashPassword, verifyPassword } from '../db/seedData.js';
import { signMockToken } from '../utils/authMiddleware.js';
import {
  VALID_ROLES,
  createHttpError,
  requireNonEmptyString,
  validateEmail
} from '../utils/validators.js';

function sanitizeUser(user) {
  const { passwordHash, ...safe } = user;
  return safe;
}

export async function registerUser({ name, email, password, role, organization = '', phone = '' }) {
  const cleanName = requireNonEmptyString(name, 'Full name');
  const cleanEmail = validateEmail(email);
  const cleanPassword = requireNonEmptyString(password, 'Password');
  if (cleanPassword.length < 6) {
    throw createHttpError(400, 'Password must be at least 6 characters long');
  }
  if (!VALID_ROLES.includes(role)) {
    throw createHttpError(400, `Role must be one of: ${VALID_ROLES.join(', ')}`);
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

  const user = {
    userId: `USR-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
    email: cleanEmail,
    name: cleanName,
    role,
    organization: String(organization || '').trim(),
    phone: String(phone || '').trim(),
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
  // If authenticated via Cognito without pre-seeded Users row, sync profile
  const synced = {
    userId: authUser.userId,
    email: authUser.email,
    name: authUser.name || authUser.email,
    role: VALID_ROLES.includes(authUser.role) ? authUser.role : 'Volunteer',
    organization: '',
    phone: '',
    status: 'ACTIVE',
    createdAt: new Date().toISOString()
  };
  await db.put({ TableName: env.tables.users, Item: synced });
  return synced;
}
