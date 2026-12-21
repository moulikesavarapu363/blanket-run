import test from 'node:test';
import assert from 'node:assert/strict';

process.env.APP_MODE = 'mock';
process.env.DISABLE_DISK_PERSIST = 'true';

const { localStore } = await import('../src/db/localStore.js');
const { handler } = await import('../src/handlers/apiHandler.js');
const { env } = await import('../src/config/env.js');
const { createNotification } = await import('../src/services/notificationService.js');

async function invoke(method, path, body = null, token = null, headers = {}) {
  const reqHeaders = { ...headers };
  if (token) reqHeaders.Authorization = `Bearer ${token}`;
  const res = await handler({
    httpMethod: method,
    path,
    headers: reqHeaders,
    body: body ? JSON.stringify(body) : null
  });
  return {
    status: res.statusCode,
    data: JSON.parse(res.body)
  };
}

async function loginAs(email) {
  const res = await invoke('POST', '/auth/login', {
    email,
    password: 'BlanketRun@2026'
  });
  assert.equal(res.status, 200);
  return res.data;
}

test('Registration blocks unauthenticated Admin and privileged role self-assignment', async () => {
  localStore.reset();

  for (const privilegedRole of ['Admin', 'Donation Centre', 'Shelter']) {
    const res = await invoke('POST', '/auth/register', {
      name: 'Unauthorized User',
      email: `unauth-${privilegedRole.toLowerCase().replace(/\s+/g, '')}@example.com`,
      password: 'Password123',
      role: privilegedRole
    });
    assert.equal(res.status, 403, `Expected 403 for unauthenticated ${privilegedRole}`);
    assert.equal(res.data.success, false);
  }

  // Invalid role returns 400
  const invalidRes = await invoke('POST', '/auth/register', {
    name: 'Bad Role',
    email: 'badrole@example.com',
    password: 'Password123',
    role: 'SuperUser'
  });
  assert.equal(invalidRes.status, 400);
});

test('Registration prevents non-Admin authenticated users from creating privileged accounts', async () => {
  localStore.reset();
  const vol = await loginAs('volunteer@blanketrun.org');

  const res = await invoke(
    'POST',
    '/auth/register',
    {
      name: 'Escalation Attempt',
      email: 'escalate@example.com',
      password: 'Password123',
      role: 'Admin'
    },
    vol.token
  );
  assert.equal(res.status, 403);
});

test('Registration allows normal public Volunteer sign-up and Admin-authorized privileged creation', async () => {
  localStore.reset();

  // Public Volunteer registration (explicit role)
  const volReg = await invoke('POST', '/auth/register', {
    name: 'New Volunteer',
    email: 'newvol@example.com',
    password: 'Password123',
    role: 'Volunteer'
  });
  assert.equal(volReg.status, 201);
  assert.equal(volReg.data.user.role, 'Volunteer');
  assert.ok(volReg.data.token);

  // Public registration without role defaults to Volunteer
  const defaultReg = await invoke('POST', '/auth/register', {
    name: 'Default Role Volunteer',
    email: 'defaultvol@example.com',
    password: 'Password123'
  });
  assert.equal(defaultReg.status, 201);
  assert.equal(defaultReg.data.user.role, 'Volunteer');

  // Admin can register a privileged Shelter account
  const admin = await loginAs('admin@blanketrun.org');
  const shelterReg = await invoke(
    'POST',
    '/auth/register',
    {
      name: 'Authorized Shelter',
      email: 'authshelter@example.com',
      password: 'Password123',
      role: 'Shelter'
    },
    admin.token
  );
  assert.equal(shelterReg.status, 201);
  assert.equal(shelterReg.data.user.role, 'Shelter');
});

test('Admin dashboard enforces strict Admin-only authorization', async () => {
  localStore.reset();

  // Unauthenticated -> 401
  const unauth = await invoke('GET', '/dashboard/admin');
  assert.equal(unauth.status, 401);

  // Non-admin roles -> 403
  for (const email of [
    'volunteer@blanketrun.org',
    'shelter@blanketrun.org',
    'centre@blanketrun.org'
  ]) {
    const account = await loginAs(email);
    const res = await invoke('GET', '/dashboard/admin', null, account.token);
    assert.equal(res.status, 403, `Expected 403 for ${email}`);
  }

  // Admin -> 200
  const admin = await loginAs('admin@blanketrun.org');
  const adminRes = await invoke('GET', '/dashboard/admin', null, admin.token);
  assert.equal(adminRes.status, 200);
  assert.ok(adminRes.data.stats);
});

test('Notification mark-as-read enforces user scope ownership and allows global ALL scope', async () => {
  localStore.reset();
  const vol1 = await loginAs('volunteer@blanketrun.org');
  const vol2 = await loginAs('priya.vol@blanketrun.org');

  const vol1Notif = await createNotification({
    recipientScope: vol1.user.userId,
    type: 'REQUIREMENT_CHANGED',
    severity: 'info',
    title: 'Private Alert',
    message: 'Only for Volunteer 1'
  });

  const globalNotif = await createNotification({
    recipientScope: 'ALL',
    type: 'STOCK_UPDATE',
    severity: 'info',
    title: 'Global Alert',
    message: 'Visible to everyone'
  });

  // Volunteer 2 cannot mark Volunteer 1's notification as read -> 403
  const forbidden = await invoke(
    'PATCH',
    `/notifications/${encodeURIComponent(vol1.user.userId)}/${encodeURIComponent(vol1Notif.notificationId)}/read`,
    null,
    vol2.token
  );
  assert.equal(forbidden.status, 403);

  // Volunteer 1 can mark their own notification as read -> 200
  const ownOk = await invoke(
    'PATCH',
    `/notifications/${encodeURIComponent(vol1.user.userId)}/${encodeURIComponent(vol1Notif.notificationId)}/read`,
    null,
    vol1.token
  );
  assert.equal(ownOk.status, 200);
  assert.equal(ownOk.data.notification.read, true);

  // Volunteer 2 can mark global ALL notification as read -> 200
  const globalOk = await invoke(
    'PATCH',
    `/notifications/ALL/${encodeURIComponent(globalNotif.notificationId)}/read`,
    null,
    vol2.token
  );
  assert.equal(globalOk.status, 200);
  assert.equal(globalOk.data.notification.read, true);

  // Non-existent notification in own scope -> 404
  const missing = await invoke(
    'PATCH',
    `/notifications/${encodeURIComponent(vol1.user.userId)}/NOTIF-DOES-NOT-EXIST/read`,
    null,
    vol1.token
  );
  assert.equal(missing.status, 404);
});

test('Environment config loads .env and does not use hardcoded fallback secret', () => {
  assert.ok(env.jwtSecret && env.jwtSecret.length >= 16);
  assert.notEqual(env.jwtSecret, 'blanket-run-local-dev-secret-2026');
  assert.equal(env.appMode, 'mock');
});

test('Registration rejects case/type manipulation and forged Authorization headers', async () => {
  localStore.reset();

  const caseAttempt = await invoke('POST', '/auth/register', {
    name: 'Case Manipulation',
    email: 'case@example.com',
    password: 'Password123',
    role: 'admin'
  });
  assert.equal(caseAttempt.status, 400);

  const arrayAttempt = await invoke('POST', '/auth/register', {
    name: 'Array Manipulation',
    email: 'array@example.com',
    password: 'Password123',
    role: ['Admin']
  });
  assert.equal(arrayAttempt.status, 400);

  const forgedAttempt = await invoke(
    'POST',
    '/auth/register',
    {
      name: 'Forged Admin',
      email: 'forged@example.com',
      password: 'Password123',
      role: 'Admin'
    },
    'forged.jwt.signature'
  );
  assert.equal(forgedAttempt.status, 401);
});

test('Notification scope manipulation cannot read or modify ROLE:Admin or other user notifications', async () => {
  localStore.reset();
  const vol1 = await loginAs('volunteer@blanketrun.org');
  const vol2 = await loginAs('priya.vol@blanketrun.org');
  const admin = await loginAs('admin@blanketrun.org');

  const vol1Notif = await createNotification({
    recipientScope: vol1.user.userId,
    type: 'REQUIREMENT_CHANGED',
    severity: 'info',
    title: 'Vol1 Only',
    message: 'Private'
  });

  const adminRoleNotif = await createNotification({
    recipientScope: 'ROLE:Admin',
    type: 'SYSTEM_ALERT',
    severity: 'warning',
    title: 'Admin Role Alert',
    message: 'Admins only'
  });

  // Volunteer 2's GET /notifications must not expose Volunteer 1 or ROLE:Admin notifications
  const vol2List = await invoke('GET', '/notifications', null, vol2.token);
  assert.equal(vol2List.status, 200);
  const ids = (vol2List.data.notifications || []).map((n) => n.notificationId);
  assert.ok(!ids.includes(vol1Notif.notificationId));
  assert.ok(!ids.includes(adminRoleNotif.notificationId));

  // Volunteer cannot mark ROLE:Admin notification as read
  const roleSpoof = await invoke(
    'PATCH',
    `/notifications/${encodeURIComponent('ROLE:Admin')}/${encodeURIComponent(adminRoleNotif.notificationId)}/read`,
    null,
    vol1.token
  );
  assert.equal(roleSpoof.status, 403);

  // Even Admin cannot mark another user's private notification as read
  const adminCrossUser = await invoke(
    'PATCH',
    `/notifications/${encodeURIComponent(vol1.user.userId)}/${encodeURIComponent(vol1Notif.notificationId)}/read`,
    null,
    admin.token
  );
  assert.equal(adminCrossUser.status, 403);
});

test('JWT secret remains consistent across requests and rejects tampered tokens', async () => {
  localStore.reset();
  const vol = await loginAs('volunteer@blanketrun.org');

  const meOk = await invoke('GET', '/auth/me', null, vol.token);
  assert.equal(meOk.status, 200);
  assert.equal(meOk.data.user.email, 'volunteer@blanketrun.org');

  const parts = vol.token.split('.');
  const tamperedToken = `${parts[0]}.${parts[1]}.tamperedSignature`;
  const meTampered = await invoke('GET', '/auth/me', null, tamperedToken);
  assert.equal(meTampered.status, 401);
});

test('AWS mode fails closed when Cognito is not configured (never falls back to mock JWT)', async () => {
  const { authenticateRequest, signMockToken } = await import('../src/utils/authMiddleware.js');
  const prevMode = env.appMode;
  const prevPool = env.cognitoUserPoolId;

  try {
    env.appMode = 'aws';
    env.cognitoUserPoolId = '';
    const token = signMockToken({ userId: 'USR-1', email: 'a@b.com', role: 'Admin' });
    await assert.rejects(
      () => authenticateRequest({ headers: { Authorization: `Bearer ${token}` } }),
      (err) => err.statusCode === 500 && /Cognito User Pool is not configured/i.test(err.message)
    );
  } finally {
    env.appMode = prevMode;
    env.cognitoUserPoolId = prevPool;
  }
});

test('Cognito authorizer custom:role escalation is blocked and first-time profile sync defaults to Volunteer', async () => {
  localStore.reset();
  const cognitoSub = 'cog-sub-attacker-001';
  const forgedCognitoEvent = (method, path) => ({
    httpMethod: method,
    path,
    headers: {},
    queryStringParameters: {},
    body: null,
    requestContext: {
      authorizer: {
        claims: {
          sub: cognitoSub,
          email: 'cognito-new@blanketrun.org',
          name: 'Cognito Attacker',
          'custom:role': 'Admin'
        }
      }
    }
  });

  // Attempting to hit Admin dashboard with forged custom:role=Admin claim must fail with 403
  const adminRes = await handler(forgedCognitoEvent('GET', '/dashboard/admin'));
  assert.equal(adminRes.statusCode, 403);

  // First-time profile sync via GET /auth/me must persist Volunteer, not Admin
  const meRes = await handler(forgedCognitoEvent('GET', '/auth/me'));
  assert.equal(meRes.statusCode, 200);
  const meBody = JSON.parse(meRes.body);
  assert.equal(meBody.user.userId, cognitoSub);
  assert.equal(meBody.user.role, 'Volunteer');

  // Admin can still explicitly promote the synced user via /admin/users/:userId
  const admin = await loginAs('admin@blanketrun.org');
  const promoteRes = await invoke(
    'PATCH',
    `/admin/users/${encodeURIComponent(cognitoSub)}`,
    { role: 'Shelter' },
    admin.token
  );
  assert.equal(promoteRes.status, 200);
  assert.equal(promoteRes.data.user.role, 'Shelter');
});
