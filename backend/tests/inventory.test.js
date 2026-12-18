import test from 'node:test';
import assert from 'node:assert/strict';

process.env.APP_MODE = 'mock';
process.env.DISABLE_DISK_PERSIST = 'true';

const { localStore } = await import('../src/db/localStore.js');
const { handler } = await import('../src/handlers/apiHandler.js');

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

test('Concurrent atomic claims prevent overselling & negative stock', async () => {
  localStore.reset();

  // Login as Volunteer 1 and Volunteer 2
  const loginA = await invoke('POST', '/auth/login', {
    email: 'volunteer@blanketrun.org',
    password: 'BlanketRun@2026'
  });
  const loginB = await invoke('POST', '/auth/login', {
    email: 'priya.vol@blanketrun.org',
    password: 'BlanketRun@2026'
  });
  const loginAdmin = await invoke('POST', '/auth/login', {
    email: 'admin@blanketrun.org',
    password: 'BlanketRun@2026'
  });

  assert.equal(loginA.status, 200);
  assert.equal(loginB.status, 200);

  // Set CP-101 to exactly 40 blankets and 20 jackets
  const stockSet = await invoke(
    'POST',
    '/collection-points/CP-101/stock',
    { mode: 'set', blanketsDelta: 40, jacketsDelta: 20, note: 'Concurrency test setup' },
    loginAdmin.data.token
  );
  assert.equal(stockSet.status, 200);
  assert.equal(stockSet.data.collectionPoint.availableBlankets, 40);

  // Fire two simultaneous claims for 30 blankets each (total 60 > 40 available)
  const [resA, resB] = await Promise.all([
    invoke(
      'POST',
      '/claims',
      { collectionPointId: 'CP-101', requestId: 'REQ-301', blankets: 30, jackets: 10 },
      loginA.data.token
    ),
    invoke(
      'POST',
      '/claims',
      { collectionPointId: 'CP-101', requestId: 'REQ-301', blankets: 30, jackets: 10 },
      loginB.data.token
    )
  ]);

  const statuses = [resA.status, resB.status].sort();
  assert.deepEqual(statuses, [201, 409]);

  // Verify stock never went negative (40 - 30 = 10)
  const cpList = await invoke('GET', '/collection-points', null, loginAdmin.data.token);
  const cp101 = cpList.data.collectionPoints.find((c) => c.collectionPointId === 'CP-101');
  assert.equal(cp101.availableBlankets, 10);
  assert.equal(cp101.availableJackets, 10);
});

test('Duplicate claim with same idempotencyKey is rejected', async () => {
  localStore.reset();
  const loginA = await invoke('POST', '/auth/login', {
    email: 'volunteer@blanketrun.org',
    password: 'BlanketRun@2026'
  });

  const payload = {
    collectionPointId: 'CP-101',
    requestId: 'REQ-301',
    blankets: 10,
    jackets: 5,
    idempotencyKey: 'unique-claim-key-123'
  };

  const first = await invoke('POST', '/claims', payload, loginA.data.token);
  const second = await invoke('POST', '/claims', payload, loginA.data.token);

  assert.equal(first.status, 201);
  assert.equal(second.status, 409);
});

test('Dynamic shelter requirement reduction requires confirmation when affecting active claims', async () => {
  localStore.reset();
  const loginShelter = await invoke('POST', '/auth/login', {
    email: 'shelter@blanketrun.org',
    password: 'BlanketRun@2026'
  });

  // REQ-301 has committedBlankets = 25, requiredBlankets = 60
  // Reducing below 25 without confirmActiveImpact must return 409 requiring confirmation
  const unconfirmed = await invoke(
    'PATCH',
    '/shelter-requests/REQ-301',
    { requiredBlankets: 20, requiredJackets: 10, confirmActiveImpact: false },
    loginShelter.data.token
  );
  assert.equal(unconfirmed.status, 409);
  assert.equal(unconfirmed.data.details.requiresConfirmation, true);

  // Confirming updates requirement, recalculates uncommitted to 0, and notifies volunteer
  const confirmed = await invoke(
    'PATCH',
    '/shelter-requests/REQ-301',
    { requiredBlankets: 20, requiredJackets: 10, confirmActiveImpact: true },
    loginShelter.data.token
  );
  assert.equal(confirmed.status, 200);
  assert.equal(confirmed.data.recalculatedUncommitted.remainingBlankets, 0);
  assert.ok(confirmed.data.notifiedVolunteerCount >= 1);
});

test('Delivery lifecycle enforces forward state transitions', async () => {
  localStore.reset();
  const loginVol = await invoke('POST', '/auth/login', {
    email: 'volunteer@blanketrun.org',
    password: 'BlanketRun@2026'
  });

  // DEL-501 is IN TRANSIT -> cannot go backwards to PICKED UP
  const invalidBack = await invoke(
    'PATCH',
    '/deliveries/DEL-501/status',
    { status: 'PICKED UP' },
    loginVol.data.token
  );
  assert.equal(invalidBack.status, 400);

  // Advancing to DELIVERED succeeds
  const delivered = await invoke(
    'PATCH',
    '/deliveries/DEL-501/status',
    { status: 'DELIVERED', note: 'Dropped off at Harbor Light dock' },
    loginVol.data.token
  );
  assert.equal(delivered.status, 200);
  assert.equal(delivered.data.delivery.status, 'DELIVERED');
});
