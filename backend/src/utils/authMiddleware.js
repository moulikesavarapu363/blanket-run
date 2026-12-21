import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { db } from '../db/client.js';
import { createHttpError } from './validators.js';

let cognitoVerifier = null;

function base64UrlEncode(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(input) {
  const pad = input.length % 4 === 0 ? '' : '='.repeat(4 - (input.length % 4));
  const b64 = input.replace(/-/g, '+').replace(/_/g, '/') + pad;
  return Buffer.from(b64, 'base64').toString('utf8');
}

export function signMockToken(payload, expiresInSeconds = 86400) {
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const now = Math.floor(Date.now() / 1000);
  const body = base64UrlEncode(
    JSON.stringify({
      ...payload,
      iat: now,
      exp: now + expiresInSeconds
    })
  );
  const signature = crypto
    .createHmac('sha256', env.jwtSecret)
    .update(`${header}.${body}`)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
  return `${header}.${body}.${signature}`;
}

export function verifyMockToken(token) {
  const parts = String(token || '').split('.');
  if (parts.length !== 3) {
    throw createHttpError(401, 'Invalid authentication token format');
  }
  const [header, body, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', env.jwtSecret)
    .update(`${header}.${body}`)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    throw createHttpError(401, 'Invalid authentication token signature');
  }

  const decoded = JSON.parse(base64UrlDecode(body));
  const now = Math.floor(Date.now() / 1000);
  if (decoded.exp && decoded.exp < now) {
    throw createHttpError(401, 'Session token has expired. Please log in again.');
  }
  return decoded;
}

async function verifyCognitoToken(token) {
  if (!env.cognitoUserPoolId || !env.cognitoClientId) {
    throw createHttpError(500, 'Cognito User Pool is not configured on the backend');
  }
  if (!cognitoVerifier) {
    const { CognitoJwtVerifier } = await import('aws-jwt-verify');
    cognitoVerifier = CognitoJwtVerifier.create({
      userPoolId: env.cognitoUserPoolId,
      tokenUse: 'id',
      clientId: env.cognitoClientId
    });
  }
  const payload = await cognitoVerifier.verify(token);
  return {
    userId: payload.sub,
    email: payload.email,
    name: payload.name || payload.email,
    role: 'Volunteer'
  };
}

async function hydrateAuthUser(claims) {
  const res = await db.get({
    TableName: env.tables.users,
    Key: { userId: claims.userId }
  });
  const dbUser = res.Item;
  if (dbUser) {
    if (dbUser.status === 'DISABLED') {
      throw createHttpError(403, 'Account has been disabled. Contact an administrator.');
    }
    return {
      userId: dbUser.userId,
      email: dbUser.email,
      name: dbUser.name,
      role: dbUser.role,
      status: dbUser.status || 'ACTIVE',
      collectionPointId: dbUser.collectionPointId || null,
      shelterId: dbUser.shelterId || null
    };
  }
  return {
    ...claims,
    role: 'Volunteer',
    status: 'ACTIVE',
    collectionPointId: null,
    shelterId: null
  };
}

export async function authenticateRequest(event) {
  // Check API Gateway Cognito Authorizer claims first
  const authorizerClaims = event?.requestContext?.authorizer?.claims;
  if (authorizerClaims && authorizerClaims.sub) {
    return hydrateAuthUser({
      userId: authorizerClaims.sub,
      email: authorizerClaims.email,
      name: authorizerClaims.name || authorizerClaims.email,
      role: 'Volunteer'
    });
  }

  const authHeader = event?.headers?.authorization || event?.headers?.Authorization || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    throw createHttpError(401, 'Authentication required. Missing Bearer token.');
  }
  const token = match[1].trim();

  const claims =
    env.appMode === 'aws' ? await verifyCognitoToken(token) : verifyMockToken(token);
  return hydrateAuthUser(claims);
}

export function requireRoles(user, allowedRoles) {
  if (!user || !allowedRoles.includes(user.role)) {
    throw createHttpError(
      403,
      `Access denied for role '${user?.role || 'Unknown'}'. Required: ${allowedRoles.join(', ')}`
    );
  }
}
