import test from 'node:test';
import assert from 'node:assert/strict';

process.env.APP_MODE = 'mock';
process.env.DISABLE_DISK_PERSIST = 'true';

const { localStore } = await import('../src/db/localStore.js');
const { handler } = await import('../src/handlers/apiHandler.js');
const {
  getAllowedPagesForRole,
  getDefaultPageForRole,
  isPageAllowedForRole
} = await import('../../frontend/src/utils/roleAccess.js');

async function invoke(method, path, body = null, token = null, headers = {}) {
  const reqHeaders = { ...headers };
  if (token) reqHeaders.Authorization = `Bearer ${token}`;
  const parsed = new URL(path, 'http://localhost');
  const queryStringParameters = {};
  for (const [k, v] of parsed.searchParams.entries()) {
    queryStringParameters[k] = v;
  }
  const res = await handler({
    httpMethod: method,
    path: parsed.pathname,
    queryStringParameters,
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

test('Donation Centre can only view and manage its assigned collection point', async () => {
  localStore.reset();
  const centre = await loginAs('centre@blanketrun.org'); // Assigned CP-101

  // List collection points returns only CP-101
  const listRes = await invoke('GET', '/collection-points', null, centre.token);
  assert.equal(listRes.status, 200);
  assert.equal(listRes.data.collectionPoints.length, 1);
  assert.equal(listRes.data.collectionPoints[0].collectionPointId, 'CP-101');

  // Updating stock on assigned CP-101 succeeds
  const ownStock = await invoke(
    'POST',
    '/collection-points/CP-101/stock',
    { mode: 'add', blanketsDelta: 5, jacketsDelta: 2, note: 'Own hub intake' },
    centre.token
  );
  assert.equal(ownStock.status, 200);

  // Updating stock on another hub CP-102 is rejected -> 403
  const otherStock = await invoke(
    'POST',
    '/collection-points/CP-102/stock',
    { mode: 'add', blanketsDelta: 5, jacketsDelta: 2 },
    centre.token
  );
  assert.equal(otherStock.status, 403);

  // Viewing inventory history for CP-102 is rejected -> 403
  const otherHist = await invoke(
    'GET',
    '/inventory/history?collectionPointId=CP-102',
    null,
    centre.token
  );
  assert.equal(otherHist.status, 403);

  // Creating a new collection point is Admin-only -> 403
  const createCp = await invoke(
    'POST',
    '/collection-points',
    {
      name: 'Rogue Hub',
      address: '123 Fake St',
      location: 'Seattle, WA',
      contactPhone: '555-0100'
    },
    centre.token
  );
  assert.equal(createCp.status, 403);
});

test('Shelter can only view and manage its assigned shelter, requests, and deliveries', async () => {
  localStore.reset();
  const shelter = await loginAs('shelter@blanketrun.org'); // Assigned SH-201

  // List shelters returns only SH-201
  const shList = await invoke('GET', '/shelters', null, shelter.token);
  assert.equal(shList.status, 200);
  assert.equal(shList.data.shelters.length, 1);
  assert.equal(shList.data.shelters[0].shelterId, 'SH-201');

  // List shelter requests returns only SH-201 requests
  const reqList = await invoke('GET', '/shelter-requests', null, shelter.token);
  assert.equal(reqList.status, 200);
  assert.ok(reqList.data.requests.every((r) => r.shelterId === 'SH-201'));

  // Creating a request for another shelter SH-202 is rejected -> 403
  const crossReqCreate = await invoke(
    'POST',
    '/shelter-requests',
    { shelterId: 'SH-202', requiredBlankets: 10, requiredJackets: 5 },
    shelter.token
  );
  assert.equal(crossReqCreate.status, 403);

  // Updating another shelter's request REQ-302 (belongs to SH-202) -> 403
  const crossReqPatch = await invoke(
    'PATCH',
    '/shelter-requests/REQ-302',
    { requiredBlankets: 50, requiredJackets: 30 },
    shelter.token
  );
  assert.equal(crossReqPatch.status, 403);

  // Updating own shelter's request REQ-301 preserves dynamic confirmation safeguard -> 409
  const ownReqConfirm = await invoke(
    'PATCH',
    '/shelter-requests/REQ-301',
    { requiredBlankets: 20, requiredJackets: 10, confirmActiveImpact: false },
    shelter.token
  );
  assert.equal(ownReqConfirm.status, 409);
  assert.equal(ownReqConfirm.data.details.requiresConfirmation, true);

  // Registering a new shelter is Admin-only -> 403
  const createSh = await invoke(
    'POST',
    '/shelters',
    {
      shelterName: 'Unauthorized Shelter',
      location: 'Seattle',
      contactPhone: '555-0199'
    },
    shelter.token
  );
  assert.equal(createSh.status, 403);

  // List deliveries returns only SH-201 deliveries
  const delList = await invoke('GET', '/deliveries', null, shelter.token);
  assert.equal(delList.status, 200);
  assert.ok(delList.data.deliveries.every((d) => d.shelterId === 'SH-201'));

  // Updating another shelter's delivery DEL-502 (SH-202) -> 403
  const crossDel = await invoke(
    'PATCH',
    '/deliveries/DEL-502/status',
    { status: 'IN TRANSIT' },
    shelter.token
  );
  assert.equal(crossDel.status, 403);
});

test('Volunteer only sees and updates assigned deliveries and cannot spoof query filters', async () => {
  localStore.reset();
  const vol1 = await loginAs('volunteer@blanketrun.org'); // USR-VOL-01

  // Even with ?shelterId=SH-202, Volunteer only receives their own deliveries
  const delList = await invoke('GET', '/deliveries?shelterId=SH-202', null, vol1.token);
  assert.equal(delList.status, 200);
  assert.ok(delList.data.deliveries.length >= 1);
  assert.ok(delList.data.deliveries.every((d) => d.volunteerId === vol1.user.userId));

  // Attempting to update DEL-502 (assigned to Priya USR-VOL-02) -> 403
  const crossDel = await invoke(
    'PATCH',
    '/deliveries/DEL-502/status',
    { status: 'IN TRANSIT' },
    vol1.token
  );
  assert.equal(crossDel.status, 403);
});

test('Admin user management allows listing, resource assignment, role change, and account disabling; non-Admins are blocked', async () => {
  localStore.reset();
  const admin = await loginAs('admin@blanketrun.org');
  const vol = await loginAs('volunteer@blanketrun.org');

  // Non-admin cannot list or update users -> 403
  const nonAdminList = await invoke('GET', '/admin/users', null, vol.token);
  assert.equal(nonAdminList.status, 403);

  const nonAdminPatch = await invoke(
    'PATCH',
    `/admin/users/${vol.user.userId}`,
    { role: 'Admin' },
    vol.token
  );
  assert.equal(nonAdminPatch.status, 403);

  // Public registration ignores any frontend-supplied collectionPointId / shelterId
  const pubReg = await invoke('POST', '/auth/register', {
    name: 'Public Vol',
    email: 'pubvol@example.com',
    password: 'Password123',
    collectionPointId: 'CP-101',
    shelterId: 'SH-201'
  });
  assert.equal(pubReg.status, 201);
  assert.equal(pubReg.data.user.collectionPointId, undefined);
  assert.equal(pubReg.data.user.shelterId, undefined);

  // Admin lists users without passwordHash
  const adminList = await invoke('GET', '/admin/users', null, admin.token);
  assert.equal(adminList.status, 200);
  assert.ok(adminList.data.users.length >= 5);
  assert.ok(adminList.data.users.every((u) => u.passwordHash === undefined));

  // Admin promotes Public Vol to Donation Centre assigned to CP-102
  const assignRes = await invoke(
    'PATCH',
    `/admin/users/${pubReg.data.user.userId}`,
    { role: 'Donation Centre', collectionPointId: 'CP-102' },
    admin.token
  );
  assert.equal(assignRes.status, 200);
  assert.equal(assignRes.data.user.role, 'Donation Centre');
  assert.equal(assignRes.data.user.collectionPointId, 'CP-102');

  // Promoted user can now manage CP-102 immediately via backend hydration
  const cp102Stock = await invoke(
    'POST',
    '/collection-points/CP-102/stock',
    { mode: 'add', blanketsDelta: 3, jacketsDelta: 1 },
    pubReg.data.token
  );
  assert.equal(cp102Stock.status, 200);

  // Admin disables the account; existing token and login are both blocked -> 403
  const disableRes = await invoke(
    'PATCH',
    `/admin/users/${pubReg.data.user.userId}`,
    { status: 'DISABLED' },
    admin.token
  );
  assert.equal(disableRes.status, 200);
  assert.equal(disableRes.data.user.status, 'DISABLED');

  const blockedToken = await invoke('GET', '/auth/me', null, pubReg.data.token);
  assert.equal(blockedToken.status, 403);

  const blockedLogin = await invoke('POST', '/auth/login', {
    email: 'pubvol@example.com',
    password: 'Password123'
  });
  assert.equal(blockedLogin.status, 403);
});

test('Role-based frontend navigation and route guards enforce permitted pages per role', () => {
  assert.deepEqual(getAllowedPagesForRole('Admin'), [
    'admin',
    'collection-points',
    'shelters',
    'volunteer',
    'deliveries',
    'notifications'
  ]);
  assert.deepEqual(getAllowedPagesForRole('Donation Centre'), [
    'collection-points',
    'deliveries',
    'notifications'
  ]);
  assert.deepEqual(getAllowedPagesForRole('Shelter'), [
    'shelters',
    'deliveries',
    'notifications'
  ]);
  assert.deepEqual(getAllowedPagesForRole('Volunteer'), [
    'volunteer',
    'deliveries',
    'notifications'
  ]);

  assert.equal(isPageAllowedForRole('Volunteer', 'admin'), false);
  assert.equal(isPageAllowedForRole('Volunteer', 'collection-points'), false);
  assert.equal(isPageAllowedForRole('Shelter', 'collection-points'), false);
  assert.equal(isPageAllowedForRole('Donation Centre', 'shelters'), false);
  assert.equal(isPageAllowedForRole('Admin', 'admin'), true);

  assert.equal(getDefaultPageForRole('Volunteer'), 'volunteer');
  assert.equal(getDefaultPageForRole('Donation Centre'), 'collection-points');
  assert.equal(getDefaultPageForRole('Shelter'), 'shelters');
  assert.equal(getDefaultPageForRole('Admin'), 'admin');
});
